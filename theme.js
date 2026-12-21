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
  function wire() {
    var button = document.getElementById("themeButton");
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
