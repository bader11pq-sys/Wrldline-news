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
 *   trusted_source  مؤكد من مصدر موثوق
 *                               ONE report from a top-tier independent wire
 *                               (Reuters/AP/AFP/BBC), set by the desk. It is
 *                               shown only WITH the wire named, and only when
 *                               that wire's link is recorded in the story's own
 *                               source list — otherwise the counted grades below
 *                               decide, so the badge can never claim a trusted
 *                               source it cannot name.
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
        ".verification-grade--trusted_source{--vg:#0f766e;--vg-ink:#0b5c55;--vg-ink-dark:#7fd8ce}" +
        ".verification-grade--multi{--vg:#2563eb;--vg-ink:#1c4fc0;--vg-ink-dark:#a9c6ff}" +
        ".verification-grade--preliminary{--vg:#7c6aae;--vg-ink:#5f4d8f;--vg-ink-dark:#cfc3fa}" +
        ".verification-grade--single{--vg:#64748b;--vg-ink:#46536a;--vg-ink-dark:#c3cfdd}" +
        ".verification-grade--unconfirmed{--vg:#b8860b;--vg-ink:#6d4f0c;--vg-ink-dark:#f0cd7a}" +
        ".verification-grade--disputed{--vg:#b03a3a;--vg-ink:#942a2a;--vg-ink-dark:#f7b3b3}" +
        ".verification-grade--corrected{--vg:#b8860b;--vg-ink:#6d4f0c;--vg-ink-dark:#f0cd7a}" +
        ".verification-grade--retracted{--vg:#b03a3a;--vg-ink:#942a2a;--vg-ink-dark:#f7b3b3}" +
        "html[data-theme=\"dark\"] .verification-grade{color:var(--vg-ink-dark,var(--vg-ink))}";      (scope.document.head || scope.document.documentElement).appendChild(style);
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var GRADES = {
    confirmed:   { ar: "مؤكد",         en: "Confirmed",        color: "#2e7d4f" },
    trusted_source: { ar: "مؤكد من مصدر موثوق", en: "Confirmed from a trusted source", color: "#0f766e" },
    multi:       { ar: "مصادر متعددة", en: "Multiple sources", color: "#2563eb" },
    preliminary: { ar: "أولي",         en: "Preliminary",      color: "#7c6aae" },
    single:      { ar: "مصدر واحد",    en: "Single source",    color: "#64748b" },
    unconfirmed: { ar: "غير مؤكد",     en: "Unconfirmed",      color: "#b8860b" },
    disputed:    { ar: "متنازع عليه",  en: "Disputed",         color: "#b03a3a" },
    corrected:   { ar: "مصحّح",        en: "Corrected",        color: "#b8860b" },
    retracted:   { ar: "مسحوب",        en: "Retracted",        color: "#b03a3a" }
  };

  function clean(value) { return String(value == null ? "" : value).trim().toLowerCase(); }

  /* The wires a «مؤكد من مصدر موثوق» grade may name: top-tier independent
   * agencies only. The desk can add a peer by editing this one list; nothing
   * else in the grade path needs to change. */
  var TRUSTED_WIRES = {
    "reuters.com": { ar: "رويترز",         en: "Reuters" },
    "apnews.com":  { ar: "أسوشيتد برس",    en: "Associated Press" },
    "afp.com":     { ar: "فرانس برس",      en: "AFP" },
    "bbc.com":     { ar: "بي بي سي",       en: "BBC News" },
    "bbc.co.uk":   { ar: "بي بي سي",       en: "BBC News" }
  };
  /* Rollout gate — ONE switch, read by the editor and the reader alike.
   *
   * The desk may not assign «مؤكد من مصدر موثوق» until the public Worker that
   * renders it is deployed: GitHub Pages publishes this file the moment main
   * moves, while the Worker only changes on its own approved deploy. While this
   * is false the admin ladder hides and disables the option and refuses the
   * change, so no story can be graded into a state the server would render as
   * «غير مؤكد». grade() still honours a stored value, so once the Worker is
   * live nothing has to be re-graded.
   *
   * Flip to true (and bump the ?v= cache-buster on every page that loads this
   * file) only after /__version on production reports the Worker commit that
   * carries the trusted_source rule. Flipping back is the whole rollback.
   */
  var TRUSTED_SOURCE_DEGREE_LIVE = false;
  function hostOf(u) {
    try { return new URL(String(u || "")).hostname.replace(/^www\./, "").toLowerCase(); } catch (e) { return ""; }
  }
  function wireFor(host) {
    var h = String(host || "").toLowerCase();
    if (!h) return null;
    var parts = h.split(".");
    for (var i = 0; i < parts.length - 1; i++) {
      var tail = parts.slice(i).join(".");
      if (TRUSTED_WIRES[tail]) return { domain: tail, ar: TRUSTED_WIRES[tail].ar, en: TRUSTED_WIRES[tail].en };
    }
    return null;
  }
  /* Reprints and aggregators republish another outlet's copy: a link from one
     of them is the same report, not a second independent source. Social and
     syndication feeds are never a source in their own right. */
  var REPRINT_HOSTS = [
    "msn.com", "yahoo.com", "aol.com", "flipboard.com", "apple.news", "news.google.com",
    "newsbreak.com", "smartnews.com", "feedburner.com", "feedproxy.google.com", "ground.news",
    "inkl.com", "newsnow.co.uk", "blogspot.com", "wordpress.com", "medium.com", "linkedin.com",
    "facebook.com", "x.com", "twitter.com", "t.me", "reddit.com", "threads.net", "news.yahoo.com"
  ];
  /* Registrable-domain suffixes that carry two labels (co.uk, com.au, ...). */
  var MULTI_LABEL_SUFFIXES = [
    "co.uk", "org.uk", "ac.uk", "com.au", "net.au", "co.il", "com.sa", "com.eg", "com.br",
    "co.jp", "co.in", "com.tr", "co.ke", "com.ng", "com.my", "com.sg", "com.hk", "com.tw",
    "co.kr", "com.mx", "com.ar", "com.co", "com.ua", "co.za", "com.ph", "com.vn", "co.id",
    "com.bd", "com.lb", "com.jo", "com.kw", "com.qa", "com.om", "com.bh", "co.ae", "com.pk"
  ];
  /* One publisher, one key: edition.cnn.com and cnn.com are the same newsroom,
     and a reprint host is nobody's independent confirmation ("" means: ignore). */
  function publisherKey(host) {
    var h = String(host || "").toLowerCase().replace(/\.$/, "");
    if (!h) return "";
    for (var i = 0; i < REPRINT_HOSTS.length; i++) {
      var r = REPRINT_HOSTS[i];
      if (h === r || h.slice(-(r.length + 1)) === "." + r) return "";
    }
    var parts = h.split(".");
    if (parts.length <= 2) return h;
    var tail2 = parts.slice(-2).join(".");
    if (MULTI_LABEL_SUFFIXES.indexOf(tail2) !== -1 && parts.length >= 3) return parts.slice(-3).join(".");
    return tail2;
  }
  function recordedHosts(article, raw) {
    var hosts = [];
    function add(u) { var h = hostOf(u); if (h && hosts.indexOf(h) === -1) hosts.push(h); }
    add(raw.source_url || article.source_url);
    [article.sources, raw.sources].forEach(function (rows) {
      if (Array.isArray(rows)) rows.forEach(function (r) { add(Array.isArray(r) ? r[1] : r && (r.url || r.source_url || r.href || r.link)); });
    });
    if (Array.isArray(article.evidence)) article.evidence.forEach(function (e) { if (e) add(e.evidence_url || e.url); });
    return hosts;
  }
  /* The wire this story's own recorded links name, or null. */
  function trustedWire(article, raw) {
    var hosts = recordedHosts(article, raw);
    for (var i = 0; i < hosts.length; i++) {
      var hit = wireFor(hosts[i]);
      if (hit) return hit;
    }
    return null;
  }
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
      try {
        var key = publisherKey(new URL(String(u || "")).hostname);
        if (key) documentedDomains[key] = 1;
      } catch (e) {}
    }
    [a.sources, raw.sources].forEach(function (rows) {
      if (Array.isArray(rows)) rows.forEach(function (r) { noteUrl(Array.isArray(r) ? r[1] : r && (r.url || r.source_url || r.href || r.link)); });
    });
    if (Array.isArray(a.evidence)) a.evidence.forEach(function (e) { if (e) noteUrl(e.evidence_url || e.url); });
    var documentedCount = Object.keys(documentedDomains).length;
    var hasDocumentedList = Array.isArray(a.sources) || Array.isArray(raw.sources) || Array.isArray(a.evidence);
    if (documentedCount) sourceCount = documentedCount;

    var state = "";
    var wire = null;
    if (trust === "retracted" || verification === "retracted") state = "retracted";
    else if (trust === "corrected" || verification === "corrected") state = "corrected";
    else if (trust === "disputed" || verification === "disputed") state = "disputed";
    // A recorded human review of the evidence outranks every other grade.
    else if (trust === "confirmed" && !needsReview) state = "confirmed";
    // A documented official statement is confirmed in its own right.
    else if (verification === "official_confirmed") state = "confirmed";
    // The desk's «مؤكد من مصدر موثوق»: one report from a named top-tier wire.
    // It needs that wire's link in the story's own source list; without it the
    // grade falls through to the counted grades and the badge never claims a
    // trusted source it cannot name.
    else if (verification === "trusted_source" || trust === "trusted_source") {
      wire = trustedWire(article, raw);
      if (wire) state = "trusted_source";
    }
    if (!state) {
      // Explicit lower grades are authoritative: a stale source_count from
      // an earlier inflated claim must not resurrect «مصادر متعددة» after
      // the desk downgraded the story (2026-12-17).
      if (verification === "preliminary") state = "preliminary";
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
    }

    var g = GRADES[state];
    var en = lang === "en";
    var baseLabel = en ? g.en : g.ar;
    var named = state === "trusted_source" && wire ? (en ? wire.en : wire.ar) : "";
    return {
      state: state,
      // The named wire is part of the label itself: the badge can never appear
      // without saying who confirmed it.
      label: named ? baseLabel + " · " + named : baseLabel,
      baseLabel: baseLabel,
      source: named,
      sourceDomain: named ? wire.domain : "",
      color: g.color,
      className: "verification-grade verification-grade--" + state,
      sourceCount: sourceCount
    };
  }

  return { grade: grade, GRADES: GRADES, TRUSTED_WIRES: TRUSTED_WIRES, TRUSTED_SOURCE_DEGREE_LIVE: TRUSTED_SOURCE_DEGREE_LIVE, publisherKey: publisherKey };
});
