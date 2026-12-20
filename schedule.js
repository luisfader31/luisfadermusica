'use strict';

// Un único reloj UTC y una permutación por vuelta, sin estado por oyente.
function createSchedule(library, nightly = []) {
  const spot = {
    isSpot:true, title:'Radio Fader Instrumental', file:'spot-radio-fader-instrumental.mp3',
    length:5486, cover:'logo.svg', tone:'#422b30'
  };
  const musicMs = library.reduce((sum, item) => sum + item.length, 0);
  const breaks = Math.min(library.length, Math.round(musicMs / (30 * 60 * 1000)));
  const blockMs = musicMs / (breaks || 1);
  const cycleMs = musicMs + breaks * spot.length;
  // Mantener el tema y el segundo que estaban al aire al activar el spot.
  // El 17/12/2026 la vuelta 84423 ya había pasado ocho de los doce bloques.
  const firstRound = 84423;
  const epoch = firstRound * musicMs - 8 * spot.length;
  const cache = new Map();

  function order(round) {
    if (cache.has(round)) return cache.get(round);
    let seed = (round ^ 0x5f3647b1) >>> 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const list = [...library];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }

    // Los extremos pertenecen a grupos distintos, incluso al cambiar de vuelta.
    // El grupo que puede cerrar nunca abre la vuelta siguiente.
    const group = t => library.indexOf(t) % 3;
    if (list.length >= 6) {
      const firstGroup = ((round % 3) + 3) % 3;
      const i = list.findIndex(t => group(t) === firstGroup);
      [list[0], list[i]] = [list[i], list[0]];
      const j = list.findIndex((t,k) => k && group(t) === (firstGroup + 2) % 3);
      [list[j], list[list.length - 1]] = [list[list.length - 1], list[j]];
    }
    // Terminar cada bloque en el límite entre temas más cercano a su objetivo.
    // La última identificación cierra la vuelta. Nunca parte una composición.
    const program = [];
    let elapsed = 0, inserted = 0;
    list.forEach((track, i) => {
      program.push(track);
      elapsed += track.length;
      const target = (inserted + 1) * blockMs;
      const remaining = breaks - inserted;
      if (remaining === list.length - i ||
          (remaining > 1 && elapsed + list[i+1].length / 2 >= target)) {
        program.push(spot);
        inserted++;
      }
    });
    cache.set(round, program);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    return program;
  }

  const rotation = function schedule(now) {
    const cycle = Math.floor((now - epoch) / cycleMs);
    let round = firstRound + cycle;
    let start = epoch + cycle * cycleMs;
    let list = order(round);
    let i = 0;
    while (now >= start + list[i].length) start += list[i++].length;
    const track = list[i];
    let cursor = start + track.length;
    const next = [];
    for (let n = 0; n < 3; n++) {
      if (++i === list.length) {
        i = 0;
        list = order(++round);
      }
      next.push({track: list[i], start:cursor});
      cursor += list[i].length;
    }
    return {track, start, end:start + track.length, offset:(now - start) / 1000, next};
  };

  // Temas fijos (tracks.js → nightly): cada uno suena una vez por día, desde la fecha from,
  // al terminar el tema que esté al aire a su hora atUtc. La rotación se detiene mientras
  // tanto (reloj virtual = ahora − duración de los fijos ya emitidos) y después sigue donde
  // estaba. Los fijos con la misma hora se encadenan en el orden de nightly (y comparten from).
  if (!nightly.length) return rotation;
  const DAY = 24 * 60 * 60 * 1000;
  const slots = [];
  for (const track of nightly) {
    const [h, m] = track.atUtc.split(':').map(Number);
    const at = (h * 60 + m) * 60 * 1000;
    let slot = slots.find(s => s.at === at);
    if (!slot) slots.push(slot = {at, fromDay:Math.floor(Date.parse(track.from + 'T00:00:00Z') / DAY),
      tracks:[], length:0});
    slot.tracks.push(track);
    slot.length += track.length;
  }
  slots.sort((a, b) => a.at - b.at);

  // Duración total de los fijos cuya hora es anterior al instante w.
  const before = w => slots.reduce((sum, s) =>
    sum + s.length * Math.max(0, Math.ceil((w - s.at) / DAY) - s.fromDay), 0);
  const starts = new Map();
  // Emisiones de los días day-1 a day+1, en orden, con su inicio real.
  function around(day) {
    const list = [];
    for (let k = day - 1; k <= day + 1; k++) for (const s of slots) {
      if (k < s.fromDay) continue;
      const wall = k * DAY + s.at, key = k + ':' + s.at;
      if (!starts.has(key)) {
        const cum = before(wall);
        const r = rotation(wall - cum);
        starts.set(key, (r.offset > 0 ? r.end : r.start) + cum);
        if (starts.size > 24) starts.delete(starts.keys().next().value);
      }
      list.push({slot:s, wall, start:starts.get(key)});
    }
    return list;
  }
  const shift = (item, ms) => ({track:item.track, start:item.start + ms});
  const items = e => {
    let t = e.start;
    return e.slot.tracks.map(track => { const item = {track, start:t}; t += track.length; return item; });
  };

  return function schedule(now) {
    const list = around(Math.floor(now / DAY));
    let p = -1;
    while (p + 1 < list.length && list[p + 1].start <= now) p++;
    const prev = list[p], upcoming = list[p + 1];
    const done = prev ? before(prev.wall) + prev.slot.length : before(list.length ? list[0].wall : now);
    // ¿Está sonando un fijo?
    if (prev && now < prev.start + prev.slot.length) {
      const fixed = items(prev);
      const i = fixed.findIndex(x => now < x.start + x.track.length);
      const cur = fixed[i];
      const after = rotation(prev.start - before(prev.wall));
      const rest = [{track:after.track, start:after.start}, ...after.next].map(x => shift(x, done));
      const next = [...fixed.slice(i + 1), ...rest].slice(0, 3);
      return {track:cur.track, start:cur.start, end:cur.start + cur.track.length,
        offset:(now - cur.start) / 1000, next};
    }
    const r = rotation(now - done);
    const next = [];
    let extra = done;
    for (const x of r.next) {
      if (upcoming && extra === done && x.start + done >= upcoming.start - 1) {
        next.push(...items(upcoming));
        extra += upcoming.slot.length;
      }
      next.push(shift(x, extra));
    }
    return {track:r.track, start:r.start + done, end:r.end + done,
      offset:r.offset, next:next.slice(0, 3)};
  };
}
