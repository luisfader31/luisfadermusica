'use strict';

// Un único reloj UTC y una permutación por vuelta, sin estado por oyente.
function createSchedule(library) {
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

  return function schedule(now) {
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
}
