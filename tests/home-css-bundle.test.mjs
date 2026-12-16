import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { SOURCES, OUTPUT, bundle } from "../scripts/build-home-css.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("homepage stylesheet bundle matches its nine sources byte for byte", () => {
  const committed = fs.readFileSync(path.join(ROOT, OUTPUT), "utf8");
  assert.equal(committed, bundle(), `${OUTPUT} is stale; run node scripts/build-home-css.mjs`);
});

test("the bundle keeps the original cascade order and is minified", () => {
  const committed = fs.readFileSync(path.join(ROOT, OUTPUT), "utf8");
  assert.ok(
    committed.includes(`Sources in order: ${SOURCES.join(", ")}`),
    "bundle header must list sources in cascade order"
  );
  const sourceBytes = SOURCES.reduce((total, name) => total + fs.statSync(path.join(ROOT, name)).size, 0);
  assert.ok(Buffer.byteLength(committed) < sourceBytes, "minified bundle must be smaller than its sources");
  assert.ok(committed.includes(".wl-front-group-heading"), "front-page group styles must survive minification");
});

test("the homepage loads one stylesheet bundle instead of nine blocking files", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const head = html.slice(0, html.indexOf("</head>"));
  assert.match(head, /<link rel="stylesheet" href="home\.bundle\.css\?v=/);
  for (const name of SOURCES) {
    assert.ok(!head.includes(`href="${name}`), `index.html must not link ${name} directly`);
    assert.ok(!head.includes(`href="/${name}`), `index.html must not link /${name} directly`);
  }
});

test("the homepage top bar is the five doors and section pages stay reachable", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(html, /href="\/section\/politics"/);
  assert.match(html, /href="\/section\/economy"/);
  const start = html.indexOf('<nav class="wl-container wl-nav"');
  assert.ok(start > 0, "the homepage must render the top navigation bar");
  const bar = html.slice(start, html.indexOf('<div class="wl-nav-more">', start));
  for (const door of ["index.html", "map.html", "daily-briefing.html", "/section/rights", "history.html"]) {
    assert.ok(bar.includes(`href="${door}"`), `the war-room door ${door} is in the top bar`);
  }
  assert.ok(!bar.includes("/section/politics"), "desks fold into the grouped More menu, not the top bar");
});
