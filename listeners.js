'use strict';

// Solo observa el reproductor. Una caída del contador no debe afectar al audio.
(() => {
  const audio = document.getElementById('signal');
  const label = document.getElementById('listeners');
  const room = 'realtime:radio-fader-instrumental-v1';
  // Clave de navegador publicada en el portal de música de Luis Fader.
  const endpoint = 'wss://nvhzkbbjskibqotiwqee.supabase.co/realtime/v1/websocket?apikey=sb_publishable_kn8ScAq4TfpjyNsYh0gUdA_Wgp5LsOo&vsn=1.0.0';
  const storageKey = 'fader.instrumental.listener.v1';
  const valid = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  const sessions = new Map();
  let active = false;
  let listener;
  let total;
  let channel;
  let retry;
  let delay = 1500;
  let away = false;

  // La clave se comparte entre pestañas y se renueva tras 30 minutos de inactividad.
  // Al canal solo llega la parte aleatoria, sin datos de la canción ni del usuario.
  function browserId() {
    try {
      const [id, at] = (localStorage.getItem(storageKey) || '').split('.');
      if (valid(id) && Math.abs(Date.now() - Number(at)) < 1800000) return id;
    } catch { /* En modo restringido cada pestaña tiene su propia clave. */ }
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }
  function keepId() {
    if (!active) return;
    try { localStorage.setItem(storageKey, listener + '.' + Date.now()); } catch {}
  }

  function render() {
    const ru = document.documentElement.lang === 'ru';
    const unavailable = total === null;
    label.parentElement.toggleAttribute('data-unavailable',unavailable);
    if (total == null) {
      label.textContent = unavailable ? (ru ? 'Нет данных' : 'Sin datos') : '…';
      label.parentElement.title = ru ? 'Число слушателей' : 'Oyentes en este momento';
      return;
    }
    const last = total % 10, teens = total % 100;
    const word = ru ? (teens >= 11 && teens <= 14 ? 'слушателей' :
      last === 1 ? 'слушатель' : last >= 2 && last <= 4 ? 'слушателя' : 'слушателей')
      : total === 1 ? 'oyente' : 'oyentes';
    const count = document.createElement('b');
    count.textContent = total.toLocaleString(ru ? 'ru-RU' : 'es-AR');
    label.textContent = '';
    label.append(count, ' ' + word);
    label.parentElement.title = ru ? 'Слушают сейчас' : 'Escuchando ahora';
  }
  function show(n) {
    if (n === total) return;
    total = n;
    render();
  }

  // Supabase envía una referencia por conexión. Contamos las claves distintas
  // después de aplicar tanto las entradas como las salidas de la actualización.
  function apply(groups, add) {
    for (const group of Object.values(groups || {})) {
      if (!Array.isArray(group?.metas)) continue;
      for (const entry of group.metas) {
        if (typeof entry?.phx_ref !== 'string') continue;
        if (!add) sessions.delete(entry.phx_ref);
        else if (valid(entry.listener)) sessions.set(entry.phx_ref, entry.listener);
      }
    }
  }

  function disconnect() {
    clearTimeout(retry);
    if (channel) {
      const old = channel;
      channel = null;
      old.stop();
    }
    sessions.clear();
    show(null);
  }
  function reconnect() {
    disconnect();
    if (away || navigator.onLine === false) return;
    retry = setTimeout(connect, delay + Math.random() * 500);
    delay = Math.min(30000, delay * 2);
  }

  // Protocolo JSON v1 de Realtime Presence. Solo se envían cambios de estado.
  function connect() {
    if (channel || away) return;
    clearTimeout(retry);
    if (navigator.onLine === false || !window.WebSocket) return show(null);
    let socket;
    try { socket = new WebSocket(endpoint); } catch { return reconnect(); }
    let seq = 0, ready = false, announced = false;
    let lastPing = Date.now();
    const pending = new Map();
    function send(event, payload) {
      if (socket.readyState !== WebSocket.OPEN) return reconnect();
      const topic = event === 'heartbeat' ? 'phoenix' : room;
      const ref = String(++seq);
      pending.set(ref, Date.now());
      try {
        socket.send(JSON.stringify({topic, event, payload, ref, join_ref:topic === room ? '1' : null}));
      } catch { reconnect(); }
    }
    function announce() {
      if (!ready || announced === active) return;
      announced = active;
      send('presence', {type:'presence', event:active ? 'track' : 'untrack',
        payload:active ? {listener} : {}});
    }
    function check() {
      const t = Date.now();
      if ((!ready && t-lastPing > 12500) || [...pending.values()].some(sent => t-sent > 12000)) {
        return reconnect();
      }
      if (ready && t-lastPing >= 20000) {
        lastPing = t;
        send('heartbeat', {});
      }
    }
    channel = {announce, check, stop() {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      try { socket.close(); } catch {}
    }};
    socket.onerror = socket.onclose = reconnect;
    socket.onopen = () => send('phx_join', {config:{
      private:false, broadcast:{ack:false, self:false}, presence:{enabled:true, key:''}, postgres_changes:[]
    }});
    socket.onmessage = event => {
      let m;
      try { m = JSON.parse(event.data); } catch { return; }
      if (m?.event === 'phx_reply' && pending.delete(String(m.ref))) {
        if (m.payload?.status !== 'ok') reconnect();
        return;
      }
      if (m?.topic !== room) return;
      if (m.event === 'phx_error' || m.event === 'phx_close') return reconnect();
      if (m.event === 'presence_state') {
        sessions.clear();
        apply(m.payload, true);
        ready = true;
        delay = 1500;
        announce();
      } else if (ready && m.event === 'presence_diff') {
        apply(m.payload?.leaves, false);
        apply(m.payload?.joins, true);
      } else return;
      if (channel) show(new Set(sessions.values()).size);
    };
  }

  function setActive(value) {
    if (active === value) return;
    active = value;
    if (active) {
      listener = browserId();
      keepId();
    }
    channel?.announce();
  }
  // Esperar al avance real. Tolerar los breves silencios entre dos piezas.
  let position = audio.currentTime;
  let lastAdvance = 0;
  function observe() {
    const t = Date.now(), current = audio.currentTime;
    const silent = audio.muted || audio.volume === 0;
    if (away || silent || (audio.paused && !audio.ended && !audio.error)) {
      lastAdvance = 0;
      setActive(false);
    } else if (!audio.paused && !audio.seeking && !audio.ended && !audio.error &&
               audio.readyState >= 2 && current > position && current-position < 4) {
      lastAdvance = t;
      setActive(true);
    } else if (t-lastAdvance > 6500) setActive(false);
    position = current;
  }
  for (const event of ['timeupdate','playing','pause','volumechange','ended','error','emptied']) {
    audio.addEventListener(event, observe);
  }
  document.addEventListener('faderlanguage', render);
  window.addEventListener('pagehide', () => { away = true; observe(); disconnect(); });
  window.addEventListener('offline', disconnect);
  function resume() {
    away = false;
    observe();
    if (!channel) connect();
    else channel.check();
  }
  window.addEventListener('pageshow', resume);
  window.addEventListener('online', resume);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  setInterval(() => { observe(); channel?.check(); }, 2000);
  setInterval(keepId, 300000);
  render();
  connect();
})();
