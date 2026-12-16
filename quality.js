/* WRLDLINE — editorial quality dashboard (feature 10), read-only.
 *
 * Data contract (coordinator-owned RPC, applied on Supabase by the
 * coordinator): POST /rest/v1/rpc/ten_quality_stats with body {} returns one
 * object:
 *   { generated_at, today_riyadh, total_edited, today_total,
 *     today_by_category: { politics: n, rights: n, economy: n, ... },
 *     missing_image, missing_source_url, missing_english, missing_why,
 *     gaps_today: [category, ...], latest_published_at }
 * The RPC aggregates ONLY our edited published stories
 * (source_name='WRLDLINE NEWS', editorial_status='published'); the articles
 * table itself is not anon-readable, so this page never queries it directly.
 * missing_why may be null until the «ليش يهمني؟» column exists — rendered as
 * "not enabled yet", never as an invented zero.
 *
 * Protection: quality.html loads the site's auth-guard.js and is noindex +
 * unlinked from public navigation, and the RPC itself enforces a
 * server-side editor/admin role check (JWT app_metadata.role in
 * editor/admin/ai_editor_in_chief; execute is revoked from anon). This page
 * sends the signed-in session's access token so the RPC can verify it. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WRLDLINE_QUALITY = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var RPC_URL = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1/rpc/ten_quality_stats";
  var KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";

  /* Site taxonomy (site-sections.js TAXONOMY_CATEGORIES) with desk labels. */
  var SECTIONS = [
    { key: "politics", ar: "السياسة والعالم", en: "Politics & World" },
    { key: "rights", ar: "الحقوق والحريات", en: "Rights & Freedoms" },
    { key: "economy", ar: "الاقتصاد والطاقة", en: "Economy & Energy" },
    { key: "world", ar: "حول العالم", en: "Around the world" },
    { key: "security", ar: "الأمن والدفاع", en: "Security & defence" },
    { key: "tech", ar: "التقنية", en: "Technology" },
    { key: "science", ar: "العلوم", en: "Science" },
    { key: "society", ar: "المجتمع", en: "Society" },
    { key: "culture", ar: "الثقافة", en: "Culture" },
    { key: "sports", ar: "الرياضة", en: "Sport" },
    { key: "health", ar: "الصحة", en: "Health" },
    { key: "environment", ar: "البيئة والمناخ", en: "Environment & Climate" }
  ];

  /* Pure logic (unit-tested with fixtures in
     tests/ten-promises-quality.test.mjs). */
  function riyadhDateKey(now) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(now || new Date());
    var map = {};
    parts.forEach(function (part) { map[part.type] = part.value; });
    return map.year + "-" + map.month + "-" + map.day;
  }

  function toCount(value) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
  }

  function normalizeStats(raw) {
    var data = Array.isArray(raw) ? raw[0] : raw;
    if (!data || typeof data !== "object") return null;
    var byCategory = {};
    var source = data.today_by_category && typeof data.today_by_category === "object"
      ? data.today_by_category : {};
    Object.keys(source).forEach(function (key) {
      var count = toCount(source[key]);
      if (count !== null) byCategory[key] = count;
    });
    return {
      generatedAt: data.generated_at || null,
      todayRiyadh: data.today_riyadh || null,
      totalEdited: toCount(data.total_edited),
      todayTotal: toCount(data.today_total),
      todayByCategory: byCategory,
      missingImage: toCount(data.missing_image),
      missingSourceUrl: toCount(data.missing_source_url),
      missingEnglish: toCount(data.missing_english),
      /* null stays null: the why-it-matters box is not enabled yet. */
      missingWhy: data.missing_why === null || data.missing_why === undefined
        ? null : toCount(data.missing_why),
      gapsToday: Array.isArray(data.gaps_today)
        ? data.gaps_today.filter(function (key) { return typeof key === "string"; })
        : null,
      latestPublishedAt: data.latest_published_at || null
    };
  }

  function categoryRows(stats) {
    var known = {};
    var rows = SECTIONS.map(function (section) {
      known[section.key] = true;
      return {
        key: section.key, ar: section.ar, en: section.en,
        count: stats.todayByCategory[section.key] || 0
      };
    });
    Object.keys(stats.todayByCategory).forEach(function (key) {
      if (!known[key]) rows.push({ key: key, ar: key, en: key, count: stats.todayByCategory[key] });
    });
    return rows;
  }

  /* Gaps = main sections with zero stories today. Prefer the RPC's own
     gaps_today; fall back to deriving it from today_by_category. */
  function gapSections(stats) {
    var rows = categoryRows(stats);
    var byKey = {};
    rows.forEach(function (row) { byKey[row.key] = row; });
    if (stats.gapsToday) {
      return stats.gapsToday.map(function (key) {
        return byKey[key] || { key: key, ar: key, en: key, count: 0 };
      });
    }
    return rows.filter(function (row) { return row.count === 0; });
  }

  var TEXT = {
    ar: {
      title: "لوحة الجودة التحريرية", kicker: "WRLDLINE · جودة التحرير",
      lead: "أعداد مجمعة فقط من أخبارنا المحررة المنشورة (WRLDLINE NEWS)، واليوم محسوب بتوقيت الرياض. لا عناوين مسودات ولا بيانات مستخدمين هنا.",
      refresh: "تحديث", loading: "جارٍ جلب الأعداد…",
      today: "أخبار اليوم المحررة", total: "كل أخبارنا المحررة المنشورة",
      missingImage: "بلا صورة", missingSource: "بلا رابط مصدر",
      missingEnglish: "بلا نسخة إنجليزية", missingWhy: "بلا صندوق «ليش يهمني؟»",
      notEnabled: "غير مفعّل بعد",
      bySection: "أخبار اليوم حسب القسم", gaps: "فجوات أقسام اليوم",
      noGaps: "كل الأقسام الرئيسية نشرت اليوم.",
      gapNote: "أقسام رئيسية بصفر خبر محرر اليوم:",
      latest: "آخر نشر محرر", generated: "حُسبت الأعداد في",
      unavailableTitle: "لوحة الجودة غير مفعّلة بعد",
      unavailableBody: "دالة الإحصاء ten_quality_stats لم تُطبق على قاعدة البيانات بعد (404)، لذلك لا نعرض أي أعداد بدل اختلاق أصفار. ستعمل اللوحة فور تطبيقها.",
      errorTitle: "تعذر جلب الأعداد",
      errorBody: "حدث خطأ أثناء الاتصال بدالة الإحصاء. لم نعرض أعداداً قديمة أو مختلقة؛ جرّب التحديث.",
      protection: "الحماية: هذه الصفحة غير معلنة وغير مرتبطة بالتنقل العام، ودالة الإحصاء نفسها تتحقق خادمياً من دور الحساب (محرر/إداري فقط) وترفض الزوار والحسابات بلا دور. المعروض أعداد مجمعة من أخبار منشورة — لا بيانات مستخدمين أو إيميلات أو مسودات.",
      forbiddenTitle: "هذه اللوحة للمحررين فقط",
      forbiddenBody: "حسابك مسجل لكنه لا يحمل دور محرر أو إداري، فرفضت قاعدة البيانات إرسال الأعداد. سجّل الدخول بحساب له دور تحريري.",
      method: "الطريقة: دالة ten_quality_stats تجمع من أخبار source_name='WRLDLINE NEWS' وeditorial_status='published' فقط؛ «بلا نسخة إنجليزية» تعني غياب ترجمة إنجليزية مرتبطة بالخبر، و«غير مفعّل بعد» تعني أن عمود صندوق «ليش يهمني؟» لم يوجد بعد فلا يُحسب صفراً."
    },
    en: {
      title: "Editorial quality dashboard", kicker: "WRLDLINE · EDITORIAL QUALITY",
      lead: "Aggregate counts only, from our edited published stories (WRLDLINE NEWS), with today reckoned in Asia/Riyadh time. No draft headlines and no user data here.",
      refresh: "Refresh", loading: "Fetching counts…",
      today: "Edited stories today", total: "All our edited published stories",
      missingImage: "Missing image", missingSource: "Missing source URL",
      missingEnglish: "Missing English version", missingWhy: "Missing “why it matters” box",
      notEnabled: "Not enabled yet",
      bySection: "Today's stories by section", gaps: "Today's section gaps",
      noGaps: "Every main section published today.",
      gapNote: "Main sections with zero edited stories today:",
      latest: "Latest edited publication", generated: "Counts computed at",
      unavailableTitle: "The quality dashboard is not activated yet",
      unavailableBody: "The ten_quality_stats function has not been applied to the database yet (404), so we show no numbers rather than invented zeros. The dashboard will work as soon as it is applied.",
      errorTitle: "Could not fetch the counts",
      errorBody: "Something failed while calling the stats function. We show no stale or invented numbers; try refreshing.",
      protection: "Protection: this page is unlisted and not linked from public navigation, and the stats function itself enforces a server-side editor/admin role check, rejecting visitors and accounts without a role. Everything shown is an aggregate count of published stories — no user data, emails or drafts.",
      forbiddenTitle: "This dashboard is for editors only",
      forbiddenBody: "Your account is signed in but carries no editor or admin role, so the database refused to send the counts. Sign in with an account that has an editorial role.",
      method: "Method: ten_quality_stats aggregates only stories with source_name='WRLDLINE NEWS' and editorial_status='published'; “missing English version” means no linked English translation, and “not enabled yet” means the why-it-matters column does not exist yet, so it is never counted as zero."
    }
  };

  function init() {
    var lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "ar";
    var t = TEXT[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.title = t.title + " — WRLDLINE";

    function el(tag, text, cls) {
      var node = document.createElement(tag);
      if (text !== undefined && text !== null) node.textContent = String(text);
      if (cls) node.className = cls;
      return node;
    }
    function setText(id, text) {
      var node = document.getElementById(id);
      if (node) node.textContent = text;
    }
    function formatTime(value) {
      if (!value) return "—";
      var date = new Date(value);
      if (isNaN(date.getTime())) return String(value);
      return date.toLocaleString(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory",
        { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });
    }
    function countText(value) {
      return value === null || value === undefined
        ? t.notEnabled
        : value.toLocaleString(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory");
    }

    setText("qTitle", t.title);
    setText("qKicker", t.kicker);
    setText("qLead", t.lead);
    setText("qProtection", t.protection);
    setText("qMethod", t.method);
    setText("qBySectionTitle", t.bySection);
    setText("qGapsTitle", t.gaps);
    var refreshButton = document.getElementById("qRefresh");
    if (refreshButton) refreshButton.textContent = t.refresh;
    var langLink = document.getElementById("qLang");
    if (langLink) {
      langLink.href = lang === "en" ? "quality.html" : "quality.html?lang=en";
      langLink.textContent = lang === "en" ? "العربية" : "English";
    }

    var statusEl = document.getElementById("qStatus");
    var cardsEl = document.getElementById("qCards");
    var sectionsEl = document.getElementById("qSections");
    var gapsEl = document.getElementById("qGaps");
    var metaEl = document.getElementById("qMeta");

    function renderMessage(title, body) {
      cardsEl.textContent = "";
      sectionsEl.textContent = "";
      gapsEl.textContent = "";
      metaEl.textContent = "";
      var box = el("div", null, "q-empty");
      box.appendChild(el("h2", title));
      box.appendChild(el("p", body));
      cardsEl.appendChild(box);
    }

    function render(stats) {
      cardsEl.textContent = "";
      [
        [t.today, stats.todayTotal],
        [t.total, stats.totalEdited],
        [t.missingImage, stats.missingImage],
        [t.missingSource, stats.missingSourceUrl],
        [t.missingEnglish, stats.missingEnglish],
        [t.missingWhy, stats.missingWhy]
      ].forEach(function (pair) {
        var card = el("div", null, "q-card");
        card.appendChild(el("small", pair[0]));
        card.appendChild(el("strong", countText(pair[1])));
        cardsEl.appendChild(card);
      });

      sectionsEl.textContent = "";
      categoryRows(stats).forEach(function (row) {
        var line = el("div", null, "q-line" + (row.count === 0 ? " q-line-zero" : ""));
        line.appendChild(el("span", lang === "en" ? row.en : row.ar));
        line.appendChild(el("b", countText(row.count)));
        sectionsEl.appendChild(line);
      });

      gapsEl.textContent = "";
      var gaps = gapSections(stats);
      if (!gaps.length) {
        gapsEl.appendChild(el("p", t.noGaps, "q-muted"));
      } else {
        gapsEl.appendChild(el("p", t.gapNote, "q-muted"));
        var chips = el("div", null, "q-chips");
        gaps.forEach(function (row) {
          chips.appendChild(el("span", lang === "en" ? row.en : row.ar, "q-chip"));
        });
        gapsEl.appendChild(chips);
      }

      metaEl.textContent = "";
      var todayKey = stats.todayRiyadh || riyadhDateKey(new Date());
      metaEl.appendChild(el("span", t.generated + ": " + formatTime(stats.generatedAt) +
        " · Asia/Riyadh " + todayKey));
      metaEl.appendChild(el("span", t.latest + ": " + formatTime(stats.latestPublishedAt)));
    }

    var loading = false;
    function load() {
      if (loading) return;
      loading = true;
      if (statusEl) statusEl.textContent = t.loading;
      Promise.resolve()
        .then(function () {
          return window.WRLDLINE_AUTH && window.WRLDLINE_AUTH.getAccessToken
            ? window.WRLDLINE_AUTH.getAccessToken() : "";
        })
        .catch(function () { return ""; })
        .then(function (token) {
          var headers = {
            apikey: KEY,
            "Content-Type": "application/json",
            Accept: "application/json"
          };
          if (token) headers.Authorization = "Bearer " + token;
          return fetch(RPC_URL, {
            method: "POST",
            headers: headers,
            body: "{}",
            cache: "no-store"
          });
        }).then(function (response) {
        if (response.status === 401 || response.status === 403) {
          renderMessage(t.forbiddenTitle, t.forbiddenBody);
          return null;
        }
        if (response.status === 404) {
          renderMessage(t.unavailableTitle, t.unavailableBody);
          return null;
        }
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      }).then(function (data) {
        if (data === null) return;
        var stats = normalizeStats(data);
        if (!stats) throw new Error("Unexpected stats shape");
        render(stats);
      }).catch(function () {
        renderMessage(t.errorTitle, t.errorBody);
      }).finally(function () {
        loading = false;
        if (statusEl) statusEl.textContent = "";
      });
    }

    if (refreshButton) refreshButton.addEventListener("click", load);

    /* Fetch only after the site's sign-in gate allows the page, sending the
       session token for the RPC's server-side role check. If the gate
       script is absent (local preview), the RPC will refuse honestly. */
    if (window.WRLDLINE_AUTH) load();
    else if (document.querySelector('script[src*="auth-guard"]')) {
      document.addEventListener("wrldline:auth-ready", load, { once: true });
    } else load();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return {
    SECTIONS: SECTIONS,
    riyadhDateKey: riyadhDateKey,
    normalizeStats: normalizeStats,
    categoryRows: categoryRows,
    gapSections: gapSections
  };
});
