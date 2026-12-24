/* WRLDLINE dossier soundtrack.
 * One score, off until the reader asks for it: nothing is requested and nothing
 * plays on load, the choice is not remembered between pages, and there is a
 * single track (assets/shorts-news-dossier-memorial.mp3, rendered by
 * scripts/compose-shorts-music.py). The button lives in the file's meta line so
 * it wraps with the rest of the page furniture at narrow widths.
 */
(function () {
  "use strict";
  if (window.__wlDossierMusic) return;
  window.__wlDossierMusic = true;

  const script = document.currentScript;
  const base = script && script.src ? script.src : location.href;
  const asset = new URL("../assets/shorts-news-dossier-memorial.mp3?v=20261224-1", base).href;

  const LABEL = {
    off: "موسيقى الملف",
    loading: "جارٍ التشغيل…",
    on: "إيقاف الموسيقى",
    error: "الموسيقى غير متاحة",
  };
  const ARIA = {
    off: "تشغيل موسيقى الملف",
    loading: "جارٍ تشغيل موسيقى الملف",
    on: "إيقاف موسيقى الملف",
    error: "موسيقى الملف غير متاحة الآن",
  };

  const style = document.createElement("style");
  style.textContent = `
    .dm-toggle{appearance:none;display:inline-flex;align-items:center;gap:8px;margin-inline-start:auto;
      font-family:var(--kufi,'Noto Kufi Arabic','Noto Sans Arabic',sans-serif);font-size:11.5px;line-height:1.5;
      letter-spacing:.02em;color:var(--navy-2,#1a3352);background:var(--card,#fff);
      border:1px solid var(--line,#e4e2dc);border-radius:999px;padding:4px 12px;cursor:pointer;
      transition:border-color .18s ease,background .18s ease,color .18s ease,box-shadow .18s ease}
    .dm-toggle:hover{border-color:var(--gold,#b1873c);color:var(--navy,#0e2038)}
    .dm-toggle:focus-visible{outline:2px solid var(--gold,#b1873c);outline-offset:2px}
    .dm-toggle.is-on{background:var(--navy,#0e2038);border-color:var(--navy,#0e2038);color:#fff;
      box-shadow:0 2px 10px rgba(14,32,56,.16)}
    .dm-toggle.is-error{border-color:#a5433f;color:#8d2f2f}
    .dm-note{font-size:13px;line-height:1;color:var(--gold-2,#8c6726)}
    .dm-toggle.is-on .dm-note{display:none}
    .dm-bars{display:none;align-items:flex-end;gap:2px;height:11px}
    .dm-toggle.is-on .dm-bars{display:inline-flex}
    .dm-bars i{display:block;width:2px;height:4px;border-radius:1px;background:var(--gold,#b1873c);
      animation:dm-bars 1.1s ease-in-out infinite}
    .dm-bars i:nth-child(2){animation-delay:.18s}
    .dm-bars i:nth-child(3){animation-delay:.36s}
    .dm-toggle[aria-busy="true"] .dm-bars i{animation-duration:2.4s}
    @keyframes dm-bars{0%,100%{height:4px}50%{height:11px}}
    @media (prefers-reduced-motion:reduce){.dm-bars i{animation:none;height:7px}}
    @media print{.dm-toggle{display:none!important}}
  `;
  (document.head || document.documentElement).appendChild(style);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "dm-toggle";
  button.innerHTML = '<span class="dm-note" aria-hidden="true">♪</span>'
    + '<span class="dm-bars" aria-hidden="true"><i></i><i></i><i></i></span>'
    + '<span class="dm-label"></span>';
  const labelEl = button.querySelector(".dm-label");

  let audio = null;
  let wanted = false;
  let state = "off";

  function paint(next) {
    state = next;
    button.classList.toggle("is-on", next === "on");
    button.classList.toggle("is-error", next === "error");
    button.setAttribute("aria-pressed", next === "on" ? "true" : "false");
    if (next === "loading") button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
    labelEl.textContent = LABEL[next];
    button.setAttribute("aria-label", ARIA[next]);
  }

  function element() {
    if (audio) return audio;
    audio = new Audio();
    audio.src = asset;
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0.5;
    audio.addEventListener("error", () => {
      if (wanted) fail();
    });
    return audio;
  }

  function fail() {
    wanted = false;
    if (audio) audio.pause();
    paint("error");
  }

  function start() {
    wanted = true;
    paint("loading");
    const el = element();
    let played;
    try {
      played = el.play();
    } catch (error) {
      fail();
      return;
    }
    if (played && typeof played.then === "function") {
      played.then(() => {
        if (wanted) paint("on");
      }, (error) => {
        if (error && error.name === "NotAllowedError") wanted = false;
        if (wanted || !audio) fail();
        else paint("off");
      });
    } else {
      paint("on");
    }
  }

  function stop() {
    wanted = false;
    if (audio) audio.pause();
    paint("off");
  }

  button.addEventListener("click", () => {
    if (wanted) stop();
    else start();
  });

  document.addEventListener("visibilitychange", () => {
    if (!audio || !wanted) return;
    if (document.hidden) {
      audio.pause();
    } else {
      const resumed = audio.play();
      if (resumed && typeof resumed.then === "function") resumed.catch(() => {});
    }
  });
  window.addEventListener("pagehide", () => {
    if (audio && wanted) audio.pause();
  });

  const meta = document.querySelector(".meta-line");
  if (meta) meta.appendChild(button);
  else {
    const bar = document.querySelector(".topbar-in");
    if (bar) bar.appendChild(button);
    else (document.querySelector("main") || document.body).prepend(button);
  }
  paint("off");
})();
