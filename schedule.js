'use strict';

// Un único reloj UTC y una permutación por vuelta, sin estado por oyente.
function createSchedule(library, nightly = [], nightPool = null) {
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
  // al terminar el tema que esté al aire a su hora atUtc (con until, hasta esa fecha inclusive). La rotación se detiene mientras
  // tanto (reloj virtual = ahora − duración de los fijos ya emitidos) y después sigue donde
  // estaba. Los fijos con la misma hora se encadenan en el orden de nightly (y comparten from).
  // Temas de noche (nightPool): todos suenan una vez por noche, uno en cada horario atUtc,
  // con un orden que cambia cada noche. La noche va de mediodía a mediodía UTC.
  if (!nightly.length && !nightPool) return rotation;
  const DAY = 24 * 60 * 60 * 1000, NOON = DAY / 2;
  const clock = text => {
    const [h, m] = text.split(':').map(Number);
    return (h * 60 + m) * 60 * 1000;
  };
  const dayOf = date => Math.floor(Date.parse(date + 'T00:00:00Z') / DAY);
  const slots = [];
  for (const track of nightly) {
    const at = clock(track.atUtc);
    let slot = slots.find(s => s.at === at);
    if (!slot) slots.push(slot = {at, fromDay:dayOf(track.from),
      untilDay:track.until ? dayOf(track.until) : Infinity, tracks:[], length:0});
    slot.tracks.push(track);
    slot.length += track.length;
  }

  // Horarios de la noche como distancia al mediodía UTC, y suma de todos sus temas.
  const hours = nightPool ? nightPool.atUtc.map(t => (clock(t) + NOON) % DAY).sort((a, b) => a - b) : [];
  const firstNight = nightPool ? dayOf(nightPool.from) : 0;
  const nightMs = nightPool ? nightPool.tracks.reduce((sum, t) => sum + t.length, 0) : 0;
  const nights = new Map();
  function nightOrder(night) {
    if (nights.has(night)) return nights.get(night);
    let seed = (night ^ 0x2c1b3c6d) >>> 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const list = [...nightPool.tracks];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    nights.set(night, list);
    if (nights.size > 6) nights.delete(nights.keys().next().value);
    return list;
  }

  // Duración total de los fijos cuya hora es anterior al instante w.
  function before(w) {
    let total = slots.reduce((sum, s) =>
      sum + s.length * Math.max(0, Math.min(Math.ceil((w - s.at) / DAY), s.untilDay + 1) - s.fromDay), 0);
    const night = Math.floor((w - NOON) / DAY);
    if (nightPool && night >= firstNight) {
      total += (night - firstNight) * nightMs;
      nightOrder(night).forEach((track, i) => {
        if (night * DAY + NOON + hours[i] < w) total += track.length;
      });
    }
    return total;
  }
  const starts = new Map();
  // Emisiones de los días day-1 a day+1, en orden, con su inicio real.
  function around(day) {
    const list = [];
    for (let k = day - 1; k <= day + 1; k++) {
      for (const s of slots) if (k >= s.fromDay && k <= s.untilDay) list.push({slot:s, wall:k * DAY + s.at});
      if (nightPool && k >= firstNight) nightOrder(k).forEach((track, i) =>
        list.push({slot:{tracks:[track], length:track.length}, wall:k * DAY + NOON + hours[i]}));
    }
    list.sort((a, b) => a.wall - b.wall);
    for (const e of list) {
      if (!starts.has(e.wall)) {
        const cum = before(e.wall);
        const r = rotation(e.wall - cum);
        starts.set(e.wall, (r.offset > 0 ? r.end : r.start) + cum);
        if (starts.size > 200) starts.delete(starts.keys().next().value);
      }
      e.start = starts.get(e.wall);
    }
    return list;
  }

  // Qué suena en el instante now: un fijo o la rotación, corrida por los fijos ya emitidos.
  function onAir(now) {
    const list = around(Math.floor(now / DAY));
    const prev = list.filter(e => e.start <= now).pop();
    if (prev && now < prev.start + prev.slot.length) {
      let start = prev.start;
      for (const track of prev.slot.tracks) {
        if (now < start + track.length) return {track, start, end:start + track.length};
        start += track.length;
      }
    }
    const done = prev ? before(prev.wall) + prev.slot.length : before(list.length ? list[0].wall : now);
    const r = rotation(now - done);
    return {track:r.track, start:r.start + done, end:r.end + done};
  }

  return function schedule(now) {
    const {track, start, end} = onAir(now);
    const next = [];
    for (let at = end; next.length < 3;) {
      const item = onAir(at);
      next.push({track:item.track, start:item.start});
      at = item.end;
    }
    return {track, start, end, offset:(now - start) / 1000, next};
  };
}
