#!/usr/bin/env node
/* Builds the bilingual in-depth reference layer from content/knowledge/*.json.
 *
 *  - Pages that already exist get the block between WL-KNOWLEDGE markers
 *    (before </main>). Generated pages (dossier suite, sections.html) get it
 *    from their own generators through withKnowledge(), so the output is the same.
 *  - Desk guide pages (docs with a "hero") are scaffolded once from a shell when
 *    missing; afterwards they are ordinary static pages and only the block is managed.
 *  - The root sitemap lists the desk guides between DESKS markers.
 *
 * Usage: node scripts/build-knowledge.mjs [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT, loadAll, inject } from "./knowledge-lib.mjs";

const require = createRequire(import.meta.url);
const check = process.argv.includes("--check");
const ORIGIN = "https://al-ghaib.us.ci";
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function scaffold(doc) {
  const url = `${ORIGIN}/${doc.page}`;
  const title = `${doc.hero.kicker[0]} | WRLDLINE`;
  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="description" content="${esc(doc.lead[0])}">
  <link rel="canonical" href="${url}">
  <meta property="og:locale" content="ar_AR">
  <title>${esc(title)}</title>
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Amiri:wght@700&amp;family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@700&amp;family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&amp;display=swap" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@700&amp;family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&amp;display=swap"></noscript>
  <link rel="stylesheet" href="wrld.css?v=20261119-brand1">
</head>
<body class="wk-page" data-desk="${esc(doc.key)}">
  <a class="skip-link" href="#main">تجاوز إلى المحتوى</a>
  <header id="siteHeader"></header>
  <main id="main" lang="ar" dir="rtl">
  </main>
  <footer id="siteFooter"></footer>
  <script src="site-sections.js?v=20261221-files1" defer></script>
  <script src="site-nav.js?v=20261221-files1" defer></script>
  <script src="site-shell.js?v=20261123-editorial-priorities" defer></script>
</body>
</html>
`;
}

const docs = loadAll();
const generated = new Set(["sections.html", "dossier/index.html", "dossier/watchlist.html", "dossier/claims.html", "dossier/impact.html", "dossier/digest.html"]);
const pages = new Set();
let stale = 0;
for (const doc of docs) {
  if (pages.has(doc.page)) throw new Error(`${doc.page}: two knowledge files target the same page`);
  pages.add(doc.page);
  const file = path.join(ROOT, doc.page);
  let html;
  if (fs.existsSync(file)) html = fs.readFileSync(file, "utf8");
  else if (doc.hero) html = scaffold(doc);
  else throw new Error(`${doc.page}: page does not exist`);
  const next = inject(html, doc);
  if (next !== html || !fs.existsSync(file)) {
    if (check) { stale++; console.error(`stale: ${doc.page}${generated.has(doc.page) ? " (run its generator)" : ""}`); }
    else fs.writeFileSync(file, next, "utf8");
  }
}

/* Sitemap: desk guides. */
const sitemap = path.join(ROOT, "sitemap.xml");
if (fs.existsSync(sitemap)) {
  const start = "  <!-- DESKS:START -->", end = "  <!-- DESKS:END -->";
  const desks = docs.filter((d) => d.hero).map((d) => `  <url><loc>${ORIGIN}/${d.page}</loc></url>`);
  const blockXml = [start, ...desks, end].join("\n");
  const src = fs.readFileSync(sitemap, "utf8");
  const next = src.includes(start) ? src.replace(new RegExp(`${start}[\\s\\S]*?${end}`), blockXml) : src.replace("</urlset>", `${blockXml}\n</urlset>`);
  if (next !== src) { if (check) { stale++; console.error("stale: sitemap.xml"); } else fs.writeFileSync(sitemap, next, "utf8"); }
}

/* Every news desk and subsection served by the Worker has a guide page. */
const registry = require("../site-sections.js");
const slugs = registry.NEWS_SECTIONS.flatMap((s) => [s, ...s.children]).filter((s) => s.slug && String(s.href).startsWith("/section/")).map((s) => s.slug);
const missing = slugs.filter((slug) => !docs.some((d) => d.page === `desk-${slug}.html`));
if (missing.length) { console.error(`desk guides missing for: ${missing.join(", ")}`); if (check) stale++; }

const chars = docs.reduce((n, d) => n + JSON.stringify(d).length, 0);
console.log(`knowledge: ${docs.length} module(s), ${pages.size} page(s), ~${Math.round(chars / 1000)}k chars${check ? `, ${stale} stale` : ""}`);
if (check && stale) process.exit(1);
