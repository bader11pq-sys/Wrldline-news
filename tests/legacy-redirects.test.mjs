import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const REDIRECTS = {
  "encyclopedia.html": "/history.html",
  "dossiers.html": "/dossier/",
  "history-mirror.html": "/mirror.html",
  "brief.html": "/daily-briefing.html"
};

test("legacy 404 paths are bare redirects (meta refresh + JS + canonical + visible link)", () => {
  for (const [file, target] of Object.entries(REDIRECTS)) {
    const html = readFileSync(join(root, file), "utf8");
    assert.ok(html.includes(`<meta http-equiv="refresh" content="0; url=${target}">`), file);
    assert.ok(html.includes(`location.replace("${target}")`), file);
    assert.ok(html.includes(`<link rel="canonical" href="https://al-ghaib.us.ci${target}">`), file);
    assert.ok(html.includes(`<a href="${target}">`), file);
  }
});

test("legacy redirects are noindex and carry no conflicting hreflang or structured data", () => {
  for (const [file, target] of Object.entries(REDIRECTS)) {
    const html = readFileSync(join(root, file), "utf8");
    assert.match(html, /<meta name="robots" content="noindex,follow">/, file);
    assert.doesNotMatch(html, /rel="alternate"[^>]*hreflang=/i, `${file}: redirect must not declare hreflang`);
    assert.doesNotMatch(html, /application\/ld\+json/i, `${file}: redirect must not carry destination structured data`);
    assert.ok(html.includes(`<link rel="canonical" href="https://al-ghaib.us.ci${target}">`), file);
  }
});

test("no source file links to the legacy wrong paths", () => {
  const skipDir = name => name === ".git" || name === "node_modules" || name === "vendor";
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (skipDir(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(html|js|mjs|cjs|json|xml|md|css)$/.test(name)) files.push(path);
    }
  })(root);
  const offenders = [];
  for (const file of files) {
    const rel = relative(root, file);
    if (rel in REDIRECTS || rel === "tests/legacy-redirects.test.mjs" || rel === "tests/home-nav.test.mjs") continue;
    if (/^history-[^/]*\.js$/.test(rel) || rel.includes("i18n")) continue;
    // site-sections.js lists the redirect pages themselves in UNLISTED_PAGES.
    const text = readFileSync(file, "utf8").split("\n")
      .filter(line => !/path: "(encyclopedia|dossiers|history-mirror|brief)\.html"/.test(line)).join("\n");
    for (const wrong of Object.keys(REDIRECTS)) {
      if (text.includes(wrong)) offenders.push(`${rel} -> ${wrong}`);
    }
  }
  assert.deepEqual(offenders, []);
});
