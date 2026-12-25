import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { hash, norm } from "../scripts/i18n-hash.mjs";

const engine = readFileSync(new URL("../wl-i18n.js", import.meta.url), "utf8");


test("build hash matches the browser engine hash", () => {
  const src = engine.match(/function norm\(s\) \{[\s\S]*?\n  \}\n|function hash\(s\) \{[\s\S]*?\n  \}\n/g);
  assert.ok(src && src.length >= 1);
  const ctx = {};
  vm.runInNewContext(engine.match(/function hash\(s\) \{[\s\S]*?\n  \}\n/)[0] + "this.h = hash;", ctx);
  for (const s of ["التاريخ", "موسوعة التاريخ · WRLDLINE", "١٢٣ سنة", norm("  نص   تجريبي ")]) assert.equal(ctx.h(s), hash(s));
});

test("every English pack entry is Arabic to non-Arabic and packs carry no duplicates", () => {
  const AR = /[\u0600-\u06FF]/;
  for (const f of readdirSync(new URL("../i18n/en/", import.meta.url)).filter(n => n.endsWith(".json"))) {
    const rows = JSON.parse(readFileSync(new URL(`../i18n/en/${f}`, import.meta.url), "utf8"));
    const seen = new Set();
    assert.ok(rows.length > 500, f);
    for (const [ar, en] of rows) {
      assert.ok(AR.test(ar), `${f}: ${ar}`);
      assert.ok(!AR.test(en), `${f}: ${en}`);
      assert.ok(!seen.has(norm(ar)), `${f} duplicate: ${ar}`);
      seen.add(norm(ar));
    }
  }
});

test("public pages load the bilingual reader before page scripts", () => {
  for (const page of ["index.html", "history.html", "country.html", "daily-briefing.html", "sections.html"]) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    assert.match(html, /<script src="wl-i18n\.js(?:\?v=[a-z0-9]+)?" data-i18n-packs="[a-z ]+"/, page);
  }
});
