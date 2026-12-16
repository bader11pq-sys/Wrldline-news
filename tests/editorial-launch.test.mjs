import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (name) => fs.readFileSync(new URL(name, new URL("../", import.meta.url)), "utf8");
const story = "/originals/saudi-ports-2025.html";
const dossier = "/dossier/opec-plus-december-2026.html";

test("section branches are subsections, not single articles; the ports story stays reachable from economy dashboards", () => {
  const focus = read("sections.html");
  for (const target of ["dossier/index.html", "dossier/watchlist.html"]) {
    assert.ok(focus.includes(`href="${target}"`), target);
  }
  assert.ok(!focus.includes('href="originals/saudi-ports-2025.html"'), "a single article is not a section branch");
  assert.ok(!focus.includes('href="context.html#ai-governance"'), "a single background topic is not a section branch");
  assert.ok(read("economy.html").includes('href="originals/saudi-ports-2025.html"'), "ports story reachable from economy dashboards");
  assert.ok(read("dossier/index.html").includes('href="/originals/saudi-ports-2025.html"'), "ports story reachable from dossiers");
  assert.ok(!focus.includes('href="originals/index.html"'), "the retired originals desk is not linked");
  assert.match(read("originals/index.html"), /url=\/section\/economy/, "the old desk redirects to economy");
  assert.match(read("analysis.html"), /href="dossier\/watchlist\.html"/);
  for (const href of [story]) {
    assert.ok(read("sitemap.xml").includes(`<loc>https://al-ghaib.us.ci${href}</loc>`));
  }
});

test("the shipping original uses separate denominators and reproduces the published shares from its CSV", () => {
  const csv = read("originals/saudi-ports-2025.csv").trim().split("\n").slice(1)
    .map((line) => line.split(",")).map(([year, table, metric, port, volume, total]) =>
      ({ year, table, metric, port, volume: Number(volume), total: Number(total) }));
  const inbound = csv.filter(({ metric }) => metric === "inbound_containers");
  const handled = csv.filter(({ metric }) => metric === "handled_teu");
  assert.deepEqual(inbound.map(({ table, total }) => [table, total]), [["4-1", 1953780], ["4-1", 1953780]]);
  assert.deepEqual(handled.map(({ table, total }) => [table, total]), [["3-1", 9080153], ["3-1", 9080153]]);
  const html = read(story.slice(1));
  const englishNumber = Intl.NumberFormat("en-US");
  const asPercent = (n, total) => `${(100 * n / total).toFixed(1)}%`;
  for (const { volume, total } of csv) {
    assert.ok(html.includes(englishNumber.format(volume)));
    assert.ok(html.includes(englishNumber.format(total)));
    assert.ok(html.includes(asPercent(volume, total)));
  }
  const combined = inbound.reduce((sum, { volume }) => sum + volume, 0);
  assert.ok(html.includes(englishNumber.format(combined)));
  assert.ok(html.includes(asPercent(combined, inbound[0].total)));
  assert.match(html, /www\.stats\.gov\.sa\/[^"]+2025\+EN\.xlsx/);
  assert.match(html, /href="\/originals\/saudi-ports-2025\.csv" download/);
});
