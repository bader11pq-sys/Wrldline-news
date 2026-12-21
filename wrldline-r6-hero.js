/* WRLDLINE — r6 stage 3b: open the interface with the الحقوق والحريات lead.
 *
 * Badr's rule (message 200933358): the hero is pinned to the الحقوق والحريات
 * section lead, permanently - even when the feed promotes a story from another
 * section to the top.
 *
 * How: the rights section's first card takes the hero slot; the feed's old lead
 * takes that card's place in the rights section, so no story is lost and no card
 * is duplicated. Pure reordering of existing nodes: no data, no content, no
 * routes. Reversible by removing the script tag.
 */
(function () {
  var RIGHTS = "الحقوق والحريات";
  var tries = 0;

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
      if (rights.length && rights[0] !== feedLead) {
        var rightsLead = rights[0];
        rightsLead.parentNode.insertBefore(feedLead, rightsLead);
        if (rightsLead.classList.contains("wl-lead-card") === false) {
          rightsLead.classList.add("wl-lead-card");
        }
        feedLead.classList.remove("wl-lead-card");
        heroCard = rightsLead;
      }
    }

    var hero = document.createElement("div");
    hero.className = "wl-container wl-r6-hero";
    hero.setAttribute("data-hero-source", "rights");
    if (heroHead) hero.appendChild(heroHead);
    hero.appendChild(heroCard);
    main.insertBefore(hero, main.firstElementChild);
    return true;
  }

  var iv = setInterval(function () {
    if (build() || ++tries > 60) clearInterval(iv);
  }, 250);
})();
