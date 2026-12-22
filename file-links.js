/* WRLDLINE file links.
 *
 * One place that says which article card has a full case file behind it.
 * Every entry here is a verified pair: the dossier card slug and the
 * rights-cases page that carries the full file. Nothing is guessed from a
 * title, and a slug that is not listed gets no link at all.
 *
 * Works in the browser (window.WRLDLINE_FILE_LINKS) and in Node
 * (module.exports) so tests and build scripts can check it.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WRLDLINE_FILE_LINKS = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "wrldline-file-links-1";

  /* Event-card slug -> published rights case file. Six verified pairs. */
  const CASE_FILES = {
    "egypt-press-freedom-2026-11": "/rights-cases/egypt-press-freedom-2026-11.html",
    "gaza-children-rights-2026-11": "/rights-cases/gaza-children-rights-2026-11.html",
    "sudan-civilian-drone-attacks-2026-11": "/rights-cases/sudan-civilian-drone-attacks-2026-11.html",
    "jordan-expression": "/rights-cases/jordan-expression.html",
    "qatar-wages": "/rights-cases/qatar-wages.html",
    "mena-digital-privacy": "/rights-cases/mena-digital-privacy.html"
  };

  /* Section slug -> event files that belong to that desk. Only desks where a
   * file is genuinely on topic; every href is a built dossier page. */
  const DESK_FILES = {
    economy: [
      { href: "/dossier/hormuz-closure-2026.html", ar: "هرمز: ممر مغلق", en: "Hormuz: a closed passage" },
      { href: "/dossier/opec-plus-december-2026.html", ar: "أوبك+ ديسمبر", en: "OPEC+ December" },
      { href: "/dossier/qatarenergy-lng-2026.html", ar: "قطر للطاقة", en: "QatarEnergy LNG" }
    ]
  };

  /** @param {string} slug @returns {string|null} */
  function caseFileFor(slug) {
    return Object.prototype.hasOwnProperty.call(CASE_FILES, slug) ? CASE_FILES[slug] : null;
  }

  /** @param {string} slug @returns {Array<{href:string,ar:string,en:string}>} */
  function deskFilesFor(slug) {
    return Object.prototype.hasOwnProperty.call(DESK_FILES, slug) ? DESK_FILES[slug] : [];
  }

  /** Attach one link to every card that has a verified case file.
   * @param {ParentNode} root @returns {number} links added
   */
  function applyCaseLinks(root) {
    if (!root || typeof root.querySelectorAll !== "function") return 0;
    let added = 0;
    root.querySelectorAll("[data-dossier-card]").forEach((card) => {
      const href = caseFileFor(card.dataset.dossierCard);
      if (!href || card.querySelector("[data-case-file]")) return;
      const a = card.ownerDocument.createElement("a");
      a.className = "card-case-link";
      a.dataset.caseFile = "1";
      a.href = href;
      a.textContent = "افتح ملف القضية الكامل ←";
      card.appendChild(a);
      added += 1;
    });
    return added;
  }

  return { VERSION, CASE_FILES, DESK_FILES, caseFileFor, deskFilesFor, applyCaseLinks };
});
