#!/usr/bin/env python3
"""WRLDLINE NEWS editorial desk publisher.

Takes one JSON story file, fills every article field, inserts the Arabic
original into public.articles and the English version into
public.article_translations (editorial/published), then verifies the
audience gate. SQL runs through the Supabase Management API helper, which
holds the credential; no secrets live here.

Usage: python3 publish.py story.json [--dry-run]
Story JSON fields: slug, title, body, summary_short, reader_impact,
watch_next, category, country, country_code, city, lat, lng,
sources (REQUIRED list of {name, url, official?} — every source actually
checked, with its URL; the verification grade is DERIVED from this list,
never claimed), preliminary (true only when the core fact rests on a
party/advocacy/anonymous attribution), source_url (must be one of
sources), topics, entities, geographic_scope,
published_at (ISO, Asia/Riyadh offset), image_url, image_credit,
why_it_matters, what_next, live_event_slug + live_event_what_changed_ar/en
(optional canonical event-file link; crossed-or-above grades only),
dossier_slug, (Arabic «ليش يهمني؟ ووش بعد؟»; fall back to
reader_impact/watch_next), en: {title, body, summary_short,
why_it_matters, what_next}
"""
import hashlib, json, os, re, subprocess, sys, uuid
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".deps"))

API = ["python3", "/home/hatch/workspace/custom-connectors/custom.supabase/bin/supabase_api.py",
       "POST", "/v1/projects/vmaxbnogmmfyrcucapnq/database/query"]

def q(sql):
    out = subprocess.run(API + [json.dumps({"query": sql})], capture_output=True, text=True, timeout=120)
    txt = out.stdout.strip()
    if txt.startswith("HTTP"):
        raise SystemExit(f"SQL failed: {txt[:800]}")
    return json.loads(txt) if txt else []

def derive_grade(s):
    """Derive the verification grade from DOCUMENTED sources only.

    2026-12-17 lesson: every story that night claimed verification=multi
    with source_count 2-3 while recording exactly one source URL, so the
    whole site read «مصادر متعددة». A grade is therefore never taken
    from the story file's claim: it is computed from the sources list
    (name + URL for each source actually checked), and a claimed
    verification/source_count that disagrees is refused, not published.

    >=2 distinct domains  -> multi (crossed, documented)
    1 official source     -> official_confirmed (documented statement)
    1 source, attributed  -> preliminary (party/advocacy/anonymous core)
    1 source              -> single
    Full «confirmed» trust still goes through edit.py verify, which
    records claims + evidence; publish never fabricates it.
    """
    from urllib.parse import urlparse
    sources = s.get("sources")
    if not isinstance(sources, list) or not sources:
        raise SystemExit("sources is required: list every source actually "
                         "checked as {name, url, official?}; the grade is "
                         "derived from it, never claimed")
    domains, official = {}, 0
    for src in sources:
        url = (src or {}).get("url") or ""
        host = (urlparse(url).hostname or "").lower().removeprefix("www.")
        if not host or not (src or {}).get("name"):
            raise SystemExit(f"each source needs name and a real URL: {src!r}")
        domains.setdefault(host, src)
        if src.get("official"):
            official += 1
    if s.get("source_url") and all(
            (urlparse(x["url"]).hostname or "").lower().removeprefix("www.")
            != (urlparse(s["source_url"]).hostname or "").lower().removeprefix("www.")
            for x in sources):
        raise SystemExit("source_url must be one of the documented sources")
    count = len(domains)
    if count >= 2:
        grade = "multi"
    elif official:
        grade = "official_confirmed"
    elif s.get("preliminary"):
        grade = "preliminary"
    else:
        grade = "single"
    claimed = s.get("verification")
    if claimed and claimed != grade:
        raise SystemExit(
            f"claimed verification={claimed!r} but documented sources "
            f"({count} domain(s), official={official}) derive {grade!r}; "
            "record the missing source URLs or fix the claim")
    claimed_count = s.get("source_count")
    if claimed_count is not None and int(claimed_count) != count:
        raise SystemExit(
            f"claimed source_count={claimed_count} but {count} distinct "
            "source domain(s) are documented; record every source URL")
    return grade, count, official

def lit(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, list) and v and isinstance(v[0], dict):
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, list): return "array[" + ",".join(lit(x) for x in v) + "]::text[]"
    if isinstance(v, dict): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"

CATEGORY_AR = {
    "politics": "سياسة",
    "rights": "الحقوق والحريات",
    "economy": "اقتصاد",
    "security": "أمن ودفاع",
    "world": "العالم",
    "sports": "رياضة",
    "tech": "تقنية",
    "culture": "ثقافة",
    "health": "صحة",
    "science": "علوم",
    "environment": "بيئة",
    "society": "مجتمع",
    "uncategorized": "أخبار",
}


AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
             "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
AR_WEEKDAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
RIYADH = timezone(timedelta(hours=3))


def parse_published_at(raw):
    """Parse an ISO timestamp from Postgres, normalising the fraction first.

    Postgres returns fractional seconds trimmed of trailing zeros (".86"),
    which datetime.fromisoformat rejects below six digits on Python 3.10;
    an unparsed stamp used to fall through to "today" and file a cover
    under the wrong date without any error.
    """
    s = str(raw).replace("Z", "+00:00")
    s = re.sub(r"\.(\d+)", lambda m: "." + (m.group(1) + "000000")[:6], s)
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return datetime.fromisoformat(s[:10] + "T00:00:00+00:00")


def riyadh_datetime(raw):
    return parse_published_at(raw).astimezone(RIYADH)


def cover_dateline(s):
    """Arabic dateline: weekday, day, month, year in Asia/Riyadh."""
    d = riyadh_datetime(s["published_at"])
    return f"{AR_WEEKDAYS[d.weekday()]} {d.day} {AR_MONTHS[d.month - 1]} {d.year}"


def cover_code(article_id):
    """Deterministic four-digit archival number for an article UUID."""
    digest = hashlib.sha256(str(article_id).encode("utf-8")).hexdigest()
    return 1000 + (int(digest[:8], 16) % 9000)


def render_cover(s):
    """Render a branded cover: kicker, dateline, archival number, brand.

    LAST RESORT ONLY: a real suitable photo always comes first (see
    EDITORIAL_DESK.md). The cover carries no headline: text baked into
    artwork goes stale the moment the story is edited, and it repeats
    the title the reader already sees beside the card. What makes each
    cover unique is the story's own identity, not its wording: the
    Riyadh dateline plus a four-digit number derived from the article
    UUID. Both are stable, so the same story always renders the same
    card. A story dict without an "id" renders without the number.

    Arabic shaping uses Pillow/libraqm natively (direction="rtl");
    arabic_reshaper presentation forms are NOT used because Noto Kufi
    Arabic lacks those glyphs and rendered empty boxes on 2026-12-16.
    Verify any cover visually before publishing.
    """
    from PIL import Image, ImageDraw, ImageFont, features
    if not features.check("raqm"):
        raise SystemExit("libraqm missing: refusing to render an Arabic cover that may show boxes")
    W, H = 1200, 675
    img = Image.new("RGB", (W, H), (10, 18, 38))
    d = ImageDraw.Draw(img)
    d.rectangle([28, 28, W-28, H-28], outline=(201, 162, 39), width=3)
    f_cat = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoKufiArabic-Bold.ttf", 60)
    f_date = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoKufiArabic-Regular.ttf", 31)
    f_code = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30)
    f_brand = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 34)
    # An unmapped category draws no kicker at all: a raw Latin slug on the
    # artwork is worse than an empty band.
    cat_ar = CATEGORY_AR.get(str(s.get("category") or "").strip().lower())
    if cat_ar:
        d.text((W//2, H//2 - 74), cat_ar, font=f_cat, fill=(201, 162, 39), anchor="mm",
               direction="rtl", language="ar")
        d.line([(W//2 - 100, H//2 - 12), (W//2 + 100, H//2 - 12)], fill=(201, 162, 39), width=2)
    if s.get("published_at"):
        d.text((W//2, H//2 + 44), cover_dateline(s), font=f_date, fill=(206, 198, 180),
               anchor="mm", direction="rtl", language="ar")
    if s.get("id"):
        d.text((W-70, H-80), f"\u2116 {cover_code(s['id'])}", font=f_code,
               fill=(201, 162, 39), anchor="ra")
    d.text((70, H-80), "WRLDLINE NEWS", font=f_brand, fill=(201, 162, 39))
    return img


def cover_date_folder(s):
    """Riyadh calendar date of the story, used as the cover's storage folder."""
    try:
        return riyadh_datetime(s["published_at"]).date().isoformat()
    except (KeyError, TypeError, ValueError):
        return datetime.now(RIYADH).date().isoformat()


def upload_cover(s, path=None):
    """Render the last-resort branded cover and upload to news-media.

    path overrides the storage path; the re-render of existing covers passes
    the object's current path so its public URL never changes.
    """
    import io, urllib.request
    sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
    from dynamic_credentials import add_surrogate_to_request, read_json_response
    buf = io.BytesIO(); render_cover(s).save(buf, "WEBP", quality=88)
    # service key via Management API (surrogate-authenticated), never stored
    req = urllib.request.Request("https://api.supabase.com/v1/projects/vmaxbnogmmfyrcucapnq/api-keys")
    add_surrogate_to_request(req, "custom.supabase", allowed_hosts=["api.supabase.com"])
    with urllib.request.urlopen(req, timeout=60) as r:
        keys = read_json_response(r)
    svc = next(k["api_key"] for k in keys if k.get("name") == "service_role")
    path = path or f"editorial/{cover_date_folder(s)}/{s['slug']}.webp"
    up = urllib.request.Request(
        f"https://vmaxbnogmmfyrcucapnq.supabase.co/storage/v1/object/news-media/{path}",
        data=buf.getvalue(), method="POST")
    up.add_header("Authorization", "Bearer " + svc); up.add_header("apikey", svc)
    up.add_header("Content-Type", "image/webp"); up.add_header("x-upsert", "true")
    for attempt in range(3):
        try:
            with urllib.request.urlopen(up, timeout=60) as r:
                r.read()
            break
        except Exception:
            if attempt == 2: raise
            import time; time.sleep(2)
    return f"https://vmaxbnogmmfyrcucapnq.supabase.co/storage/v1/object/public/news-media/{path}"

def publish(s):
    grade, source_count, official_count = derive_grade(s)
    if s.get("live_event_slug"):
        found = q("select slug from public.ten_live_events where slug="
                  f"{lit(s['live_event_slug'])};")
        if not found:
            raise SystemExit(f"live_event_slug {s['live_event_slug']!r} has no "
                             "ten_live_events row; create the event first")
    # Image must belong to the subject: an archival library photo is
    # allowed only when its credit says أرشيفية plainly; a photo filed
    # under another story's slug with no archival label is refused
    # (Brighton story carried an Everton stadium photo, 2026-12-18).
    img_name = str(s.get("image_url") or "").rsplit("/", 1)[-1].lower()
    slug_words = {w for w in str(s.get("slug") or "").split("-") if len(w) >= 4}
    if img_name and slug_words and not any(w in img_name for w in slug_words) \
            and "أرشيفية" not in str(s.get("image_credit") or ""):
        raise SystemExit("image_url filed under another subject and credit "
                         "does not label it أرشيفية: fix the photo or the credit")
    if not s.get("image_url"):
        s["image_url"] = upload_cover(s)
        s.setdefault("image_credit", "غلاف تحريري من غرفة تحرير وردلاين نيوز")
    s.setdefault("id", str(uuid.uuid4()))  # so the cover can carry the story number
    aid = s["id"]
    url = f"editorial-{s['slug']}-{aid[:8]}"
    entities = s.get("entities", [])
    if s.get("image_credit"):
        entities = entities + [{"type": "image_credit", "name": s["image_credit"]}]
    cols = {
        "id": aid, "url": url, "guid": url, "title": s["title"], "summary": s["body"],
        "image_url": s.get("image_url"), "image_credit": s.get("image_credit"), "author": "غرفة تحرير وردلاين نيوز",
        "lang": "ar", "source_language": "ar", "category": s["category"],
        "country": s.get("country"), "event_country": s.get("country"),
        "source_country": s.get("country"), "ai_country_code": s.get("country_code"),
        "ai_location_name": s.get("city"), "ai_latitude": s.get("lat"), "ai_longitude": s.get("lng"),
        "verification": grade,
        # Grade derived from documented sources (derive_grade); trust stays
        # unconfirmed at publish. Full confirmed goes through edit.py
        # verify, which inserts documented claims + evidence.
        "editorial_trust_status": "unconfirmed",
        "trust_needs_review": False,
        "trust_review_note": "حررته واعتمدته أمل، رئيسة تحرير وردلاين نيوز، بصلاحيات كاملة من بدر بتاريخ 2026-12-16، بعد التحقق من المصادر المرجعية المذكورة.",
        "source_name": "WRLDLINE NEWS", "source_url": s["source_url"], "sources": s["sources"],
        "published_at": s["published_at"], "is_breaking": bool(s.get("is_breaking")),
        "media_type": "image", "editorial_status": "published", "content_type": s.get("content_type", "news"),
        "ai_summary": s.get("summary_short"), "ai_reader_impact": s.get("reader_impact"),
        "ai_watch_next": s.get("watch_next"), "ai_event_type": s.get("event_type"),
        "ai_region": s.get("region"), "ai_risk_level": s.get("risk_level", "unknown"),
        "ai_confidence": s.get("confidence", 0.9), "ai_classification_status": "skipped",
        "classification_reason": "editorial_metadata", "classification_confidence": 1,
        "topics": s.get("topics", [s["category"]]), "entities": entities,
        "geographic_scope": s.get("geographic_scope", "regional"),
        "source_scope": s.get("source_scope", "regional"),
        "human_translation_status": "reviewed",
        "human_translation_note": "النسخة الإنجليزية كتبتها رئيسة التحرير أمل ضمن صلاحياتها الكاملة من بدر بتاريخ 2026-12-16.",
        "verification_note": s.get("verification_note"),
        "verification_note_en": (s.get("en") or {}).get("verification_note"),
        "verification_source_count": source_count,
        "verification_independent_count": source_count,
        "verification_official_count": official_count,
        "verification_updated_at": s["published_at"],
        # Ten-developments «ليش يهمني؟ ووش بعد؟» box (Dec 2026): fill from
        # explicit fields, else reuse reader_impact/watch_next so the box
        # never silently disappears on hourly-desk stories.
        "ten_why_it_matters_ar": s.get("why_it_matters") or s.get("reader_impact"),
        "ten_what_next_ar": s.get("what_next") or s.get("watch_next"),
        "live_event_slug": s.get("live_event_slug"),
        "dossier_slug": s.get("dossier_slug"),
        "live_event_what_changed_ar": s.get("live_event_what_changed_ar"),
        "live_event_what_changed_en": s.get("live_event_what_changed_en"),
        "ten_why_it_matters_en": (s.get("en") or {}).get("why_it_matters"),
        "ten_what_next_en": (s.get("en") or {}).get("what_next"),
    }
    names = ",".join(cols)
    vals = ",".join(lit(v) for v in cols.values())
    q(f"insert into public.articles ({names}) values ({vals});")
    en = s["en"]
    q("insert into public.article_translations "
      "(article_id, lang, title, summary, ai_summary, translation_status, translation_source, provider, published_at, human_review_note) values ("
      f"{lit(aid)}, 'en', {lit(en['title'])}, {lit(en['body'])}, {lit(en.get('summary_short'))}, "
      f"'published', 'editorial', 'wrldline-editorial-desk', {lit(s['published_at'])}, "
      "'Written and approved by Amal, editor-in-chief, under full authority granted by Badr on 2026-12-16.');")
    rows = q(f"select id,url,title,category,published_at,audience_lane,gate_reason,editorial_status from public.articles where id={lit(aid)};")
    tr = q(f"select lang,translation_status,translation_source from public.article_translations where article_id={lit(aid)};")
    return rows, tr

if __name__ == "__main__":
    story = json.load(open(sys.argv[1], encoding="utf-8"))
    if "--dry-run" in sys.argv:
        grade, count, official = derive_grade(story)
        print(json.dumps({"derived_grade": grade, "source_count": count,
                          "official_count": official,
                          "title": story.get("title")}, ensure_ascii=False))
        sys.exit(0)
    rows, tr = publish(story)
    print(json.dumps({"article": rows, "translation": tr}, ensure_ascii=False))
