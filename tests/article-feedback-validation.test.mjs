import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFeedback } from "../supabase/functions/article-feedback/validation.mjs";

const id = "10000000-0000-4000-8000-000000000001";

test("accepts only an article id, a known answer and a known edition", () => {
  assert.deepEqual(validateFeedback({ article_id: id, vote: "useful", locale: "ar" }), { article_id: id, vote: "useful", locale: "ar" });
  assert.deepEqual(validateFeedback({ article_id: id.toUpperCase(), vote: "not_useful", locale: "EN" }), { article_id: id, vote: "not_useful", locale: "en" });
  // The edition defaults to Arabic when a client omits it.
  assert.deepEqual(validateFeedback({ article_id: id, vote: "useful" }), { article_id: id, vote: "useful", locale: "ar" });
});

test("drops anything that is not a vote, so no reader identifier can ride along", () => {
  const withExtras = validateFeedback({ article_id: id, vote: "useful", locale: "ar", ip: "203.0.113.9", session: "abc", count: 99 });
  assert.deepEqual(Object.keys(withExtras).sort(), ["article_id", "locale", "vote"]);
});

test("rejects malformed payloads", () => {
  for (const value of [
    null, undefined, "useful", 42, [], {},
    { article_id: "not-a-uuid", vote: "useful" },
    { article_id: id, vote: "helpful" },
    { article_id: id, vote: "useful", locale: "fr" },
    { vote: "useful" },
    { article_id: id }
  ]) assert.equal(validateFeedback(value), null);
});
