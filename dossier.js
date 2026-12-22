/* WRLDLINE Live Event Dossier — progressive enhancement only.
   The page is fully readable without this file. */
(() => {
  "use strict";
  const API = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  const KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const FOLLOW_KEY = "wl_dossiers_followed_v1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  /* Arabic counting: 1 → واحدة, 2 → مثنى, 3–10 → جمع, 11+ → مفرد */
  const arabicCount = (value, forms) => {
    const n = Math.abs(Number(value) || 0);
    if (n === 1) return forms.one;
    if (n === 2) return forms.two;
    if (n >= 3 && n <= 10) return forms.few;
    return forms.many;
  };
  const CARD_FORMS = { one: "بطاقة واحدة", two: "بطاقتان", few: "بطاقات", many: "بطاقة" };
  const RESULT_FORMS = { one: "نتيجة واحدة", two: "نتيجتان", few: "نتائج", many: "نتيجة" };
  const STAT_FORMS = {
    cards: { one: "بطاقة متابعة", two: "بطاقتا متابعة", few: "بطاقات متابعة", many: "بطاقة متابعة" },
    files: { one: "ملف كامل", two: "ملفان كاملان", few: "ملفات كاملة", many: "ملف كامل" },
    active: { one: "بطاقة بحالة نشطة", two: "بطاقتان بحالة نشطة", few: "بطاقات بحالة نشطة", many: "بطاقة بحالة نشطة" },
    sources: { one: "إحالة إلى مصدر", two: "إحالتان إلى مصدر", few: "إحالات إلى مصادر", many: "إحالة إلى مصدر" },
  };
  /* Stat words follow the number actually shown, so a filtered or partial
   * feed never reads "4 ملف كامل". */
  function syncStatLabels() {
    $$("[data-stat-label]").forEach((node) => {
      const forms = STAT_FORMS[node.dataset.statLabel];
      const figure = node.parentElement?.querySelector("b");
      if (!forms || !figure) return;
      node.textContent = arabicCount(figure.textContent, forms);
    });
  }

  const esc = (v = "") => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* Theme */
  const root = document.documentElement;
  const storedTheme = (() => { try { return localStorage.getItem("wl_theme"); } catch { return ""; } })();
  if (storedTheme === "dark" || storedTheme === "light") root.dataset.theme = storedTheme;
  else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) root.dataset.theme = "dark";
  const themeButton = $("[data-dossier-theme]");
  function syncTheme() {
    if (!themeButton) return;
    const dark = root.dataset.theme === "dark";
    themeButton.textContent = dark ? "فاتح" : "داكن";
    themeButton.setAttribute("aria-label", dark ? "التبديل إلى المظهر الفاتح" : "التبديل إلى المظهر الداكن");
  }
  syncTheme();
  themeButton?.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("wl_theme", root.dataset.theme); } catch {}
    syncTheme();
  });

  /* Followed dossiers */
  function followed() {
    try { const v = JSON.parse(localStorage.getItem(FOLLOW_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
  }
  function saveFollowed(list) {
    try { localStorage.setItem(FOLLOW_KEY, JSON.stringify([...new Set(list)])); } catch {}
  }
  function syncFollowButtons() {
    const list = followed();
    $$("[data-follow]").forEach((btn) => {
      const on = list.includes(btn.dataset.follow);
      btn.setAttribute("aria-pressed", String(on));
      btn.textContent = on ? "متابَع ✓" : "متابعة الملف";
    });
    const followFilter = $("[data-filter-followed]");
    if (followFilter) {
      followFilter.hidden = list.length === 0;
      followFilter.textContent = `ملفاتي (${list.length})`;
    }
    $$("[data-dossier-card]").forEach((card) => {
      card.classList.toggle("is-followed", list.includes(card.dataset.dossierCard));
    });
  }
  $$("[data-follow]").forEach((btn) => btn.addEventListener("click", () => {
    const slug = btn.dataset.follow;
    const list = followed();
    const next = list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug];
    saveFollowed(next);
    syncFollowButtons();
    btn.setAttribute("aria-live", "polite");
  }));
  syncFollowButtons();

  /* Live relative time for [data-relative-time]: computed at read time so
   * an old dossier never freezes at a build-time "قبل 0 دقيقة". Invalid
   * dates hide the label; future dates show the absolute date. */
  const absoluteDay = (t) => new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { dateStyle: "medium" }).format(new Date(t));
  const relativeLabel = (value) => {
    const t = Date.parse(value || "");
    if (!Number.isFinite(t)) return "";
    const mins = Math.floor((Date.now() - t) / 60000);
    if (mins < 0) return absoluteDay(t);
    if (mins < 1) return "الآن";
    if (mins < 60) return `قبل ${mins} دقيقة`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `قبل ${hours} ساعة`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `قبل ${days} يوماً`;
    return absoluteDay(t);
  };
  $$("[data-relative-time]").forEach((node) => {
    const label = relativeLabel(node.dataset.relativeTime);
    node.textContent = label;
    node.hidden = !label;
  });

  /* Print + share */
  $$("[data-print]").forEach((btn) => btn.addEventListener("click", () => window.print()));
  $$("[data-share-dossier]").forEach((btn) => btn.addEventListener("click", async () => {
    const url = location.href.split("#")[0];
    const title = document.title.replace(/\s*\|\s*WRLDLINE\s*$/, "");
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      btn.textContent = "تم نسخ الرابط ✓";
      setTimeout(() => { btn.textContent = "مشاركة"; }, 2200);
    } catch {}
  }));

  /* Index filters */
  const cardsHost = $("#dossierCards");
  if (cardsHost) {
    const status = { value: "all" };
    const sector = { value: "" };
    const followedOnly = { value: false };
    const query = { value: "" };
    const search = $("#dossierSearch");
    const searchStatus = $("#searchStatus");
    const empty = $("#dossierEmpty");
    const counter = $("#filterStatus");
    function apply() {
      let shown = 0;
      $$("[data-dossier-card]", cardsHost).forEach((card) => {
        const okStatus = status.value === "all" || card.dataset.status === status.value;
        const okSector = !sector.value || (card.dataset.sectors || "").split("|").includes(sector.value);
        const okFollow = !followedOnly.value || followed().includes(card.dataset.dossierCard);
        const hay = (card.dataset.search || "").toLowerCase();
        const okQuery = !query.value || hay.includes(query.value);
        const ok = okStatus && okSector && okFollow && okQuery;
        card.hidden = !ok;
        if (ok) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
      const total = $$("[data-dossier-card]", cardsHost).length;
      if (counter) counter.textContent = shown === total
        ? `${total} ${arabicCount(total, CARD_FORMS)}`
        : `${shown} من ${total} ${arabicCount(total, CARD_FORMS)}`;
      if (searchStatus) searchStatus.textContent = query.value ? (shown === 0 ? "لا نتائج مطابقة" : `${shown} ${arabicCount(shown, RESULT_FORMS)}`) : "";
    }
    $$("[data-filter-status]").forEach((chip) => chip.addEventListener("click", () => {
      status.value = chip.dataset.filterStatus;
      $$("[data-filter-status]").forEach((c) => { c.classList.toggle("is-on", c === chip); c.setAttribute("aria-pressed", String(c === chip)); });
      apply();
    }));
    $(".index-body .filters")?.addEventListener("click", event => {
      const chip = event.target instanceof Element ? event.target.closest("[data-filter-sector]") : null;
      if (!chip) return;
      sector.value = sector.value === chip.dataset.filterSector ? "" : chip.dataset.filterSector;
      $$("[data-filter-sector]").forEach((c) => { c.classList.toggle("is-on", c.dataset.filterSector === sector.value); c.setAttribute("aria-pressed", String(c.dataset.filterSector === sector.value)); });
      apply();
    });
    /* Verified case files: a card that has a published rights case gets one
     * link to it. Cards without a verified pair are left untouched. */
    function linkCaseFiles() {
      const links = window.WRLDLINE_FILE_LINKS;
      if (links && typeof links.applyCaseLinks === "function") links.applyCaseLinks(cardsHost);
    }

    document.addEventListener("wrldline:dossiers-updated", () => {
      linkCaseFiles();
      const rows = $$("[data-dossier-card]", cardsHost);
      const tags = new Set(rows.flatMap(card => (card.dataset.sectors || "").split("|").filter(Boolean)));
      const filters = $(".index-body .filters");
      const existing = new Set($$("[data-filter-sector]").map(chip => chip.dataset.filterSector));
      for (const tag of tags) {
        if (!filters || existing.has(tag)) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chip";
        button.dataset.filterSector = tag;
        button.setAttribute("aria-pressed", "false");
        button.textContent = tag;
        filters.appendChild(button);
      }
      const totals = [rows.length, rows.filter(card => card.dataset.status === "active").length,
        rows.reduce((count, card) => count + (Number(card.dataset.sourceCount) || 0), 0)];
      ["#dossierTotal", "#dossierActive", "#dossierSourceTotal"].forEach((id, i) => {
        const node = $(id); if (node) node.textContent = String(totals[i]);
      });
      syncStatLabels();
      apply();
    });
    search?.addEventListener("input", () => {
      query.value = search.value.trim().toLowerCase();
      apply();
    });
    const followChip = $("[data-filter-followed]");
    followChip?.addEventListener("click", () => {
      followedOnly.value = !followedOnly.value;
      followChip.classList.toggle("is-on", followedOnly.value);
      followChip.setAttribute("aria-pressed", String(followedOnly.value));
      apply();
    });
    syncStatLabels();
    apply();
  }

  /* Related live articles: conservative keyword match, never invented relevance */
  const schedule = $("[data-dossier-schedule]");
  if (schedule && new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(new Date()) > schedule.dateTime) {
    $("[data-schedule-label]").textContent = "مرّ تاريخ الموعد المعلن؛ ليس تأكيداً للنتيجة: ";
  }

  const relatedHost = $("#relatedGrid");
  if (relatedHost) {
    const slug = $("#related")?.dataset.dossierSlug;
    const desk = window.WLEventDesk;
    const catalog = desk?.fromPage(document) || [];
    const statusEl = $("#relatedStatus");
    const setStatus = (text) => { if (statusEl) statusEl.textContent = text; };
    const when = (value) => {
      const t = Date.parse(value || "");
      if (!Number.isFinite(t)) return "";
      if (t > Date.now()) return absoluteDay(t);
      const days = Math.round((Date.now() - t) / 86400000);
      if (days <= 0) return "اليوم";
      if (days === 1) return "أمس";
      if (days < 30) return `قبل ${days} يوماً`;
      return new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { dateStyle: "medium" }).format(new Date(t));
    };
    (async () => {
      if (!catalog.some(d => d.slug === slug)) return;
      setStatus("جارٍ البحث عن تغطية حديثة لهذا الحدث…");
      try {
        const res = await fetch(`${API}/rest/v1/rpc/public_home_news_recent_v3`, {
          method: "POST",
          headers: { apikey: KEY, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ p_limit: 48, p_before: new Date().toISOString(), p_since: null, p_offset: 0, p_newsdata_only: false }),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const rows = await res.json();
        const titles = new Set();
        const list = (Array.isArray(rows) ? rows : []).filter(a => {
          const title = desk.normalize(a?.title);
          if (!title || titles.has(title) || !/^[0-9a-f-]{36}$/i.test(a?.id) || desk.match(a,catalog)?.slug !== slug) return false;
          titles.add(title);
          return true;
        }).slice(0, 6);
        if (!list.length) {
          setStatus("لا توجد تغطية حديثة مطابقة لهذا الحدث في آخر الأخبار. المصادر الموثقة أعلاه متاحة دائماً.");
          return;
        }
        setStatus("أحدث الأخبار المرتبطة بهذا الحدث");
        relatedHost.innerHTML = list.map((a) => {
          const href = `/news/${encodeURIComponent(a.id)}`;
          const source = esc((/^WRLDLINE NEWS$/i.test(a.source_name||"") && (a.source_url||a.url)) ? (()=>{try{return new URL(a.source_url||a.url).hostname.replace(/^www\./,"")}catch{return a.source_name}})() : (a.source_name || a.source || "المصدر غير متاح"));
          const title = esc(a.title);
          return `<article class="related-card"><small>${esc(desk.label(desk.kind(a),"ar"))} · ${source}</small><a href="${esc(href)}" dir="auto">${title}</a><time>${esc(when(a.published_at))}</time></article>`;
        }).join("") || '<p class="related-empty">لم نجد روابط صالحة.</p>';
      } catch {
        setStatus("تعذر تحميل الأخبار المرتبطة الآن.");
      }
    })();
  }
})();

/* Dossier intelligence suite filters */
(() => {
  const suite = document.querySelector("[data-suite]");
  if (!suite) return;
  const items = [...suite.querySelectorAll("[data-suite-item]")];
  const state = { type: "all", timing: "all", dossier: "all" };
  const groups = [
    { key: "type", selector: "[data-suite-type]", data: "suiteType" },
    { key: "timing", selector: "[data-suite-timing]", data: "suiteTiming" },
    { key: "dossier", selector: "[data-suite-dossier]", data: "suiteDossier" },
  ];
  for (const group of groups) {
    const buttons = [...suite.querySelectorAll(group.selector)];
    if (!buttons.length) continue;
    const requested = new URLSearchParams(location.search).get(group.key === "dossier" ? "dossier" : group.key);
    if (requested && buttons.some((b) => b.dataset[group.data] === requested)) state[group.key] = requested;
    const setActive = (value) => {
      for (const b of buttons) {
        const on = b.dataset[group.data] === value;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      }
    };
    setActive(state[group.key]);
    for (const b of buttons) {
      b.addEventListener("click", () => {
        state[group.key] = b.dataset[group.data];
        setActive(state[group.key]);
        apply();
      });
    }
  }
  const count = suite.querySelector("[data-suite-count]");
  const empty = suite.querySelector("[data-suite-empty]");
  const unit = suite.dataset.suiteUnit || "عنصر";
  function apply() {
    let shown = 0;
    for (const el of items) {
      const ok = (state.type === "all" || el.dataset.type === state.type)
        && (state.timing === "all" || el.dataset.timing === state.timing)
        && (state.dossier === "all" || el.dataset.dossier === state.dossier);
      el.hidden = !ok;
      if (ok) shown += 1;
    }
    if (count) count.textContent = `${shown} ${unit}`;
    if (empty) empty.hidden = shown !== 0;
  }
  apply();
})();
