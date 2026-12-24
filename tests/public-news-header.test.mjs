/* Guards the narrow-screen header fix for the Worker's public pages.
 * These are static checks: the layout itself was verified in a browser. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(ROOT, "public-news.css"), "utf8");
const worker = fs.readFileSync(path.join(ROOT, "cloudflare/workers/wrldline-public/worker.js"), "utf8");

test("the public-news header fixes the account label and the nav column below 760px", () => {
  const at = css.indexOf("@media(max-width:760px)");
  assert.ok(at > 0, "a 760px block exists");
  const next = css.indexOf("@media", at + 10);
  const rule = css.slice(at, next > at ? next : at + 700);
  assert.match(rule, /\.public-news-header \.wl-account\{[^}]*font-size:12px/, "account label stays visible");
  assert.match(rule, /\.public-news-header \.public-news-nav\{[^}]*flex:1 0 100%/, "nav becomes a full-width row");
  assert.match(rule, /\.public-news-header \.wl-masthead\{flex-wrap:wrap\}/, "masthead may wrap");
});

test("the narrow-screen rules do not reach the site shell", () => {
  const at = css.indexOf("@media(max-width:760px)");
  const next = css.indexOf("@media", at + 10);
  const rule = css.slice(at, next > at ? next : at + 700);
  for (const line of rule.split("\n")) {
    if (line.includes("{") && !line.trim().startsWith("/*") && !line.trim().startsWith("@media")) {
      assert.match(line, /public-news-header/, `scoped rule: ${line.trim().slice(0, 60)}`);
    }
  }
});

test("the public-news stylesheet link is versioned so the fix reaches readers", () => {
  // The exact stamp moves whenever the stylesheet changes; what must hold is
  // that the link carries a version at all, or a seven-day cache hides the fix.
  assert.match(worker, /public-news\.css\?v=[0-9]{8}-[a-z0-9-]+/);
});
