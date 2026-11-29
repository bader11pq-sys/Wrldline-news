/* Rebuild the public, no-JS study index and articles from the editorial source. */
import fs from "node:fs";
import vm from "node:vm";

const context = vm.createContext({ window: {} });
for (const file of ["history-data.js", "history-entities-a.js", "history-entities-b.js", "history-entities-c.js", "history-studies-data.js"]) {
  vm.runInContext(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), context, { filename: file });
}
const { categories, studies, sources } = context.window.WL_HISTORY_STUDIES;
const entities = Object.fromEntries(context.window.WL_HISTORY.entities.map(e => [e.id, e]));
const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const dossier = id => {
  if (!entities[id]) throw Error(`Unknown history entity: ${id}`);
  return `<a href="history-dossier.html?id=${encodeURIComponent(id)}">${esc(entities[id].name)}</a>`;
};
const ref = id => {
  if (!sources[id]) throw Error(`Unknown evidence source: ${id}`);
  const [name, href] = sources[id];
  if (new URL(href).protocol !== "https:") throw Error(`Insecure source: ${id}`);
  return `<a href="${esc(href)}" rel="noopener noreferrer">${esc(name)}</a>`;
};
const entries = studies.map((s, i) =>
  `<a class="hx-card hx-study-card" data-study-card href="#${esc(s.id)}"><div class="hx-card-top"><span class="hx-type">${esc(categories[s.category])}</span><span class="hx-study-number">${String(i + 1).padStart(2, "0")}</span></div><h3>${esc(s.title)}</h3><p>${esc(s.intro)}</p><span class="hx-study-link">اقرأ الدراسة ←</span></a>`
).join("\n      ");
const articles = studies.map((s, i) => `
      <article class="hx-study-article" data-study-article data-category="${esc(s.category)}" id="${esc(s.id)}" aria-labelledby="${esc(s.id)}-heading">
        <header class="hx-study-head"><p class="hx-study-meta"><span>${String(i + 1).padStart(2,"0")}</span><span>${esc(categories[s.category])}</span><span>${esc(s.era)}</span></p><h2 id="${esc(s.id)}-heading">${esc(s.title)}</h2><p class="hx-study-intro">${esc(s.intro)}</p></header>
        ${s.sections.map(([title, body, ids]) => `<section class="hx-study-section"><h3>${esc(title)}</h3><p>${esc(body)}</p><p class="hx-study-citations">${ids.map(ref).join(" ")}</p></section>`).join("\n        ")}
        <aside class="hx-reading-note"><h3>جرّب بنفسك</h3><p>${esc(s.exercise)}</p>${s.related ? `<a href="${esc(s.related[0])}">${esc(s.related[1])}</a>` : ""}</aside>
        <footer class="hx-study-end"><span>ملفات للقراءة والمقارنة</span><nav aria-label="ملفات مرتبطة">${s.entities.map(dossier).join(" ")} <a href="history-compare.html?a=${encodeURIComponent(s.entities[0])}&amp;b=${encodeURIComponent(s.entities[1])}">قارن أول ملفين</a></nav><a class="hx-study-link" href="#study-index">العودة إلى الفهرس ↑</a></footer>
      </article>`).join("\n");

const file = new URL("../history-studies.html", import.meta.url);
const previous = fs.readFileSync(file, "utf8");
let output = previous;
for (const [key, value] of [
  ["study-categories", Object.entries(categories).map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")],
  ["study-index", "\n      " + entries + "\n      "],
  ["study-articles", articles + "\n      "]
]) {
  const start = `<!-- ${key}:start -->`, end = `<!-- ${key}:end -->`;
  if (!output.includes(start) || !output.includes(end)) throw Error(`Missing block ${key}`);
  output = output.replace(new RegExp(`${start}[\\s\\S]*?${end}`), () => start + value + end);
}
if (process.argv.includes("--check")) {
  if (output !== previous) throw Error("Regenerate history-studies.html with node scripts/build-history-studies.mjs");
} else {
  fs.writeFileSync(file, output);
}
