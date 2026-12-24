/* WRLDLINE — r6 stage 3d: rights-and-Arab hero, plus a latest-news band that
 * survives the feed's own re-renders.
 *
 * Badr's rules:
 *   - The hero is pinned to الحقوق والحريات, specifically to a story that
 *     concerns Arabs, because the platform is for an Arab audience
 *     (messages 200933358 and 200990285).
 *   - Directly under the hero the reader gets أحدث الأخبار across every
 *     section, not the first section group (message 201102215).
 *
 * How the hero story is chosen:
 *   1. If the feed's own lead is a rights story about an Arab country, it stays
 *      the hero - it already satisfies both conditions and it is the top story.
 *   2. Otherwise the first card under الحقوق والحريات whose country tag is Arab
 *      is swapped into the hero slot.
 *   3. Otherwise the first card under that heading.
 *   4. Otherwise the feed's lead, so the page never opens with a hole.
 * Whichever card is displaced takes the chosen card's place, so no story is
 * lost and none is duplicated.
 *
 * How the latest band works: the feed head already titles the block
 * أحدث الأخبار, so no second heading is added; the newest cards (by each card's
 * own time[datetime]) are moved to the top of the grid. Cards are moved, never
 * copied, so the count never changes.
 *
 * Why the observer: script.js re-renders #newsGrid whenever the feed refreshes
 * (first paint, then again when fresh rows land, and on every filter change).
 * That render rebuilds the grid from its own data, so it puts the hero story
 * back as a card and restores feed order. This script therefore re-applies its
 * two rules after every render instead of only once. Country comes from the
 * card's own .story-country chip, the same tag the card renders. Pure
 * reordering of existing nodes: no data, no content, no routes. Reversible by
 * removing the script tag.
 */
(function () {
  var RIGHTS = "الحقوق والحريات";
  var ARAB = [
    "السعودية", "المملكة العربية", "الإمارات", "الامارات", "قطر", "الكويت",
    "البحرين", "عمان", "عُمان", "اليمن", "العراق", "سوريا", "لبنان", "الأردن",
    "الاردن", "فلسطين", "مصر", "ليبيا", "تونس", "الجزائر", "المغرب", "موريتانيا",
    "السودان", "الصومال", "جيبوتي", "جزر القمر", "العرب", "الخليج", "الشرق الأوسط"
  ];
  var CARD = "news-card";
  var HEAD = "wl-front-group-heading";
  var BAND = "wl-r6-latest-card";
  var LATEST_COUNT = 6;
  var PASS_DELAY = 0;

  var heroEl = null;
  var heroId = "";
  var observer = null;
  var queued = false;
  var tries = 0;
  var poll = null;

  function grid() {
    return document.getElementById("newsGrid");
  }
  function clean(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }
  function label(card, sel) {
    var el = card.querySelector(sel);
    return el ? clean(el.textContent) : "";
  }
  function isCard(node) {
    return !!node && !!node.classList && node.classList.contains(CARD);
  }
  function isHead(node) {
    return !!node && !!node.classList && node.classList.contains(HEAD);
  }
  function storyId(card) {
    return card && card.dataset ? (card.dataset.storyId || "") : "";
  }
  function stampOf(card) {
    var t = card.querySelector("time[datetime]");
    var v = t ? Date.parse(t.getAttribute("datetime")) : NaN;
    return isNaN(v) ? 0 : v;
  }
  function isRights(card) {
    return label(card, ".category-label") === RIGHTS;
  }
  function isArab(card) {
    var c = label(card, ".story-country");
    if (!c) return false;
    for (var i = 0; i < ARAB.length; i++) {
      if (c.indexOf(ARAB[i]) !== -1) return true;
    }
    return false;
  }
  function cardsAfter(head) {
    var out = [];
    var n = head.nextElementSibling;
    while (n && !isHead(n)) {
      if (isCard(n)) out.push(n);
      n = n.nextElementSibling;
    }
    return out;
  }

  /* The page's own reading strip sits directly under the front door, so the
   * lead-story hero goes below it: the strip keeps its place on every visit
   * (Badr, 2026-12-23). Falls back to the element after the opening. */
  function anchorAfterOpening(host, opening) {
    var next = opening ? opening.nextElementSibling : null;
    while (next && next.classList && next.classList.contains("rf-start-row")) next = next.nextElementSibling;
    return next;
  }

  /* Build the hero once. Later renders leave it alone: the pick is pinned. */
  function buildHero() {
    if (heroEl && heroEl.isConnected) return true;
    var g = grid();
    if (!g) return false;
    var feedLead = g.querySelector("." + CARD);
    if (!feedLead || !feedLead.querySelector("h3")) return false;
    var main = document.querySelector("main");
    if (!main) return false;

    var heroHead = feedLead.previousElementSibling;
    if (!isHead(heroHead)) heroHead = null;

    var heads = [].slice.call(g.querySelectorAll("." + HEAD));
    var rightsHead = null;
    for (var i = 0; i < heads.length; i++) {
      if (clean(heads[i].textContent) === RIGHTS) { rightsHead = heads[i]; break; }
    }

    var heroCard = feedLead;
    if (rightsHead) {
      var rights = cardsAfter(rightsHead);
      var pick = null;
      if (isRights(feedLead) && isArab(feedLead)) {
        pick = null; /* the feed lead already is the story we want */
      } else {
        for (var j = 0; j < rights.length; j++) {
          if (isRights(rights[j]) && isArab(rights[j])) { pick = rights[j]; break; }
        }
        if (!pick && rights.length) pick = rights[0];
      }
      if (pick && pick !== feedLead) {
        pick.parentNode.insertBefore(feedLead, pick);
        pick.classList.add("wl-lead-card");
        feedLead.classList.remove("wl-lead-card");
        heroCard = pick;
      }
    }

    var hero = document.createElement("div");
    hero.className = "wl-container wl-r6-hero";
    hero.setAttribute("data-hero-rule", "rights-arab");
    if (heroHead) hero.appendChild(heroHead);
    hero.appendChild(heroCard);
    /* The page's own opening block keeps the front door. This lead-story hero
     * goes directly under it, never above it, so the slogan and the detainees
     * card stay at the top on a returning visit too (Badr, 2026-12-23). */
    var opening = main.querySelector(".wl-hero");
    if (opening && opening.parentNode === main) {
      main.insertBefore(hero, anchorAfterOpening(main, opening));
    } else {
      main.insertBefore(hero, main.firstElementChild);
    }
    heroEl = hero;
    heroId = storyId(heroCard);
    return true;
  }

  /* A re-render creates a fresh card for the story the hero already holds.
   * Remove that copy so the story appears exactly once on the page. */
  function dropHeroCopy(g) {
    if (!heroId) return;
    var copies = [].slice.call(g.querySelectorAll("." + CARD));
    for (var i = 0; i < copies.length; i++) {
      if (storyId(copies[i]) === heroId) copies[i].remove();
    }
  }

  /* Removing the hero's copy can leave its group heading with nothing under it.
   * A heading is empty when nothing sits between it and the next heading. */
  function pruneEmptyGroups(g) {
    var heads = [].slice.call(g.querySelectorAll("." + HEAD));
    for (var i = 0; i < heads.length; i++) {
      var next = heads[i].nextElementSibling;
      if (!next || isHead(next)) heads[i].remove();
    }
  }

  /* The feed's own click handler is bound to #newsGrid, and the hero sits outside
   * the grid, so a click on the hero card would do nothing. Mirror that handler
   * on the hero itself: the headline button opens the story, the save button
   * saves it, and a click anywhere else on the card (the image included) opens
   * it too. Links and other buttons inside the card keep their own behaviour. */
  function openStory(id) {
    if (!id) return;
    var fn = window.openArticle || (window.WRLDLINE_UI && window.WRLDLINE_UI.openArticle);
    if (typeof fn === "function") fn(id);
  }
  function onHeroClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var save = target.closest("[data-save]");
    if (save) {
      event.preventDefault();
      if (typeof window.toggleSaved === "function") window.toggleSaved(save.dataset.save);
      return;
    }
    var open = target.closest("[data-open]");
    if (open) {
      event.preventDefault();
      openStory(open.dataset.open);
      return;
    }
    if (target.closest("a,button,input,select,textarea")) return;
    var card = target.closest("." + CARD);
    if (card) openStory(storyId(card));
  }
  function bindHero() {
    if (!heroEl || heroEl.dataset.wlHeroClick) return;
    heroEl.dataset.wlHeroClick = "1";
    heroEl.addEventListener("click", onHeroClick);
  }

  /* The feed head already titles this block أحدث الأخبار, so no second heading
   * is added: the newest cards simply lead the grid, newest first. Idempotent -
   * running it again on an ordered grid moves nothing. */
  function buildLatest(g) {
    var cards = [].slice.call(g.children).filter(isCard);
    if (!cards.length) return false;
    if (!g.querySelector("." + HEAD)) return false; /* filtered view: leave the reader's order alone */
    var ranked = cards
      .map(function (c, i) { return { c: c, v: stampOf(c), i: i }; })
      .sort(function (a, b) { return b.v - a.v || a.i - b.i; });
    var n = Math.min(LATEST_COUNT, ranked.length);
    for (var k = 0; k < n; k++) {
      var want = ranked[k].c;
      if (g.children[k] !== want) g.insertBefore(want, g.children[k] || null);
      want.classList.add(BAND);
    }
    for (var j = n; j < ranked.length; j++) ranked[j].c.classList.remove(BAND);
    return true;
  }

  function pass() {
    var g = grid();
    if (!g) return false;
    if (!buildHero()) return false;
    var host = heroEl.parentNode;
    if (host && host.firstElementChild !== heroEl) {
      /* Keep the page's own opening block first; this hero sits right under it. */
      var opening = null;
      for (var k = 0; k < host.children.length; k++) {
        if (host.children[k].classList && host.children[k].classList.contains("wl-hero")) { opening = host.children[k]; break; }
      }
      if (opening && opening !== heroEl) host.insertBefore(heroEl, anchorAfterOpening(host, opening));
      else host.insertBefore(heroEl, host.firstElementChild);
    }
    if (!heroId) heroId = storyId(heroEl.querySelector("." + CARD));
    bindHero();
    dropHeroCopy(g);
    pruneEmptyGroups(g);
    buildLatest(g);
    return true;
  }

  /* Our own reordering must not wake the observer, or every pass would trigger
   * the next one. Disconnect for the pass, then watch again. */
  function apply() {
    if (observer) observer.disconnect();
    var ok = false;
    try {
      ok = pass();
    } catch (error) {
      if (window.console && console.warn) console.warn("WRLDLINE r6 hero pass skipped:", error && error.message);
    }
    if (observer) {
      var g = grid();
      if (g) observer.observe(g, { childList: true });
    }
    return ok;
  }

  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(function () {
      queued = false;
      apply();
    }, PASS_DELAY);
  }

  function watch() {
    var g = grid();
    if (!g || observer) return;
    observer = new MutationObserver(schedule);
    observer.observe(g, { childList: true });
  }

  watch();
  document.addEventListener("wrldline:news", schedule);
  window.addEventListener("pageshow", schedule);

  poll = setInterval(function () {
    var ok = apply();
    if (ok || ++tries > 60) {
      clearInterval(poll);
      poll = null;
    }
  }, 250);
})();
