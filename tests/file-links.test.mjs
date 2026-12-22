import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const links = require("../file-links.js");

const exists = (href) => fs.existsSync(path.join(ROOT, href.replace(/^\//, "")));

test("every case-file link points at a real published case page", () => {
  const entries = Object.entries(links.CASE_FILES);
  assert.ok(entries.length >= 6, "expected at least the six verified cases");
  for (const [slug, href] of entries) {
    assert.match(href, /^\/rights-cases\/[a-z0-9-]+\.html$/, `${slug} has an unexpected href`);
    assert.ok(exists(href), `${href} does not exist in the repo`);
  }
});

test("the three event cards with a published case file map to their own slug", () => {
  assert.equal(links.caseFileFor("egypt-press-freedom-2026-11"), "/rights-cases/egypt-press-freedom-2026-11.html");
  assert.equal(links.caseFileFor("gaza-children-rights-2026-11"), "/rights-cases/gaza-children-rights-2026-11.html");
  assert.equal(links.caseFileFor("sudan-civilian-drone-attacks-2026-11"), "/rights-cases/sudan-civilian-drone-attacks-2026-11.html");
});

test("a card without a verified case file gets no link", () => {
  assert.equal(links.caseFileFor("riyadh-missile-debris-yemen-escalation-2026-12-04"), null);
  assert.equal(links.caseFileFor("not-a-real-slug"), null);
  assert.equal(links.caseFileFor(""), null);
});

test("desk file links point at built dossier pages only", () => {
  const files = links.deskFilesFor("economy");
  assert.equal(files.length, 3);
  for (const file of files) {
    assert.match(file.href, /^\/dossier\/[a-z0-9-]+\.html$/);
    assert.ok(exists(file.href), `${file.href} is not a built dossier page`);
    assert.ok(file.ar && file.en, "each desk file needs an Arabic and an English label");
  }
  assert.deepEqual(links.deskFilesFor("sports"), []);
});
