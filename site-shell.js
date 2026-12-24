/* WRLDLINE HISTORY — shared header, footer, icon sprite */
(() => {
  let stored;
  try { stored = localStorage.getItem("wrldline:language"); } catch {}
  const urlLang = new URLSearchParams(location.search).get("lang");
  const lang = (urlLang === "ar" || urlLang === "en") ? urlLang : ((stored === "ar" || stored === "en") ? stored : "ar");
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.documentElement.dataset.lang = lang;
  const copy = {
    ar: {
      brandHome: "WRLDLINE — الرئيسية", menu: "فتح القائمة", home: "الرئيسية", encyclopedia: "الموسوعة", theme: "تبديل المظهر", account: "حسابي",
      navHome: "الرئيسية", dossiers: "ملفات الأحداث", watchlist: "ما نراقبه", shorts: "▶ Shorts", context: "غرفة السياق", balance: "ميزان الروايات", impact: "أطلس التأثير", history: "الموسوعة التاريخية", mirror: "مرآة التاريخ", explainers: "افهمها في دقيقة", promises: "ذاكرة الوعود", library: "المكتبة", monitor: "مرصد العالم",
      about: "منصة عربية تشرح أخبار السياسة والاقتصاد والعالم: الخبر، سياقه، أثره المحتمل على القارئ، وما تؤيده الأدلة المتاحة.",
      newsrooms: "غرف الأخبار", knowledge: "المعرفة", encyclopediaCol: "الموسوعة", atlas: "الأطلس", compare: "المقارنة", aboutLink: "عن الموقع", topics: "الموضوعات", tags: "الوسوم", advertise: "للإعلان والرعاية",
      copyright: "© <span data-year>2026</span> WRLDLINE NEWS — المحتوى الإخباري يُنسب إلى مصادره الأصلية.", editorial: "التحليلات والسياق من تحرير WRLDLINE."
    },
    en: {
      brandHome: "WRLDLINE — Home", menu: "Open menu", home: "Home", encyclopedia: "Encyclopedia", theme: "Toggle appearance", account: "My account",
      navHome: "Home", dossiers: "Event Dossiers", watchlist: "Watchlist", shorts: "▶ Shorts", context: "Context Room", balance: "Narrative Balance", impact: "Impact Atlas", history: "History Encyclopedia", mirror: "History Mirror", explainers: "Explained in a minute", promises: "Promise Ledger", library: "Library", monitor: "World Monitor",
      about: "An Arabic-first newsroom explaining politics, economics and global events: what happened, why it matters, and what the available evidence supports.",
      newsrooms: "Newsrooms", knowledge: "Knowledge", encyclopediaCol: "Encyclopedia", atlas: "Atlas", compare: "Compare", aboutLink: "About", topics: "Topics", tags: "Tags", advertise: "Advertising & sponsorship",
      copyright: "© <span data-year>2026</span> WRLDLINE NEWS — News content is attributed to its original sources.", editorial: "Analysis and context by WRLDLINE editorial."
    }
  };
  copy.ar.analysis = "مكتب الفهم والتحليل";
  copy.en.analysis = "Analysis Desk";
  copy.ar.sections = "الأقسام";
  copy.en.sections = "Sections";
  copy.ar.briefing = "ملخص اليوم";
  copy.ar.forYou = "لك"; copy.en.forYou = "For you";
  copy.ar.countries = "الدول"; copy.en.countries = "Countries";
  copy.ar.newsmap = "خريطة الأخبار"; copy.en.newsmap = "News map";
  copy.ar.economy = copy.ar.economy || "لوحات الاقتصاد"; copy.en.economy = copy.en.economy || "Economy dashboards";
  copy.en.briefing = "Daily briefing";
  const t = (key) => copy[lang][key] || copy.ar[key];
  const other = lang === "ar" ? "en" : "ar";
  const nextURL = new URL(location.href);
  nextURL.searchParams.set("lang", other);
  const sprite = `<svg class="wl-sr" aria-hidden="true"><defs>
<symbol id="i-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></symbol>
<symbol id="i-home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-6h6v6"/></symbol>
<symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
<symbol id="i-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="i-map" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3z"/><path d="M9 3v15M15 6v15"/></symbol>
<symbol id="i-bookmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></symbol>
<symbol id="i-quote" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M9 7H5v6h4c0 3-2 5-4 5M19 7h-4v6h4c0 3-2 5-4 5"/></symbol>
<symbol id="i-print" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/></symbol>
<symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.3 10.8 7.4-3.6M8.3 13.2l7.4 3.6"/></symbol>
<symbol id="i-spark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></symbol>
<symbol id="i-scale" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 6h14M5 6 3 12h4zM19 6l-2 6h4z"/></symbol>
<symbol id="i-compare" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h7v12H4zM13 6h7v12h-7z"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
<symbol id="i-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18-3-3.5-3-14.5 0-18z"/></symbol>
<symbol id="i-compass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></symbol>
<symbol id="i-layers" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></symbol>
<symbol id="i-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 20V6M10 20v-7M16 20v-4M22 20H2"/></symbol>
<symbol id="i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></symbol>
</defs></svg>`;

  const header = `<header class="wl-header" id="siteHeader">
  <div class="wl-container">
    <div class="wl-masthead">
      <a class="wl-brand" href="index.html"><span class="wl-brand-mark"><img src="/assets/brand/wrldline-symbol.png" alt="" width="44" height="34"></span><span class="wl-brand-copy"><strong>WRLDLINE</strong><small>GLOBAL NEWS NETWORK</small></span></a>
      <div class="wl-head-actions">
        <button class="wl-icon-btn wl-mobile-menu" id="menuButton" type="button" aria-label="${t("menu")}" aria-expanded="false" data-wl-drawer-open aria-controls="siteDrawer"><svg aria-hidden="true"><use href="#i-menu"/></svg></button>
        <a class="wl-icon-btn" href="index.html" aria-label="${t("home")}"><svg aria-hidden="true"><use href="#i-home"/></svg></a>
        <a class="wl-icon-btn" href="history.html" aria-label="${t("encyclopedia")}"><svg aria-hidden="true"><use href="#i-book"/></svg></a>
        <button class="wl-icon-btn" id="themeButton" type="button" aria-label="${t("theme")}"><svg aria-hidden="true"><use href="#i-moon"/></svg></button>
        <a class="wl-account" href="index.html#account"><svg aria-hidden="true"><use href="#i-user"/></svg> ${t("account")}</a>
      </div>
    </div>
    <div class="wl-nav-wrap" id="mainNav">
      <nav class="wl-nav" aria-label="${t("sections")}"><div class="wl-nav-scroll" data-nav="primary"></div>
        <div class="wl-nav-more">
          <button class="wl-more-btn" id="moreButton" type="button" aria-expanded="false" aria-controls="moreMenu">${t("more") || (lang === "ar" ? "المزيد" : "More")} <svg aria-hidden="true"><use href="#i-chevron"/></svg></button>
          <div class="wl-more-menu" id="moreMenu" data-nav="more"></div>
        </div>
      </nav>
    </div>
  </div>
  <div class="hx-read-progress"><i id="readProgress"></i></div>
</header>`;

  const footer = `<footer class="site-footer">
  <div class="wl-container">
    <div class="footer-main">
      <div><a class="wl-brand footer-brand" href="index.html"><img class="footer-logo" src="/assets/brand/wrldline-logo-main.jpg" alt="WRLDLINE NEWS" width="420" height="145"></a><p class="footer-about">${t("about")}</p></div>
      <div class="footer-cols" data-nav="footer"></div>
    </div>
    <div class="footer-bottom"><span>${t("copyright")}</span><span>${t("editorial")}</span></div>
  </div>
</footer>`;

  document.body.insertAdjacentHTML("afterbegin", sprite);
  const h = document.getElementById("siteHeader"); if (h) h.outerHTML = header;
  const f = document.getElementById("siteFooter"); if (f) f.outerHTML = footer;

  /* Paint every navigation surface from the single registry. */
  if (window.WLSiteNav) window.WLSiteNav.render();

  const bar = document.querySelector(".wl-head-actions");
  if (bar && !document.querySelector('script[src*="language.js"]')) {
    const link = document.createElement("a");
    link.className = "wl-account wl-edition-link";
    link.href = nextURL.href;
    link.lang = other;
    link.textContent = other === "en" ? "English" : "العربية";
    link.addEventListener("click", () => { try { localStorage.setItem("wrldline:language", other); } catch {} });
    bar.prepend(link);
  }
  /* Reading theme. These pages render the header button themselves, so the saved
     choice has to be applied and the button wired here; without this the control
     writes nothing and the page stays light. Same key as the rest of the site. */
  const THEME_KEY = "wrldline:theme";
  const themeRoot = document.documentElement;
  let savedTheme = null;
  try { const v = localStorage.getItem(THEME_KEY); if (v === "dark" || v === "light") savedTheme = v; } catch {}
  const THEME_MOON = '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>';
  const THEME_SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>';
  const paintTheme = (button) => {
    const dark = themeRoot.getAttribute("data-theme") === "dark";
    const svg = button.querySelector("svg");
    if (svg) svg.innerHTML = dark ? THEME_SUN : THEME_MOON;
    button.setAttribute("aria-pressed", dark ? "true" : "false");
  };
  // Some pages ship their own theme wiring (the home page, the history app, the dossiers,
  // the newsroom, shorts, the worker's theme.js). On those the button already works and a
  // second handler would toggle twice per click, so the saved theme is applied here and the
  // control is left to the page's own script.
  const THEME_OWNERS = ["theme.js", "script.js", "history-app.js", "dossier.js", "newsroom-page.js", "shorts.js", "homepage-interactions.js"];
  const themeOwnedElsewhere = [...document.querySelectorAll("script[src]")].some((script) => {
    const src = script.getAttribute("src") || "";
    return THEME_OWNERS.some((owner) => src.includes(owner));
  });
  const themeButton = document.getElementById("themeButton");
  if (themeButton && !themeOwnedElsewhere) {
    if (savedTheme) themeRoot.setAttribute("data-theme", savedTheme);
    paintTheme(themeButton);
    themeButton.addEventListener("click", () => {
      const next = themeRoot.getAttribute("data-theme") === "dark" ? "light" : "dark";
      themeRoot.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      paintTheme(themeButton);
    });
  }

  document.addEventListener("wrldline:language", (event) => {
    const next = event && event.detail && event.detail.lang;
    if ((next === "ar" || next === "en") && next !== lang) location.reload();
  });
})();
