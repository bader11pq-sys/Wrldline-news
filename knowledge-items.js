/* Knowledge item links, pilot page only (/explainers).
 *
 * Two jobs:
 *  1. A shared link to an item lands on that item: open the closed <details>
 *     that holds it, put it clear of the sticky header, and start keyboard and
 *     screen-reader readers at the item itself.
 *  2. A reader on the page can discover and copy that link, because an id
 *     nobody can find is not a shareable link.
 *
 * Item ids are authored in the content data, so an edit or a translation change
 * cannot break a link someone already shared.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var STATUS_ID = "wk-item-status";

  function isEnglish() {
    return /^en\b/i.test(root.getAttribute("lang") || "");
  }
  function label() {
    return isEnglish() ? "Copy link to this item" : "انسخ رابط هذا البند";
  }
  function copied() {
    return isEnglish() ? "Link copied" : "تم نسخ الرابط";
  }
  function failed() {
    return isEnglish()
      ? "Copy failed. The address bar now shows this item's link."
      : "تعذّر النسخ. شريط العنوان يعرض رابط هذا البند الآن.";
  }

  /* ---- landing on an item ---------------------------------------------- */

  function target() {
    var raw = (location.hash || "").slice(1);
    if (!raw) return null;
    var id;
    try { id = decodeURIComponent(raw); } catch (e) { return null; }
    return document.getElementById(id);
  }

  function focusItem(el) {
    var focusable = el.querySelector("dt, h4, .wk-myth-m b") || el;
    if (!focusable || !focusable.focus) return;
    if (!focusable.hasAttribute("tabindex")) focusable.setAttribute("tabindex", "-1");
    focusable.focus({ preventScroll: true });
  }

  function land(el, moveFocus) {
    if (!el) return;
    var panel = el.closest ? el.closest("details") : null;
    if (panel && !panel.open) {
      panel.open = true;
      // Focusing inside a panel that has just been opened fails while the panel
      // still has no layout, which is why an FAQ item used to keep focus on body.
      void panel.offsetHeight;
    }
    el.scrollIntoView({ block: "start" });
    if (moveFocus) requestAnimationFrame(function () { focusItem(el); });
  }

  /* Only a fragment navigation moves focus. A routine page load with no hash
     leaves the reader's focus exactly where the browser put it. */
  if (location.hash) land(target(), true);
  window.addEventListener("hashchange", function () { land(target(), true); });

  /* The language pass rewrites the page after load and moves everything, which
     used to leave a link that went through the language switch above the fold.
     Tie the second landing to that pass actually finishing, not to a timer. */
  function reland() {
    var el = target();
    if (el) land(el, false);
  }
  var pending = "data-i18n-pending";
  if (root.hasAttribute(pending)) {
    var observer = new MutationObserver(function () {
      if (!root.hasAttribute(pending)) {
        observer.disconnect();
        reland();
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: [pending, "lang", "dir"] });
  }
  window.addEventListener("load", reland);
  // Belt and braces for a page whose language pass never announces itself.
  setTimeout(reland, 1200);

  /* ---- discovering and copying the link -------------------------------- */

  var ITEM = ".wk-concept[id], .wk-myth[id], .wk-qa[id]";

  function status() {
    var el = document.getElementById(STATUS_ID);
    if (!el) {
      el = document.createElement("p");
      el.id = STATUS_ID;
      el.className = "wk-item-status";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    return el;
  }

  function itemURL(id) {
    return location.origin + location.pathname + location.search + "#" + id;
  }

  function flash(button, ok) {
    var previous = button.getAttribute("aria-label");
    button.setAttribute("data-copied", ok ? "1" : "0");
    button.textContent = ok ? "✓" : "!";
    status().textContent = ok ? copied() : failed();
    setTimeout(function () {
      button.removeAttribute("data-copied");
      button.textContent = "#";
      button.setAttribute("aria-label", label());
      if (previous) button.setAttribute("title", previous);
    }, 1600);
  }

  function copy(button, id) {
    var url = itemURL(id);
    var done = function () { flash(button, true); };
    // A selection copy still works where the async clipboard is blocked, so try
    // it before giving up.
    var legacy = function () {
      try {
        var field = document.createElement("textarea");
        field.value = url;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.top = "-1000px";
        document.body.appendChild(field);
        field.select();
        var ok = document.execCommand && document.execCommand("copy");
        document.body.removeChild(field);
        if (ok) { done(); return; }
      } catch (e) {}
      // Last resort: put the link in the address bar so it can still be copied.
      try { location.hash = id; } catch (e) {}
      flash(button, false);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, legacy);
    } else {
      legacy();
    }
  }

  function decorate() {
    var items = document.querySelectorAll(ITEM);
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el.querySelector(".wk-item-link")) continue;
      var host = el.querySelector("dt, h4, .wk-myth-m") || el;
      var button = document.createElement("button");
      button.type = "button";
      button.className = "wk-item-link";
      button.textContent = "#";
      button.setAttribute("aria-label", label());
      button.setAttribute("title", label());
      button.addEventListener("click", function (event) {
        var id = event.currentTarget.closest(ITEM).id;
        copy(event.currentTarget, id);
      });
      host.appendChild(button);
    }
  }

  function relabel() {
    var buttons = document.querySelectorAll(".wk-item-link");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-label", label());
      buttons[i].setAttribute("title", label());
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", decorate);
  } else {
    decorate();
  }
  new MutationObserver(relabel).observe(root, { attributes: true, attributeFilter: ["lang"] });
})();
