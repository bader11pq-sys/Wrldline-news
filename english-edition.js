/**
 * WRLDLINE English edition eligibility - the one rule shared by the home page
 * (browser) and the Worker that renders /section/*, /news/ and the archive.
 *
 * A story belongs in the English edition only when the reader can finish it in
 * English: a published editorial translation of the headline and summary, the
 * English why-it-matters and what-next, a body (or the AI-assisted reading
 * paragraph that stands in for it), and either an English verification note or
 * no verification note at all. Chrome, byline, breadcrumb and source names are
 * labels, not reader content.
 *
 * Row contract - every projection that feeds an edition view must supply:
 *   lang, source_language, article_translations[] (published + editorial, with
 *   title, summary and optionally ai_summary), ten_why_it_matters_en,
 *   ten_what_next_en, verification_note, verification_note_en.
 * Flattened title_en / summary_en / ai_summary_en are accepted as well, so a
 * narrow projection can serve a route without the full translations array.
 */

const has = value => typeof value === "string" && value.trim().length > 0;

const englishFacts = raw => {
  const facts = raw && raw.english;
  return facts && typeof facts === "object" ? facts : null;
};

/** @param {Record<string, unknown>} article */
export function englishTranslation(article) {
  const list = Array.isArray(article?.article_translations) ? article.article_translations : [];
  // A published translation is usable once a human review is recorded, whatever
  // its origin. The public trust RPC projects reviewed_translation only for rows
  // that carry a reviewer, a review time and a review note, so reviewed_at is the
  // signal that the review exists; editorial provenance stays the preferred case.
  return list.find(row => row && row.lang === "en" && row.translation_status === "published"
    && (row.translation_source === "editorial" || has(row.reviewed_at))
    && has(row.title)) || null;
}

/** @param {Record<string, unknown>} article */
export function englishEditionEligible(article) {
  if (!article || typeof article !== "object") return false;
  const raw = article.raw || article;
  if (String(raw.lang || raw.source_language || "").toLowerCase().startsWith("en")) return true;
  const facts = englishFacts(raw);
  if (facts) {
    // Compact projection (public_english_cards): the card text comes with the
    // page, and the reader-only fields arrive as presence flags, so no reader
    // prose is copied into a card feed.
    const titled = has(raw.title_en) || has(facts.title) || Boolean(englishTranslation(raw));
    const summarised = has(raw.summary_en) || has(facts.summary) || Boolean(englishTranslation(raw));
    return titled && summarised && facts.context === true
      && (facts.note === "en" || facts.note === "none") && facts.ai === true;
  }
  const translation = englishTranslation(raw);
  const title = raw.title_en || translation?.title;
  const summary = raw.summary_en || translation?.summary;
  if (!has(title) || !has(summary)) return false;
  const context = has(raw.ten_why_it_matters_en) && has(raw.ten_what_next_en);
  const body = has(raw.body_en) || has(raw.details_en) || has(raw.ai_summary_en);
  const note = has(raw.verification_note_en) || !has(raw.verification_note);
  // A substantive reader block that exists only in Arabic keeps the story out.
  // The AI-assisted reading paragraph counts as localised when the published
  // translation carries its English version (translation.ai_summary, which the
  // reader renders in English) or a flattened ai_summary_en is present; a story
  // whose AI paragraph exists only in Arabic is not English-complete, and
  // leaving that block out of the English reader is a separate editorial
  // decision, not something this rule does.
  const aiReading = !has(raw.ai_summary) || has(raw.ai_summary_en) || has(translation?.ai_summary);
  return context && body && note && aiReading;
}

/** Card text for the English edition. Only called for eligible stories. */
export function englishCard(article) {
  const raw = article?.raw || article || {};
  const translation = englishTranslation(raw);
  const facts = englishFacts(raw);
  return {
    title: raw.title_en || facts?.title || translation?.title || raw.title,
    summary: raw.summary_en || facts?.summary || translation?.summary || raw.summary,
    lang: "en"
  };
}

if (typeof globalThis !== "undefined") {
  globalThis.WLEnglishEdition = { englishEditionEligible, englishCard, englishTranslation };
}
