'use strict';

// Un único reloj UTC y una permutación por vuelta, sin estado por oyente.
function createSchedule(library) {
  const cycleMs = library.reduce((sum, item) => sum + item.length, 0);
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
    // Con nueve temas, el grupo que puede cerrar nunca abre la vuelta siguiente.
    const group = t => library.indexOf(t) % 3;
    if (list.length >= 6) {
      const firstGroup = ((round % 3) + 3) % 3;
      const i = list.findIndex(t => group(t) === firstGroup);
      [list[0], list[i]] = [list[i], list[0]];
      const j = list.findIndex((t,k) => k && group(t) === (firstGroup + 2) % 3);
      [list[j], list[list.length - 1]] = [list[list.length - 1], list[j]];
    }
    cache.set(round, list);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    return list;
  }

  return function schedule(now) {
    let round = Math.floor(now / cycleMs);
    let start = round * cycleMs;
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
