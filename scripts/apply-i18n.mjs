/* Adds the bilingual reader (wl-i18n.js) to every public HTML page with the packs it needs. */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INTERNAL = new Set(["admin.html", "batch-import.html"]);
export function publicPages() {
  const top = fs.readdirSync(ROOT).filter(f => f.endsWith(".html") && !INTERNAL.has(f));
  const nested = ["dossier", "originals", "rights-cases"].flatMap(d => fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith(".html")).map(f => `${d}/${f}`) : []);
  return [...top, ...nested].sort();
}
const readerStamp = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, "wl-i18n.js"))).digest("hex").slice(0, 10);
export function tagFor(file, html) {
  const packs = ["core"];
  if (/history-(data|studies-data)\.js/.test(html) || /^history|^country\.html$/.test(path.basename(file))) packs.push("history");
  if (/newsroom-data/.test(html)) packs.push("newsroom");
  const prefix = file.includes("/") ? "../" : "";
  const delegate = /src="[^"]*language\.js/.test(html) ? " data-i18n-delegate" : "";
  return `<script src="${prefix}wl-i18n.js?v=${readerStamp}" data-i18n-packs="${packs.join(" ")}"${delegate}></script>`;
}
const TAG = /\n?\s*<script src="(?:\.\.\/)?wl-i18n\.js[^"]*"[^>]*><\/script>/;
export function applyToHtml(file, html) {
  const tag = tagFor(file, html.replace(TAG, ""));
  const clean = html.replace(TAG, "");
  const at = clean.search(/<\/head>/i);
  if (at < 0) return html;
  return clean.slice(0, at).replace(/\s*$/, "") + "\n  " + tag + "\n" + clean.slice(at);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const f of publicPages()) {
    const p = path.join(ROOT, f), html = fs.readFileSync(p, "utf8"), next = applyToHtml(f, html);
    if (next !== html) { stale++; if (!check) fs.writeFileSync(p, next); }
  }
  console.log(`bilingual reader: ${stale} page(s) ${check ? "out of date" : "updated"}`);
  if (check && stale) process.exit(1);
}
