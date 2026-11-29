import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT, START, END, loadAll, validate, KnowledgeError, withKnowledge } from "../scripts/knowledge-lib.mjs";

const require = createRequire(import.meta.url);
const registry = require("../site-sections.js");
const AR = /[\u0600-\u06FF]/;
const docs = loadAll();

test("every reference module validates and is bilingual", () => {
  assert.ok(docs.length >= 40, `expected at least 40 modules, found ${docs.length}`);
  for (const doc of docs) {
    assert.ok(AR.test(doc.title[0]), `${doc.key}: Arabic title`);
    assert.ok(!AR.test(doc.title[1]), `${doc.key}: English title has no Arabic`);
    for (const ref of doc.refs) assert.match(ref.u, /^https:\/\//, `${doc.key}: https reference`);
    assert.equal(new Set(doc.refs.map((r) => r.u)).size, doc.refs.length, `${doc.key}: unique references`);
  }
});

test("every /section desk has an in-depth guide page", () => {
  const slugs = new Set();
  const walk = (items) => items.forEach((item) => {
    const m = /^\/section\/([a-z]+)$/.exec(item.href || "");
    if (m) slugs.add(m[1]);
    if (item.children) walk(item.children);
  });
  walk(registry.NEWS_SECTIONS);
  assert.ok(slugs.size >= 12);
  for (const slug of slugs) {
    assert.ok(docs.some((d) => d.page === `desk-${slug}.html`), `guide for ${slug}`);
    assert.ok(fs.existsSync(path.join(ROOT, `desk-${slug}.html`)), `page for ${slug}`);
  }
});

test("each target page carries exactly one up-to-date block inside <main>", () => {
  for (const doc of docs) {
    const html = fs.readFileSync(path.join(ROOT, doc.page), "utf8");
    assert.equal(html.split(START).length - 1, 1, `${doc.page}: one block`);
    const end = html.indexOf(END);
    assert.ok(end > 0 && end < html.lastIndexOf("</main>"), `${doc.page}: block inside main`);
    assert.equal(withKnowledge(html, doc.page), html, `${doc.page}: block is current`);
  }
});

test("validation rejects Arabic in English fields and plain-http references", () => {
  const base = structuredClone(docs[0]);
  const arabicEnglish = structuredClone(base);
  arabicEnglish.title = [base.title[0], base.title[0]];
  assert.throws(() => validate(arabicEnglish, "x.json"), KnowledgeError);
  const insecure = structuredClone(base);
  insecure.refs[0].u = insecure.refs[0].u.replace("https://", "http://");
  assert.throws(() => validate(insecure, "x.json"), KnowledgeError);
});
