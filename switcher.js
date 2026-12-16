// «Cambiar de radio»: botón en la cabecera que abre la lista de emisoras de Radio Fader.
// Es el mismo menú que tienen las demás radios (luisfader.github.io/radiofader, player/switcher.js).
// Para sumar una emisora, agregar una línea a STATIONS.
(function () {
  const BASE = "https://luisfader.github.io/radiofader/";
  const STATIONS = [
    { href: BASE + "ru/", name: "Radio Fader", es: "en ruso", ru: "на русском" },
    { href: BASE + "es/", name: "Radio Fader", es: "en español", ru: "на испанском" },
    { href: BASE + "it/", name: "Onda alla Fader", es: "en italiano", ru: "на итальянском" },
    { href: BASE + "onde/", name: "Волны любви", es: "música de la novela", ru: "музыка романа" },
    { href: BASE + "faderok/", name: "Faderok", es: "solo rock", ru: "только рок" },
    { href: BASE + "tango/", name: "Radio Tango", es: "solo tango", ru: "только танго" },
    { href: "./", name: "Radio Fader", es: "instrumental", ru: "инструментальная музыка", current: true },
    { href: "https://luisfader31.github.io/romantika/", name: "Luz Romántica", es: "romántica, 24 h", ru: "романтика, 24 ч" },
  ];
  const tools = document.querySelector("header .tools");
  if (!tools) return;

  const css = document.createElement("style");
  css.textContent = `
.rf-switch{position:relative}
.rf-switch>button{font-size:12px;font-weight:700;letter-spacing:.04em;line-height:1;height:34px;padding:0 13px;border:1px solid #ffffff2e;background:#ffffff0d;white-space:nowrap}
.rf-switch>button:hover,.rf-switch>button[aria-expanded=true]{background:#ffffff1f}
.rf-switch ul{position:absolute;z-index:50;top:calc(100% + 8px);right:0;min-width:230px;margin:0;padding:6px;list-style:none;background:#1b1820;border:1px solid #ffffff26;border-radius:14px;box-shadow:0 12px 32px #0000008c}
.rf-switch ul[hidden]{display:none}
.rf-switch li{display:block}
.rf-switch li+li:before{display:none}
.rf-switch>button svg{width:18px;height:18px;margin-right:6px}
.rf-switch ul{max-height:calc(100vh - 100px);overflow-y:auto;overscroll-behavior:contain}
.rf-switch a[aria-current]{cursor:default}
.rf-switch a{display:block;white-space:nowrap;padding:9px 11px;border-radius:9px;color:#fffaf7;text-decoration:none;font-size:15px}
.rf-switch a:hover{background:#ffffff14}
.rf-switch a small{color:var(--muted,#bbb6bf);margin-left:6px}
.rf-switch a[aria-current]{color:var(--accent,#ffb18e);pointer-events:none}
.rf-short{display:none}
@media (max-width:930px){.rf-switch>button{font-size:11px;padding:0 9px}.rf-long{display:none}.rf-short{display:inline;margin-left:4px}.rf-switch ul{max-width:calc(100vw - 24px)}}
@media(max-width:740px){.rf-switch ul{right:-150px}}
@media(max-width:600px){.rf-switch .rf-short{display:none}.rf-switch>button{width:40px;height:40px;border-radius:50%}.rf-switch>button svg{margin:0}.rf-switch ul{position:fixed;top:76px;right:5.5%;width:89%}.rf-switch a{white-space:normal}}
@media(max-height:480px){.rf-switch ul{position:fixed;top:60px;right:4%;width:min(360px,92vw);max-height:calc(100vh - 72px)}}`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.className = "rf-switch";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9 20 3M5 9h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2v-8q0-2 2-2Z"/><circle cx="9" cy="15" r="3"/><path d="M15 13.5h3M15 16.5h2"/></svg><span class="rf-long"></span><span class="rf-short"></span>';
  btn.setAttribute("aria-controls", "stations");

  btn.setAttribute("aria-expanded", "false");
  const list = document.createElement("ul");
  list.hidden = true;
  list.id = "stations";

  const add = (href, text, note, current) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    if (note) {
      const small = document.createElement("small");
      small.textContent = note;
      a.appendChild(small);
    }
    if (current) { a.setAttribute("aria-current", "page"); a.removeAttribute("href"); }
    li.appendChild(a);
    list.appendChild(li);
  };
  function translate() {
    const ru = document.documentElement.lang === "ru";
    const title = ru ? "Выбрать станцию" : "Cambiar de radio";
    btn.setAttribute("aria-label", title);
    btn.title = title;
    btn.querySelector(".rf-long").textContent = title;
    btn.querySelector(".rf-short").textContent = ru ? "Радио" : "Radios";
    list.textContent = "";
    add(BASE, ru ? "Все радиостанции" : "Todas las radios");
    for (const s of STATIONS) add(s.href, s.name, ru ? s.ru : s.es, s.current);
  }
  translate();
  document.addEventListener("faderlanguage", translate);
  const toggle = open => { list.hidden = !open; btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", e => { e.stopPropagation(); toggle(list.hidden); });
  document.addEventListener("click", e => { if (!box.contains(e.target)) toggle(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggle(false); });
  box.append(btn, list);
  tools.insertBefore(box, tools.firstChild);
})();
