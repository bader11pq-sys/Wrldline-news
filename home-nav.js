/* WRLDLINE universal home navigation.
 * Pages built on site-shell.js already show the five doors in their header;
 * every other page loads this small floating control so a reader can always
 * reach Home, go back, and open the sections panel in one clear press.
 * The panel itself is NOT defined here: it is the one wl-modern.js sheet
 * (platform features, then news desks) that the homepage tab-bar centre
 * button opens, loaded on demand in sheet-only mode so every page shows
 * exactly the same menu from a single source.
 */
(function () {
  "use strict";
  if (window.__wlHomeNav) return;
  window.__wlHomeNav = true;

  const script = document.currentScript;
  const base = script && script.src ? new URL(".", script.src).href : new URL(".", location.href).href;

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
    @media (max-width:900px){body.wlm-has-tabbar .wl-home-nav{display:none!important}}
    @media (max-width:480px){.wl-home-nav{inset-inline-start:10px}.wl-home-nav a,.wl-home-nav button{min-height:40px;font-size:13px;padding:0 12px}}
  `;
  document.head.appendChild(style);

  const nav = document.createElement("nav");
  nav.className = "wl-home-nav" + (document.querySelector(".wr-layout") ? " wl-home-nav--map" : "");
  document.body.appendChild(nav);

  let sheetLoading = null;
  function openSections(trigger) {
    if (window.WLModern) { window.WLModern.openSections(trigger); return; }
    if (!sheetLoading) {
      const pending = document.querySelector('script[src*="wl-modern.js"]');
      if (pending) {
        sheetLoading = new Promise((resolve, reject) => {
          pending.addEventListener("load", () => window.WLModern ? resolve() : reject(new Error("sheet missing")), { once: true });
          pending.addEventListener("error", reject, { once: true });
        });
      } else sheetLoading = new Promise((resolve, reject) => {
        if (!document.querySelector('link[href*="wl-modern.css"]')) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = base + "wl-modern.css?v=20261218-tabbar-consent";
          document.head.appendChild(link);
        }
        window.__wlModernSheetOnly = true;
        const script = document.createElement("script");
        script.src = base + "wl-modern.js?v=20261218-tabbar-consent";
        script.onload = () => window.WLModern ? resolve() : reject(new Error("sheet missing"));
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }
    sheetLoading.then(
      () => window.WLModern.openSections(trigger),
      () => { location.href = base + "sections.html"; }
    );
  }

  function render() {
    const lang = langOf();
    const ar = lang === "ar";
    nav.setAttribute("aria-label", ar ? "التنقل الرئيسي" : "Main navigation");
    nav.innerHTML = `
      <button type="button" class="wl-home-back" data-wl-back aria-label="${ar ? "رجوع" : "Back"}">${ar ? "رجوع" : "Back"}</button>
      <a class="wl-home-main" href="${base}index.html"><span aria-hidden="true">⌂</span>${ar ? "الرئيسية" : "Home"}</a>
      <button type="button" class="wl-home-menu-btn" data-wl-sections aria-expanded="false" aria-haspopup="dialog" aria-controls="wlmSectionsSheet" aria-label="${ar ? "فتح الأقسام وميزات المنصة" : "Open sections and platform features"}">☰ ${ar ? "الأقسام" : "Sections"}</button>`;

    nav.querySelector("[data-wl-back]").addEventListener("click", () => {
      if (history.length > 1) history.back();
      else location.href = base + "index.html";
    });
    const sectionsBtn = nav.querySelector("[data-wl-sections]");
    sectionsBtn.addEventListener("click", () => openSections(sectionsBtn));
  }

  document.addEventListener("wrldline:language", render);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  render();
})();
