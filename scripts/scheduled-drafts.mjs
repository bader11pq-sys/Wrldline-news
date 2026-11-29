// Inserts due news drafts from content/news-drafts/queue.json as editorial "review" rows.
// It never sets editorial_status to "published": a human editor publishes from admin.html.
import { readFileSync } from "node:fs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");

const items = JSON.parse(readFileSync("content/news-drafts/queue.json", "utf8"));
const now = Date.now();
const WINDOW_MS = 60 * 60 * 1000; // hourly run: take slots from the last hour

const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

for (const item of items) {
  const slot = Date.parse(item.slot_time);
  if (!(slot <= now && slot > now - WINDOW_MS)) continue;
  if (!Array.isArray(item.sources) || item.sources.length < 2) {
    console.log(`skip (needs 2+ sources): ${item.title_ar}`);
    continue;
  }
  const dupe = await fetch(`${url}/rest/v1/articles?select=id&url=eq.${encodeURIComponent(item.source_url)}&limit=1`, { headers });
  if (!dupe.ok) throw new Error(`duplicate check failed: ${dupe.status}`);
  if ((await dupe.json()).length) { console.log(`exists: ${item.title_ar}`); continue; }

  const row = {
    title: item.title_ar, summary: item.body_ar, url: item.source_url, source_url: item.source_url,
    source_name: item.sources[0].publisher, source_country: item.source_country, event_country: item.event_country,
    country: item.event_country, source_language: "ar", lang: "ar", language_detection: "declared",
    category: item.category, content_type: "news", published_at: new Date(slot).toISOString(),
    editorial_status: "review", verification: "unconfirmed", editorial_trust_status: "unconfirmed",
    trust_needs_review: true, generated_by: "scheduled-draft", sources: item.sources,
    topics: item.topics ?? [], ai_classification_status: "needs_review", audience_lane: "pending",
    verification_note: "مسودة مجدولة؛ تنتظر مراجعة محرر قبل النشر.",
  };
  const res = await fetch(`${url}/rest/v1/articles`, {
    method: "POST", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify(row),
  });
  console.log(res.ok ? `draft saved: ${item.title_ar}` : `failed (${res.status}): ${item.title_ar}`);
}
