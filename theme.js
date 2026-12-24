/* WRLDLINE reading theme.
   One saved choice for the whole site: the same key the home page writes, so a
   reader who picks dark on an article keeps dark on the front page and back.
   Loaded synchronously in <head> on Worker-served pages so the saved theme is
   applied before first paint instead of flashing the default. */
(function () {
  var KEY = "wrldline:theme";
  var root = document.documentElement;
  function saved() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch (error) {
      return null;
    }
  }
  var stored = saved();
  if (stored) root.setAttribute("data-theme", stored);
  var MOON = '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>';
  var SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>';
  function paint(button) {
    var dark = root.getAttribute("data-theme") === "dark";
    var svg = button.querySelector("svg");
    if (svg) svg.innerHTML = dark ? SUN : MOON;
    var label = dark ? button.getAttribute("data-label-light") : button.getAttribute("data-label-dark");
    if (label) button.setAttribute("aria-label", label);
  }
  var TOGGLE_CSS = ".wl-theme-toggle{appearance:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;margin-inline-start:6px;padding:0;border:1px solid rgba(201,164,92,.55);border-radius:999px;background:transparent;color:inherit;cursor:pointer;vertical-align:middle}" +
    ".wl-theme-toggle:hover{border-color:#c9a45c;color:#c9a45c}" +
    ".wl-theme-toggle:focus-visible{outline:2px solid #c9a45c;outline-offset:2px}" +
    ".wl-theme-toggle svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}";
  /* Pages without the shell still need the switch: put one in their own header. */
  function ensureButton() {
    var button = document.getElementById("themeButton");
    if (button) return button;
    var host = document.querySelector(".ask-nav") || document.querySelector(".policy-nav") || document.querySelector(".ed-header nav");
    if (!host) return null;
    if (!document.getElementById("wl-theme-toggle-css")) {
      var style = document.createElement("style");
      style.id = "wl-theme-toggle-css";
      style.textContent = TOGGLE_CSS;
      (document.head || root).appendChild(style);
    }
    button = document.createElement("button");
    button.id = "themeButton";
    button.type = "button";
    button.className = "wl-theme-toggle";
    var en = /^en/i.test(root.lang || "");
    button.setAttribute("aria-label", en ? "Toggle theme" : "تغيير المظهر");
    button.setAttribute("data-label-dark", en ? "Switch to dark theme" : "التبديل إلى المظهر الداكن");
    button.setAttribute("data-label-light", en ? "Switch to light theme" : "التبديل إلى المظهر الفاتح");
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + MOON + "</svg>";
    host.appendChild(button);
    return button;
  }
  function wire() {
    var button = ensureButton();
    if (!button) return;
    paint(button);
    button.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem(KEY, next); } catch (error) {}
      paint(button);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
