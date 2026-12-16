/* WRLDLINE NEWS — "ten developments" article enhancements (features 2, 3, 4, 8).
 *
 * Standalone module; the coordinator wires it into the article page.
 *   <link rel="stylesheet" href="/article-ten.css">
 *   <script src="/article-ten.js" defer></script>
 *   window.WLTenArticle.enhance(hostElement, normalizedArticle, lang)
 *
 * `article` is the object produced by normalizeArticle() in script.js
 * (title, summary, img, cat, country/eventCountryCode, src, published_at,
 * verification, verification_source_count, verification_updated_at, raw).
 * Raw DB rows also work: every field falls back to article.raw.* .
 *
 * Honesty rules baked in:
 *  - The «ليش يهمني؟ ووش بعد؟» box renders ONLY from the editorial columns
 *    ten_why_it_matters_ar/en and ten_what_next_ar/en. No AI text, no
 *    invented copy; absent values hide the box completely.
 *  - The verification badge is derived only from recorded verification
 *    data. It never claims confirmation that the data does not state.
 *  - Deep-reading links point only at pages that exist in this repo
 *    (context.html, mirror.html, history.html, dossier/index.html,
 *    country.html) or at explicit URLs recorded on the article.
 *  - The share card uses the article's real image; if CORS blocks it, the
 *    card is drawn on the site-identity background and the caller is told.
 */
(function (scope) {
  "use strict";

  var STORAGE_KEY = "wrldline:reading-level";
  var LEVELS = ["quick", "standard", "deep"];

  var CATEGORY_NAMES = {
    ar: { politics: "سياسة", rights: "حقوق وحريات", economy: "اقتصاد", security: "أمن ودفاع", tech: "تكنولوجيا", sports: "رياضة", culture: "ثقافة", health: "صحة", science: "علوم", environment: "بيئة", society: "مجتمع", world: "حول العالم", uncategorized: "غير مصنف" },
    en: { politics: "Politics", rights: "Rights & Freedoms", economy: "Economy", security: "Security & Defence", tech: "Technology", sports: "Sports", culture: "Culture", health: "Health", science: "Science", environment: "Environment", society: "Society", world: "Around the world", uncategorized: "Uncategorized" }
  };

  function normLang(lang) { return lang === "en" ? "en" : "ar"; }
  function t(lang, ar, en) { return normLang(lang) === "en" ? en : ar; }
  function rawOf(article) {
    return article && typeof article === "object" && article.raw && typeof article.raw === "object"
      ? article.raw : {};
  }
  function cleanText(value) {
    if (typeof value !== "string") return "";
    var text = value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!text || text === "-" || text === "—" || /^null$/i.test(text) || /^undefined$/i.test(text)) return "";
    return text;
  }
  function firstText(article, keys) {
    var raw = rawOf(article);
    for (var i = 0; i < keys.length; i++) {
      var value = cleanText(article && article[keys[i]]) || cleanText(raw[keys[i]]);
      if (value) return value;
    }
    return "";
  }
  function categoryLabel(article, lang) {
    var cat = cleanText(article && (article.cat || article.category)) ||
      cleanText(rawOf(article).category);
    if (!cat) return "";
    return CATEGORY_NAMES[normLang(lang)][cat.toLowerCase()] || cat;
  }
  function formatDate(value, lang) {
    if (!value) return "";
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return date.toLocaleDateString(normLang(lang) === "en" ? "en-GB" : "ar-SA",
        { year: "numeric", month: "long", day: "numeric" });
    } catch (_) { return date.toISOString().slice(0, 10); }
  }
  function formatDateTime(value, lang) {
    if (!value) return "";
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return date.toLocaleString(normLang(lang) === "en" ? "en-GB" : "ar-SA",
        { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (_) { return date.toISOString(); }
  }

  /* ------------------------------------------------------------------ *
   * Feature 2 — «ليش يهمني؟ ووش بعد؟» (editorial columns only)
   * ------------------------------------------------------------------ */
  function whyModel(article, lang) {
    lang = normLang(lang);
    var other = lang === "ar" ? "en" : "ar";
    function pick(base) {
      var preferred = firstText(article, [base + "_" + lang]);
      if (preferred) return { text: preferred, lang: lang };
      var fallback = firstText(article, [base + "_" + other]);
      if (fallback) return { text: fallback, lang: other };
      return { text: "", lang: lang };
    }
    var why = pick("ten_why_it_matters");
    var next = pick("ten_what_next");
    return {
      why: why.text, whyLang: why.lang,
      next: next.text, nextLang: next.lang,
      hasWhy: !!why.text, hasNext: !!next.text,
      hasAny: !!(why.text || next.text)
    };
  }

  /* ------------------------------------------------------------------ *
   * Feature 3 — verification badge (recorded data only, never invented)
   * ------------------------------------------------------------------ */
  function verificationModel(article, lang) {
    lang = normLang(lang);
    var raw = rawOf(article);
    var countRaw = article && article.verification_source_count != null
      ? article.verification_source_count
      : (raw.verification_source_count != null ? raw.verification_source_count : raw.source_count);
    var count = Math.floor(Number(countRaw));
    if (!Number.isFinite(count) || count < 0) count = 0;

    var updatedAt = cleanText(article && article.verification_updated_at) ||
      cleanText(raw.verification_updated_at);
    var updatedLabel = formatDateTime(updatedAt, lang);
    if (!updatedLabel) updatedAt = "";

    // One governing field for every badge on the story (header badge in
    // script.js, this badge, and the full trust panel in article-trust.js):
    // editorial_trust_status. The legacy `verification` column never
    // confirms anything by itself — in particular verification="multi"
    // only says several sources carried it, which does not establish
    // confirmation. Confirmed requires editorial_trust_status="confirmed"
    // with no pending re-review; disputed requires "disputed" (falling back
    // to a recorded verification="disputed" only when no trust status was
    // recorded at all); everything else is still being checked.
    var trustStatus = cleanText(raw.editorial_trust_status) ||
      cleanText(article && article.editorial_trust_status);
    var verification = cleanText(article && article.verification) ||
      cleanText(raw.verification);
    var needsReview = (article && article.trust_needs_review === true) || raw.trust_needs_review === true;

    // normalizeArticle() defaults verification to "unconfirmed" even when the
    // row recorded nothing, so presence of data is judged from the raw row /
    // count / timestamp — not from that default.
    var hasData = count > 0 || !!updatedAt || !!trustStatus ||
      !!cleanText(raw.verification) ||
      (!article || !article.raw) && !!verification && verification !== "unconfirmed";

    var state = "unknown";
    if (hasData) {
      if (trustStatus === "disputed" || (!trustStatus && verification === "disputed")) state = "disputed";
      else if (trustStatus === "confirmed" && !needsReview) state = "confirmed";
      else state = "unconfirmed";
    }

    var sourceLabel = "";
    if (count === 1) sourceLabel = t(lang, "مصدر واحد", "Single source");
    else if (count >= 2) sourceLabel = t(lang, "مصادر متعددة (" + count + ")", "Multiple sources (" + count + ")");

    var statusLabel = "";
    if (state === "confirmed") statusLabel = t(lang, "مؤكد", "Confirmed");
    else if (state === "disputed") statusLabel = t(lang, "محل خلاف", "Disputed");
    else if (state === "unconfirmed") statusLabel = t(lang, "قيد التحقق", "Verification in progress");

    var parts = [];
    if (!hasData) {
      parts.push(t(lang, "لم تُسجل بيانات تحقق بعد", "No verification data recorded yet"));
    } else {
      if (sourceLabel) parts.push(sourceLabel);
      if (statusLabel) parts.push(statusLabel);
      if (updatedLabel) parts.push(t(lang, "آخر تحقق: ", "Last checked: ") + updatedLabel);
    }

    return {
      hasData: hasData,
      state: state,               // confirmed | unconfirmed | disputed | unknown
      sourceCount: count,
      sourceLabel: sourceLabel,
      statusLabel: statusLabel,
      updatedAt: updatedAt,
      updatedLabel: updatedLabel,
      text: parts.join(" · ")
    };
  }

  /* ------------------------------------------------------------------ *
   * Article context RPC — the articles table is not anon-readable, and the
   * object handed to enhance() may not carry the ten_* columns or the full
   * verification fields. The coordinator provides:
   *   POST /rest/v1/rpc/ten_article_context  body { p_id: "<uuid>" }
   *   -> { id, ten_why_it_matters_ar/en, ten_what_next_ar/en, verification,
   *        verification_source_count, verification_updated_at,
   *        source_name, source_url }   (object or one-row array)
   * Any failure (404 before the RPC exists, network, bad shape) is silent:
   * the box stays hidden and the badge shows only what was already known.
   * ------------------------------------------------------------------ */
  var SUPABASE_URL = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  var SUPABASE_PUBLIC_KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var CONTEXT_FIELDS = ["ten_why_it_matters_ar", "ten_why_it_matters_en",
    "ten_what_next_ar", "ten_what_next_en", "verification",
    "verification_source_count", "verification_updated_at",
    "editorial_trust_status", "trust_needs_review",
    "source_name", "source_url"];

  function needsContext(article, lang) {
    if (!article || !UUID_RE.test(String(article.id || ""))) return false;
    var why = whyModel(article, lang);
    var badge = verificationModel(article, lang);
    return !why.hasAny || !badge.hasData || badge.sourceCount === 0;
  }

  // Pure merge: recorded context values win for their own fields; everything
  // else on the article is preserved. Returns a new object.
  function mergeContext(article, context) {
    if (!article || !context || typeof context !== "object" || Array.isArray(context)) {
      return article;
    }
    if (context.id && String(context.id).toLowerCase() !== String(article.id || "").toLowerCase()) {
      return article;
    }
    var merged = Object.assign({}, article);
    var raw = Object.assign({}, rawOf(article));
    CONTEXT_FIELDS.forEach(function (field) {
      if (context[field] != null && context[field] !== "") raw[field] = context[field];
    });
    merged.raw = raw;
    if (raw.verification) merged.verification = raw.verification;
    if (raw.verification_source_count != null) {
      merged.verification_source_count = Number(raw.verification_source_count) || 0;
    }
    if (raw.verification_updated_at) merged.verification_updated_at = raw.verification_updated_at;
    if (raw.editorial_trust_status) merged.editorial_trust_status = raw.editorial_trust_status;
    if (raw.trust_needs_review != null) merged.trust_needs_review = raw.trust_needs_review === true;
    CONTEXT_FIELDS.slice(0, 4).forEach(function (field) {
      if (raw[field]) merged[field] = raw[field];
    });
    if (!merged.src && raw.source_name) merged.src = raw.source_name;
    if (!merged.sourceURL && raw.source_url) merged.sourceURL = raw.source_url;
    return merged;
  }

  async function fetchArticleContext(article, options) {
    options = options || {};
    var id = String((article && article.id) || "");
    if (!UUID_RE.test(id)) return null;
    var request = options.fetch || (scope && scope.fetch && scope.fetch.bind(scope));
    if (!request) return null;
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller
      ? setTimeout(function () { controller.abort(); }, options.timeout || 8000) : null;
    try {
      var response = await request(
        (options.supabaseUrl || SUPABASE_URL) + "/rest/v1/rpc/ten_article_context", {
          method: "POST", mode: "cors", credentials: "omit", cache: "no-store",
          signal: controller ? controller.signal : undefined,
          headers: {
            "Content-Type": "application/json",
            apikey: options.supabaseKey || SUPABASE_PUBLIC_KEY
          },
          body: JSON.stringify({ p_id: id.toLowerCase() })
        });
      if (!response || !response.ok) return null;
      var data = await response.json();
      var row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row !== "object") return null;
      if (row.id && String(row.id).toLowerCase() !== id.toLowerCase()) return null;
      return row;
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------------------ *
   * Feature 4 — three reading levels
   * ------------------------------------------------------------------ */
  function isLevel(value) { return LEVELS.indexOf(value) !== -1; }
  function readStoredLevel(storage) {
    try {
      var store = storage || (scope && scope.localStorage);
      var value = store && store.getItem(STORAGE_KEY);
      return isLevel(value) ? value : "standard";
    } catch (_) { return "standard"; }
  }
  function storeLevel(level, storage) {
    if (!isLevel(level)) return false;
    try {
      var store = storage || (scope && scope.localStorage);
      if (!store) return false;
      store.setItem(STORAGE_KEY, level);
      return true;
    } catch (_) { return false; }
  }
  function shortSummary(article, maxLength) {
    var limit = maxLength || 280;
    var summary = cleanText(article && article.summary) || cleanText(rawOf(article).summary);
    if (summary.length <= limit) return summary;
    var cut = summary.slice(0, limit);
    var lastStop = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("؟"), cut.lastIndexOf("!"), cut.lastIndexOf("؛"));
    if (lastStop > limit * 0.5) return cut.slice(0, lastStop + 1);
    var lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut) + "…";
  }

  function safeLink(value) {
    var text = cleanText(value);
    if (!text || /[\s\u0000-\u001f\u007f]/.test(text)) return "";
    if (/^[a-z0-9][a-z0-9/_-]*\.html(\?[a-z0-9=&%._+-]*)?$/i.test(text)) return text;
    try {
      var url = new URL(text);
      return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password
        ? url.href : "";
    } catch (_) { return ""; }
  }

  // Only pages that exist in this repository, plus explicit recorded URLs.
  function deepLinks(article, lang) {
    lang = normLang(lang);
    var raw = rawOf(article);
    var topic = cleanText(article && article.cat) || cleanText(raw.category);
    var countryCode = cleanText(article && article.eventCountryCode) ||
      cleanText(raw.event_country_code) || cleanText(raw.ai_country_code);
    var country = cleanText(article && (article.country || article.eventCountry)) ||
      cleanText(raw.country);
    var params = new URLSearchParams();
    if (topic) params.set("topic", topic);
    if (countryCode) params.set("country", countryCode);
    else if (country) params.set("country", country);
    var query = params.toString() ? "?" + params.toString() : "";

    var links = [];
    function add(href, ar, en, noteAr, noteEn) {
      var safe = safeLink(href);
      if (!safe || links.some(function (l) { return l.href === safe; })) return;
      links.push({ href: safe, label: t(lang, ar, en), note: t(lang, noteAr, noteEn) });
    }
    add(raw.event_url || raw.dossier_url, "ملف الحدث", "Event dossier",
      "ملف مسجل لهذا الحدث", "Recorded file for this event");
    add("context.html" + query, "السياق", "Context",
      "خلفية الحدث وما سبقه", "Background to this story");
    add("mirror.html" + query, "مرآة التاريخ", "History mirror",
      "أحداث مشابهة من التاريخ", "Similar moments from history");
    add("history.html" + query, "الموسوعة التاريخية", "History encyclopedia",
      "تعمّق في الجذور التاريخية", "Dig into the historical roots");
    add("dossier/index.html" + query, "الملفات", "Dossiers",
      "ملفات تحليلية موسعة", "In-depth analytical dossiers");
    if (/^[A-Za-z]{3}$/.test(countryCode)) {
      add("country.html?c=" + encodeURIComponent(countryCode.toUpperCase()),
        "صفحة الدولة", "Country page", "أخبار وسياق الدولة المعنية", "News and context for the country involved");
    }
    add(raw.context_url, "رابط سياق مسجل", "Recorded context link", "", "");
    add(raw.history_url || raw.mirror_url, "رابط تاريخي مسجل", "Recorded history link", "", "");
    return links;
  }

  /* ------------------------------------------------------------------ *
   * DOM builders (browser only; return null when there is nothing honest
   * to show, so callers can simply skip appending)
   * ------------------------------------------------------------------ */
  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function docOf() { return scope && scope.document ? scope.document : null; }

  function verificationBadge(article, lang) {
    var doc = docOf();
    if (!doc) return null;
    lang = normLang(lang);
    var model = verificationModel(article, lang);
    var badge = el(doc, "p", "wl-ten-badge wl-ten-badge--" + model.state);
    badge.dir = lang === "en" ? "ltr" : "rtl";
    badge.setAttribute("role", "status");
    var dot = el(doc, "span", "wl-ten-badge-dot");
    dot.setAttribute("aria-hidden", "true");
    badge.append(dot, el(doc, "span", "wl-ten-badge-label",
      t(lang, "التحقق: ", "Verification: ")), el(doc, "span", null, model.text));
    badge.dataset.verificationState = model.state;
    badge.dataset.sourceCount = String(model.sourceCount);
    return badge;
  }

  function whyBox(article, lang) {
    var doc = docOf();
    if (!doc) return null;
    lang = normLang(lang);
    var model = whyModel(article, lang);
    if (!model.hasAny) return null;
    var box = el(doc, "section", "wl-ten-why");
    box.dir = lang === "en" ? "ltr" : "rtl";
    box.setAttribute("aria-label", t(lang, "ليش يهمني؟ ووش بعد؟", "Why it matters and what next"));
    if (model.hasWhy) {
      var whyBlock = el(doc, "div", "wl-ten-why-block");
      whyBlock.append(el(doc, "h2", null, t(lang, "ليش يهمني؟", "Why it matters")));
      var whyText = el(doc, "p", null, model.why);
      whyText.dir = "auto"; whyText.lang = model.whyLang;
      whyBlock.append(whyText);
      box.append(whyBlock);
    }
    if (model.hasNext) {
      var nextBlock = el(doc, "div", "wl-ten-why-block wl-ten-why-block--next");
      nextBlock.append(el(doc, "h2", null, t(lang, "وش بعد؟", "What next")));
      var nextText = el(doc, "p", null, model.next);
      nextText.dir = "auto"; nextText.lang = model.nextLang;
      nextBlock.append(nextText);
      box.append(nextBlock);
    }
    return box;
  }

  /* ------------------------------------------------------------------ *
   * Feature 8 — share card PNG via canvas
   * ------------------------------------------------------------------ */
  var CARD_W = 1200, CARD_H = 630;
  var NAVY = "#0d1a2b", NAVY2 = "#1d3550", GOLD = "#c99b55", PAPER = "#f5f2ea";

  function canvasText(value) {
    // Strip pictographs/control chars that render as empty boxes on some systems.
    return cleanText(value).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "").trim();
  }
  function wrapLines(ctx, text, maxWidth, maxLines) {
    var words = text.split(/\s+/).filter(Boolean);
    var lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var trial = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(trial).width <= maxWidth || !line) line = trial;
      else { lines.push(line); line = words[i]; if (lines.length === maxLines) break; }
    }
    if (lines.length < maxLines && line) lines.push(line);
    if (lines.length === maxLines) {
      var joined = lines.join(" ");
      if (joined.length < text.length) {
        var last = lines[maxLines - 1];
        while (last && ctx.measureText(last + "…").width > maxWidth) last = last.slice(0, -1).trim();
        lines[maxLines - 1] = last + "…";
      }
    }
    return lines;
  }
  function loadCardImage(src) {
    return new Promise(function (resolve) {
      if (!src || typeof scope.Image !== "function") return resolve(null);
      var img = new scope.Image();
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 8000);
      img.crossOrigin = "anonymous";
      img.onload = function () {
        if (done) return; done = true; clearTimeout(timer);
        resolve(img.naturalWidth > 0 ? img : null);
      };
      img.onerror = function () {
        if (done) return; done = true; clearTimeout(timer); resolve(null);
      };
      img.src = src;
    });
  }

  async function shareCard(article, lang, options) {
    var doc = docOf();
    if (!doc) throw new Error("shareCard requires a browser document");
    lang = normLang(lang);
    options = options || {};
    var rtl = lang === "ar";
    var title = canvasText(article && article.title) ||
      canvasText(rawOf(article).title) || "WRLDLINE NEWS";
    var category = canvasText(categoryLabel(article, lang));
    var date = formatDate(article && article.published_at || rawOf(article).published_at, lang);
    var source = canvasText(article && article.src) || canvasText(rawOf(article).source_name);
    var imageSrc = cleanText(article && article.img) || cleanText(rawOf(article).image_url);

    // Site fonts (index.html loads IBM Plex Sans Arabic + Manrope from Google
    // Fonts; design.css/wrld.css use the same families). Wait for them so
    // Arabic never falls back to a box-rendering default.
    try {
      if (doc.fonts) {
        await Promise.all([
          doc.fonts.load('700 54px "IBM Plex Sans Arabic"', title),
          doc.fonts.load('800 30px "Manrope"', "WRLDLINE NEWS")
        ]).catch(function () {});
        await doc.fonts.ready;
      }
    } catch (_) {}

    var img = options.image === false ? null : await loadCardImage(imageSrc);
    var usedImage = !!img;
    var notice = usedImage ? "" : (imageSrc
      ? t(lang, "تعذر استخدام صورة الخبر (قيود CORS أو التحميل)، فأُنشئت البطاقة بخلفية هوية الموقع.",
              "The story image could not be used (CORS or load failure), so the card uses the site-identity background.")
      : t(lang, "لا توجد صورة للخبر، فأُنشئت البطاقة بخلفية هوية الموقع.",
              "This story has no image, so the card uses the site-identity background."));

    var canvas = doc.createElement("canvas");
    canvas.width = CARD_W; canvas.height = CARD_H;
    var ctx = canvas.getContext("2d");

    var grad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
    grad.addColorStop(0, NAVY2); grad.addColorStop(1, NAVY);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, CARD_W, CARD_H);

    var textTop = 150;
    if (img) {
      var imgH = 300;
      var scale = Math.max(CARD_W / img.naturalWidth, imgH / img.naturalHeight);
      var dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, CARD_W, imgH); ctx.clip();
      ctx.drawImage(img, (CARD_W - dw) / 2, (imgH - dh) / 2, dw, dh);
      var fade = ctx.createLinearGradient(0, imgH - 120, 0, imgH);
      fade.addColorStop(0, "rgba(13,26,43,0)"); fade.addColorStop(1, NAVY);
      ctx.fillStyle = fade; ctx.fillRect(0, imgH - 120, CARD_W, 120);
      ctx.restore();
      textTop = imgH + 28;
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.font = '800 420px "Manrope", sans-serif';
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("W", CARD_W / 2, CARD_H / 2 + 30);
      ctx.restore();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, CARD_W - 56, CARD_H - 56);
      textTop = 190;
    }

    var margin = 72;
    var x = rtl ? CARD_W - margin : margin;
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    ctx.textBaseline = "alphabetic";

    // Wordmark always LTR, anchored to the reading-start side.
    ctx.save();
    ctx.direction = "ltr";
    ctx.font = '800 30px "Manrope", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillStyle = PAPER;
    var mark = "WRLDLINE ";
    var markW = ctx.measureText(mark).width;
    var newsW = ctx.measureText("NEWS").width;
    var markX = rtl ? CARD_W - margin - markW - newsW : margin;
    ctx.textAlign = "left";
    ctx.fillText(mark, markX, 84);
    ctx.fillStyle = GOLD;
    ctx.fillText("NEWS", markX + markW, 84);
    ctx.restore();

    // Gold rule under the wordmark.
    ctx.fillStyle = GOLD;
    ctx.fillRect(rtl ? CARD_W - margin - 120 : margin, 104, 120, 5);

    var meta = [category, date].filter(Boolean).join(" · ");
    var y = textTop;
    if (meta) {
      ctx.font = '600 26px "IBM Plex Sans Arabic", "Manrope", sans-serif';
      ctx.fillStyle = GOLD;
      ctx.fillText(meta, x, y);
      y += 30;
    }

    // Title: shrink until it fits in at most 3 lines.
    var maxWidth = CARD_W - margin * 2;
    var size = usedImage ? 42 : 56, lines = [];
    while (size >= 30) {
      ctx.font = '700 ' + size + 'px "IBM Plex Sans Arabic", "Manrope", sans-serif';
      lines = wrapLines(ctx, title, maxWidth, 3);
      if (lines.length < 3 || size === 30) break;
      size -= 4;
    }
    ctx.fillStyle = "#ffffff";
    var lineHeight = size * 1.45;
    y += size * 0.9;
    lines.forEach(function (line) { ctx.fillText(line, x, y); y += lineHeight; });

    if (source) {
      ctx.font = '500 24px "IBM Plex Sans Arabic", "Manrope", sans-serif';
      ctx.fillStyle = "rgba(245,242,234,0.75)";
      ctx.fillText((rtl ? "المصدر: " : "Source: ") + source, x, CARD_H - 48);
    }

    var blob = await new Promise(function (resolve) {
      if (canvas.toBlob) canvas.toBlob(resolve, "image/png");
      else resolve(null);
    });
    if (!blob) throw new Error("Could not encode the share card as PNG");
    var id = cleanText(article && article.id) || "story";
    return {
      blob: blob,
      canvas: canvas,
      usedImage: usedImage,
      notice: notice,
      filename: "wrldline-" + id.replace(/[^a-z0-9-]+/gi, "-") + ".png"
    };
  }

  function downloadBlob(blob, filename) {
    var doc = docOf();
    var url = scope.URL.createObjectURL(blob);
    var a = doc.createElement("a");
    a.href = url; a.download = filename;
    doc.body.append(a); a.click(); a.remove();
    setTimeout(function () { scope.URL.revokeObjectURL(url); }, 4000);
  }
  async function downloadShareCard(article, lang) {
    var card = await shareCard(article, lang);
    downloadBlob(card.blob, card.filename);
    return card;
  }
  async function shareShareCard(article, lang) {
    var card = await shareCard(article, lang);
    var title = cleanText(article && article.title) || "WRLDLINE NEWS";
    try {
      var file = new scope.File([card.blob], card.filename, { type: "image/png" });
      if (scope.navigator && scope.navigator.canShare && scope.navigator.canShare({ files: [file] })) {
        await scope.navigator.share({ files: [file], title: title, text: title });
        return { card: card, shared: true, notice: card.notice };
      }
    } catch (error) {
      if (error && error.name === "AbortError") return { card: card, shared: false, notice: card.notice };
    }
    downloadBlob(card.blob, card.filename);
    return {
      card: card, shared: false,
      notice: [card.notice, t(lang, "المشاركة المباشرة غير متاحة هنا، فنُزّلت البطاقة بدلاً من ذلك.",
        "Direct sharing is unavailable here, so the card was downloaded instead.")].filter(Boolean).join(" ")
    };
  }

  /* ------------------------------------------------------------------ *
   * enhance(host, article, lang, options?) — wires features 2/3/4/8 into
   * the existing article markup without restructuring it.
   * options: { storage, initialLevel, onLevelChange(level) }
   * Returns { root, setLevel(level), getLevel(), destroy() } or null.
   * ------------------------------------------------------------------ */
  function enhance(host, article, lang, options) {
    var doc = docOf();
    if (!doc || !host || !article) return null;
    lang = normLang(lang);
    options = options || {};
    var rtl = lang === "ar";

    host.querySelectorAll(":scope > .wl-ten, :scope .modal-article-body > .wl-ten")
      .forEach(function (node) { node.remove(); });

    var root = el(doc, "div", "wl-ten");
    root.dir = rtl ? "rtl" : "ltr";
    root.lang = lang;

    // Reading-level toolbar (feature 4)
    var toolbar = el(doc, "div", "wl-ten-levels");
    toolbar.setAttribute("role", "group");
    toolbar.setAttribute("aria-label", t(lang, "مستوى القراءة", "Reading level"));
    var levelDefs = [
      { id: "quick", ar: "٣٠ ثانية", en: "30 seconds" },
      { id: "standard", ar: "٣ دقائق", en: "3 minutes" },
      { id: "deep", ar: "تعمّق", en: "Go deeper" }
    ];
    var buttons = {};
    levelDefs.forEach(function (def) {
      var button = el(doc, "button", "wl-ten-level", t(lang, def.ar, def.en));
      button.type = "button";
      button.dataset.level = def.id;
      button.setAttribute("aria-pressed", "false");
      if (def.id === "quick") button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", function () {
        // The 30-second button toggles its summary panel open/closed;
        // pressing it again returns to the standard reading level.
        if (def.id === "quick" && level === "quick") setLevel("standard", true);
        else setLevel(def.id, true);
      });
      buttons[def.id] = button;
      toolbar.append(button);
    });
    toolbar.addEventListener("keydown", function (event) {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      var current = LEVELS.indexOf(level);
      var next = event.key === "Home" ? 0
        : event.key === "End" ? LEVELS.length - 1
        : current + ((event.key === "ArrowRight") === rtl ? -1 : 1);
      next = Math.max(0, Math.min(LEVELS.length - 1, next));
      event.preventDefault();
      setLevel(LEVELS[next], true);
      buttons[LEVELS[next]].focus();
    });
    root.append(toolbar);

    var current = article;
    var badgeHolder = el(doc, "div", "wl-ten-badge-holder");
    var whyHolder = el(doc, "div", "wl-ten-why-holder");
    function renderContext() {
      var badge = verificationBadge(current, lang);
      badgeHolder.replaceChildren();
      if (badge) badgeHolder.append(badge);
      var why = whyBox(current, lang);
      whyHolder.replaceChildren();
      if (why) whyHolder.append(why);
    }
    renderContext();
    root.append(badgeHolder, whyHolder);

    // 30-second panel: title (only if the host has no <h1> of its own, to
    // avoid duplicating the reader header) + short summary + why box above.
    var quick = el(doc, "section", "wl-ten-quick");
    quick.id = "wl-ten-quick-" + String(article.id || "story").replace(/[^a-zA-Z0-9_-]/g, "");
    quick.setAttribute("role", "region");
    quick.setAttribute("aria-label", t(lang, "الخلاصة في ٣٠ ثانية", "The 30-second version"));
    buttons.quick.setAttribute("aria-controls", quick.id);
    if (!host.querySelector("h1")) {
      var quickTitle = el(doc, "h2", null, cleanText(article.title) || cleanText(rawOf(article).title));
      quickTitle.dir = "auto";
      if (quickTitle.textContent) quick.append(quickTitle);
    }
    var summary = shortSummary(article);
    if (summary) {
      var quickSummary = el(doc, "p", null, summary);
      quickSummary.dir = "auto";
      quick.append(quickSummary);
    }
    root.append(quick);

    // Deep panel: real related pages only.
    var deep = el(doc, "nav", "wl-ten-deep");
    deep.setAttribute("aria-label", t(lang, "تعمّق أكثر", "Go deeper"));
    deep.append(el(doc, "h2", null, t(lang, "تعمّق أكثر", "Go deeper")));
    var list = el(doc, "ul", "wl-ten-deep-list");
    deepLinks(article, lang).forEach(function (link) {
      var item = el(doc, "li");
      var a = el(doc, "a", "wl-ten-deep-link");
      a.href = link.href;
      a.append(el(doc, "strong", null, link.label));
      if (link.note) a.append(el(doc, "small", null, link.note));
      item.append(a);
      list.append(item);
    });
    deep.append(list);
    root.append(deep);

    // Share card actions (feature 8)
    var actions = el(doc, "div", "wl-ten-share");
    var status = el(doc, "p", "wl-ten-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    function busy(button, work) {
      return async function () {
        if (button.disabled) return;
        button.disabled = true;
        status.textContent = t(lang, "جارٍ إنشاء البطاقة…", "Creating the card…");
        try {
          var result = await work();
          status.textContent = (result && result.notice) || "";
        } catch (_) {
          status.textContent = t(lang, "تعذر إنشاء بطاقة المشاركة.", "Could not create the share card.");
        } finally { button.disabled = false; }
      };
    }
    var downloadButton = el(doc, "button", "wl-ten-share-button",
      t(lang, "بطاقة مشاركة", "Share card"));
    downloadButton.type = "button";
    downloadButton.addEventListener("click", busy(downloadButton, function () {
      return downloadShareCard(current, lang);
    }));
    var shareButton = el(doc, "button", "wl-ten-share-button wl-ten-share-button--ghost",
      t(lang, "مشاركة البطاقة", "Share the card"));
    shareButton.type = "button";
    shareButton.addEventListener("click", busy(shareButton, function () {
      return shareShareCard(current, lang);
    }));
    actions.append(downloadButton, shareButton, status);
    root.append(actions);

    // Insert after the reader header when present, else at the top of the
    // article body / host. Existing structure is never rebuilt.
    var header = host.querySelector(".reader-article-header");
    var body = host.querySelector(".modal-article-body");
    if (header && header.parentElement) header.after(root);
    else if (body) body.prepend(root);
    else host.prepend(root);

    // Existing sections toggled per level. Only elements visible at enhance
    // time are managed, so originally-hidden content stays hidden.
    var managed = Array.prototype.slice.call(
      host.querySelectorAll(".reader-step, .edition-related, .article-actions")
    ).filter(function (node) { return !node.hidden && !root.contains(node); });

    var level = isLevel(options.initialLevel)
      ? options.initialLevel : readStoredLevel(options.storage);

    function setLevel(next, persist) {
      if (!isLevel(next)) return level;
      level = next;
      host.dataset.wlTenLevel = level;
      LEVELS.forEach(function (id) {
        buttons[id].setAttribute("aria-pressed", String(id === level));
        buttons[id].classList.toggle("is-active", id === level);
      });
      buttons.quick.setAttribute("aria-expanded", String(level === "quick"));
      quick.hidden = level !== "quick";
      deep.hidden = level !== "deep";
      managed.forEach(function (node) { node.hidden = level === "quick"; });
      if (persist) storeLevel(level, options.storage);
      if (typeof options.onLevelChange === "function") options.onLevelChange(level);
      return level;
    }
    setLevel(level, false);

    // Fetch recorded context when the handed-in article lacks the ten_*
    // values or full verification data. Silent on any failure.
    var destroyed = false;
    var ready = Promise.resolve(current);
    if (!options.disableContextFetch && needsContext(current, lang)) {
      ready = fetchArticleContext(current, options).then(function (context) {
        if (context && !destroyed) {
          current = mergeContext(current, context);
          renderContext();
        }
        return current;
      });
    }

    return {
      root: root,
      ready: ready, // resolves to the (possibly context-merged) article
      setLevel: function (next) { return setLevel(next, true); },
      getLevel: function () { return level; },
      getArticle: function () { return current; },
      destroy: function () {
        destroyed = true;
        managed.forEach(function (node) { node.hidden = false; });
        delete host.dataset.wlTenLevel;
        root.remove();
      }
    };
  }

  var api = {
    enhance: enhance,
    verificationBadge: verificationBadge,
    whyBox: whyBox,
    shareCard: shareCard,
    downloadShareCard: downloadShareCard,
    shareShareCard: shareShareCard,
    // Pure, Node-testable logic:
    verificationModel: verificationModel,
    whyModel: whyModel,
    needsContext: needsContext,
    mergeContext: mergeContext,
    fetchArticleContext: fetchArticleContext,
    deepLinks: deepLinks,
    shortSummary: shortSummary,
    readStoredLevel: readStoredLevel,
    storeLevel: storeLevel,
    levels: LEVELS.slice(),
    storageKey: STORAGE_KEY
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (scope && scope.document) scope.WLTenArticle = api;
})(typeof window !== "undefined" ? window : globalThis);
