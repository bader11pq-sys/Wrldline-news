/* WRLDLINE universal home navigation.
 * Pages built on site-shell.js already show the five doors in their header;
 * every other page loads this small floating control so a reader can always
 * reach Home, go back, and open any of the five doors in one clear press.
 */
(function () {
  "use strict";
  if (window.__wlHomeNav) return;
  window.__wlHomeNav = true;

  const script = document.currentScript;
  const base = script && script.src ? new URL(".", script.src).href : new URL(".", location.href).href;
  const DOORS = [
    ["index.html", "الرئيسية", "Home"],
    ["map.html", "غرفة الحرب الحية", "Live War Room"],
    ["daily-briefing.html", "الإيجاز اليومي", "Daily Briefing"],
    ["rights.html", "الحقوق والحريات", "Rights & Freedoms"],
    ["history.html", "الموسوعة", "Encyclopedia"]
  ];

  function langOf() {
    let stored = null;
    try { stored = localStorage.getItem("wrldline:language"); } catch {}
    if (stored === "ar" || stored === "en") return stored;
    return document.documentElement.lang === "en" ? "en" : "ar";
  }

  const style = document.createElement("style");
  style.textContent = `
    .wl-home-nav{position:fixed;z-index:2147483000;inset-inline-start:12px;bottom:calc(12px + env(safe-area-inset-bottom));
      display:flex;align-items:center;gap:6px;font-family:"IBM Plex Sans Arabic",system-ui,sans-serif}
    .wl-home-nav.wl-home-nav--map{bottom:calc(88px + env(safe-area-inset-bottom))}
    .wl-home-nav a,.wl-home-nav button{appearance:none;border:1px solid rgba(201,164,92,.65);background:rgba(8,20,38,.94);
      color:#f4ead2;border-radius:999px;min-height:42px;padding:0 14px;display:inline-flex;align-items:center;gap:7px;
      font:inherit;font-size:14px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer;
      box-shadow:0 8px 24px rgba(0,0,0,.38);backdrop-filter:blur(8px)}
    .wl-home-nav a:hover,.wl-home-nav button:hover{border-color:#c9a45c;color:#fff}
    .wl-home-nav a:focus-visible,.wl-home-nav button:focus-visible{outline:2px solid #c9a45c;outline-offset:2px}
    .wl-home-nav .wl-home-main{background:#c9a45c;color:#081426;border-color:#c9a45c}
    .wl-home-nav .wl-home-main:hover{color:#081426}
    .wl-home-nav .wl-home-back{padding:0 11px}
    .wl-home-nav .wl-home-menu-btn{padding:0 11px}
    .wl-home-menu{position:absolute;inset-inline-start:0;bottom:calc(100% + 8px);min-width:220px;padding:8px;
      border:1px solid rgba(201,164,92,.55);border-radius:16px;background:rgba(8,20,38,.97);
      box-shadow:0 16px 40px rgba(0,0,0,.45);display:none;flex-direction:column;gap:4px}
    .wl-home-menu.is-open{display:flex}
    .wl-home-menu a{justify-content:flex-start;border-color:transparent;background:transparent;box-shadow:none;min-height:40px}
    .wl-home-menu a:hover{background:rgba(201,164,92,.14)}
    .wl-home-menu a[aria-current="page"]{background:rgba(201,164,92,.2);color:#fff}
    @media (max-width:480px){.wl-home-nav{inset-inline-start:10px}.wl-home-nav a,.wl-home-nav button{min-height:40px;font-size:13px;padding:0 12px}}
  `;
  document.head.appendChild(style);

  const nav = document.createElement("nav");
  nav.className = "wl-home-nav" + (document.querySelector(".wr-layout") ? " wl-home-nav--map" : "");
  document.body.appendChild(nav);

  function render() {
    const lang = langOf();
    const ar = lang === "ar";
    const current = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    nav.setAttribute("aria-label", ar ? "التنقل الرئيسي" : "Main navigation");
    nav.innerHTML = `
      <button type="button" class="wl-home-back" data-wl-back aria-label="${ar ? "رجوع" : "Back"}">${ar ? "رجوع" : "Back"}</button>
      <a class="wl-home-main" href="${base}index.html"><span aria-hidden="true">⌂</span>${ar ? "الرئيسية" : "Home"}</a>
      <button type="button" class="wl-home-menu-btn" data-wl-doors aria-expanded="false" aria-haspopup="true" aria-label="${ar ? "أبواب الموقع الخمسة" : "The five site doors"}">☰</button>
      <div class="wl-home-menu" data-wl-menu role="menu">
        ${DOORS.map(([href, arLabel, enLabel]) =>
          `<a role="menuitem" href="${base}${href}"${href === current ? ' aria-current="page"' : ""}>${ar ? arLabel : enLabel}</a>`
        ).join("")}
      </div>`;

    nav.querySelector("[data-wl-back]").addEventListener("click", () => {
      if (history.length > 1) history.back();
      else location.href = base + "index.html";
    });
    const menuBtn = nav.querySelector("[data-wl-doors]");
    const menu = nav.querySelector("[data-wl-menu]");
    menuBtn.addEventListener("click", event => {
      event.stopPropagation();
      const open = menu.classList.toggle("is-open");
      menuBtn.setAttribute("aria-expanded", String(open));
    });
    menu.addEventListener("click", event => {
      if (event.target.closest("a")) {
        menu.classList.remove("is-open");
        menuBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  document.addEventListener("click", event => {
    if (!nav.contains(event.target)) {
      nav.querySelector("[data-wl-menu]")?.classList.remove("is-open");
      nav.querySelector("[data-wl-doors]")?.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      nav.querySelector("[data-wl-menu]")?.classList.remove("is-open");
      nav.querySelector("[data-wl-doors]")?.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("wrldline:language", render);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  render();
})();
