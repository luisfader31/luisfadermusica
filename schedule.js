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

  // Temas nocturnos fijos (tracks.js → nightly): suenan una vez por día al terminar
  // el tema que esté al aire a la hora indicada. La rotación se detiene mientras tanto
  // (reloj virtual = ahora − duración de los fijos ya emitidos) y después sigue donde estaba.
  // Con varios fijos se encadenan en el orden de nightly a partir de la misma hora.
  const DAY = 24 * 60 * 60 * 1000;
  const fixed = nightly.length ? nightly : null;
  if (!fixed) return rotation;
  const [h, m] = fixed[0].atUtc.split(':').map(Number);
  const from = Date.parse(fixed[0].from + 'T00:00:00Z');
  const at = (h * 60 + m) * 60 * 1000;
  const fixedMs = fixed.reduce((sum, t) => sum + t.length, 0);
  const starts = new Map();
  // Inicio real de la emisión del día d (0 = primer día).
  function playStart(d) {
    if (starts.has(d)) return starts.get(d);
    const r = rotation(from + d * DAY + at - d * fixedMs);
    const value = (r.offset > 0 ? r.end : r.start) + d * fixedMs;
    starts.set(d, value);
    if (starts.size > 8) starts.delete(starts.keys().next().value);
    return value;
  }
  const shift = (item, ms) => ({track:item.track, start:item.start + ms});
  // Programa fijo del día d como lista {track, start}.
  const fixedItems = d => {
    let t = playStart(d);
    return fixed.map(track => { const item = {track, start:t}; t += track.length; return item; });
  };

  return function schedule(now) {
    const d = Math.floor((now - from) / DAY);
    if (d < 0 && now < playStart(0)) {
      const r = rotation(now);
      return {...r, next:[...r.next]};
    }
    // ¿Está sonando un fijo (del día d o de la víspera)?
    for (const k of [d, d - 1]) {
      if (k < 0) continue;
      const s = playStart(k);
      if (now >= s && now < s + fixedMs) {
        const items = fixedItems(k);
        const i = items.findIndex(x => now < x.start + x.track.length);
        const cur = items[i];
        const after = rotation(s - k * fixedMs);
        const rest = [{track:after.track, start:after.start}, ...after.next].map(x => shift(x, (k + 1) * fixedMs));
        const next = [...items.slice(i + 1), ...rest].slice(0, 3);
        return {track:cur.track, start:cur.start, end:cur.start + cur.track.length,
          offset:(now - cur.start) / 1000, next};
      }
    }
    const done = Math.max(d, 0) + (d >= 0 && now >= playStart(d) + fixedMs ? 1 : 0);
    const r = rotation(now - done * fixedMs);
    const upcoming = playStart(done);
    const next = [];
    let extra = done * fixedMs;
    for (const x of r.next) {
      if (extra === done * fixedMs && x.start + done * fixedMs >= upcoming - 1) {
        next.push(...fixedItems(done));
        extra += fixedMs;
      }
      next.push(shift(x, extra));
    }
    return {track:r.track, start:r.start + done * fixedMs, end:r.end + done * fixedMs,
      offset:r.offset, next:next.slice(0, 3)};
  };
}
