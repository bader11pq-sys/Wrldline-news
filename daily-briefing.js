(() => {
  const M = window.WLBriefing;
  const $ = (selector) => document.querySelector(selector);
  const picker = $("#briefingDate");
  const state = { request: 0, lastDay: "", selected: "", lastRender: "", pending: false, session: undefined };
  let auth;
  try { auth = window.supabase?.createClient(M.base, M.apikey, { auth: { detectSessionInUrl: false } }); } catch {}

  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);

  const SOURCE_LABELS = {"arabnews.com":"Arab News","aa.com.tr":"Anadolu Agency","skynewsarabia.com":"Sky News Arabia","aljazeera.net":"Al Jazeera","aljazeera.com":"Al Jazeera","alarabiya.net":"Al Arabiya","reuters.com":"Reuters","apnews.com":"Associated Press","bbc.com":"BBC News","bbc.co.uk":"BBC News","france24.com":"France 24","dw.com":"DW","almodon.com":"Al-Modon","jamaicaobserver.com":"Jamaica Observer","nature.com":"Nature","siasat.com":"The Siasat Daily","al-madina.com":"Al-Madina","akhbaar24.com":"Akhbaar24","aawsat.com":"Asharq Al-Awsat","alriyadh.com":"Al Riyadh","okaz.com.sa":"Okaz","spa.gov.sa":"Saudi Press Agency","kuna.net.kw":"KUNA","wam.ae":"WAM","cnn.com":"CNN","nytimes.com":"The New York Times","theguardian.com":"The Guardian","washingtonpost.com":"The Washington Post","cnbc.com":"CNBC","bloomberg.com":"Bloomberg","ft.com":"Financial Times","gulfnews.com":"Gulf News","jpost.com":"The Jerusalem Post","moneycontrol.com":"Moneycontrol","themalaysianreserve.com":"The Malaysian Reserve","amnesty.org":"Amnesty International","dawn.com":"Dawn","wsj.com":"The Wall Street Journal","sabq.org":"Sabq","asharq.com":"Asharq News","ynet.co.il":"Ynet","tntsports.co.uk":"TNT Sports","skysports.com":"Sky Sports","ohchr.org":"OHCHR","who.int":"World Health Organization","un.org":"United Nations","almonitor.com":"Al-Monitor","middleeasteye.net":"Middle East Eye","haaretz.com":"Haaretz","timesofisrael.com":"The Times of Israel","thenationalnews.com":"The National","khaleejtimes.com":"Khaleej Times","scmp.com":"South China Morning Post","straitstimes.com":"The Straits Times","channelnewsasia.com":"CNA","lemonde.fr":"Le Monde","elpais.com":"El País","spiegel.de":"Der Spiegel","tass.com":"TASS","kyivindependent.com":"The Kyiv Independent","xinhuanet.com":"Xinhua","japantimes.co.jp":"The Japan Times","koreaherald.com":"The Korea Herald","yonhapnews.co.kr":"Yonhap News Agency","dailysabah.com":"Daily Sabah","tehrantimes.com":"Tehran Times","presstv.ir":"Press TV","irna.ir":"IRNA","sana.sy":"SANA","petra.gov.jo":"Petra","wafa.ps":"WAFA","ahram.org.eg":"Ahram Online","moroccoworldnews.com":"Morocco World News","allafrica.com":"AllAfrica","news24.com":"News24","premiumtimesng.com":"Premium Times","independent.co.uk":"The Independent","telegraph.co.uk":"The Telegraph","politico.com":"Politico","axios.com":"Axios","thehill.com":"The Hill","npr.org":"NPR","usatoday.com":"USA Today","latimes.com":"Los Angeles Times"};
  function sourceHost(url) { try { const href = M.link(url); return href ? new URL(href).hostname.replace(/^www\./i, "").toLowerCase() : ""; } catch { return ""; } }
  function sourceLabelFromUrl(url) { const host = sourceHost(url); if (!host) return ""; for (const [domain, label] of Object.entries(SOURCE_LABELS)) if (host === domain || host.endsWith("." + domain)) return label; return host; }
  function resolvedSourceName(name, url) {
    const raw = String(name || "").trim().replace(/\s+/g, " ");
    const fromUrl = sourceLabelFromUrl(url);
    if (!fromUrl) return raw;
    const editorial = !raw || /^(?:WRLDLINE(?:\s+NEWS)?|editorial(?:\s+desk)?|عاجل|news alert|breaking news|breaking desk|غرفة الأخبار العاجلة|مصادر العاجل)$/i.test(raw);
    const known = Object.values(SOURCE_LABELS).find(value => value.toLowerCase() === raw.toLowerCase());
    return editorial || (known && known.toLowerCase() !== fromUrl.toLowerCase()) ? fromUrl : raw;
  }
  const EN = Boolean(window.WL_I18N && window.WL_I18N.lang === "en");
  const DATE_LOCALE = EN ? "en-GB" : "ar-SA-u-ca-gregory";
  const loc = (item, key) => (EN && item?.en?.[key]) || item?.[key] || "";
  const localTime = new Intl.DateTimeFormat(DATE_LOCALE, { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hour12: false });
  function formatDate(value) {
    return new Intl.DateTimeFormat(DATE_LOCALE, { timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date(value + "T12:00:00Z"));
  }
  function formatTime(value) {
    if (!Number.isFinite(Date.parse(value))) return "غير متاح";
    return new Intl.DateTimeFormat(EN ? "en-GB" : "ar-SA", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
  }
  function setStatus(message, type = "") {
    const host = $("#briefingStatus");
    host.className = "briefing-status" + (type ? " " + type : "");
    host.innerHTML = (type === "loading" ? '<span class="briefing-spinner"></span>' : "") + "<span>" + escapeHTML(message) + "</span>";
    host.hidden = false;
  }
  function sourceLinks(sources) {
    if (!Array.isArray(sources) || !sources.length) return "";
    const links = sources.slice(0, 8).flatMap(source => {
      const url = M.link(source?.url);
      return url ? ['<a href="' + escapeHTML(url) + '" target="_blank" rel="noopener noreferrer">' +
        escapeHTML(resolvedSourceName(source?.name, url) || "المصدر الأصلي") + ' ↗</a>'] : [];
    });
    return links.length ? '<div class="briefing-sources">' + links.join("") + "</div>" : "";
  }
  const confidenceNames = EN ? { confirmed: "Confirmed", reported: "Reported", developing: "Developing", unverified: "Unverified" } : { confirmed: "مؤكد من عدة مصادر", reported: "منقول / يحتاج متابعة", developing: "تطور مستمر", unverified: "غير متحقق" };
  const categoryNames = {
    politics:"سياسة ودبلوماسية", security:"أمن ودفاع", economy:"اقتصاد وأعمال وطاقة",
    technology:"تقنية وذكاء اصطناعي", tech:"تقنية وذكاء اصطناعي", health:"صحة وطب", sports:"رياضة",
    science_environment:"علوم وبيئة", culture_society:"ثقافة ومجتمع", science:"علوم",
    culture:"ثقافة", environment:"بيئة", society:"مجتمع", world:"حول العالم", entertainment:"ترفيه", rights:"حقوق وحريات"
  };
  function storyCard(item) {
    const confidence = Object.hasOwn(confidenceNames, item.confidence) ? item.confidence : "reported";
    return '<article class="briefing-story"><div class="briefing-meta"><span class="briefing-tag">' + escapeHTML(categoryNames[item.category] || item.category || "حول العالم") + '</span><span class="confidence-' + escapeHTML(confidence) + '">' + escapeHTML(confidenceNames[confidence] || confidenceNames.reported) + '</span></div>' +
      '<h3>' + escapeHTML(loc(item,"headline")) + '</h3><p>' + escapeHTML(loc(item,"summary")) + '</p>' +
      (loc(item,"impact") ? '<p class="impact"><strong>' + (EN ? "Why it matters:" : "الدلالة:") + '</strong> ' + escapeHTML(loc(item,"impact")) + '</p>' : "") +
      sourceLinks(item.sources) + '</article>';
  }
  function fingerprint(value) {
    return M.fingerprint(value);
  }
  function dedupeBriefingItems(items, key, seen) {
    return (Array.isArray(items) ? items : []).filter((item) => {
      const value = fingerprint(item && item[key]);
      if (!value || seen.has(value)) return false;
      seen.add(value); return true;
    });
  }
  function setPeriod(day) {
    const window = M.windowOf(day);
    if (!window) return;
    const end = new Date(window.end).toISOString().slice(0, 10);
    $("#briefingWindow").textContent = `${formatDate(day)} 00:00 ${EN ? "to" : "إلى"} ${formatDate(end)} 00:00 (UTC)`;
  }
  function renderBriefing(row, stale = false) {
    $("#publicBriefing").hidden = true;
    $("#utcDateLabel").textContent = (EN ? "Summary for " : "ملخص يوم ") + formatDate(row.briefing_date);
    setPeriod(row.briefing_date);
    $("#statArticles").textContent = Number(row.article_count || 0).toLocaleString("en-US");
    $("#statSelected").textContent = Number(row.selected_article_count || 0).toLocaleString("en-US");
    $("#statSources").textContent = Number(row.source_count || 0).toLocaleString("en-US");
    $("#statGenerated").textContent = formatTime(row.generated_at) + " UTC";
    $("#briefingStats").hidden = false;

    $("#executiveSummary").textContent = (EN && row.executive_summary_en) || row.executive_summary || "";
    $("#executiveSection").hidden = !((EN && row.executive_summary_en) || row.executive_summary);

    const seen = new Set();
    const topItems = dedupeBriefingItems(row.top_developments, "headline", seen);
    $("#topDevelopments").innerHTML = topItems.map(storyCard).join("");
    $("#topSection").hidden = !topItems.length;

    const sections = (Array.isArray(row.sections) ? row.sections : []).filter(Boolean)
      .map((section) => ({...section, items: dedupeBriefingItems(section.items, "headline", seen)})).filter((section) => section.items.length);
    $("#briefingSections").innerHTML = sections.map((section) =>
      '<article class="briefing-category"><h3>' + escapeHTML(loc(section,"title")) + '</h3><p>' + escapeHTML(loc(section,"overview")) + '</p>' +
      section.items.map(storyCard).join("") + '</article>'
    ).join("");
    $("#coverageSection").hidden = !sections.length;

    function renderList(items, host) {
      host.innerHTML = (items || []).map((item) =>
        '<article class="briefing-list-item"><h3>' + escapeHTML(loc(item,"title") || (EN ? "Watch" : "متابعة")) + '</h3><p>' + escapeHTML(loc(item,"analysis")) + '</p>' + sourceLinks(item.sources) + '</article>'
      ).join("");
    }
    const trendSeen = new Set();
    const globalTrends = dedupeBriefingItems(row.global_trends, "title", trendSeen);
    const watchlist = dedupeBriefingItems(row.watchlist, "title", trendSeen);
    renderList(globalTrends, $("#globalTrends"));
    renderList(watchlist, $("#watchlist"));
    $("#trendsSection").hidden = !globalTrends.length;
    $("#watchSection").hidden = !watchlist.length;

    const freshness = EN ? (stale ? "Today's edition has not been published; this is the latest edition available to your account." : "The full edition is available.") : (stale ? "لم تصدر نسخة اليوم؛ هذه أحدث نسخة متاحة للحساب." : "النسخة الكاملة متاحة.");
    setStatus(freshness + (EN ? " Coverage date: " : " تاريخ التغطية: ") + formatDate(row.briefing_date) + (EN ? ". Prepared at: " : ". وقت الإعداد: ") + formatTime(row.generated_at) + " UTC.", stale ? "warning" : "");
  }
  function clearEdition() {
    for (const id of ["briefingStats", "executiveSection", "topSection", "coverageSection", "trendsSection", "watchSection", "publicBriefing"]) $("#" + id).hidden = true;
    for (const id of ["executiveSummary", "topDevelopments", "briefingSections", "globalTrends", "watchlist", "publicBriefingGrid"]) $("#" + id).replaceChildren();
  }
  function renderPublic(items) {
    $("#publicBriefingGrid").innerHTML = items.map(item =>
      '<article class="briefing-story"><div class="briefing-meta"><span class="briefing-tag">' +
      escapeHTML(categoryNames[item.category] || "أخبار العالم") + '</span>' +
      (item.needsReview ? '<span class="confidence-reported">منشور · غير متحقق منه بصورة مستقلة</span>' : "") + '<time datetime="' +
      new Date(item.published).toISOString() + '">' + escapeHTML(localTime.format(item.published)) +
      ' الرياض</time></div><h3 dir="auto">' + escapeHTML(item.title) + '</h3>' +
      (item.summary ? '<p dir="auto">' + escapeHTML(item.summary) + '</p>' : "") +
      '<div class="briefing-sources">' + (item.id ? '<a href="index.html?article=' + item.id + '">اقرأ التغطية</a>' : "") +
      '<a href="' + escapeHTML(item.url) + '" target="_blank" rel="noopener noreferrer" dir="auto">' +
      escapeHTML(resolvedSourceName(item.source, item.url)) + ' <span aria-hidden="true">↗</span></a></div></article>'
    ).join("");
    $("#publicBriefing").hidden = items.length === 0;
  }
  async function load({ hard = false } = {}) {
    const day = state.selected || M.previousDay(), serial = ++state.request;
    state.pending = true;
    const retry = $("#retryBriefing");
    retry.disabled = true;
    retry.textContent = EN ? "Loading…" : "جارٍ التحميل…";
    retry.setAttribute("aria-busy", "true");
    if (hard) {
      clearEdition();
      state.lastRender = "";
      $("#utcDateLabel").textContent = "النسخة اليومية العالمية";
      setPeriod(day);
      setStatus((EN ? "Loading coverage for " : "جارٍ تحميل تغطية ") + formatDate(day) + "…", "loading");
    }
    let hasToken = false, privateFailed = false, needsLogin = false;
    // The callback never awaits an Auth call: Supabase locks session reads during Auth events.
    try {
      let token;
      try {
        token = state.session !== undefined ? state.session?.access_token : (await auth?.auth.getSession())?.data?.session?.access_token;
      } catch { /* The public feed does not depend on session discovery. */ }
      if (serial !== state.request) return;
      hasToken = Boolean(token);
      needsLogin = !hasToken;
      if (hasToken) {
        try {
          let row = await M.edition(token, day);
          if (!row && day === M.previousDay()) row = await M.edition(token, day, true);
          if (serial !== state.request) return;
          if (row) {
            state.lastRender = `private:${day}`;
            $("#briefingSignIn").hidden = true;
            renderBriefing(row, row.briefing_date !== day);
            return;
          }
        } catch (error) {
          privateFailed = true;
          needsLogin = [401, 403].includes(error.status);
        }
      }
      if (serial !== state.request) return;
      // The public feed is authorized to show public articles only, never private editions.
      $("#briefingSignIn").hidden = !needsLogin;
      if (needsLogin) $("#briefingSignIn").href = "account.html?next=" + encodeURIComponent("/daily-briefing.html" + (day === M.previousDay() ? "" : "?date=" + day));
      if (needsLogin && state.lastRender.startsWith("private:")) {
        clearEdition();
        state.lastRender = "";
      }
      // Exact day first; if it is empty or the bounded query fails, widen
      // progressively to the newest actually-published edited stories so
      // the reader always lands on a real briefing selection.
      const result = await M.latestPublic(day, { throughNow: day === M.previousDay() });
      if (serial !== state.request) return;
      const items = result.items;
      $("#utcDateLabel").textContent = (EN ? "Coverage for " : "تغطية يوم ") +
        formatDate(result.exact || !items.length ? day : result.toDay);
      setPeriod(result.exact || !items.length ? day : result.toDay);
      clearEdition();
      renderPublic(items);
      state.lastRender = items.length ? `public:${day}` : "";
      const access = needsLogin ? " سجّل دخولك لفتح النسخة الكاملة عند توفرها." :
        privateFailed ? " تعذّر تحميل النسخة الكاملة من حسابك." : " لا توجد نسخة كاملة لهذا التاريخ.";
      const range = result.fromDay === result.toDay ? formatDate(result.toDay)
        : formatDate(result.fromDay) + " – " + formatDate(result.toDay);
      setStatus((!items.length ? "لا توجد مواد منشورة متاحة بعد. أعد المحاولة بعد قليل." :
        result.exact ? "نعرض مختارات من الأخبار المحررة المنشورة لهذا التاريخ، لا النسخة الكاملة." :
        "لم يصدر إيجاز مكتمل ليوم " + formatDate(day) + " بعد، فعرضنا أحدث مختارات محررة منشورة فعليًا (" + range + ").") + access, "warning");
    } catch {
      if (serial !== state.request) return;
      setStatus(state.lastRender ? "تعذّر التحديث. نعرض القراءة السابقة لهذه الصفحة." :
        "تعذّر الوصول إلى بيانات هذا اليوم. أعد المحاولة أو تصفّح الأرشيف العام.", "error");
    } finally {
      if (serial === state.request) {
        state.pending = false;
        const retry = $("#retryBriefing");
        retry.disabled = false;
        retry.textContent = EN ? "Retry" : "إعادة المحاولة";
        retry.removeAttribute("aria-busy");
      }
    }
  }
  function updateCountdown() {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    const seconds = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
    const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const remainder = String(seconds % 60).padStart(2, "0");
    $("#countdown").textContent = hours + ":" + minutes + ":" + remainder;
    const target = M.previousDay(now);
    if (target !== state.lastDay) {
      const followLatest = state.selected === state.lastDay;
      state.lastDay = target;
      picker.max = target;
      if (followLatest) { picker.value = state.selected = target; load({ hard: true }); }
    }
  }
  let theme;
  try { theme = localStorage.getItem("wrldline:theme"); } catch {}
  theme = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  $("#briefingThemeButton").textContent = theme === "dark" ? "☀" : "☾";
  $("#briefingThemeButton").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("wrldline:theme", next); } catch {}
    $("#briefingThemeButton").textContent = next === "dark" ? "☀" : "☾";
  });
  $("#briefingYear").textContent = new Date().getUTCFullYear();
  state.lastDay = M.previousDay();
  picker.max = state.lastDay;
  const requested = new URLSearchParams(location.search).get("date") || "";
  picker.value = state.selected = M.windowOf(requested) && requested <= state.lastDay ? requested : state.lastDay;
  function chooseDate(day) {
    day ||= state.lastDay;
    if (!M.windowOf(day) || day > M.previousDay()) {
      picker.value = state.selected;
      return;
    }
    picker.value = state.selected = day;
    const next = new URL(location.href);
    if (day === state.lastDay) next.searchParams.delete("date");
    else next.searchParams.set("date", day);
    try { history.replaceState(null, "", next); } catch {}
    load({ hard: true });
  }
  picker.addEventListener("change", () => chooseDate(picker.value));
  $("#latestBriefing").addEventListener("click", () => { picker.value = state.lastDay; chooseDate(picker.value); });
  // Retry is a real reload: clear the failed/empty state and show loading,
  // never a silent no-op refresh of the same broken window.
  $("#retryBriefing").addEventListener("click", () => {
    if (!picker.value || !M.windowOf(picker.value)) picker.value = state.selected = state.lastDay;
    load({ hard: true });
  });
  picker.addEventListener("focus", () => {
    if (!picker.value || !M.windowOf(picker.value)) picker.value = state.selected || state.lastDay;
  });
  auth?.auth.onAuthStateChange((event, session) => {
    const old = state.session?.access_token;
    state.session = session;
    if (event === "SIGNED_OUT" || (old !== session?.access_token && event !== "INITIAL_SESSION")) {
      ++state.request;
      clearEdition();
      setTimeout(() => load({ hard: true }), 0);
    }
  });
  load({ hard: true });
  updateCountdown();
  setInterval(updateCountdown, 1000);
  setInterval(() => { if (!document.hidden && !state.pending && picker.value === state.lastDay) load(); }, 5 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !state.pending) load(); });
})();
