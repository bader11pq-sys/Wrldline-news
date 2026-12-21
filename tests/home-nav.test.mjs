import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
function htmlFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name === "node_modules" || name.startsWith(".")) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? htmlFiles(path) : name.endsWith(".html") ? [path] : [];
  });
}

test("every page can reach Home and the sections panel in one clear press", () => {
  const missing = [];
  for (const file of htmlFiles(root)) {
    const rel = relative(root, file);
    const html = readFileSync(file, "utf8");
    // site-shell pages render the five-door header; index is Home itself and
    // admin.html is the authenticated editor page, documented in site-sections.js
    // as deliberately outside reader navigation.
    // map.html carries the same wl-modern tab bar; 404.html is a standalone
    // error page and article.html is a legacy redirect. originals/index.html
    // and the legacy encyclopedia/dossiers/history-mirror pages are redirects.
    if (rel === "index.html" || rel === "map.html" || rel === "404.html" || rel === "article.html" ||
        rel === "originals/index.html" || rel === "admin.html" || rel === "preview/index.html" ||
        ["encyclopedia.html", "dossiers.html", "history-mirror.html", "brief.html"].includes(rel) ||
        html.includes("site-shell.js")) continue;
    if (!html.includes("home-nav.js")) missing.push(rel);
  }
  assert.deepEqual(missing, []);
});

test("universal nav offers back, explicit Home and the one shared sections sheet", () => {
  const js = readFileSync(join(root, "home-nav.js"), "utf8");
  for (const label of ["الرئيسية", "Home", "رجوع", "Back", "الأقسام", "Sections"])
    assert.ok(js.includes(label), label);
  // No private menu of its own: the button delegates to the wl-modern sheet
  // (platform features + news desks) the homepage centre button opens.
  assert.match(js, /WLModern\.openSections/);
  assert.match(js, /__wlModernSheetOnly/);
  assert.doesNotMatch(js, /const DOORS/);
  const modern = readFileSync(join(root, "wl-modern.js"), "utf8");
  assert.match(modern, /window\.WLModern=\{openSections:openSheet/);
  assert.match(modern, /ميزات المنصة/);
  assert.match(modern, /الأقسام الإخبارية وفروعها/);
});

test("war room header has an explicit Home button and the homepage tab bar", () => {
  const html = readFileSync(join(root, "map.html"), "utf8");
  const index = readFileSync(join(root, "index.html"), "utf8");
  assert.match(html, /href="index\.html"[^>]*>⌂ الرئيسية</);
  // Same wl-modern build as the homepage, so the centre Sections button
  // opens the identical panel; no second home-nav menu on this page.
  const version = index.match(/wl-modern\.js\?v=([^"]+)/)[1];
  assert.ok(html.includes(`wl-modern.js?v=${version}`), version);
  assert.ok(html.includes(`wl-modern.css?v=${version}`), version);
  assert.ok(!html.includes("home-nav.js"));
});
