/* WRLDLINE knowledge layer: renders the bilingual "in-depth reference" block
 * from content/knowledge/<key>.json into a page between two markers.
 *
 * The block is static HTML in both languages (Arabic first). knowledge.css
 * shows the edition that matches <html lang>, so it works without JavaScript,
 * is indexable, and switches instantly with the reader's language choice.
 * The container carries data-i18n-skip so wl-i18n.js leaves it alone.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CONTENT_DIR = path.join(ROOT, "content", "knowledge");
export const START = "<!-- WL-KNOWLEDGE:START -->";
export const END = "<!-- WL-KNOWLEDGE:END -->";
export const CSS_HREF = "/knowledge.css?v=knowledge-2";
export const ITEMS_CSS_HREF = "/knowledge-items.css?v=1";
export const ITEMS_JS_HREF = "/knowledge-items.js?v=1";
const AR = /[\u0600-\u06FF]/;

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export class KnowledgeError extends Error {}

function pair(v, where) {
  if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== "string" || typeof v[1] !== "string" || !v[0].trim() || !v[1].trim()) {
    throw new KnowledgeError(`${where}: expected [arabic, english]`);
  }
  if (!AR.test(v[0])) throw new KnowledgeError(`${where}: Arabic text missing`);
  if (AR.test(v[1])) throw new KnowledgeError(`${where}: English text contains Arabic`);
  return v;
}

/** Inline bilingual pair (for headings, labels, links). */
function bi([ar, en]) {
  return `<span class="wk-ar" lang="ar">${esc(ar)}</span><span class="wk-en" lang="en">${esc(en)}</span>`;
}
/** Block bilingual pair. */
function biBlock([ar, en], tag = "p", cls = "") {
  const c = cls ? ` ${cls}` : "";
  return `<${tag} class="wk-ar${c}" lang="ar" dir="rtl">${esc(ar)}</${tag}><${tag} class="wk-en${c}" lang="en" dir="ltr">${esc(en)}</${tag}>`;
}

export function validate(doc, file) {
  const w = (s) => `${file}: ${s}`;
  if (!doc || typeof doc.key !== "string" || !/^[a-z0-9-]+$/.test(doc.key)) throw new KnowledgeError(w("key"));
  if (typeof doc.page !== "string" || !doc.page.endsWith(".html")) throw new KnowledgeError(w("page"));
  pair(doc.title, w("title"));
  pair(doc.lead, w("lead"));
  for (const [name, min] of [["overview", 2], ["concepts", 4], ["timeline", 4], ["tips", 3], ["myths", 2], ["faq", 2], ["refs", 3]]) {
    if (!Array.isArray(doc[name]) || doc[name].length < min) throw new KnowledgeError(w(`${name}: at least ${min} entries`));
  }
  doc.overview.forEach((p, i) => pair(p, w(`overview[${i}]`)));
  if (doc.itemLinks !== undefined && typeof doc.itemLinks !== "boolean") throw new KnowledgeError(w("itemLinks"));
  const requireIds = doc.itemLinks === true;
  const seenItemIds = new Set();
  const checkItemId = (item, where) => {
    if (item.id === undefined) { if (requireIds) throw new KnowledgeError(w(`${where}.id: required when itemLinks is on`)); return; }
    if (typeof item.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) throw new KnowledgeError(w(`${where}.id`));
    if (seenItemIds.has(item.id)) throw new KnowledgeError(w(`${where}.id: duplicate "${item.id}"`));
    seenItemIds.add(item.id);
  };
  doc.concepts.forEach((c, i) => { checkItemId(c, `concepts[${i}]`); pair(c.t, w(`concepts[${i}].t`)); pair(c.d, w(`concepts[${i}].d`)); });
  doc.timeline.forEach((e, i) => { if (typeof e.y !== "string" || !e.y.trim() || AR.test(e.y)) throw new KnowledgeError(w(`timeline[${i}].y`)); pair(e.t, w(`timeline[${i}].t`)); });
  doc.tips.forEach((t, i) => pair(t, w(`tips[${i}]`)));
  doc.myths.forEach((m, i) => { checkItemId(m, `myths[${i}]`); pair(m.m, w(`myths[${i}].m`)); pair(m.f, w(`myths[${i}].f`)); });
  doc.faq.forEach((f, i) => { checkItemId(f, `faq[${i}]`); pair(f.q, w(`faq[${i}].q`)); pair(f.a, w(`faq[${i}].a`)); });
  const seen = new Set();
  doc.refs.forEach((r, i) => {
    pair(r.n, w(`refs[${i}].n`)); pair(r.d, w(`refs[${i}].d`));
    if (typeof r.u !== "string" || !/^https:\/\/[^\s"<>]+$/.test(r.u)) throw new KnowledgeError(w(`refs[${i}].u must be https`));
    if (seen.has(r.u)) throw new KnowledgeError(w(`refs[${i}] duplicate url`));
    seen.add(r.u);
  });
  (doc.related || []).forEach((r, i) => {
    pair(r.t, w(`related[${i}].t`));
    if (typeof r.href !== "string" || /^(javascript|data):/i.test(r.href)) throw new KnowledgeError(w(`related[${i}].href`));
  });
  if (doc.hero) { pair(doc.hero.kicker, w("hero.kicker")); pair(doc.hero.h1, w("hero.h1")); pair(doc.hero.deck, w("hero.deck")); }
  return doc;
}

export function loadAll() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => {
    const doc = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, f), "utf8"));
    if (`${doc.key}.json` !== f) throw new KnowledgeError(`${f}: key must match file name`);
    return validate(doc, f);
  });
}

const LABELS = {
  kicker: ["المرجع المعمّق", "In-depth reference"],
  overview: ["الصورة الكاملة", "The full picture"],
  concepts: ["مفاهيم أساسية", "Key concepts"],
  timeline: ["محطات مرجعية", "Reference milestones"],
  tips: ["كيف تقرأ أخبار هذا المجال", "How to read news in this field"],
  myths: ["التباسات شائعة", "Common misreadings"],
  myth: ["الالتباس", "Misreading"],
  fact: ["التصحيح", "Correction"],
  faq: ["أسئلة متكررة", "Frequently asked questions"],
  refs: ["مراجع للاستزادة", "Further reference"],
  related: ["اقرأ أيضًا داخل WRLDLINE", "Also on WRLDLINE"],
  note: ["المراجع روابط خارجية لجهات رسمية أو أكاديمية أو مرجعية؛ تُفتح في نافذة جديدة ولا تعني أن الجهة تتبنى محتوى WRLDLINE. التواريخ والأرقام هنا خلفية عامة، وتبقى الأخبار الحية في صفحات الأقسام.", "References are external links to official, academic or reference bodies; they open in a new tab and do not imply endorsement of WRLDLINE content. Dates and figures here are general background; live news stays on the section pages."],
};

/** Item ids are opt-in per document: a page that carries them gets shareable
 * per-item links, a page that does not renders exactly as before. The id is
 * authored in the data, never derived from the wording, so edits and
 * translation changes cannot break a link someone already shared. */
function itemAttr(blockId, kind, value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
    throw new KnowledgeError(`${blockId}: bad ${kind} id ${JSON.stringify(value)}`);
  return ` id="${blockId}-${kind}-${value}"`;
}

function details(id, label, count, inner, open = false) {
  return `<details class="wk-panel" id="${id}"${open ? " open" : ""}><summary><span class="wk-panel-title">${bi(label)}</span><span class="wk-count" aria-hidden="true">${count}</span></summary><div class="wk-panel-body">${inner}</div></details>`;
}

/** Site-relative link for a page that may live in a subfolder (dossier/, originals/). */
function rel(href, page) {
  if (/^([a-z]+:|\/|#)/i.test(href)) return href;
  const depth = page.split("/").length - 1;
  return "../".repeat(depth) + href;
}

export function renderBlock(doc) {
  const id = `wk-${doc.key}`;
  const overview = doc.overview.map((p) => biBlock(p)).join("");
  const concepts = `<dl class="wk-concepts">${doc.concepts.map((c) => `<div class="wk-concept"${itemAttr(id, "concept", c.id)}><dt>${bi(c.t)}</dt><dd>${biBlock(c.d, "span", "wk-def")}</dd></div>`).join("")}</dl>`;
  const timeline = `<ol class="wk-timeline">${doc.timeline.map((e) => `<li><span class="wk-year" lang="en" dir="ltr">${esc(e.y)}</span>${biBlock(e.t, "span", "wk-event")}</li>`).join("")}</ol>`;
  const tips = `<ol class="wk-tips">${doc.tips.map((t) => `<li>${biBlock(t, "span")}</li>`).join("")}</ol>`;
  const myths = `<div class="wk-myths">${doc.myths.map((m) => `<div class="wk-myth"${itemAttr(id, "myth", m.id)}><p class="wk-myth-m"><b>${bi(LABELS.myth)}</b>${biBlock(m.m, "span")}</p><p class="wk-myth-f"><b>${bi(LABELS.fact)}</b>${biBlock(m.f, "span")}</p></div>`).join("")}</div>`;
  const faq = `<div class="wk-faq">${doc.faq.map((f) => `<div class="wk-qa"${itemAttr(id, "faq", f.id)}><h4>${bi(f.q)}</h4>${biBlock(f.a)}</div>`).join("")}</div>`;
  const refs = `<ul class="wk-refs">${doc.refs.map((r) => `<li><a href="${esc(r.u)}" target="_blank" rel="noopener noreferrer" class="wk-ref">${bi(r.n)}<span class="wk-host" lang="en" dir="ltr">${esc(new URL(r.u).hostname.replace(/^www\./, ""))}</span></a>${biBlock(r.d, "span", "wk-ref-d")}</li>`).join("")}</ul>${biBlock(LABELS.note, "p", "wk-note")}`;
  const related = (doc.related || []).length
    ? `<nav class="wk-related" aria-label="${esc(LABELS.related[0])}"><span class="wk-related-label">${bi(LABELS.related)}</span>${doc.related.map((r) => `<a href="${esc(rel(r.href, doc.page))}">${bi(r.t)}</a>`).join("")}</nav>`
    : "";
  return `<section class="wk" id="${id}" aria-labelledby="${id}-title" data-i18n-skip data-knowledge="${esc(doc.key)}">
<div class="wk-inner">
<header class="wk-head"><p class="wk-kicker">${bi(LABELS.kicker)}</p><h2 id="${id}-title">${bi(doc.title)}</h2>${biBlock(doc.lead, "p", "wk-lead")}</header>
<div class="wk-overview"><h3>${bi(LABELS.overview)}</h3>${overview}</div>
<div class="wk-panels">
${details(`${id}-concepts`, LABELS.concepts, doc.concepts.length, concepts, true)}
${details(`${id}-timeline`, LABELS.timeline, doc.timeline.length, timeline)}
${details(`${id}-tips`, LABELS.tips, doc.tips.length, tips)}
${details(`${id}-myths`, LABELS.myths, doc.myths.length, myths)}
${details(`${id}-faq`, LABELS.faq, doc.faq.length, faq)}
${details(`${id}-refs`, LABELS.refs, doc.refs.length, refs)}
</div>
${related}
</div>
</section>`;
}

export function renderHero(doc) {
  if (!doc.hero) return "";
  const links = (doc.hero.links || []).map((l) => `<a class="wk-btn${l.primary ? " wk-btn--gold" : ""}" href="${esc(l.href)}">${bi(pair(l.t, `${doc.key} hero link`))}</a>`).join("");
  return `<header class="wk-hero" data-i18n-skip><div class="wk-inner">
<nav class="wk-crumbs" aria-label="Breadcrumb"><a href="index.html">${bi(["الرئيسية", "Home"])}</a><a href="sections.html">${bi(["الأقسام", "Sections"])}</a><span aria-current="page">${bi(doc.hero.kicker)}</span></nav>
<p class="wk-kicker">${bi(doc.hero.kicker)}</p><h1>${bi(doc.hero.h1)}</h1>${biBlock(doc.hero.deck, "p", "wk-deck")}
${links ? `<div class="wk-actions">${links}</div>` : ""}
</div></header>`;
}

export function block(doc) {
  return `${START}\n<link rel="stylesheet" href="${CSS_HREF}">\n${doc.itemLinks ? `<link rel="stylesheet" href="${ITEMS_CSS_HREF}">\n<script src="${ITEMS_JS_HREF}" defer></script>\n` : ""}${renderHero(doc)}${doc.hero ? "\n" : ""}${renderBlock(doc)}\n${END}`;
}

/** Puts the block in html (replacing an existing one, else before the last </main>). */
export function inject(html, doc) {
  const next = block(doc);
  const s = html.indexOf(START);
  if (s !== -1) {
    const e = html.indexOf(END, s);
    if (e === -1) throw new KnowledgeError(`${doc.page}: unterminated knowledge block`);
    return html.slice(0, s) + next + html.slice(e + END.length);
  }
  const at = html.lastIndexOf("</main>");
  if (at === -1) throw new KnowledgeError(`${doc.page}: no </main>`);
  return `${html.slice(0, at)}${next}\n  ${html.slice(at)}`;
}

/** For generators (build-dossiers, build-sections): add the block for this page if one exists. */
export function withKnowledge(html, page) {
  const doc = loadAll().find((d) => d.page === page);
  return doc ? inject(html, doc) : html;
}
