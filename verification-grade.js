/* WRLDLINE NEWS — the ONE verification grade for every surface.
 *
 * Card, article header, verification box, reliability meter, Shorts,
 * war room, country/for-you/map lists and the trust panel must all call
 * grade() here instead of interpreting the raw columns themselves.
 * That is what stops one story reading «غير مؤكد» at the top,
 * «مؤكد» in the box and «غير مؤكد» again in the meter.
 *
 * Grades (same name, same colour everywhere):
 *   confirmed   مؤكد            editorial_trust_status="confirmed", no pending
 *                               re-review, or a documented official statement
 *                               (verification="official_confirmed")
 *   multi       مصادر متعددة    two or more crossed DOCUMENTED sources
 *                               (verification="multi" written by the desk only
 *                               when >=2 source URLs are recorded) — neither
 *                               confirmed nor unconfirmed; its own grade.
 *                               An explicit lower grade (single/preliminary/
 *                               unconfirmed) is never overridden by a stale
 *                               source count left from an earlier claim.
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
      // Two tones per grade, one meaning. --vg keeps the border and the 12% tint
      // that identify the grade at a glance. The label uses --vg-ink on light
      // pages and --vg-ink-dark in dark theme: the same hue, pushed far enough
      // from the tint behind it that the 11px bold text clears 4.5:1 both ways.
      // Nothing about which colour means which grade changed.
      style.textContent =
        ".verification-grade{--vg:#8a94a6;--vg-ink:#4c5666;--vg-ink-dark:#c5cfdb;display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border:1px solid var(--vg);border-radius:999px;background:color-mix(in srgb,var(--vg) 12%,transparent);color:var(--vg-ink,var(--vg));font-size:11px;font-weight:700;line-height:1.7;white-space:nowrap}" +
        ".verification-grade--confirmed{--vg:#2e7d4f;--vg-ink:#23603a;--vg-ink-dark:#96dcb2}" +
        ".verification-grade--multi{--vg:#2563eb;--vg-ink:#1c4fc0;--vg-ink-dark:#a9c6ff}" +
        ".verification-grade--preliminary{--vg:#7c6aae;--vg-ink:#5f4d8f;--vg-ink-dark:#cfc3fa}" +
        ".verification-grade--single{--vg:#64748b;--vg-ink:#46536a;--vg-ink-dark:#c3cfdd}" +
        ".verification-grade--unconfirmed{--vg:#b8860b;--vg-ink:#6d4f0c;--vg-ink-dark:#f0cd7a}" +
        ".verification-grade--disputed{--vg:#b03a3a;--vg-ink:#942a2a;--vg-ink-dark:#f7b3b3}" +
        ".verification-grade--corrected{--vg:#b8860b;--vg-ink:#6d4f0c;--vg-ink-dark:#f0cd7a}" +
        ".verification-grade--retracted{--vg:#b03a3a;--vg-ink:#942a2a;--vg-ink-dark:#f7b3b3}" +
        "html[data-theme=\"dark\"] .verification-grade{color:var(--vg-ink-dark,var(--vg-ink))}";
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
    // Documented sources are the only proof of «مصادر متعددة»: distinct
    // domains among recorded source/evidence URLs. A stored count or a
    // bare verification="multi" with empty documented lists must not
    // resurrect the badge (Perplexity audit, 2026-12-18).
    var documentedDomains = {};
    function noteUrl(u) {
      try { var h = new URL(String(u || "")).hostname.replace(/^www\./, ""); if (h) documentedDomains[h] = 1; } catch (e) {}
    }
    [a.sources, raw.sources].forEach(function (rows) {
      if (Array.isArray(rows)) rows.forEach(function (r) { noteUrl(Array.isArray(r) ? r[1] : r && (r.url || r.source_url || r.href || r.link)); });
    });
    if (Array.isArray(a.evidence)) a.evidence.forEach(function (e) { if (e) noteUrl(e.evidence_url || e.url); });
    var documentedCount = Object.keys(documentedDomains).length;
    var hasDocumentedList = Array.isArray(a.sources) || Array.isArray(raw.sources) || Array.isArray(a.evidence);
    if (documentedCount) sourceCount = documentedCount;

    var state;
    if (trust === "retracted" || verification === "retracted") state = "retracted";
    else if (trust === "corrected" || verification === "corrected") state = "corrected";
    else if (trust === "disputed" || verification === "disputed") state = "disputed";
    else if (trust === "confirmed" && !needsReview) state = "confirmed";
    // A documented official statement is confirmed in its own right.
    else if (verification === "official_confirmed") state = "confirmed";
    // Explicit lower grades are authoritative: a stale source_count from
    // an earlier inflated claim must not resurrect «مصادر متعددة» after
    // the desk downgraded the story (2026-12-17).
    else if (verification === "preliminary") state = "preliminary";
    else if (verification === "single") state = "single";
    // "unconfirmed" is also the normalize/default value, so recorded
    // independent sources may still speak over it below; single and
    // preliminary are deliberate desk grades and always win.
    // Two crossed documented sources are their own grade: «مصادر متعددة»,
    // never upgraded to مؤكد and never dropped to غير مؤكد. The count
    // alone only speaks when no explicit grade was recorded.
    else if (documentedCount >= 2) state = "multi";
    else if (!hasDocumentedList && (verification === "multi" || verification === "confirmed" ||
             verification === "field_confirmed" || sourceCount >= 2)) state = "multi";
    else if (documentedCount === 1 || sourceCount === 1 || (hasDocumentedList && verification === "multi")) state = "single";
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
