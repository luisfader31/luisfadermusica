// «Cambiar de radio»: botón en la cabecera que abre la lista de emisoras de Radio Fader.
// Es el mismo menú que tienen las demás radios (luisfader.github.io/radiofader, player/switcher.js).
// Para sumar una emisora, agregar una línea a STATIONS.
(function () {
  const BASE = "https://luisfader.github.io/radiofader/";
  const STATIONS = [
    { href: BASE + "ru/", name: "Radio Fader", note: "по-русски" },
    { href: BASE + "es/", name: "Radio Fader", note: "en español" },
    { href: BASE + "it/", name: "Onda alla Fader", note: "in italiano" },
    { href: BASE + "onde/", name: "Волны любви", note: "музыка романа" },
    { href: BASE + "faderok/", name: "Faderok", note: "только рок" },
    { href: BASE + "tango/", name: "Radio Tango", note: "solo tango" },
    { href: "./", name: "Radio Fader", note: "instrumental", current: true },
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
.rf-switch a{display:block;white-space:nowrap;padding:9px 11px;border-radius:9px;color:#fffaf7;text-decoration:none;font-size:15px}
.rf-switch a:hover{background:#ffffff14}
.rf-switch a small{color:var(--muted,#bbb6bf);margin-left:6px}
.rf-switch a[aria-current]{color:var(--accent,#ffb18e);pointer-events:none}
.rf-short{display:none}
@media (max-width:600px){.rf-switch>button{font-size:11px;padding:0 9px}.rf-long{display:none}.rf-short{display:inline;margin-left:4px}.rf-switch ul{max-width:calc(100vw - 24px)}}`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.className = "rf-switch";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.innerHTML = '📻 <span class="rf-long">Cambiar de radio</span><span class="rf-short">Radios</span>';
  btn.setAttribute("aria-label", "Cambiar de radio");
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("aria-expanded", "false");
  const list = document.createElement("ul");
  list.hidden = true;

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
    if (current) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    list.appendChild(li);
  };
  add(BASE, "🏠 Todas las radios");
  for (const s of STATIONS) add(s.href, s.name, s.note, s.current);

  const toggle = open => { list.hidden = !open; btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", e => { e.stopPropagation(); toggle(list.hidden); });
  document.addEventListener("click", e => { if (!box.contains(e.target)) toggle(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggle(false); });
  box.append(btn, list);
  tools.insertBefore(box, tools.firstChild);
})();
