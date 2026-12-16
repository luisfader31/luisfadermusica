'use strict';

(() => {
  const id = name => document.getElementById(name);
  const audio = id('signal');
  const dialog = document.querySelector('dialog');
  const session = navigator.mediaSession;
  const schedule = createSchedule(tracks);
  const onlineSite = /^https?:$/.test(location.protocol);
  const clockFormat = new Intl.DateTimeFormat('es-AR', {hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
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
  let seekStarted = 0;
  let seekCost = 0;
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
    id('sync').textContent = anchor ? 'Emisión sincronizada con el servidor.' :
      'La emisión usa el reloj del dispositivo. Para escuchar a la par de otros, activá la hora automática.';
  }
  id('info').onclick = () => {clockNote(); dialog.showModal();};
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });

  // Onda informativa, sin eventos, controles de transporte ni posición editable.
  const svgNS = 'http://www.w3.org/2000/svg';
  const bars = Array.from({length:tracks[0].peaks.length}, (_, i) => {
    const rect = document.createElementNS(svgNS,'rect');
    rect.setAttribute('x', 4*i+.5);
    rect.setAttribute('width', 2.45);
    rect.setAttribute('rx',1.22);
    id('wave').append(rect);
    return rect;
  });
  let painted = -1;
  function show(state) {
    const {track, start, next} = state;
    displayStart = start;
    document.title = track.title + ' · Radio Fader Instrumental';
    id('song').textContent = track.title;
    id('song').lang = /[а-яё]/i.test(track.title) ? 'ru' : 'es';
    id('song').classList.toggle('long',track.title.length > 16);
    document.body.style.setProperty('--tone', track.tone);
    for (const img of ['cover','label-art']) id(img).src = track.cover;
    bars.forEach((rect,i) => {
      const height = Math.max(3,track.peaks[i]*.515);
      rect.setAttribute('height',height);
      rect.setAttribute('y',28-height/2);
    });
    painted = -1;
    id('upcoming').replaceChildren(...next.map(item => {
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
      return row;
    }));
    if (session && 'MediaMetadata' in window) {
      session.metadata = new MediaMetadata({
        title:track.title, artist:'Luis Fader', album:'Radio Fader · Instrumental',
        artwork:[{src:track.cover,type:'image/jpeg'}]
      });
    }
    clearTimeout(boundaryTimer);
    boundaryTimer = setTimeout(update,Math.max(1,state.end-now()+1));
  }

  function setStatus(message = '', playing = false) {
    if (id('notice').textContent !== message) id('notice').textContent = message;
    document.body.classList.toggle('playing',playing);
    document.body.classList.toggle('tuned',listening);
    const caption = listening ? 'Pausar' : pausedOnce ? 'Volver al vivo' : 'Escuchar en vivo';
    id('listen').querySelector('span').textContent = caption;
    if (session) session.playbackState = listening ? 'playing' : 'paused';
  }

  // Precarga solo la próxima canción. Reutilizamos un mismo elemento de audio
  // para mantener el permiso de reproducción y los controles de los auriculares.
  function cancelPreload() {
    preload?.controller.abort();
    preload = undefined;
  }
  async function prepareNext(slot) {
    if (!onlineSite || preload?.start === slot.start || navigator.connection?.saveData) return;
    cancelPreload();
    const job = {start:slot.start,controller:new AbortController()};
    preload = job;
    try {
      const res = await fetch(slot.track.file,{signal:job.controller.signal});
      if (res.ok) job.blob = await res.blob();
    } catch { /* Si no terminó de cargar, se sintoniza por URL en el cambio. */ }
  }

  function correct(state, immediate = false) {
    if (!listening || loadedStart !== state.start || audio.readyState < 1 || audio.seeking) return;
    if (state.end - now() < 65) return;
    const error = Math.abs(audio.currentTime-state.offset);
    if (error < (immediate ? .07 : .22)) return;
    if (!immediate && performance.now()-lastSeek < 1600 && error < 2) return;
    try {
      lastSeek = seekStarted = performance.now();
      audio.currentTime = Math.min(state.offset + seekCost, (state.track.length - 40) / 1000);
    } catch { /* Volvemos a comprobar cuando lleguen los metadatos. */ }
  }

  function retry() {
    if (!listening || retryTimer) return;
    setStatus('Se cortó la señal. Reconectando…');
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (listening) tune(live());
    }, 3500);
  }

  function tune(state) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    fallbackRequest?.abort();
    const request = ++version;
    listening = true;
    setStatus('Sintonizando…');
    if (loadedStart !== state.start || audio.error || !audio.getAttribute('src') || audio.ended) {
      loadedStart = state.start;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = preload?.start === state.start && preload.blob ? URL.createObjectURL(preload.blob) : null;
      if (preload?.start !== state.next[0].start) cancelPreload();
      audio.src = objectUrl || state.track.file;
    }
    // El primer play ocurre dentro del gesto del usuario, también en móviles.
    if (audio.readyState < 1) {
      lastSeek = seekStarted = performance.now();
      try {audio.currentTime = state.offset;} catch { /* Se ajusta en loadedmetadata. */ }
    }
    else correct(state,true);
    audio.play().catch(error => {
      if (version !== request || !listening) return;
      if (error.name === 'NotAllowedError') {
        pause();
        setStatus('Tocá el botón para volver al vivo.');
      } else if (error.name !== 'AbortError' && !audio.error) retry();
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
    setStatus('La emisión sigue mientras estás en pausa.');
  }

  function update() {
    const state = live();
    if (state.start !== displayStart) show(state);
    const count = Math.floor(bars.length * state.offset * 1000 / state.track.length);
    if (painted !== count) {
      bars.forEach((bar,i) => bar.setAttribute('fill',i<count ? 'var(--accent)' : '#ffffff49'));
      painted = count;
    }
    if (!listening) return;
    if (loadedStart !== state.start) return tune(state);
    if (retryTimer) return;
    correct(state);
    if (state.end-now() < 35000) prepareNext(state.next[0]);
  }

  id('listen').onclick = () => listening ? pause() : tune(live());
  audio.onloadedmetadata = () => correct(live());
  audio.onplaying = () => {
    if (!listening) return audio.pause();
    const state = live();
    if (loadedStart !== state.start) return update();
    correct(state);
    setStatus('',true);
    if (session?.setPositionState) {
      try {session.setPositionState({duration:Infinity,position:0,playbackRate:1});} catch {}
    }
  };
  audio.onwaiting = () => { if (listening && !retryTimer) setStatus('Sintonizando…'); };
  audio.onseeked = () => {
    if (seekStarted) {
      seekCost = Math.min(.12,(performance.now()-seekStarted)/1000);
      seekStarted = 0;
      lastSeek = performance.now();
    }
    correct(live());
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
    else if (state.end - now() > 750) tune(state);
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
      cancelPreload();
      preload = {start:state.start,blob,controller:job};
      tune(live());
    } catch { if (request === version) retry(); }
  };
  audio.ontimeupdate = () => {if (listening) update();};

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
    const title = level === 0 ? 'Activar sonido' : 'Silenciar';
    id('mute').title = title;
    id('mute').setAttribute('aria-label',title);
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
    syncClock();
    update();
    if (listening && audio.paused && !retryTimer) tune(live());
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',resume);
  window.addEventListener('online',() => {
    syncClock(true);
    if (listening && (audio.error || retryTimer || audio.readyState < 3)) tune(live());
    update();
  });
  update();
  syncClock();
  setInterval(update,1000);
  setInterval(() => syncClock(), 600000);
})();
