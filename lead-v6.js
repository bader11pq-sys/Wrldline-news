/* WRLDLINE lead story v6 — decorates the live lead card with the design
   Badr approved 2026-12-23. Data stays the feed's own; nothing is fetched.
   The live badge and breaking ticker appear only when the existing
   breaking strip already shows a published breaking item. */
(function () {
  "use strict";
  // The label follows the interface language, not the language of the article
  // painted inside the card, so a card can never show an English label on an
  // Arabic page or the other way round.
  function lang() {
    var ui = window.wrldlineLang;
    if (ui === "en" || ui === "ar") return ui;
    return document.documentElement.lang === "en" ? "en" : "ar";
  }
  // A group heading above the card already names it ("الخبر الرئيسي" /
  // "Top story"). Painting a second copy inside the card bar read as a
  // duplicate, so the in-card word only appears when nothing above names it.
  function namedAbove(card) {
    var heads = document.querySelectorAll(".wl-front-group-heading");
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) return true;
    }
    return false;
  }
  function t(ar, en) { return lang() === "en" ? en : ar; }
  function breakingText() {
    var strip = document.getElementById("breakingStrip");
    if (!strip || strip.hidden) return "";
    var marquee = strip.querySelector(".breaking-marquee");
    return marquee ? marquee.textContent.trim() : "";
  }
  function tickClock(card) {
    var el = card.querySelector(".lead-v6-clock");
    if (!el) return;
    var place = "";
    try { place = Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop().replace(/_/g, " "); } catch (e) {}
    var time = new Date().toLocaleTimeString(lang() === "en" ? "en" : "ar", { hour: "2-digit", minute: "2-digit" });
    el.textContent = (place ? place + " " : "") + time;
  }
  function syncBreaking(card) {
    var text = breakingText();
    var live = card.querySelector(".lead-v6-live");
    var ticker = card.querySelector(".lead-v6-breaking");
    if (!text) {
      if (live) live.remove();
      if (ticker) ticker.remove();
      return;
    }
    var top = card.querySelector(".lead-v6-top");
    if (top && !live) {
      live = document.createElement("span");
      live.className = "lead-v6-live";
      live.textContent = t("مباشر", "Live");
      top.insertBefore(live, top.firstChild);
    }
    if (!ticker) {
      ticker = document.createElement("div");
      ticker.className = "lead-v6-breaking";
      var label = document.createElement("div");
      label.className = "lead-v6-blabel";
      label.textContent = t("عاجل", "Breaking");
      var track = document.createElement("div");
      track.className = "lead-v6-ticker";
      track.appendChild(document.createElement("span"));
      ticker.appendChild(label);
      ticker.appendChild(track);
      card.appendChild(ticker);
    }
    var span = ticker.querySelector(".lead-v6-ticker span");
    if (span && span.textContent !== text) span.textContent = text;
  }
  function decorate(card) {
    if (!card || card.dataset.leadV6) { if (card) syncBreaking(card); return; }
    card.dataset.leadV6 = "1";
    card.classList.add("lead-v6");
    var top = document.createElement("div");
    top.className = "lead-v6-top";
    var word = document.createElement("span");
    word.className = "lead-v6-word";
    word.textContent = t("الخبر الرئيسي", "Top story");
    var named = namedAbove(card);
    var clock = document.createElement("span");
    clock.className = "lead-v6-clock";
    clock.textContent = "--:--";
    if (!named) top.appendChild(word);
    top.appendChild(clock);
    card.insertBefore(top, card.firstChild);
    var media = card.querySelector(":scope > img, :scope > video, :scope > .image-placeholder");
    if (media) {
      var figure = document.createElement("figure");
      figure.className = "lead-v6-photo";
      media.parentNode.insertBefore(figure, media);
      figure.appendChild(media);
      var credit = card.readerArticle && card.readerArticle.imageCredit;
      if (credit) {
        var caption = document.createElement("figcaption");
        caption.className = "lead-v6-credit";
        caption.textContent = t("الصورة: ", "Image: ") + credit;
        figure.appendChild(caption);
      }
    }
    var content = card.querySelector(".card-content");
    var titleButton = card.querySelector(".reader-story-link");
    if (content && titleButton) {
      var read = document.createElement("button");
      read.type = "button";
      read.className = "lead-v6-read";
      read.textContent = t("اقرأ الخبر كاملًا ←", "Read the full story →");
      read.addEventListener("click", function () { titleButton.click(); });
      content.appendChild(read);
    }
    var progress = document.createElement("div");
    progress.className = "lead-v6-progress";
    progress.setAttribute("aria-hidden", "true");
    progress.appendChild(document.createElement("i"));
    card.appendChild(progress);
    tickClock(card);
    syncBreaking(card);
  }
  function pass() {
    var card = document.querySelector(".wl-r6-hero .wl-lead-card") || document.querySelector(".wl-lead-card");
    if (card) decorate(card);
  }
  pass();
  setInterval(function () {
    pass();
    var card = document.querySelector(".wl-lead-card.lead-v6");
    if (card) tickClock(card);
  }, 30000);
  if (window.MutationObserver) {
    var observer = new MutationObserver(function () { pass(); });
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
