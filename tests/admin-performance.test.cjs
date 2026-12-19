"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("editor panel renders a capped story list with debounced search", () => {
  const admin = read("admin.js");
  assert.match(admin, /articleListLimit=50/);
  assert.match(admin, /rows\.slice\(0,articleListLimit\)/);
  assert.match(admin, /articleSearchTimer=setTimeout/);
  assert.match(admin, /loadArticlesBusy/);
  assert.match(admin, /loadOpsBusy/);
});

test("editor panel does not load reader chrome or bare font CSS", () => {
  const html = read("admin.html");
  assert.doesNotMatch(html, /home-nav\.js/);
  assert.doesNotMatch(html, /site-enhancements\.js/);
  assert.doesNotMatch(html, /share\.js/);
  assert.doesNotMatch(html, /fonts\.googleapis\.com"/);
});

test("language translator memoizes instead of rescanning keys per text node", () => {
  const lang = read("language.js");
  assert.match(lang, /translateCache=new Map\(\)/);
  assert.match(lang, /arPrefixKeys/);
  assert.doesNotMatch(lang, /Object\.keys\(AR_EN\)\.filter\(k=>trimmed\.startsWith/);
});
