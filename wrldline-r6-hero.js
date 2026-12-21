/* WRLDLINE — r6 stage 3b: open the interface with the rights lead that concerns Arabs.
 *
 * Badr's rule (messages 200933358 and 200990285): the hero is pinned to
 * الحقوق والحريات, and specifically to a story that concerns Arabs, because the
 * platform is for an Arab audience.
 *
 * How the story is chosen:
 *   1. If the feed's own lead is a rights story about an Arab country, it stays
 *      the hero - it already satisfies both conditions and it is the top story.
 *   2. Otherwise the first card under الحقوق والحريات whose country tag is Arab
 *      is swapped into the hero slot.
 *   3. Otherwise the first card under that heading.
 *   4. Otherwise the feed's lead, so the page never opens with a hole.
 * Whichever card is displaced takes the chosen card's place, so no story is
 * lost and none is duplicated.
 *
 * Country comes from the card's own .story-country chip, the same tag the card
 * renders. Pure reordering of existing nodes: no data, no content, no routes.
 * Reversible by removing the script tag.
 */
(function () {
  var RIGHTS = "الحقوق والحريات";
  var ARAB = [
    "السعودية", "المملكة العربية", "الإمارات", "الامارات", "قطر", "الكويت",
    "البحرين", "عمان", "عُمان", "اليمن", "العراق", "سوريا", "لبنان", "الأردن",
    "الاردن", "فلسطين", "مصر", "ليبيا", "تونس", "الجزائر", "المغرب", "موريتانيا",
    "السودان", "الصومال", "جيبوتي", "جزر القمر", "العرب", "الخليج", "الشرق الأوسط"
  ];
  var tries = 0;

  function label(card, sel) {
    var el = card.querySelector(sel);
    return el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "";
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
    while (n && !(n.classList && n.classList.contains("wl-front-group-heading"))) {
      if (n.classList && n.classList.contains("news-card")) out.push(n);
      n = n.nextElementSibling;
    }
    return out;
  }

  function build() {
    var grid = document.getElementById("newsGrid");
    if (!grid) return false;
    var feedLead = grid.querySelector(".news-card");
    if (!feedLead || !feedLead.querySelector("h3")) return false;
    if (document.querySelector(".wl-r6-hero")) return true;
    var main = document.querySelector("main");
    if (!main) return false;

    var heroHead = feedLead.previousElementSibling;
    if (!heroHead || !heroHead.classList || !heroHead.classList.contains("wl-front-group-heading")) {
      heroHead = null;
    }

    var heads = [].slice.call(grid.querySelectorAll(".wl-front-group-heading"));
    var rightsHead = null;
    for (var i = 0; i < heads.length; i++) {
      if ((heads[i].textContent || "").replace(/\s+/g, " ").trim() === RIGHTS) {
        rightsHead = heads[i];
        break;
      }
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
    main.insertBefore(hero, main.firstElementChild);
    return true;
  }

  var iv = setInterval(function () {
    if (build() || ++tries > 60) clearInterval(iv);
  }, 250);
})();
