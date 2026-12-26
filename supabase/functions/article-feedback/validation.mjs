const VOTES = new Set(["useful", "not_useful"]);
const LOCALES = new Set(["ar", "en"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A vote is an article id, a value and the edition the reader answered in.
 * Anything else in the body is ignored, so a client cannot smuggle a reader
 * identifier, a timestamp or a tally into the table.
 * @param {unknown} input
 * @returns {{article_id: string, vote: string, locale: string} | null}
 */
export function validateFeedback(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const record = /** @type {Record<string, unknown>} */ (input);
  const article = typeof record.article_id === "string" ? record.article_id.trim().toLowerCase() : "";
  const vote = typeof record.vote === "string" ? record.vote.trim() : "";
  const locale = typeof record.locale === "string" ? record.locale.trim().toLowerCase() : "ar";
  if (!UUID.test(article) || !VOTES.has(vote) || !LOCALES.has(locale)) return null;
  return { article_id: article, vote, locale };
}
