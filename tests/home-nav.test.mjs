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

test("every page can reach Home and the five doors in one clear press", () => {
  const missing = [];
  for (const file of htmlFiles(root)) {
    const rel = relative(root, file);
    const html = readFileSync(file, "utf8");
    // site-shell pages render the five-door header; index is Home itself;
    // originals/index.html is a bare redirect to Economy, not a destination.
    if (rel === "index.html" || rel === "originals/index.html" || html.includes("site-shell.js")) continue;
    if (!html.includes("home-nav.js")) missing.push(rel);
  }
  assert.deepEqual(missing, []);
});

test("universal nav offers back, explicit Home and all five doors bilingually", () => {
  const js = readFileSync(join(root, "home-nav.js"), "utf8");
  for (const href of ["index.html", "map.html", "daily-briefing.html", "rights.html", "history.html"])
    assert.ok(js.includes(href), href);
  for (const label of ["الرئيسية", "Home", "رجوع", "Back", "غرفة الحرب الحية", "Live War Room"])
    assert.ok(js.includes(label), label);
});

test("war room header has an explicit Home button", () => {
  const html = readFileSync(join(root, "map.html"), "utf8");
  assert.match(html, /href="index\.html"[^>]*>⌂ الرئيسية</);
  assert.ok(html.includes("home-nav.js"));
});
