import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const worker = fs.readFileSync(path.join(ROOT, "cloudflare/workers/wrldline-public/worker.js"), "utf8");

test("the economy desk gets its own event-file block, gated on the section slug", () => {
  assert.match(worker, /section\.slug === "economy" \?/, "economy block must be conditional on the slug");
  const block = worker.split('section.slug === "economy" ?')[1].split('</section>` : ""}')[0];
  const hrefs = [...block.matchAll(/href="(\/dossier\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 3, "expected the three economy event files");
  for (const href of hrefs) {
    if (href === "/dossier/") continue;
    assert.ok(fs.existsSync(path.join(ROOT, href.replace(/^\//, ""))), `${href} is not a built dossier page`);
  }
});

test("other desks are not given files they do not have", () => {
  const block = worker.split('section.slug === "economy" ?')[1].split('</section>` : ""}')[0];
  for (const other of ["rights-cases", "history-", "country.html"]) {
    assert.ok(!block.includes(other), `economy block must not borrow ${other}`);
  }
});
