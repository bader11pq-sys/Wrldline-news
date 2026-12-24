import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../map.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../war-room.js", import.meta.url), "utf8");
const migration = readFileSync(
  new URL("../supabase/migrations/20261217013000_public_war_room_feed.sql", import.meta.url), "utf8");
const css = readFileSync(new URL("../war-room.css", import.meta.url), "utf8");
const signalGuide = readFileSync(
  new URL("../editorial-desk/BREAKING_SIGNAL_ROOM.md", import.meta.url), "utf8");
const deskGuide = readFileSync(
  new URL("../editorial-desk/EDITORIAL_DESK.md", import.meta.url), "utf8");

test("narrow screens wrap the controls instead of scrolling them off the edge", () => {
  // At 320 and 390 the header row and the time bar used to run past the
  // viewport: html clips, so the language switch and the date field were
  // partly unreachable, and at 320 the language switch was off-screen
  // entirely. Wrapping keeps every control inside the width at full size.
  assert.match(css, /\.wr-head\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.wr-timebar\{[^}]*flex-wrap:wrap/);
  assert.doesNotMatch(css, /\.wr-timebar\{[^}]*flex-wrap:nowrap/);
  assert.doesNotMatch(css, /\.wr-timebar\{[^}]*overflow-x:auto/);
  // The legend and the zoom column clear the taller wrapped time bar.
  assert.match(css, /\.wr-legend\{[^}]*bottom:104px/);
  assert.match(css, /\.leaflet-top\.leaflet-left\{[^}]*bottom:104px/);
  // Touch targets keep their size: no shrink rule on the header buttons.
  assert.doesNotMatch(css, /\.wr-head \.wr-btn\{[^}]*transform:scale/);
});

test("war room page is the live map surface", () => {
  assert.match(html, /غرفة الحرب الحية/);
  assert.match(html, /war-room\.js/);
  assert.match(html, /data-layer="rights"/);
  assert.match(html, /data-window="hour"/);
  assert.match(html, /id="wrDay"/);
  // The window chip used to read "today" while the feed window is a rolling
  // 24 hours; the label now states the window it actually applies.
  assert.match(html, /data-window="day"[^>]*data-en="Last 24 hours">آخر 24 ساعة</);
  assert.doesNotMatch(html, /data-window="day"[^>]*>اليوم</);
  assert.match(html, /news-map\.html/);
});

test("war room feed is editorial-only with real coordinates", () => {
  assert.match(migration, /public_war_room_feed/);
  assert.match(migration, /غرفة تحرير وردلاين نيوز/);
  assert.match(migration, /ai_latitude is not null/);
  assert.match(js, /public_war_room_feed/);
  assert.match(js, /setInterval\(load, 60000\)/);
});

test("war room opens on the Arab region, world on demand, no Antarctica", () => {
  assert.match(html, /id="wrWorld"/);
  assert.match(html, /id="wrRegion"/);
  assert.match(js, /REGION_BOUNDS/);
  assert.match(js, /fitBounds\(REGION_BOUNDS/);
  assert.match(js, /maxBounds/);
  // clustering only for near-identical coordinates, no screen-grid cells
  assert.match(js, /const near =/);
  assert.doesNotMatch(js, /latLngToContainerPoint/);
});

test("war room counters show … before the first feed, never a false 0", () => {
  assert.doesNotMatch(html, /data-count="[a-z]+">0</);
  assert.match(html, /data-count="politics">…</);
  assert.match(js, /!state\.loaded \? "…"/);
  assert.match(js, /state\.loaded = true/);
});

test("breaking candidates sit at the top of the sidebar, labelled unconfirmed", () => {
  assert.match(html, /مرشحو العاجل/);
  assert.match(html, /data-en="Breaking candidates"/);
  assert.match(html, /id="wrCandidates"/);
  assert.ok(html.indexOf('id="wrCandidates"') < html.indexOf('id="wrSideTitle"'),
    "candidates section must precede latest changes in the sidebar");
  assert.match(html, /مرشحون قيد الرصد — ليست أخباراً مؤكدة/);
  assert.match(js, /مرشح قيد الرصد — ليس خبراً مؤكداً/);
  assert.match(js, /Candidate under watch — not confirmed news/);
});

test("candidates come from public_breaking_candidates(p_hours), refreshed with the map", () => {
  assert.match(js, /rpc\/public_breaking_candidates/);
  assert.match(js, /p_hours: 24/);
  // load() drives both the map feed and the candidates; the 60s interval drives load()
  assert.match(js, /async function load\(\) \{\s*\n\s*\/\/ Candidates refresh[^\n]*\n\s*loadCandidates\(\);/);
  assert.match(js, /setInterval\(load, 60000\)/);
});

test("absent migration or failed RPC shows the honest quiet state, map unbroken", () => {
  assert.match(html, /غرفة الرصد بانتظار التفعيل/);
  assert.match(js, /غرفة الرصد بانتظار التفعيل/);
  assert.match(js, /Signal room awaiting activation/);
  assert.match(js, /candidatesState = "unavailable"/);
  // candidate failure is caught inside loadCandidates, never thrown into load()
  assert.match(js, /async function loadCandidates\(\) \{[\s\S]*?catch \{[\s\S]*?renderCandidates\(\);/);
  assert.match(js, /لا مرشحين قيد الرصد الآن/);
});

test("candidate card: title, place, time, rising score bar, layer count, grouped signals", () => {
  for (const field of ["title_ar", "title_en", "place_name", "country_code",
    "first_seen_at", "last_seen_at", "layer_count", "signal_count",
    "domain_count", "score", "status", "article_id", "signals",
    "source_name", "source_url", "title", "signal_at", "event_type"]) {
    assert.match(js, new RegExp(field), `war-room.js must read ${field}`);
  }
  assert.match(js, /wr-cand-score-fill/);
  assert.match(js, /role="progressbar"/);
  assert.match(css, /@keyframes wrScoreRise/);
  assert.match(css, /\.wr-cand-score-fill\{[^}]*var\(--score/);
  // signals grouped by named layer, source links only over http(s)
  for (const layer of ["primary", "independent", "silent"]) {
    assert.match(js, new RegExp(`${layer}:\\s*\\{ ar:`));
  }
  assert.match(js, /الطبقة الأولية/);
  assert.match(js, /الطبقة المستقلة/);
  assert.match(js, /الطبقة الصامتة/);
  assert.match(js, /signalGroups\(c\.signals\)/);
  assert.match(js, /\^https\?:\\\/\\\//);
  for (const status of ["watching", "crossing", "ready_for_editor", "published", "dismissed"]) {
    assert.match(js, new RegExp(status), `status ${status} must be labelled`);
  }
});

test("signal room guide covers layers, fingerprint, score, two stages, no auto-publish", () => {
  assert.match(signalGuide, /الطبقة الأولية `primary`/);
  assert.match(signalGuide, /الطبقة المستقلة `independent`/);
  assert.match(signalGuide, /الطبقة الصامتة `silent`/);
  assert.match(signalGuide, /## البصمة/);
  assert.match(signalGuide, /## الدرجة `score`/);
  assert.match(signalGuide, /ليست احتمال صحة/);
  assert.match(signalGuide, /المرحلة الأولى: خبر أولي منشور بعد تحقق تحريري/);
  assert.match(signalGuide, /المرحلة الثانية: تحديثات موقوتة ورفع الدرجة بالتوثيق/);
  assert.match(signalGuide, /لا نشر تلقائياً/);
  assert.match(signalGuide, /كل \*\*٥ دقائق\*\*/);
  assert.match(signalGuide, /زمن الحدث إلى النشر/);
  assert.match(signalGuide, /التصحيحات/);
  assert.match(signalGuide, /public_breaking_candidates\(p_hours\)/);
  assert.match(signalGuide, /غرفة الرصد بانتظار التفعيل/);
  // desk guide points at the signal-room guide
  assert.match(deskGuide, /## غرفة الرصد المتقاطع: مرشحو العاجل/);
  assert.match(deskGuide, /BREAKING_SIGNAL_ROOM\.md/);
});

test("pin colour is severity index, pin size is section, legend explains both", () => {
  assert.match(js, /Severity index \(0-100\), declared rule/);
  assert.match(js, /function severityOf\(it, atMs = Date\.now\(\)\)/);
  for (const band of ["critical", "high", "elevated", "calm"]) assert.match(js, new RegExp(band));
  for (const color of ["#e5484d", "#ff7847", "#e8b64c", "#5b8def"]) assert.match(js, new RegExp(color));
  // size by section, descending politics > rights > economy > tech
  assert.match(js, /politics:\s+\{[^}]*size: 22/);
  assert.match(js, /rights:\s+\{[^}]*size: 20/);
  assert.match(js, /economy:\s+\{[^}]*size: 17/);
  assert.match(js, /tech:\s+\{[^}]*size: 14/);
  assert.match(js, /const sizeOf = it =>/);
  assert.match(js, /iconSize: \[size, size\]/);
  // no section colours left driving pins or sidebar dots
  assert.doesNotMatch(js, /CATS\[catOf\(it\)\]\.color/);
  // section stays in card, chips and sidebar meta; severity shown with score
  assert.match(js, /CATS\[catOf\(it\)\]\.ar/);
  assert.match(html, /data-layer="politics"/);
  assert.match(html, /wr-legend/);
  assert.match(html, /مؤشر الخطورة/);
  assert.match(html, /data-en="Severity"/);
  assert.match(html, /حجم النقطة = القسم/);
  assert.match(html, /Pin size = section/);
  assert.match(css, /\.wr-legend\{/);
  // declared rule also in the reader-opened knowledge reference
  assert.match(html, /لون النقطة في غرفة الحرب هو مؤشر خطورة الخبر لا قسمه/);
  assert.match(html, /Pin colour in the war room is the story severity index/);
  // feed carries event_type + risk_level for the index
  const feed = readFileSync(new URL(
    "../supabase/migrations/20261217093000_war_room_feed_event_type.sql", import.meta.url), "utf8");
  assert.match(feed, /event_type text, risk_level text/);
  assert.match(feed, /a\.ai_event_type, a\.ai_risk_level/);
});

test("cluster click lists its stories sorted by severity then time", () => {
  assert.match(js, /function clusterCard\(group, ref\)/);
  assert.match(js, /bindPopup\(clusterCard\(group, ref\), popupOpts\(360\)\)/);
  // no zoom-only cluster click that strands same-city stories
  assert.doesNotMatch(js, /Math\.min\(map\.getZoom\(\) \+ 2, 7\)/);
  assert.match(js, /b\.sev\.score - a\.sev\.score/);
  assert.match(js, /Date\.parse\(b\.it\.published_at/);
  assert.match(js, /أخبار هنا/);
  assert.match(js, /stories here/);
  assert.match(js, /wr-cluster-list/);
  assert.match(css, /\.wr-cluster-list\{[^}]*max-height:52vh;overflow-y:auto/);
});

test("severity fades with time by the declared decay, original kept in card", () => {
  assert.match(js, /DECAY_FULL_HOURS = 1, DECAY_HALF_LIFE_HOURS = 6/);
  assert.match(js, /Math\.pow\(0\.5, \(ageHours - DECAY_FULL_HOURS\) \/ DECAY_HALF_LIFE_HOURS\)/);
  assert.match(js, /return \{ score, original, ageHours, factor, \.\.\.band \}/);
  assert.match(js, /الأصلية/);
  assert.match(js, /original/);
  // past day decays as of its end, live windows as of now
  assert.match(js, /const decayRef = \(\) => state\.day/);
  // legend + knowledge explain the fade in both languages
  assert.match(html, /الخطورة تخفت مع الوقت: كاملة ساعة ثم تنتصف كل 6 ساعات/);
  assert.match(html, /Severity fades with time: full for 1h, then halves every 6h/);
  assert.match(html, /المؤشر يخفت مع الوقت لا يبقى محفوظاً/);
  assert.match(html, /fades with time rather than staying frozen/);
  const knowledge = readFileSync(new URL("../content/knowledge/page-map.json", import.meta.url), "utf8");
  assert.match(knowledge, /يخفت مع الوقت/);
  assert.match(knowledge, /fades with time/);
  // worked example pinned: original 80 -> 80/40/20/~6 at 1/7/13/24h
  const factor = h => h <= 1 ? 1 : Math.pow(0.5, (h - 1) / 6);
  assert.equal(Math.round(80 * factor(1)), 80);
  assert.equal(Math.round(80 * factor(7)), 40);
  assert.equal(Math.round(80 * factor(13)), 20);
  assert.equal(Math.round(80 * factor(24)), 6);
});

test("cluster popup is navy/gold with readable titles above the chips", () => {
  // root cause pinned: .wr-card a paints navy blocks, so cluster titles
  // must clear that background and use light text, never navy on navy
  assert.match(css, /\.wr-card\.wr-cluster-card \.wr-cluster-list li a\{background:transparent!important;color:#eef3fb!important/);
  assert.doesNotMatch(css, /\.wr-cluster-list a\{color:#0d2447/);
  assert.match(css, /\.leaflet-popup\.wr-popup \.leaflet-popup-content-wrapper\{background:#0d1d36!important/);
  assert.match(css, /\.leaflet-popup-pane\{z-index:950\}/);
  assert.match(css, /\.leaflet-popup\.wr-popup a\.leaflet-popup-close-button\{[^}]*var\(--wr-gold\)/);
  assert.match(css, /\.wr-cluster-card h3\{[^}]*color:#fff/);
  assert.match(js, /autoPanPaddingTopLeft: \[12, 96\]/);
  // controls are siblings of #warMap (z 800) and paint above any popup
  // inside it, so they must step aside while a popup is open
  assert.match(js, /popupopen.*wr-popup-open/);
  assert.match(css, /body\.wr-popup-open \.wr-controls/);
  // war-room.css loads after wl-modern.css under a fresh version string,
  // so no stale cached sheet can serve the pre-fix rules
  assert.ok(html.indexOf("wl-modern.css") < html.indexOf("war-room.css?v=20261217-visual-fix2"));
});

test("narrow map: one tap opens the cluster list, legend reads whole", () => {
  // a tap must not read as double-tap zoom on narrow screens
  assert.match(js, /const narrowMap = \(\) => window\.matchMedia\("\(max-width: 860px\)"\)\.matches/);
  assert.match(js, /doubleClickZoom: !narrowMap\(\)/);
  assert.match(js, /map\.doubleClickZoom\.disable\(\)/);
  // root cause pinned: auto-pan moveend re-rendered markers and removing
  // the popup's marker closed the popup, so rendering waits while open
  assert.match(js, /map\.on\("autopanstart", \(\) => \{ state\.popupOpen = true; \}\)/);
  assert.match(js, /if \(state\.popupOpen\) \{ state\.renderPending = true; return; \}/);
  assert.match(js, /if \(state\.renderPending\) \{ state\.renderPending = false; render\(\); \}/);
  // narrow popup: fits the map, small auto-pan padding, no forced big pan
  assert.match(js, /autoPanPaddingTopLeft: \[8, 12\], autoPanPaddingBottomRight: \[8, 12\]/);
  assert.match(js, /Math\.min\(maxWidth, map\.getSize\(\)\.x - 24\)/);
  assert.match(css, /\.wr-cluster-list\{max-height:40dvh\}/);
  assert.match(css, /\.wr-card\{width:min\(320px,calc\(100vw - 76px\)\)\}/);
  // legend wraps whole, clear of the bottom-left zoom buttons: physical
  // 56px gutter, no nowrap scroll row to clip at the left edge
  // inset-inline:auto FIRST: after left/right it reset both to auto and
  // the legend tail slid back under the zoom buttons (Pages check)
  assert.match(css, /\.wr-legend\{inset-inline:auto;left:56px;right:8px;bottom:104px;max-width:none;flex-wrap:wrap;overflow:visible/);
  assert.match(css, /\.wr-legend-decay\{white-space:normal\}/);
  assert.match(css, /\.leaflet-top\.leaflet-left\{top:auto;bottom:104px;left:8px\}/);
  // fresh version strings so no cached pre-fix sheet/script is served
  assert.match(html, /war-room\.css\?v=20261217-visual-fix2/);
  assert.match(html, /war-room\.js\?v=20261217-quake-ar/);
});

test("region/world buttons clear of zoom, unclipped, RTL and LTR, wide and narrow", () => {
  // root cause pinned: inset-inline-end put the buttons on the physical
  // left in RTL, under Leaflet's top-left zoom column which paints above
  // the z-800 overlays; anchoring is physical now, beside that column
  assert.match(css, /\.wr-viewbtns\{top:12px;inset-inline:auto;left:56px;right:auto;width:max-content;max-width:calc\(100% - 68px\)\}/);
  assert.match(css, /\.wr-viewbtns \.wr-chip\{flex:none;white-space:nowrap\}/);
  // LTR wide: buttons at the free right edge, section chips shifted
  // right of the zoom column they used to collide with
  assert.match(css, /\[dir="ltr"\] \.wr-viewbtns\{left:auto;right:12px\}/);
  assert.match(css, /\[dir="ltr"\] \.wr-controls\{inset-inline-start:56px\}/);
  // chip row can never grow under the region/world buttons
  assert.match(css, /\.wr-controls\{max-width:min\(720px,calc\(100% - 248px\)\)\}/);
  // narrow: zoom is bottom-left, buttons below the chip row at the
  // physical right edge in both directions, chip row scrolls full width
  assert.match(css, /@media\(max-width:860px\)\{\n\.wr-controls\{max-width:none\}\n\[dir="ltr"\] \.wr-controls\{inset-inline-start:8px\}\n\.wr-viewbtns\{top:50px;left:auto;right:8px;max-width:calc\(100% - 16px\)\}\n\}/);
  // the fix block must come after the rules it overrides, and ship under
  // a fresh version string so no cached pre-fix sheet is served
  assert.ok(css.indexOf("left:56px;right:auto") > css.indexOf(".wr-viewbtns{top:50px;inset-inline-end:8px}"));
  assert.match(html, /war-room\.css\?v=20261217-visual-fix2/);
});

test("selected view/scope reads gold, sections icon stays light", () => {
  // initial state in HTML: map view + region scope are the open ones
  assert.match(html, /class="wr-btn is-active"[^>]*data-view-btn="map" aria-pressed="true"/);
  assert.match(html, /data-view-btn="side" aria-pressed="false"/);
  assert.match(html, /class="wr-chip is-active" id="wrRegion"[^>]*aria-pressed="true"/);
  assert.match(html, /id="wrWorld"[^>]*aria-pressed="false"/);
  // tapping updates class + aria-pressed for both pairs
  assert.match(js, /const setScope = name =>/);
  assert.match(js, /setScope\("region"\)/);
  assert.match(js, /setScope\("world"\)/);
  assert.match(js, /const syncViewBtns = \(\) =>/);
  assert.match(js, /syncViewBtns\(\);\n    setTimeout\(\(\) => map\.invalidateSize\(\), 60\);/);
  // gold fill + navy bold = selected; inactive scope label stays readable
  assert.match(css, /\.wr-tabs \.wr-btn\.is-active\{background:linear-gradient\(180deg,var\(--gold-strong\),var\(--wr-gold\)\);[^}]*color:#0d1d36;font-weight:800/);
  assert.match(css, /\.wr-viewbtns \.wr-chip\.is-active\{background:linear-gradient\(180deg,var\(--gold-strong\),var\(--wr-gold\)\);[^}]*color:#0d1d36;font-weight:800;opacity:1/);
  assert.match(css, /\.wr-viewbtns \.wr-chip\[aria-pressed="false"\]\{opacity:\.78\}/);
  // root cause pinned: war room redefines --gold-soft dark, so the
  // sections grid icon must use explicit cream, never that variable;
  // its active state still flips to navy on gold
  const modern = readFileSync(new URL("../wl-modern.css", import.meta.url), "utf8");
  assert.match(modern, /\.wlm-tab--sections svg\{[^}]*color:#f2e6cc/);
  assert.doesNotMatch(modern, /\.wlm-tab--sections svg\{[^}]*var\(--gold-soft/);
  assert.match(modern, /\.wlm-tab--sections\.is-active svg\{background:var\(--gold,#a97f35\);color:var\(--navy,#0d1a2b\)\}/);
  // fresh version strings so no cached pre-fix sheet/script is served
  assert.match(html, /wl-modern\.css\?v=20261221-files1/);
  assert.match(html, /war-room\.css\?v=20261217-visual-fix2/);
  assert.match(html, /war-room\.js\?v=20261217-quake-ar/);
});

test("time window reads gold, chip row hints sideways scroll", () => {
  // initial state in HTML: the week window is the open one, gold-filled
  assert.match(html, /class="wr-chip is-active" data-window="week" aria-pressed="true"/);
  assert.match(html, /data-window="hour" aria-pressed="false"/);
  // tapping updates class + aria-pressed; picking a day clears the choice
  assert.match(js, /const syncWindowBtns = \(\) =>/);
  assert.match(js, /const active = !state\.day && b\.dataset\.window === state\.window/);
  assert.match(js, /syncWindowBtns\(\);\n    load\(\);/);
  assert.match(js, /state\.day = e\.target\.value \|\| null; syncWindowBtns\(\); load\(\);/);
  // same gold fill + navy bold as Map/Region; inactive label readable
  assert.match(css, /\.wr-timebar \.wr-chip\.is-active\{background:linear-gradient\(180deg,var\(--gold-strong\),var\(--wr-gold\)\);[^}]*color:#0d1d36;font-weight:800;opacity:1/);
  assert.match(css, /\.wr-timebar \.wr-chip\[aria-pressed="false"\]\{opacity:\.78\}/);
  // scroll hint: chevron at the inline-end edge, narrow only, shown
  // only while chips remain past the edge (RTL scrollLeft is negative)
  assert.match(html, /class="wr-controls-more" id="wrControlsMore" aria-label=/);
  assert.match(css, /\.wr-controls-more\{display:none\}/);
  assert.match(css, /@media\(max-width:860px\)\{\n\.wr-controls-more\{position:absolute;z-index:801;top:8px;inset-inline-end:8px;[^}]*cursor:pointer;opacity:0/);
  assert.match(css, /\.wr-controls-more\.is-visible\{opacity:1\}/);
  assert.match(css, /\[dir="ltr"\] \.wr-controls-more svg\{transform:scaleX\(-1\)\}/);
  assert.match(js, /const remaining = chipsRow\.scrollWidth - chipsRow\.clientWidth - Math\.abs\(chipsRow\.scrollLeft\)/);
  assert.match(js, /chipsMore\.classList\.toggle\("is-visible", remaining > 2\)/);
  assert.match(js, /chipsRow\.addEventListener\("scroll", syncChipsMore, \{ passive: true \}\)/);
  // fresh version strings so no cached pre-fix sheet/script is served
  assert.match(html, /war-room\.css\?v=20261217-visual-fix2/);
  assert.match(html, /war-room\.js\?v=20261217-quake-ar/);
});
