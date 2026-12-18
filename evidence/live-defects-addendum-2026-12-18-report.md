# Live defects addendum — 2026-12-18

Patch: `evidence/live-defects-addendum-2026-12-18.patch`
Size: 315868 bytes
SHA-256: `12f52d9fcb47116e0bbe5568c519467b63b4137edc65eb3c817cf7ef9b6b4f0e`
Applies on top of `evidence/live-defects-pass.patch` (previous six-defect pass).

Combined patch from main `af8193e` (all eight defects):
`evidence/full-working-tree-addendum-2026-12-18.patch`, 356345 bytes,
SHA-256 `e434ad971988e0ee266bb5a68e835d0f97cdbc3545f5bf26ad1be484323106b3`.

No deploy, no push to main, no database migration applied.

## Defect 7 — sources display

Observed live before change:

- `/news/b4b5eaea-a61f-46d7-8112-ed38d93d7394` trust panel showed
  `المصدر الأصلي / WRLDLINE NEWS` linking to `arabnews.com`; evidence and
  claims were empty. The string `Sky News Arabia` was not present at recheck.
- Homepage and daily briefing cards/systemically showed `WRLDLINE NEWS` (or
  other stored labels) next to external publisher links.
- `public_home_news_recent_v3`/trust RPC store `source_name = WRLDLINE NEWS`
  for editorial originals, `url = editorial-...`, `source_url = <publisher>`,
  `verification = multi`, `verification_source_count = 2`.

Resolution:

- Display names are derived from the URL actually linked when the stored label
  is the editorial desk name, generic, or a known outlet that disagrees with
  the link domain; duplicate entries are collapsed; each name is rendered
  beside its own URL.
- Added forward-compatible support for an optional `sources` list (article
  page, homepage reader, trust panel, daily briefing); SQL proposal documented
  separately, not applied.

Verified locally:

- Homepage deep-link modal for the coalition story: byline `Arab News`, source
  box `Arab News` → `https://www.arabnews.com/...3016877`; card source names
  matched their linked hosts.
- Live article page with updated `article-trust.js` injected via route:
  `المصدر الأصلي / Arab News` → arabnews.com link.
- Synthetic trust record with wrong `Sky News Arabia` labels on arabnews/aa
  URLs rendered `Arab News` and `Anadolu Agency` (2 links), deduplicated
  duplicate evidence; Worker `renderArticle` rendered the two-link source list
  and resolved a mislabelled Anadolu URL to `Anadolu Agency`.
- Limitation: live DB does not expose `articles.sources` or public evidence for
  this story, so only the stored primary source (Arab News) can be shown until
  the proposed SQL is approved and applied.

## Defect 8 — homepage narrow viewport

Observed at 375/390 px before change: `.wlm-chips-in` scrollLeft −16 and first
chip flush to right edge (padding lost to scroll snap); `.wlm-tabbar` background
92% alpha with blur; ticker paused/reduced/focused state truncated to one line
with ellipsis.

Resolution and measurements after change:

- `.wlm-chips-in`: `scroll-padding-inline:16px`; at 390px measured scrollLeft 0,
  first chip right edge 359 in a 375px viewport (16px gap).
- `.wlm-tabbar`: opaque `var(--paper)` background, no backdrop filter; at 375px
  computed `rgb(9, 18, 30)` alpha 1, visible scrolled screenshot shows no page
  content through the bar. At 1280px tabbar `display:none`, desktop layout
  unchanged, page `scrollWidth = clientWidth = 1265` (no horizontal overflow).
- Breaking ticker: running marquee animation still runs (`wrld-breaking-rtl`);
  paused/focus-within and `prefers-reduced-motion:reduce` now wrap the full
  headline (`white-space:normal`, height 37px, `scrollHeight = clientHeight`)
  instead of clipping the end.
- Screenshots inspected: 390/375 narrow top and scrolled, 1280 wide top, ticker
  paused/reduced synthetic headline. No visual inspection of deployed site
  (changes are local only).

## Checks

- `node scripts/build-home-css.mjs --check`: up to date (160556 bytes).
- Full Node test suite: 592 tests, 592 pass, 0 fail.
