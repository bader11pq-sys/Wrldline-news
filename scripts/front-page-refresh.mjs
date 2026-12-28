// Keep the homepage's five picks current.
//
// The picks live in content/front-page.json, which scripts/front-page.mjs
// renders into index.html and CI regenerates and diffs. This script rewrites
// that file from the newest WRLDLINE originals, then runs the generator so the
// page and the file stay in step. A file carrying "pinned": true is the
// newsroom's own selection and is left alone unless --force is passed.
//
// Usage: node scripts/front-page-refresh.mjs [--check] [--force]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const FILE = path.join(ROOT, "content/front-page.json");
const RPC = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1/rpc/public_home_news_recent_v3";
const ANON = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
const PICKS = 5;

// Same desk vocabulary the page already uses.
const DESK = {
  politics: { ar: "سياسة", en: "Politics" },
  economy: { ar: "اقتصاد", en: "Economy" },
  security: { ar: "أمن ودفاع", en: "Security and defence" },
  tech: { ar: "تقنية", en: "Technology" },
  sports: { ar: "رياضة", en: "Sport" },
  culture: { ar: "ثقافة", en: "Culture" },
  rights: { ar: "الحقوق والحريات", en: "Rights and freedoms" },
  health: { ar: "صحة", en: "Health" },
  science: { ar: "علوم", en: "Science" },
  environment: { ar: "بيئة", en: "Environment" },
  society: { ar: "مجتمع", en: "Society" },
  world: { ar: "عالم", en: "World" }
};

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

// Whole sentences only, so a deck never ends mid-thought.
function trimTo(value, max) {
  const text = clean(value);
  if (!text) return "";
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) || [];
  let out = "";
  for (const sentence of sentences) {
    const candidate = (out + " " + sentence).trim();
    if (candidate.length > max) break;
    out = candidate;
  }
  if (out) return out;
  const cut = text.slice(0, max - 1);
  const at = Math.max(cut.lastIndexOf("،"), cut.lastIndexOf(","), cut.lastIndexOf(" "));
  return `${(at > 40 ? cut.slice(0, at) : cut).trim()}…`;
}

function englishEdition(row) {
  const editions = Array.isArray(row.article_translations) ? row.article_translations : [];
  return editions.find((entry) => entry && entry.lang === "en" && clean(entry.title)) || null;
}

function toPick(row) {
  const en = englishEdition(row);
  if (!en) return null;
  const desk = DESK[clean(row.category).toLowerCase()];
  if (!desk) return null;
  const title = { ar: trimTo(row.title, 145), en: trimTo(en.title, 145) };
  const deck = { ar: trimTo(row.ai_summary || row.summary, 270), en: trimTo(en.summary || en.ai_summary, 270) };
  if (!title.ar || !title.en || !deck.ar || !deck.en) return null;
  return {
    url: `/news/${clean(row.id).toLowerCase()}`,
    type: "original",
    source: { ar: "WRLDLINE NEWS", en: "WRLDLINE NEWS" },
    desk,
    title,
    deck
  };
}

async function fetchPicks() {
  const response = await fetch(RPC, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ p_limit: 40, p_before: new Date().toISOString(), p_since: null, p_offset: 0, p_newsdata_only: false }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`feed RPC HTTP ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("feed RPC returned a non-array");
  const picks = rows.map(toPick).filter(Boolean).slice(0, PICKS);
  if (picks.length < PICKS) throw new Error(`only ${picks.length} stories carry a reviewed English edition, need ${PICKS}`);
  return picks;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const before = fs.readFileSync(FILE, "utf8");
  const raw = JSON.parse(before);
  if (raw.pinned === true && !args.has("--force")) {
    console.log("front page: pinned by the newsroom, leaving it alone");
    return;
  }
  const picks = await fetchPicks();
  const next = { ...raw, editedOn: new Date().toISOString().slice(0, 10), picks };
  const currentUrls = (raw.picks || []).map((pick) => pick.url).join(",");
  if (next.editedOn === raw.editedOn && currentUrls === picks.map((pick) => pick.url).join(",")) {
    console.log("front page: already current");
    return;
  }
  if (args.has("--check")) {
    console.log("front page: stale");
    process.exitCode = 1;
    return;
  }
  fs.writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`);
  try {
    execFileSync(process.execPath, ["scripts/build-dossiers.mjs"], { cwd: ROOT, stdio: "inherit" });
  } catch (error) {
    fs.writeFileSync(FILE, before);
    throw error;
  }
  console.log(`front page: edition ${next.editedOn} with ${picks.map((pick) => pick.url.split("/").pop().slice(0, 8)).join(", ")}`);
}

main().catch((error) => {
  console.error(`front page: ${error.message}`);
  process.exitCode = 1;
});
