/* WRLDLINE NEWS — the ONE verification grade for every surface.
 *
 * Card, article header, verification box, reliability meter, Shorts,
 * war room, country/for-you/map lists and the trust panel must all call
 * grade() here instead of interpreting the raw columns themselves.
 * That is what stops one story reading «غير مؤكد» at the top,
 * «مؤكد» in the box and «غير مؤكد» again in the meter.
 *
 * Grades (same name, same colour everywhere):
 *   confirmed   مؤكد            editorial_trust_status="confirmed", no pending re-review
 *   multi       مصادر متعددة    two or more crossed sources (verification="multi"
 *                               or >=2 recorded sources) — neither confirmed
 *                               nor unconfirmed; it is its own grade
 *   preliminary أولي
 *   single      مصدر واحد
 *   unconfirmed غير مؤكد
 *   disputed    متنازع عليه
 *   corrected   مصحّح
 *   retracted   مسحوب
 */
(function (scope, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (scope) {
    scope.WRLDLINE_VERIFICATION = api;
    // One colour per grade, injected once so every surface that renders
    // class="verification-grade verification-grade--<state>" matches.
    if (scope.document && !scope.document.getElementById("verification-grade-css")) {
      var style = scope.document.createElement("style");
      style.id = "verification-grade-css";
      style.textContent =
        ".verification-grade{--vg:#8a94a6;color:var(--vg);border-color:var(--vg)}" +
        ".verification-grade--confirmed{--vg:#2e7d4f}" +
        ".verification-grade--multi{--vg:#2563eb}" +
        ".verification-grade--preliminary{--vg:#7c6aae}" +
        ".verification-grade--single{--vg:#64748b}" +
        ".verification-grade--unconfirmed{--vg:#b8860b}" +
        ".verification-grade--disputed{--vg:#b03a3a}" +
        ".verification-grade--corrected{--vg:#b8860b}" +
        ".verification-grade--retracted{--vg:#b03a3a}";
      (scope.document.head || scope.document.documentElement).appendChild(style);
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var GRADES = {
    confirmed:   { ar: "مؤكد",         en: "Confirmed",        color: "#2e7d4f" },
    multi:       { ar: "مصادر متعددة", en: "Multiple sources", color: "#2563eb" },
    preliminary: { ar: "أولي",         en: "Preliminary",      color: "#7c6aae" },
    single:      { ar: "مصدر واحد",    en: "Single source",    color: "#64748b" },
    unconfirmed: { ar: "غير مؤكد",     en: "Unconfirmed",      color: "#b8860b" },
    disputed:    { ar: "متنازع عليه",  en: "Disputed",         color: "#b03a3a" },
    corrected:   { ar: "مصحّح",        en: "Corrected",        color: "#b8860b" },
    retracted:   { ar: "مسحوب",        en: "Retracted",        color: "#b03a3a" }
  };

  function clean(value) { return String(value == null ? "" : value).trim().toLowerCase(); }
  function countOf(value) {
    var n = Math.floor(Number(value));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /* grade(article, lang) -> { state, label, color, className, sourceCount }
   * Accepts a raw DB row, a normalizeArticle() object (fields + .raw),
   * a war-room/shorts feed item, or a trust-panel record. */
  function grade(article, lang) {
    var a = article || {};
    var raw = a.raw && typeof a.raw === "object" ? a.raw : {};
    var trust = clean(raw.editorial_trust_status) || clean(a.editorial_trust_status);
    var verification = clean(raw.verification) || clean(a.verification);
    var needsReview = a.trust_needs_review === true || raw.trust_needs_review === true;

    var sourceCount = Math.max(
      countOf(a.verification_independent_count), countOf(raw.verification_independent_count),
      countOf(a.verification_source_count), countOf(raw.verification_source_count),
      countOf(a.source_count), countOf(raw.source_count)
    );
    // Trust-panel records may carry evidence instead of counts.
    if (!sourceCount && Array.isArray(a.evidence)) {
      sourceCount = a.evidence.filter(function (e) { return e && e.independence_recorded; }).length;
    }

    var state;
    if (trust === "retracted" || verification === "retracted") state = "retracted";
    else if (trust === "corrected" || verification === "corrected") state = "corrected";
    else if (trust === "disputed" || verification === "disputed") state = "disputed";
    else if (trust === "confirmed" && !needsReview) state = "confirmed";
    // Two crossed sources are their own grade: «مصادر متعددة»,
    // never upgraded to مؤكد and never dropped to غير مؤكد.
    else if (verification === "multi" || verification === "confirmed" ||
             verification === "official_confirmed" || verification === "field_confirmed" ||
             sourceCount >= 2) state = "multi";
    else if (verification === "preliminary") state = "preliminary";
    else if (verification === "single" || sourceCount === 1) state = "single";
    else state = "unconfirmed";

    var g = GRADES[state];
    return {
      state: state,
      label: lang === "en" ? g.en : g.ar,
      color: g.color,
      className: "verification-grade verification-grade--" + state,
      sourceCount: sourceCount
    };
  }

  return { grade: grade, GRADES: GRADES };
});
