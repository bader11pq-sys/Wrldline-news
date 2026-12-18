/* Shared, side-effect-free helpers for homepage discovery. */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WLDiscovery = api;
})(globalThis, () => {
  function normalize(value) {
    return String(value ?? "").normalize("NFKD").toLowerCase()
      .replace(/[\p{M}\p{Cf}\u0640]/gu, "")
      .replace(/\u0671/g, "ا").replace(/ى/g, "ي")
      .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0))
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function search(articles, input, labels = () => [], limit = 30) {
    const query = normalize(input);
    if (!query) return { count: 0, matches: [] };
    const terms = [...new Set(query.split(" "))];
    const matches = [];
    for (const article of articles) {
      const title = normalize(article.title);
      const original = normalize(article.originalTitle);
      const translated = normalize(article.translationTitle);
      const titles = [title, original, translated];
      const metadata = normalize([article.src, article.country, ...labels(article)].join(" "));
      const body = normalize([article.summary, article.originalSummary, article.translationSummary].join(" "));
      const haystack = `${titles.join(" ")} ${metadata} ${body}`;
      if (!terms.every(term => haystack.includes(term))) continue;
      const score = (titles.some(value => value.includes(query)) ? 12 : 0)
        + terms.reduce((total, term) => total + (titles.some(value => value.includes(term)) ? 4 : metadata.includes(term) ? 2 : 1), 0);
      matches.push({ article, score });
    }
    matches.sort((a, b) => b.score - a.score || compareDates(a.article, b.article, "newest"));
    return { count: matches.length, matches: matches.slice(0, limit).map(hit => hit.article) };
  }

  function compareDates(a, b, order) {
    const first = Date.parse(a.published_at), second = Date.parse(b.published_at);
    if (!Number.isFinite(first)) return Number.isFinite(second) ? 1 : 0;
    if (!Number.isFinite(second)) return -1;
    return order === "oldest" ? first - second : second - first;
  }

  function feedFreshness(articles, checkedAt) {
    const quietAfter = 6 * 60 * 60 * 1000;
    let hasVisibleArticles = false, newest = null;
    for (const article of articles) {
      if (article.isNewsDataOnly) continue;
      hasVisibleArticles = true;
      const publishedAt = Date.parse(article.published_at);
      if (Number.isFinite(publishedAt) && publishedAt <= checkedAt && (newest === null || publishedAt > newest)) {
        newest = publishedAt;
      }
    }
    if (newest === null) return { status: hasVisibleArticles ? "undated" : "empty", newest };
    return { status: checkedAt - newest >= quietAfter ? "quiet" : "recent", newest };
  }

  const formats = Object.freeze(["news","analysis","opinion","sponsored"]);

  function filter(articles, { category, country, format = "all", sort, followOnly, follows }) {
    return articles.filter(a => !a.isNewsDataOnly
      && (category === "all" || a.cat === category)
      && (country === "all" || a.eventCountryCode === country)
      && (format === "all" || a.contentType === format)
      && (!followOnly || follows.category.includes(a.cat) || follows.country.includes(a.country)))
      .sort((a, b) => compareDates(a, b, sort));
  }

  const STOP = new Set("في من الى علي عن ان ما لا لم لن هو هي كان كانت بعد قبل عند لدى بين غير اكثر اول خلال ضد نحو حول منذ حتى اذا كما لكن بل او ثم قد لقد يتم تكون يكون هذا هذه ذلك التي الذي مع له لها به بها فيه فيها منه منها عليه عليها عنوان الخبر خبر قال قالت اعلن اعلنت اليوم امس جديد جديدة رسمي رسمية مسؤول مسؤولون حكومة دولة منطقة مدينة الف مليون مليار نسبة تقرير بيان مصادر مصدر وكالة صحيفة قناة موقع حساب منشور صورة فيديو هيئة السبت الاحد الاثنين الثلاثاء الاربعاء الخميس الجمعة السعودية سعودية السعودي the and for with from that this after before over under into says said new تقارير اولية اولي اميركي اميركية الاميركي الاميركية الامريكي الامريكية واشنطن ترامب اسرائيل اسرائيلية ايران ايراني ايرانية طهران حماس غزة الضفة لبنان لبنانية سوريا سورية العراق تركيا روسيا اوكرانيا الصين الصينية بكين موسكو وول ستريت الكونغرس النواب الشيوخ البرلمان الاوروبي المتحدة الامم مجلس الرئيس وزير وزيرة الخارجية المسؤولين مسؤولة دول دولية هجوم هجمات عملية عمليات محادثات اتفاق اتفاقات ازمة مفاوضات لاول مرة دون يبلغ بلغت هزيمة فوز تعادل يستعد تستعد يعلن تعلن يقول تقول يؤكد تؤكد يرفع ترفع يخفض تخفض يقلص يتراجع مستوى مستويات شخص اشخاص دولة دول عاصمة مدينة منطقة اشهر أدنى أعلى فعليا مشروع مشاريع قرب نحو خلال بعد قبل منذ حتى لدى بين ضد حول يناير فبراير مارس ابريل مايو يونيو يوليو اغسطس سبتمبر اكتوبر نوفمبر ديسمبر ايرادات قياسية انشطة اجزاء".split(" "));
  // Exactly the standalone page's logic (topicRelated in the public
  // worker): current story title and candidate title only — summary text
  // and translated/original titles shared report boilerplate and actor
  // names and called Gulf, Cuba and Israel stories "related". The
  // stoplist also drops newsroom boilerplate, countries and actors, so
  // two unrelated stories that only share those words show nothing.
  // Fold the definite article, then map only long-enough ة/plural/possessive
  // stems to a marked form. The marker keeps a derived stem (منطقة → منطق~,
  // جامعة → جامع~) separate from the plain word (منطق، جامع), so distinct words
  // never collapse, while ناقلة and الناقلات still share ناقل~. Keep this in
  // step with topicStem in cloudflare/workers/wrldline-public/worker.js.
  function topicStem(word) {
    let w = word;
    if (w.length > 4) w = w.replace(/^(?:و|ف|ب|ك|ل)?ال/, "");
    const feminine = w.match(/^(.*)ة$/);
    if (feminine && feminine[1].length >= 4) return feminine[1] + "~";
    const plural = w.match(/^(.*)(?:ات|ون|ين|ان|ها|هم|هن)$/);
    if (plural && plural[1].length >= 4) return plural[1] + "~";
    return w;
  }
  const tokenize = value => normalize(value).split(" ")
    .filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(topicStem).filter(w => w.length >= 3);
  const subjectTokens = a => new Set(tokenize(a.title));
  const titleTokens = a => new Set(tokenize(a.title));
  function related(articles, current, limit = 3) {
    const mine = subjectTokens(current);
    if (!mine.size) return [];
    const pool = dedupe(articles.filter(a => a.id !== current.id && !a.isNewsDataOnly && a.contentType !== "sponsored"
      && (!a.sourceURL || a.sourceURL !== current.sourceURL)
      && normalize(a.title) !== normalize(current.title)));
    // Words carried by a large share of the whole feed (إسرائيل، أميركا…)
    // are scenery, not a shared subject; drop them before counting.
    const df = new Map();
    for (const a of pool) for (const w of titleTokens(a)) df.set(w, (df.get(w) || 0) + 1);
    const ceiling = Math.max(3, Math.ceil(pool.length * 0.25));
    return pool
      .map(a => {
        const shared = [...titleTokens(a)].filter(w => mine.has(w) && (df.get(w) || 0) <= ceiling).length;
        const score = shared * 2
          + (current.eventCountryCode && a.eventCountryCode === current.eventCountryCode ? 1 : 0)
          + (current.cat !== "uncategorized" && a.cat === current.cat ? 0.5 : 0);
        return { a, shared, score };
      })
      // Topic first: a shared section or country alone is not related
      // coverage, and one shared word is not a subject either.
      .filter(x => x.shared >= 2)
      .sort((x,y) => y.score - x.score || compareDates(x.a,y.a,"newest"))
      .slice(0,limit).map(x => x.a);
  }

  function isPromotionalHeadline(value) {
    const title = normalize(value);
    return /\b(?:promo(?:tional)?|bonus|coupon|referral|discount) code\b|\b(?:betting|casino|sportsbook) promo\b|(?:^| )(?:كود|رمز) (?:ال)?(?:خصم|ترويجي)(?: |$)/.test(title);
  }

  function dedupe(articles, exclude = []) {
    const ids = new Set(), titles = new Set(), urls = new Set();
    const titleKey = article => normalize(article.title || article.originalTitle);
    const urlKey = article => String(article.sourceURL || "").split("#")[0].replace(/\/$/, "");
    for (const article of exclude) {
      ids.add(article.id);
      titles.add(titleKey(article));
      urls.add(urlKey(article));
    }
    return [...articles].sort((a,b) => compareDates(a,b,"newest")).filter(article => {
      const key = titleKey(article);
      const url = urlKey(article);
      if (ids.has(article.id) || (key && titles.has(key)) || (url && urls.has(url))) return false;
      ids.add(article.id);
      if (key) titles.add(key);
      if (url) urls.add(url);
      return true;
    });
  }

  return { normalize, search, formats, filter, related, isPromotionalHeadline, dedupe, feedFreshness };
});
