'use strict';

(() => {
  const id = name => document.getElementById(name);
  const audio = id('signal');
  const dialog = document.querySelector('dialog');
  const session = navigator.mediaSession;
  const schedule = withDailyProgram(createSchedule(tracks), weeklyAlbum);
  const onlineSite = /^https?:$/.test(location.protocol);
  const strings = {
    es: {
      station:'Instrumental', live:'En vivo', language:'Idioma', info:'Acerca de la radio',
      now:'Ahora suena', by:'Compositor', next:'A continuación', local:'Hora local',
      slogan:'Solo música. Para acompañar el alma.',
      start:'Escuchar en vivo', pause:'Pausar', resume:'Volver al vivo',
      mute:'Silenciar', unmute:'Activar sonido', volume:'Volumen', close:'Cerrar',
      credit:'Luis Fader es el autor de todas las composiciones.',
      about:'Música instrumental las 24 horas. Todos los oyentes comparten la misma programación.',
      pauseInfo:'La pausa solo corta el sonido en tu dispositivo. Cuando volvés, escuchás lo que está sonando en ese momento.',
      audienceInfo:'El contador estima cuántos navegadores tienen la música sonando. Usa identificadores temporales y puede tardar unos segundos en actualizarse.',
      synced:'Emisión sincronizada con el servidor.',
      localClock:'La emisión usa el reloj del dispositivo. Para escuchar a la par de otros, activá la hora automática.',
      retry:'Se cortó la señal. Reconectando…', tuning:'Sintonizando…',
      tap:'Tocá el botón para volver al vivo.', paused:'La emisión sigue mientras estás en pausa.'
    },
    ru: {
      station:'Инструментальная музыка', live:'В эфире', language:'Язык', info:'О радио',
      now:'Сейчас звучит', by:'Композитор', next:'Далее в эфире', local:'Местное время',
      slogan:'Только музыка. В унисон с вашей душой.',
      start:'Слушать эфир', pause:'Пауза', resume:'Вернуться в эфир',
      mute:'Выключить звук', unmute:'Включить звук', volume:'Громкость', close:'Закрыть',
      credit:'Автор всех композиций — Luis Fader.',
      about:'Инструментальная музыка круглые сутки. Все слушатели слышат одно и то же в одно и то же время.',
      pauseInfo:'Пауза выключает звук только на вашем устройстве. Когда вы вернётесь, вы услышите то, что звучит в эфире в этот момент.',
      audienceInfo:'Счётчик показывает примерное число браузеров, в которых сейчас звучит музыка. Для подсчёта используются временные идентификаторы. Данные могут обновляться с небольшой задержкой.',
      synced:'Эфир синхронизирован с сервером.',
      localClock:'Эфир идёт по часам устройства. Для синхронизации включите автоматическую настройку времени.',
      retry:'Связь прервалась. Подключаемся…', tuning:'Подключаемся…',
      tap:'Нажмите кнопку, чтобы вернуться в эфир.', paused:'Эфир продолжается, пока вы на паузе.'
    }
  };
  const supported = lang => lang === 'ru' || lang === 'es';
  const languageKey = 'fader.instrumental.lang';
  const requested = new URLSearchParams(location.search).get('lang');
  let savedLang;
  try { savedLang = localStorage.getItem(languageKey); } catch {}
  const initialLang = supported(requested) ? requested : supported(savedLang) ? savedLang :
    /^ru(-|$)/i.test(navigator.language) ? 'ru' : 'es';
  let labels = strings[initialLang];
  let clockFormat;
  let noticeKey = '';
  function label(name,value) {
    id(name).title = value;
    id(name).setAttribute('aria-label',value);
  }
  function changeLanguage(lang, remember = false) {
    labels = strings[lang];
    document.documentElement.lang = lang;
    document.dispatchEvent(new Event('faderlanguage'));
    clockFormat = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'es-AR',
      {hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
    document.querySelectorAll('[data-text]').forEach(node => {
      node.textContent = labels[node.dataset.text];
    });
    for (const key of ['es','ru']) id(key).setAttribute('aria-pressed',String(key === lang));
    id('languages').setAttribute('aria-label',labels.language);
    id('volume').setAttribute('aria-label',labels.volume);
    label('info',labels.info);
    label('close',labels.close);
    label('mute',audio.muted ? labels.unmute : labels.mute);
    document.querySelector('meta[name="description"]').content = labels.credit + ' ' + labels.about;
    if (remember) {
      try { localStorage.setItem(languageKey,lang); } catch {}
      try {
        const url = new URL(location.href);
        url.searchParams.set('lang',lang);
        history.replaceState(history.state,'',url);
      } catch {}
    }
    clockNote();
    renderStatus();
    displayStart = undefined;
    update();
  }
  for (const lang of ['es','ru']) id(lang).onclick = () => changeLanguage(lang,true);
  let anchor = null;
  let checking = false;
  let lastCheck = -Infinity;
  let displayStart;
  let loadedStart;
  let listening = false;
  let version = 0;
  let retryTimer;
  let boundaryTimer;
  let objectUrl;
  let preload;
  let lastSeek = -Infinity;
  let lastProgress = 0;
  let lastPosition = -1;
  let triedRecovery = false;
  let watchTick = 0;
  let waitingSince = 0;
  let lastTick = performance.now();
  let fallbackRequest;
  let fallbackFor;
  let pausedOnce = false;
  let previousVolume = 80;
  // En Safari (iPhone, iPad, Mac) performance.now() se detiene mientras el equipo
  // duerme. Si su avance se separa del reloj de pared, usamos el tiempo transcurrido
  // según Date.now() para no quedar atrasados respecto del resto de los oyentes.
  const drifted = () => anchor &&
    Math.abs((Date.now() - anchor.wall) - (performance.now() - anchor.tick)) > 1000;
  const now = () => {
    if (!anchor) return Date.now();
    return anchor.time + (drifted() ? Date.now() - anchor.wall : performance.now() - anchor.tick);
  };
  const live = () => schedule(now());

  // Cada respuesta HTTP acota la hora del servidor a un segundo más el viaje de red.
  // Intersectamos cuatro intervalos, espaciados dentro del segundo, para afinar el reloj.
  async function sampleClock(delay) {
    await new Promise(resolve => setTimeout(resolve, delay));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const t0 = performance.now();
      const response = await fetch('schedule.js?clock=' + Date.now() + '-' + delay, {
        method:'HEAD', cache:'no-store', signal:controller.signal
      });
      const t1 = performance.now();
      const date = Date.parse(response.headers.get('Date'));
      if (!response.ok || !Number.isFinite(date) || Number(response.headers.get('Age')) > 0 || t1-t0 > 1800) return;
      return [date - t1, date + 1000 - t0];
    } catch { /* En una caída de red conservamos la última referencia. */ }
    finally { clearTimeout(timeout); }
  }

  async function syncClock(force = false) {
    if (drifted()) force = true;
    if (!onlineSite || checking || (!force && performance.now() - lastCheck < 60000)) return;
    checking = true;
    lastCheck = performance.now();
    const results = (await Promise.all([0,250,500,750].map(sampleClock))).filter(Boolean);
    checking = false;
    if (!results.length) return;
    const min = Math.max(...results.map(pair => pair[0]));
    const max = Math.min(...results.map(pair => pair[1]));
    if (max < min) return;
    const tick = performance.now();
    anchor = {time:(min + max) / 2 + tick, tick, wall:Date.now()};
    displayStart = undefined;
    update();
    clockNote();
  }

  function clockNote() {
    id('sync').textContent = anchor ? labels.synced : labels.localClock;
  }
  id('info').onclick = () => {clockNote(); dialog.showModal();};
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });

  function show(state) {
    const {track, start, next} = state;
    displayStart = start;
    const stationName = 'Radio Fader · ' + labels.station;
    document.title = track.isSpot ? stationName : track.title + ' · ' + track.composer + ' · ' + stationName;
    id('by').hidden = id('composer').hidden = !!track.isSpot;
    id('slogan').hidden = !track.isSpot;
    id('composer').textContent = track.composer || '';
    // Durante el programa diario, el encabezado nombra el álbum de la semana.
    const program = track.program;
    id('now-label').hidden = !!program;
    id('program').hidden = !program;
    if (program) {
      id('program').textContent = program.name[document.documentElement.lang] + ' · ' + program.title;
      id('program').lang = 'ru';
    }
    id('song').textContent = track.title;
    id('song').lang = /[а-яё]/i.test(track.title) ? 'ru' : 'es';
    id('song').classList.toggle('long',track.title.length > 16);
    id('song').classList.toggle('very-long',track.title.length > 28);
    document.body.style.setProperty('--tone', track.tone);
    for (const img of ['cover','label-art']) id(img).src = track.cover;
    const upcoming = id('upcoming');
    upcoming.textContent = '';
    next.forEach(item => {
      const row = document.createElement('li');
      const img = document.createElement('img');
      img.alt = '';
      img.src = item.track.cover;
      const title = document.createElement('strong');
      title.textContent = item.track.title;
      title.lang = /[а-яё]/i.test(item.track.title) ? 'ru' : 'es';
      const time = document.createElement('time');
      time.dateTime = new Date(item.start).toISOString();
      time.textContent = clockFormat.format(item.start);
      const content = document.createElement('div');
      content.append(title,time);
      row.append(img,content);
      upcoming.appendChild(row);
    });
    if (session && 'MediaMetadata' in window) try {
      session.metadata = new MediaMetadata({
        title:track.title, artist:track.isSpot ? labels.slogan : track.composer,
        album:track.program ? track.program.title : stationName,
        artwork:[{src:track.cover}]
      });
    } catch { /* La portada del sistema es opcional. */ }
    clearTimeout(boundaryTimer);
    boundaryTimer = setTimeout(update,Math.max(1,state.end-now()+1));
  }

  function renderStatus() {
    const message = noticeKey ? labels[noticeKey] : '';
    if (id('notice').textContent !== message) id('notice').textContent = message;
    id('listen').querySelector('span').textContent = listening ? labels.pause :
      pausedOnce ? labels.resume : labels.start;
  }
  function setStatus(key = '') {
    noticeKey = key;
    renderStatus();
    document.body.classList.toggle('tuned',listening);
    if (session) try { session.playbackState = listening ? 'playing' : 'paused'; } catch {}
  }

  // Mantener la URL del MP3 y el mismo reproductor al cambiar de tema.
  // El navegador puede anticipar la descarga y seguir leyendo por rangos.
  let spotAudio;
  let spotRequest;
  function cancelPreload() {
    preload?.remove();
    preload = undefined;
  }
  function prepareNext(slot) {
    if (!onlineSite || preload?.dataset.start === String(slot.start) || navigator.connection?.saveData) return;
    cancelPreload();
    if (slot.track.isSpot) {
      // Guardar una sola copia en memoria para que no se pierda la primera palabra.
      if (!spotRequest) {
        spotRequest = fetch(slot.track.file).then(response => {
          if (response.ok) return response.blob();
        }).then(blob => {
          if (blob?.size && blob.type.startsWith('audio/')) spotAudio = blob;
        }).catch(() => { /* Queda disponible la URL directa. */ });
      }
      return;
    }
    preload = document.createElement('link');
    preload.dataset.start = slot.start;
    preload.rel = 'preload';
    preload.as = 'audio';
    preload.href = slot.track.file;
    if (preload.as === 'audio') document.head.appendChild(preload);
  }

  // Sintonizar al entrar o volver. Durante la escucha no hay que perseguir
  // con saltos las pequeñas diferencias entre el reloj y la salida de audio.
  function correct(state, immediate = false) {
    if (!listening || loadedStart !== state.start || audio.readyState < 1 ||
        audio.seeking || audio.error || audio.ended || state.end-now() < 90) return;
    const drift = Math.abs(audio.currentTime-state.offset);
    if (drift < (immediate ? .08 : 1.15)) return;
    if (!immediate && (audio.readyState < 3 || audio.paused ||
        performance.now()-lastSeek < (drift > 4 ? 1600 : 6500) || waitingSince)) return;
    try {
      lastSeek = performance.now();
      audio.currentTime = state.offset;
    } catch { /* Se vuelve a intentar cuando los datos estén disponibles. */ }
  }

  function resetProgress() {
    lastPosition = -1;
    triedRecovery = false;
    lastProgress = performance.now();
    waitingSince = 0;
  }

  // Un teléfono puede suspender el reloj monotónico o dejar el audio detenido
  // sin disparar un error. No reiniciar nunca tras una pausa del oyente.
  function monitor() {
    const tick = performance.now();
    const elapsed = tick - lastTick;
    lastTick = tick;
    if (elapsed > 15000 || (drifted() && tick-lastCheck > 5000)) {
      syncClock(true);
      resetProgress();
    }
    update();
    if (!listening || retryTimer || tick-watchTick < 500) return;
    watchTick = tick;
    const position = audio.currentTime;
    if (!audio.paused && !audio.seeking && audio.readyState >= 3 &&
        Math.abs(position-lastPosition) > .04) {
      lastProgress = tick;
      lastPosition = position;
      triedRecovery = false;
      correct(live());
      if (waitingSince) {
        waitingSince = 0;
        setStatus();
      }
    } else if (tick-lastProgress > 10000 && navigator.onLine !== false) {
      tune(live(),true);
    } else if (!triedRecovery && tick-lastProgress > 2500 && !audio.paused &&
               !audio.seeking && audio.readyState >= 3 && !audio.ended) {
      // Si el decodificador se congela con datos disponibles, intentar una
      // sola resincronización antes de solicitar el archivo de nuevo.
      triedRecovery = true;
      correct(live(),true);
    }
  }

  function retry() {
    if (!listening || retryTimer) return;
    setStatus('retry');
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (listening) tune(live(),true);
    }, 3000);
  }

  function tune(state, reload = false, fallback = null) {
    resetProgress();
    clearTimeout(retryTimer);
    retryTimer = undefined;
    fallbackRequest?.abort();
    const request = ++version;
    listening = true;
    setStatus('tuning');
    if (reload || loadedStart !== state.start || audio.error || !audio.getAttribute('src') || audio.ended) {
      lastSeek = -Infinity;
      loadedStart = state.start;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const source = fallback || (state.track.isSpot && spotAudio);
      objectUrl = source ? URL.createObjectURL(source) : null;
      audio.src = objectUrl || state.track.file;
      if (preload?.dataset.start !== String(state.next[0].start)) cancelPreload();
    }
    // El primer play ocurre dentro del gesto del usuario, también en móviles.
    if (audio.readyState < 1) {
      try { audio.currentTime = state.offset; } catch { /* Esperar a loadedmetadata. */ }
    }
    else correct(state,true);
    audio.play().catch(error => {
      if (version !== request || !listening) return;
      if (error.name === 'NotAllowedError') {
        pause();
        setStatus('tap');
      } else if (!audio.error) retry();
    });
  }

  function pause() {
    ++version;
    fallbackRequest?.abort();
    pausedOnce = true;
    listening = false;
    clearTimeout(retryTimer);
    retryTimer = undefined;
    cancelPreload();
    audio.pause();
    setStatus('paused');
  }

  function update() {
    const state = live();
    if (state.start !== displayStart) show(state);
    if (!listening) return;
    if (loadedStart !== state.start) return tune(state);
    if (retryTimer) return;
    if (state.end-now() < 35000) prepareNext(state.next[0]);
  }

  id('listen').onclick = () => {
    if (listening) return pause();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    tune(live());
  };
  audio.onloadedmetadata = () => correct(live(),true);
  audio.onplaying = () => {
    if (!listening) return audio.pause();
    const state = live();
    if (loadedStart !== state.start) return update();
    const interrupted = waitingSince && performance.now()-waitingSince > 1000;
    waitingSince = 0;
    if (interrupted && performance.now()-lastSeek > 2500) correct(state);
    setStatus();
    if (session?.setPositionState) {
      try {session.setPositionState({duration:Infinity,position:0,playbackRate:1});} catch {}
    }
  };
  audio.onwaiting = () => {
    if (listening && !retryTimer && !audio.seeking && !waitingSince) {
      waitingSince = performance.now();
      setStatus('tuning');
    }
  };
  // No encadenar nuevas búsquedas dentro de seeked. Algunos decodificadores
  // redondean la posición o tardan en completar el salto.
  audio.onseeked = () => {
    if (listening && !audio.paused && audio.readyState >= 3 && !retryTimer) {
      waitingSince = 0;
      setStatus();
    }
  };
  audio.onratechange = () => { if (audio.playbackRate !== 1) audio.playbackRate = 1; };
  audio.onplay = () => {
    if (!listening && !audio.paused) tune(live());
  };
  audio.onpause = () => {
    if (listening && audio.paused && !audio.ended && !audio.error && !retryTimer) pause();
  };
  audio.onended = () => {
    if (!listening) return;
    const state = live();
    if (loadedStart !== state.start) update();
    else if (state.end - now() > 750) tune(state,true);
    else {
      clearTimeout(boundaryTimer);
      boundaryTimer = setTimeout(update,Math.max(1,state.end-now()+1));
    }
  };
  // Algunos servidores entregan todo el MP3 aunque se pida un rango.
  // El archivo completo sigue admitiendo saltos internos al instante en vivo.
  audio.onerror = async () => {
    if (!onlineSite || objectUrl || fallbackFor === loadedStart || !listening) return retry();
    fallbackFor = loadedStart;
    const job = new AbortController();
    const request = version;
    fallbackRequest = job;
    const state = live();
    try {
      const response = await fetch(state.track.file, {signal:job.signal});
      if (!response.ok) return retry();
      const blob = await response.blob();
      if (request !== version || !listening) return;
      const current = live();
      if (current.start !== state.start) return update();
      tune(current,true,blob);
    } catch { if (request === version) retry(); }
  };
  audio.ontimeupdate = () => {
    if (!listening || retryTimer) return;
    const state = live();
    if (loadedStart !== state.start) update();
    else if (state.end-now() < 35000) prepareNext(state.next[0]);
  };

  if (session) {
    const handlers = {play:() => tune(live()), pause, stop:pause};
    for (const action of ['seekbackward','seekforward','seekto','nexttrack','previoustrack']) {
      handlers[action] = () => correct(live(),true);
    }
    for (const [action,handler] of Object.entries(handlers)) {
      try {session.setActionHandler(action,handler);} catch {}
    }
  }

  // En iPhone y iPad el volumen lo controlan solo los botones del equipo.
  const fixedVolume = (() => {
    try {const probe = new Audio(); probe.volume = .5; return probe.volume !== .5;}
    catch {return true;}
  })();
  document.body.classList.toggle('fixed-volume',fixedVolume);

  function setVolume(level) {
    if (level > 0) previousVolume = level;
    id('volume').value = level;
    id('volume').style.setProperty('--level',level + '%');
    id('volume').setAttribute('aria-valuetext',level + ' %');
    audio.muted = level === 0;
    if (!fixedVolume) audio.volume = level/100;
    document.body.classList.toggle('muted',level === 0);
    label('mute',audio.muted ? labels.unmute : labels.mute);
    try {localStorage.setItem('fader.instrumental.volume',level);} catch {}
  }
  let saved = 80;
  try {saved = Number(localStorage.getItem('fader.instrumental.volume') ?? 80);} catch {}
  if (fixedVolume && saved > 0) saved = 100;
  setVolume(Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 80);
  id('volume').oninput = event => setVolume(event.target.valueAsNumber);
  id('mute').onclick = () => setVolume(audio.muted ? (fixedVolume ? 100 : previousVolume) : 0);

  function resume() {
    if (document.hidden) return;
    monitor();
    syncClock();
    if (listening && audio.paused && !retryTimer) tune(live());
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',resume);
  window.addEventListener('online',() => {
    syncClock(true);
    if (listening && (audio.error || retryTimer || audio.readyState < 3)) tune(live(),true);
    update();
  });
  changeLanguage(initialLang);
  syncClock();
  setInterval(monitor,1000);
  setInterval(() => syncClock(), 600000);
})();
