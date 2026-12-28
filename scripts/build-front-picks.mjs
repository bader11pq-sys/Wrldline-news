// Regenerate the homepage "اختيار المحرر" (Editor's picks) block from the
// newest WRLDLINE originals, so the only news content a renderer without
// JavaScript sees is never days old.
//
// The block lives between FRONT_PAGE_START and FRONT_PAGE_END in index.html.
// A curated block wins: when the section carries data-curated="true" the
// newsroom has chosen the five stories by hand and this script leaves it
// alone. Remove that attribute (or let the refresh job run with --force) to
// hand the block back to the newest originals.
//
// Usage: node scripts/build-front-picks.mjs [--check] [--force]

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const INDEX = path.join(ROOT, "index.html");
const RPC = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1/rpc/public_home_news_recent_v3";
const ANON = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
const START = "<!-- FRONT_PAGE_START -->";
const END = "<!-- FRONT_PAGE_END -->";
const PICKS = 5;

const CATEGORY = {
  politics: ["سياسة", "Politics"],
  economy: ["اقتصاد", "Economy"],
  security: ["أمن ودفاع", "Security and defence"],
  tech: ["تقنية", "Technology"],
  sports: ["رياضة", "Sport"],
  culture: ["ثقافة", "Culture"],
  rights: ["الحقوق والحريات", "Rights and freedoms"],
  health: ["صحة", "Health"],
  science: ["علوم", "Science"],
  environment: ["بيئة", "Environment"],
  society: ["مجتمع", "Society"],
  world: ["عالم", "World"]
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const bi = (ar, en) => `<span lang="ar">${esc(ar)}</span><span lang="en">${esc(en)}</span>`;

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

// The card shows a whole opening, never a chopped one: the feed's own short
// summary when it fits, otherwise whole sentences from it.
function shortSummary(raw) {
  const text = clean(raw);
  if (!text) return "";
  if (text.length <= 320) return text;
  const sentences = text.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) || [];
  let out = "";
  for (const sentence of sentences) {
    const candidate = (out + " " + sentence).trim();
    if (out && candidate.length > 320) break;
    out = candidate;
  }
  return out || text.slice(0, 317).replace(/[\s،,]+$/, "") + "…";
}

function englishEdition(row) {
  const editions = Array.isArray(row.article_translations) ? row.article_translations : [];
  const en = editions.find((entry) => entry && entry.lang === "en" && clean(entry.title));
  if (!en) return null;
  return { title: clean(en.title), summary: clean(en.summary) || clean(en.ai_summary) };
}

function resolvePick(row) {
  const [arCat, enCat] = CATEGORY[String(row.category || "").toLowerCase()] || ["أخبار", "News"];
  const en = englishEdition(row);
  return {
    id: row.id,
    arTitle: clean(row.title),
    enTitle: en ? en.title : "",
    arSummary: shortSummary(clean(row.ai_summary) || clean(row.summary)),
    enSummary: en ? shortSummary(en.summary) : "",
    arCat,
    enCat
  };
}

const pair = (ar, en) => (en ? `<span lang="ar">${esc(ar)}</span><span lang="en">${esc(en)}</span>` : `<span lang="ar">${esc(ar)}</span>`);

function renderCard(pick, lead) {
  const classes = `front-pick front-pick--original${lead ? " front-pick--lead" : ""}`;
  return `    <li class="${classes}">
      <a class="front-pick-link" href="/news/${esc(pick.id)}" data-article-edition-link>
        <span class="front-pick-meta"><span class="front-pick-type">${pair("تقرير WRLDLINE الأصلي", "WRLDLINE original reporting")}</span><span>${pair(pick.arCat, pick.enCat)}</span></span>
        <h3>${pair(pick.arTitle, pick.enTitle)}</h3>
        <p>${pair(pick.arSummary, pick.enSummary)}</p>
        <span class="front-pick-foot"><span>${pair("WRLDLINE NEWS", "WRLDLINE NEWS")}</span><span class="front-pick-cta">${pair("اقرأ القصة", "Read the story")} <span aria-hidden="true">↗</span><span class="front-pick-original-lang"></span></span></span>
      </a>
    </li>`;
}

function renderBlock(picks, editionDate) {
  const cards = picks.map((pick, i) => renderCard(pick, i === 0)).join("\n");
  return `<section id="heroLayout" class="front-edition" aria-labelledby="frontEditionTitle" data-language-managed data-front-picks="generated">
  <div class="front-edition-masthead">
    <div><h2 id="frontEditionTitle">${bi("اختيار المحرر", "Editor’s picks")}</h2>
      <p>${bi("خمس قصص رتّبتها غرفة الأخبار حسب الأهمية.", "Five stories selected and ordered by the newsroom.")}</p></div>
    <div class="front-edition-index"><a href="/dossier/">${bi("كل ملفات الأحداث", "All event dossiers")} <span aria-hidden="true">↗</span></a>
    <span>${bi("تاريخ الاختيار", "Edition date")} <time datetime="${editionDate}" dir="ltr">${editionDate}</time></span></div>
  </div>
  <ol class="front-edition-grid">
${cards}
  </ol>
</section>`;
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
  const usable = rows.filter((row) => row && row.id && String(row.title || "").trim() && String(row.summary || row.ai_summary || "").trim());
  if (usable.length < PICKS) throw new Error(`only ${usable.length} usable rows, need ${PICKS}`);
  return usable.slice(0, PICKS).map(resolvePick);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const html = fs.readFileSync(INDEX, "utf8");
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start < 0 || end < start) throw new Error("FRONT_PAGE markers missing from index.html");
  const current = html.slice(start + START.length, end);
  const curated = /data-curated="true"/.test(current);
  if (curated && !args.has("--force")) {
    console.log("front picks: curated block, leaving it alone");
    return;
  }
  const rows = await fetchPicks();
  const editionDate = new Date().toISOString().slice(0, 10);
  const next = `\n${renderBlock(rows, editionDate)}\n        `;
  if (next === current) {
    console.log("front picks: already current");
    return;
  }
  const updated = html.slice(0, start + START.length) + next + html.slice(end);
  if (args.has("--check")) {
    console.log("front picks: stale");
    process.exitCode = 1;
    return;
  }
  fs.writeFileSync(INDEX, updated);
  console.log(`front picks: rewrote ${rows.length} picks, edition ${editionDate} (${rows.map((r) => r.id.slice(0, 8)).join(", ")})`);
}

main().catch((error) => {
  console.error(`front picks: ${error.message}`);
  process.exitCode = 1;
});
