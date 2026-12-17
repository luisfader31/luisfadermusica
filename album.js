'use strict';

// «Álbum de la semana»: todos los días a las 20:00 de Moscú (17:00 UTC) suena
// el álbum completo, en orden. La rotación habitual se detiene a las 20:00 y,
// al terminar el álbum, retoma desde el comienzo la obra que quedó cortada.
// Para cambiar el álbum de la semana basta con reemplazar `title` y `tracks`.
const weeklyAlbum = {
  name: {es:'Álbum de la semana', ru:'Альбом недели'},
  title: 'Нежные чувства',
  // Hora de inicio en UTC. Moscú no cambia de horario: 20:00 MSK = 17:00 UTC.
  startUtc: 17 * 3600 * 1000,
  // Primer día con el programa: 18/12/2026.
  firstDay: Date.UTC(2026, 11, 18),
  tracks: [
    {"title":"Te amaré","length":288800,"file":"te-amare.mp3","cover":"te-amare.svg","tone":"#49303c","composer":"Luis Fader"},
    {"title":"La provocadora","length":157360,"file":"la-provocadora.mp3","cover":"la-provocadora.jpg","tone":"#2d354c","composer":"Luis Fader"},
    {"title":"Eterno","length":189880,"file":"eterno.mp3","cover":"eterno.jpg","tone":"#403047","composer":"Luis Fader"},
    {"title":"Нежные чувства","length":171960,"file":"nezhnye-chuvstva.mp3","cover":"nezhnye-chuvstva.svg","tone":"#3d2a48","composer":"Luis Fader"},
    {"title":"Locos de amor","length":166760,"file":"locos-de-amor.mp3","cover":"locos-de-amor.jpg","tone":"#2d354c","composer":"Luis Fader"},
    {"title":"Danza del amor","length":184560,"file":"ost-radio-es-1-danza-del-amor.mp3","cover":"ost-radio-es-1-danza-del-amor.jpg","tone":"#4e3a3c","composer":"Luis Fader"},
    {"title":"Спящая красавица","length":209950,"file":"spyashchaya-krasavica.mp3","cover":"spyashchaya-krasavica.jpg","tone":"#512f2f","composer":"Luis Fader"},
    {"title":"Рядом с тобой","length":208750,"file":"ryadom-s-toboj.mp3","cover":"ryadom-s-toboj.jpg","tone":"#272a3c","composer":"Luis Fader"},
    {"title":"Я приду","length":217270,"file":"ya-pridu.mp3","cover":"ya-pridu.jpg","tone":"#082d55","composer":"Luis Fader"}
  ]
};

// Envuelve la programación habitual con el programa diario. Todo se deriva del
// reloj UTC, así que todos los oyentes escuchan lo mismo en el mismo momento.
function withDailyProgram(base, program) {
  const DAY = 24 * 3600 * 1000;
  const items = program.tracks.map(track => ({...track, program}));
  const blockMs = items.reduce((sum, item) => sum + item.length, 0);
  const firstDay = Math.floor(program.firstDay / DAY);
  const blockStart = day => day * DAY + program.startUtc;
  // shifts[k]: cuánto se atrasó la rotación habitual antes del bloque del día firstDay + k.
  const shifts = [0];

  function shiftBefore(day) {
    for (let k = shifts.length; k <= day - firstDay; k++) {
      const shift = shifts[k - 1];
      const start = blockStart(firstDay + k - 1);
      const cut = base(start - shift);
      // Al terminar el álbum, la obra cortada vuelve a empezar desde el principio.
      shifts.push(shift + blockMs + (start - shift - cut.start));
    }
    return shifts[day - firstDay];
  }

  function itemAt(now) {
    const day = Math.floor((now - program.startUtc) / DAY);
    if (day < firstDay) {
      const r = base(now);
      return {track:r.track, start:r.start, end:Math.min(r.end, blockStart(firstDay))};
    }
    let start = blockStart(day);
    if (now < start + blockMs) {
      let i = 0;
      while (now >= start + items[i].length) start += items[i++].length;
      return {track:items[i], start, end:start + items[i].length};
    }
    const shift = shiftBefore(day + 1);
    const r = base(now - shift);
    return {track:r.track, start:r.start + shift, end:Math.min(r.end + shift, blockStart(day + 1))};
  }

  return function schedule(now) {
    const current = itemAt(now);
    const next = [];
    let cursor = current.end;
    for (let n = 0; n < 3; n++) {
      const item = itemAt(cursor);
      next.push({track:item.track, start:cursor});
      cursor = item.end;
    }
    return {...current, offset:(now - current.start) / 1000, next};
  };
}
