"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const registry = require(path.join(__dirname, "..", "site-sections.js"));

const hrefsIn = markup => [...markup.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1]);

test("the homepage paints the primary bar from the section registry", () => {
  const html = read("index.html");
  const primary = html.match(/<div class="wl-nav-scroll" data-nav="primary">([\s\S]*?)<\/div>/)?.[1] || "";
  assert.ok(primary, "primary navigation container exists");
  assert.deepEqual(hrefsIn(primary), registry.pick(registry.PRIMARY_NAV).map(item => item.href));
  for (const item of registry.pick(registry.PRIMARY_NAV)) {
    assert.ok(primary.includes(`lang="en">${item.en.replace(/&/g, "&amp;")}<`), item.en);
  }
  assert.match(html, /<span lang="ar">المزيد<\/span><span lang="en">More<\/span>/);
});

test("the front surface is the five doors plus Shorts, in that order", () => {
  /* The five doors approved 2026-12-17 keep their order. On 2026-12-24 Badr
   * promoted Shorts out of the More menu into the top bar, so the front
   * surface is six entries: nothing already learned moved, and Shorts sits
   * last. Shorts keeps its More-menu entry as well. */
  assert.deepEqual(registry.PRIMARY_NAV, ["home", "map", "daily-briefing", "rights", "history", "shorts"]);
  assert.equal(registry.PRIMARY_NAV.at(-1), "shorts", "Shorts is appended, not inserted");
});

test("the mobile tab bar puts Sections in the centre and keeps the briefing reachable", () => {
  const mobile = read("wl-modern.js");
  const labels = [...mobile.matchAll(/\{k:'\w+',l:\['([^']+)','([^']+)'\]/g)].map(match => match[1]);
  assert.deepEqual(labels, ["الرئيسية", "غرفة الحرب", "الأقسام", "الحقوق", "الموسوعة"],
    "centre slot is Sections, between War Room and Rights");
  assert.match(mobile, /\{k:'grid',l:\['الأقسام','Sections'\],btn:openSheet,cls:'wlm-tab--sections',dialog:'wlmSectionsSheet'/);
  for (const href of ["/map.html", "/section/rights", "/history.html"]) {
    assert.ok(mobile.includes(`h:'${href}'`), href);
  }
  assert.ok(!mobile.includes("h:'/daily-briefing.html'"), "the briefing leaves the tab bar itself");
  // Clean and file routes select the same tab: /map, /map/ and /map.html
  // are War Room, while /news-map.html must not match by suffix and the
  // centre Sections button must not read as the current page there.
  assert.ok(mobile.includes("const page=(path.replace(/\\/+$/,'').split('/').pop()||'').replace(/\\.html$/,'');"));
  assert.match(mobile, /\{k:'map',l:\['غرفة الحرب','War Room'\],h:'\/map\.html',active:page==='map'\}/);
  assert.match(mobile, /active:inSection\|\|page==='sections'/);
  assert.doesNotMatch(mobile, /active:\/map\\\.html\$\/\.test\(path\)/);
  // The sheet opens with the platform features as icon cards (Badr meant
  // features and their branches, not only the news desks), then the desks.
  assert.match(mobile, /registry\.PLATFORM_FEATURES\.map/);
  assert.match(mobile, /ميزات المنصة','Platform features'/);
  assert.ok(mobile.indexOf("ميزات المنصة") < mobile.indexOf("الأقسام الإخبارية وفروعها"),
    "features come before the news desks in the sheet");
  assert.deepEqual(registry.PLATFORM_FEATURES.map(f => f.key),
    ["map", "shorts", "dossiers", "daily-briefing", "mirror", "history", "live-event",
     "promises", "ask", "watchlist", "context-room", "news-map", "countries", "markets"]);
  assert.deepEqual(registry.PLATFORM_FEATURES.find(f => f.key === "history").children,
    ["history-explore", "history-studies", "history-compare", "history-library"]);
  // Every feature shows its real branches inside its card, like the
  // encyclopedia does (Badr, 2026-12-17) — registry keys only, no invented
  // pages, and only four-branch cards span the full row.
  for (const feature of registry.PLATFORM_FEATURES) {
    assert.ok(feature.icon, feature.key + " has an icon");
    assert.ok(registry.item(feature.key).arNote && registry.item(feature.key).enNote, feature.key);
    assert.ok(Array.isArray(feature.children) && feature.children.length >= 2,
      feature.key + " shows its branches");
    for (const child of feature.children) {
      assert.ok(registry.item(child).href, feature.key + " branch " + child + " is a real page");
      assert.notEqual(child, feature.key, feature.key + " branch is not itself");
    }
  }
  assert.deepEqual(registry.PLATFORM_FEATURES.find(f => f.key === "map").children,
    ["news-map", "countries"], "war room branches");
  assert.deepEqual(registry.PLATFORM_FEATURES.find(f => f.key === "dossiers").children,
    ["watchlist", "context-room", "dossier-digest", "dossier-impact"], "dossier branches");
  assert.match(mobile, /feature\.children\|\|\[\]\)\.length>=4\?' wlm-feat--wide'/,
    "only four-branch cards span the full row, the rest stay paired");
  // Shorts is named as Badr calls it and visible without searching.
  assert.equal(registry.item("shorts").ar, "وردلاين شورتس");
  assert.equal(registry.item("daily-briefing").ar, "الإيجاز اليومي");
  // The sheet then lists every news desk with its branches, from the registry only.
  assert.match(mobile, /registry\.NEWS_SECTIONS\.map/);
  assert.match(mobile, /section\.children/);
  assert.match(mobile, /loadRegistry/);
  // ...on the homepage card...
  const html = read("index.html");
  assert.match(html, /home-door home-door--briefing" href="daily-briefing\.html"/);
  assert.match(html, /href="shorts\.html">افتح وردلاين شورتس/, "shorts linked from the homepage");
  // ...and in the More menu, so it never gets lost.
  const more = html.match(/<!--registry:more-->([\s\S]*?)<!--\/registry:more-->/)?.[1] || "";
  assert.ok(hrefsIn(more).includes("daily-briefing.html"), "briefing in the More menu");
  assert.ok(registry.MORE_MENU.includes("daily-briefing"));
});

test("the More menu is one grouped menu holding everything folded away", () => {
  const html = read("index.html");
  const more = html.match(/<!--registry:more-->([\s\S]*?)<!--\/registry:more-->/)?.[1] || "";
  assert.ok(more, "More menu container exists");
  assert.deepEqual(hrefsIn(more), registry.pick(registry.MORE_MENU).map(item => item.href));
  assert.ok(hrefsIn(more).includes("sections.html"), "the sections directory folds into the grouped More menu");
  for (const group of registry.MORE_GROUPS) {
    assert.ok(more.includes(`lang="ar">${group.ar}<`), group.ar);
    assert.ok(more.includes(`lang="en">${group.en.replace(/&/g, "&amp;")}<`), group.en);
  }
  for (const folded of ["dossier/index.html", "mirror.html", "context.html", "dossier/watchlist.html", "shorts.html",
    "promises.html", "ask.html", "rights-cases/index.html", "history-explore.html", "history-studies.html",
    "markets.html", "countries.html", "how-we-edit.html", "about.html"]) {
    assert.ok(hrefsIn(more).includes(folded), folded);
  }
});

test("specialist tools are reachable from one hub and not repeated in mobile navigation", () => {
  const mobile = read("wl-modern.js");
  const hub = read("analysis.html").split('id="tools"')[1];
  for (const route of ["context.html", "balance.html", "impact.html", "mirror.html", "map.html",
    "markets.html", "sources.html", "history.html", "promises.html", "explainers.html", "dossier/watchlist.html"]) {
    assert.ok(hub.includes(`href="${route}"`), route);
    assert.ok(!mobile.includes(`['${route}'`), route);
  }
  assert.doesNotMatch(mobile, /sections=\(\)=>\[/, "wl-modern.js keeps no section list of its own");
  assert.match(mobile, /registry\.NEWS_SECTIONS/, "the sections sheet is painted from the registry");
});

test("More menu stays usable on narrow screens and can scroll", () => {
  const css = read("wrld.css");
  const rule = css.match(/\.wl-more-menu\{([^}]*)\}/)?.[1] || "";
  assert.match(rule, /max-height:min\(72vh,560px\)/);
  assert.match(rule, /overflow-y:auto/);
  assert.match(css, /\.wl-nav-wrap\.mobile-open \.wl-more-menu/);
  assert.match(css, /\.wl-nav-wrap\.is-open \.wl-more-menu/);
});

test("navigation links close both the More menu and the drawer", () => {
  const js = read("site-nav.js");
  assert.match(js, /menu\.classList\.remove\("is-open"\)/);
  assert.match(js, /menu\.addEventListener\("click", event => \{ if \(event\.target\.closest\("a"\)\) close\(\); \}\)/);
  assert.match(js, /function closeDrawer\(\)/);
  assert.match(js, /if \(event\.target\.closest\("a"\)\) closeDrawer\(\)/);
});

test("narrative balance labels source names as coverage indicators, not proof of independence", () => {
  const js = read("home.js");
  assert.doesNotMatch(js, /مصادر مستقلة/);
  assert.match(js, /أسماء مصادر مختلفة/);
  assert.match(js, /تعدد الأسماء وحده لا يثبت استقلال المصادر أو صحة الرواية/);
  assert.doesNotMatch(read("index.html"), /مصادر مستقلة في العينة/);
});
