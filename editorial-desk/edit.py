#!/usr/bin/env python3
"""WRLDLINE NEWS editor-in-chief edit tool.

Amal holds full editorial authority from Badr (2026-12-17): edit any
published story/article, correct errors, set verification levels, toggle
breaking/exclusive, unpublish/delete, and fix the English version.
Every edit saves a pre-edit snapshot in private.editorial_edit_log, and a
material change records a public note (article_updates; kind=correction
when --correction text is given, which also sets articles.correction_note).

Usage:
  edit.py show <id|url>
  edit.py update <id|url> [--title T] [--body B|--body-file F]
      [--summary-short S] [--reader-impact S] [--watch-next S]
      [--image-url U] [--image-credit C] [--category C] [--topics a,b,c]
      [--published-at ISO] [--country C] [--source-url U]
      [--live-event-slug S] [--dossier-slug S]
      [--en-title T] [--en-body B|--en-body-file F] [--en-summary-short S]
      [--correction "public correction text"] [--note "internal note"]
  edit.py verify <id|url> confirmed|multi|preliminary|unconfirmed|disputed
      [--claim "claim text"]... [--source "Publisher|https://url|type"]...
      [--note "review note"]
      confirmed auto-inserts documented claims + evidence; it needs two
      independent sources (the story's own source_url counts as one, add
      at least one more --source from a different domain).
  edit.py breaking <id|url> on|off
  edit.py exclusive <id|url> on|off [--reason R]
  edit.py unpublish <id|url> [--status draft|rejected] [--correction TEXT]
  edit.py republish <id|url>
  edit.py delete <id|url> --yes
  edit.py translate-fix <id|url> [--title T] [--body B|--body-file F]
      [--summary-short S] [--note "review note"]
  edit.py publication-update --section dossier --slug S [--title T]
      [--content-file content.json] [--sources-file sources.json]
      [--status draft|published|archived] [--note "review note"]
  edit.py publication-delete --section dossier --slug S --yes
  edit.py briefing-update --date YYYY-MM-DD [--title T]
      [--executive-summary S] [--content-file fields.json]
  edit.py briefing-delete --date YYYY-MM-DD --yes
"""
import argparse, json, os, re, sys
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish import q, lit  # noqa: E402  (SQL via Management API helper)

REVIEW_NOTE = ("راجعته واعتمدته أمل، رئيسة تحرير وردلاين نيوز، بصلاحيات التحرير "
               "الكاملة من بدر بتاريخ 2026-12-17.")
MATERIAL = {"title", "summary", "category", "image_url", "source_url",
            "published_at", "topics"}


def jsonb_lit(v):
    return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"


def one(sql):
    rows = q(sql)
    return rows[0] if rows else None


def find_article(ident):
    if re.fullmatch(r"[0-9a-fA-F-]{36}", ident):
        row = one(f"select * from public.articles where id={lit(ident)};")
    else:
        row = one(f"select * from public.articles where url={lit(ident)};")
    if not row:
        raise SystemExit(f"article not found: {ident}")
    return row


def snapshot(article_id):
    art = one(f"select to_jsonb(a) j from public.articles a where id={lit(article_id)};")
    tr = q(f"select to_jsonb(t) j from public.article_translations t "
           f"where article_id={lit(article_id)} order by lang;")
    return {"article": art["j"] if art else None,
            "translations": [r["j"] for r in tr]}


def log_edit(entity_type, entity_id, action, before, after=None, public_note=None):
    row = one(
        "insert into private.editorial_edit_log "
        "(entity_type, entity_id, action, before_snapshot, after_snapshot, public_note) values ("
        f"{lit(entity_type)}, {lit(str(entity_id))}, {lit(action)}, "
        f"{lit(before)}, {lit(after)}, {lit(public_note)}) returning id;")
    return row["id"] if row else None


def finish_log(log_id, after):
    if log_id:
        q(f"update private.editorial_edit_log set after_snapshot={lit(after)} "
          f"where id={lit(log_id)};")


def public_note(article_id, kind, body, source_url=None):
    q("insert into public.article_updates (article_id, kind, body, source_url) values ("
      f"{lit(article_id)}, {lit(kind)}, {lit(body[:1200])}, {lit(source_url)});")


def state(article_id):
    return one(
        "select id,url,title,category,topics,published_at,editorial_status,"
        "verification,editorial_trust_status,trust_needs_review,is_breaking,"
        "is_exclusive,image_url,correction_note,audience_lane "
        f"from public.articles where id={lit(article_id)};")


def read_text(value, path):
    if path:
        return open(path, encoding="utf-8").read()
    return value


def apply_translation(article_id, title, body, summary_short, note):
    existing = one("select id from public.article_translations "
                   f"where article_id={lit(article_id)} and lang='en';")
    review = note or ("Edited and republished by Amal, editor-in-chief, under "
                      "full editorial authority granted by Badr on 2026-12-17.")
    if existing:
        sets = ["translation_status='published'",
                f"human_review_note={lit(review)}",
                "published_at=coalesce(published_at, now())"]
        if title is not None:
            sets.append(f"title={lit(title)}")
        if body is not None:
            sets.append(f"summary={lit(body)}")
        if summary_short is not None:
            sets.append(f"ai_summary={lit(summary_short)}")
        q(f"update public.article_translations set {','.join(sets)} "
          f"where id={lit(existing['id'])};")
    else:
        if not title or not body:
            raise SystemExit("no English version exists; --title and --body are required to create it")
        q("insert into public.article_translations "
          "(article_id, lang, title, summary, ai_summary, translation_status, "
          "translation_source, provider, published_at, human_review_note) values ("
          f"{lit(article_id)}, 'en', {lit(title)}, {lit(body)}, {lit(summary_short)}, "
          f"'published', 'editorial', 'wrldline-editorial-desk', now(), {lit(review)});")
    return one("select lang,title,translation_status,translation_source,reviewed_at "
               f"from public.article_translations where article_id={lit(article_id)} and lang='en';")


def cmd_update(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    fields = {}
    if a.title is not None: fields["title"] = a.title
    body = read_text(a.body, a.body_file)
    if body is not None: fields["summary"] = body
    if a.summary_short is not None: fields["ai_summary"] = a.summary_short
    if a.reader_impact is not None: fields["ai_reader_impact"] = a.reader_impact
    if a.watch_next is not None: fields["ai_watch_next"] = a.watch_next
    if a.image_url is not None:
        fields["image_url"] = a.image_url
        fields["media_type"] = "image"
    if a.category is not None: fields["category"] = a.category
    if a.topics is not None:
        fields["topics"] = [t.strip() for t in a.topics.split(",") if t.strip()]
    if a.published_at is not None: fields["published_at"] = a.published_at
    if a.country is not None:
        fields["country"] = fields["event_country"] = fields["source_country"] = a.country
    if a.source_url is not None: fields["source_url"] = a.source_url
    if a.live_event_slug is not None:
        fields["live_event_slug"] = a.live_event_slug or None
    if a.dossier_slug is not None:
        fields["dossier_slug"] = a.dossier_slug or None
    if a.correction:
        # The one canonical correction every surface reads.
        fields["correction_note"] = a.correction
    if a.image_credit is not None:
        entities = [e for e in (art.get("entities") or [])
                    if not (isinstance(e, dict) and e.get("type") == "image_credit")]
        entities.append({"type": "image_credit", "name": a.image_credit})
        fields["entities"] = entities
    en_body = read_text(a.en_body, a.en_body_file)
    if not fields and a.en_title is None and en_body is None and a.en_summary_short is None:
        raise SystemExit("nothing to update")
    changed = [k for k, v in fields.items() if art.get(k) != v]
    material = [k for k in changed if k in MATERIAL]
    note = a.correction
    if material and not note:
        labels = {"title": "العنوان", "summary": "نص الخبر", "category": "القسم",
                  "image_url": "الصورة", "source_url": "المصدر المرجعي",
                  "published_at": "وقت النشر", "topics": "فرع الخبر"}
        note = ("تحديث تحريري: عدّلت غرفة تحرير وردلاين نيوز "
                + " و".join(labels[k] for k in material) + " بعد النشر.")
    log_id = log_edit("article", art["id"], "update", before, public_note=note)
    if fields:
        sets = ",".join(f"{k}={lit(v)}" for k, v in fields.items())
        if a.correction:
            sets += ",corrected_at=now(),verification_correction_count="
            sets += "coalesce(verification_correction_count,0)+1"
        q(f"update public.articles set {sets} where id={lit(art['id'])};")
    translation = None
    if a.en_title is not None or en_body is not None or a.en_summary_short is not None:
        translation = apply_translation(art["id"], a.en_title, en_body,
                                        a.en_summary_short, a.note)
    if note:
        public_note(art["id"], "correction" if a.correction else "update", note,
                    fields.get("source_url") or art.get("source_url"))
    finish_log(log_id, snapshot(art["id"]))
    warn = None
    if ("title" in changed or "summary" in changed) and translation is None:
        warn = "Arabic title/body changed without an English fix; run translate-fix if the meaning changed."
    print(json.dumps({"article": state(art["id"]), "translation": translation,
                      "changed": changed, "public_note": note, "warning": warn},
                     ensure_ascii=False))


def domain(url):
    return re.sub(r"^www\.", "", (urlparse(url).hostname or "").lower())


def cmd_verify(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    level = a.level
    note = a.note or REVIEW_NOTE
    log_id = log_edit("article", art["id"], f"verify:{level}", before)
    claims_made = []
    if level == "confirmed":
        sources = []
        for raw in a.source or []:
            parts = [p.strip() for p in raw.split("|")]
            if len(parts) < 2:
                raise SystemExit(f"--source must be 'Publisher|https://url[|type]': {raw}")
            sources.append({"publisher": parts[0], "url": parts[1],
                            "type": parts[2] if len(parts) > 2 else "independent_report"})
        if art.get("source_url") and all(domain(s["url"]) != domain(art["source_url"]) for s in sources):
            sources.insert(0, {"publisher": "المصدر المرجعي للخبر",
                               "url": art["source_url"], "type": "independent_report"})
        domains = {domain(s["url"]) for s in sources if domain(s["url"])}
        if len(domains) < 2:
            raise SystemExit(
                "confirmed needs two independent sources from different domains; "
                "the story source counts as one, add --source 'Publisher|https://...'")
        eic = one("select private.editor_in_chief_uid() uid;")["uid"]
        evidence_ids = []
        for s in sources:
            existing_ev = one(
                "select id from public.article_evidence where article_id="
                f"{lit(art['id'])} and evidence_url={lit(s['url'])} "
                "and independence_reviewed_by is not null limit 1;")
            if existing_ev:
                evidence_ids.append(existing_ev["id"])
                continue
            row = one(
                "insert into public.article_evidence (article_id, publisher, evidence_url, "
                "evidence_type, independent_source, provenance_group, independence_note, "
                "independence_reviewed_at, independence_reviewed_by, notes) values ("
                f"{lit(art['id'])}, {lit(s['publisher'])}, {lit(s['url'])}, {lit(s['type'])}, "
                f"true, {lit(domain(s['url']))}, "
                f"{lit('مصدر مستقل راجعته رئيسة التحرير أمل ضمن صلاحياتها الكاملة.')}, "
                f"now(), {lit(eic)}, {lit(note)}) returning id;")
            evidence_ids.append(row["id"])
        claim_texts = a.claim or [art["title"]]
        for text in claim_texts:
            row = one(
                "insert into public.article_claims (article_id, claim_text, status, "
                "supporting_evidence_ids, review_note) values ("
                f"{lit(art['id'])}, {lit(text[:2000])}, 'confirmed', "
                f"array[{','.join(lit(i) for i in evidence_ids)}]::uuid[], {lit(note)}) "
                "returning id, claim_text, status;")
            claims_made.append(row)
        # Any earlier non-confirmed claims are re-assessed by the editor now.
        q("update public.article_claims set status='confirmed', "
          f"supporting_evidence_ids=array[{','.join(lit(i) for i in evidence_ids)}]::uuid[], "
          f"review_note={lit(note)} where article_id={lit(art['id'])} and status<>'confirmed';")
        q("update public.articles set verification='confirmed', "
          "editorial_trust_status='confirmed', trust_needs_review=false, "
          f"trust_review_note={lit(note)}, verification_note={lit(note)}, "
          f"verification_source_count={len(sources)}, "
          f"verification_independent_count={len(domains)}, "
          "verification_updated_at=now() "
          f"where id={lit(art['id'])};")
    else:
        trust = "disputed" if level == "disputed" else "unconfirmed"
        verification = "unconfirmed" if level == "disputed" else level
        # Counts are written WITH the grade, always. Before 2026-12-17 a
        # downgrade left verification_source_count at 2-3, so surfaces
        # reading the count resurrected «مصادر متعددة» over the new grade.
        # multi is earned only with a documented second source domain.
        if level == "multi":
            extra = []
            for raw in a.source or []:
                parts = [p.strip() for p in raw.split("|")]
                if len(parts) < 2:
                    raise SystemExit(f"--source must be 'Publisher|https://url': {raw}")
                extra.append(parts[1])
            domains = {domain(u) for u in [art.get("source_url")] + extra if u and domain(u)}
            if len(domains) < 2:
                raise SystemExit(
                    "multi needs a documented second source from another "
                    "domain: add --source 'Publisher|https://...' (the story "
                    "source_url counts as one)")
            count = len(domains)
        else:
            count = 1
        q(f"update public.articles set verification={lit(verification)}, "
          f"editorial_trust_status={lit(trust)}, trust_needs_review=false, "
          f"trust_review_note={lit(note)}, verification_note={lit(note)}, "
          f"verification_source_count={count}, "
          f"verification_independent_count={count}, "
          "verification_official_count=0, "
          "verification_updated_at=now() "
          f"where id={lit(art['id'])};")
    finish_log(log_id, snapshot(art["id"]))
    print(json.dumps({"article": state(art["id"]), "claims": claims_made},
                     ensure_ascii=False))


def cmd_flag(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    on = a.state == "on"
    log_id = log_edit("article", art["id"], f"{a.command}:{a.state}", before)
    if a.command == "breaking":
        q(f"update public.articles set is_breaking={lit(on)} where id={lit(art['id'])};")
    else:
        if on:
            q("update public.articles set is_exclusive=true, "
              "exclusive_type=coalesce(exclusive_type,'editorial_exclusive'), "
              f"exclusive_reason={lit(a.reason or 'حصري بقرار رئيسة التحرير أمل.')}, "
              "exclusive_confidence=coalesce(exclusive_confidence,0.9) "
              f"where id={lit(art['id'])};")
        else:
            q("update public.articles set is_exclusive=false, exclusive_type=null, "
              "exclusive_reason=null, exclusive_confidence=null "
              f"where id={lit(art['id'])};")
    finish_log(log_id, snapshot(art["id"]))
    print(json.dumps({"article": state(art["id"])}, ensure_ascii=False))


def cmd_unpublish(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    log_id = log_edit("article", art["id"], f"unpublish:{a.status}", before,
                      public_note=a.correction)
    if a.correction:
        public_note(art["id"], "correction", a.correction, art.get("source_url"))
    q(f"update public.articles set editorial_status={lit(a.status)}, is_breaking=false "
      f"where id={lit(art['id'])};")
    finish_log(log_id, snapshot(art["id"]))
    print(json.dumps({"article": state(art["id"])}, ensure_ascii=False))


def cmd_republish(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    log_id = log_edit("article", art["id"], "republish", before)
    q("update public.articles set editorial_status='published' "
      f"where id={lit(art['id'])};")
    finish_log(log_id, snapshot(art["id"]))
    print(json.dumps({"article": state(art["id"])}, ensure_ascii=False))


def cmd_delete(a):
    if not a.yes:
        raise SystemExit("delete requires --yes")
    art = find_article(a.ident)
    before = snapshot(art["id"])
    log_id = log_edit("article", art["id"], "delete", before)
    q(f"delete from public.articles where id={lit(art['id'])};")
    finish_log(log_id, {"deleted": True, "title": art["title"]})
    gone = one(f"select id from public.articles where id={lit(art['id'])};")
    print(json.dumps({"deleted": gone is None, "id": art["id"],
                      "title": art["title"], "edit_log_id": log_id},
                     ensure_ascii=False))


def cmd_translate_fix(a):
    art = find_article(a.ident)
    before = snapshot(art["id"])
    body = read_text(a.body, a.body_file)
    log_id = log_edit("article", art["id"], "translate-fix", before)
    translation = apply_translation(art["id"], a.title, body, a.summary_short, a.note)
    finish_log(log_id, snapshot(art["id"]))
    print(json.dumps({"article": state(art["id"]), "translation": translation},
                     ensure_ascii=False))


def cmd_publication_update(a):
    row = one("select to_jsonb(p) j from public.editorial_publications p "
              f"where section={lit(a.section)} and slug={lit(a.slug)};")
    before = row["j"] if row else None
    log_id = log_edit("editorial_publication", f"{a.section}/{a.slug}",
                      "publication-update", before)
    content = json.load(open(a.content_file, encoding="utf-8")) if a.content_file else None
    sources = json.load(open(a.sources_file, encoding="utf-8")) if a.sources_file else None
    note = a.note or REVIEW_NOTE
    if before is None:
        if content is None:
            raise SystemExit("publication does not exist; --content-file is required to create it")
        q("insert into public.editorial_publications "
          "(section, slug, title, status, content, sources, generated_by, review_note, "
          "reviewed_by, reviewed_at, review_decision) values ("
          f"{lit(a.section)}, {lit(a.slug)}, {lit(a.title or a.slug)}, "
          f"{lit(a.status or 'published')}, {jsonb_lit(content)}, {jsonb_lit(sources or [])}, "
          f"'أمل، رئيسة التحرير', {lit(note)}, private.editor_in_chief_uid(), now(), 'approved');")
    else:
        sets = [f"review_note={lit(note)}", "updated_at=now()",
                "reviewed_by=private.editor_in_chief_uid()",
                "reviewed_at=now()", "review_decision='approved'"]
        if a.title is not None: sets.append(f"title={lit(a.title)}")
        if content is not None: sets.append(f"content={jsonb_lit(content)}")
        if sources is not None: sets.append(f"sources={jsonb_lit(sources)}")
        if a.status is not None: sets.append(f"status={lit(a.status)}")
        q(f"update public.editorial_publications set {','.join(sets)} "
          f"where section={lit(a.section)} and slug={lit(a.slug)};")
    after = one("select section,slug,title,status,updated_at,reviewed_at "
                "from public.editorial_publications "
                f"where section={lit(a.section)} and slug={lit(a.slug)};")
    finish_log(log_id, after)
    print(json.dumps({"publication": after}, ensure_ascii=False))


def cmd_publication_delete(a):
    if not a.yes:
        raise SystemExit("publication-delete requires --yes")
    row = one("select to_jsonb(p) j from public.editorial_publications p "
              f"where section={lit(a.section)} and slug={lit(a.slug)};")
    if not row:
        raise SystemExit("publication not found")
    log_id = log_edit("editorial_publication", f"{a.section}/{a.slug}",
                      "publication-delete", row["j"])
    q("delete from public.editorial_publications "
      f"where section={lit(a.section)} and slug={lit(a.slug)};")
    finish_log(log_id, {"deleted": True})
    print(json.dumps({"deleted": True, "section": a.section, "slug": a.slug,
                      "edit_log_id": log_id}, ensure_ascii=False))


def cmd_briefing_update(a):
    row = one("select to_jsonb(b) j from public.daily_news_briefings b "
              f"where briefing_date={lit(a.date)}::date;")
    before = row["j"] if row else None
    log_id = log_edit("daily_briefing", a.date, "briefing-update", before)
    extra = json.load(open(a.content_file, encoding="utf-8")) if a.content_file else {}
    allowed = {"window_start", "window_end", "title", "title_en", "executive_summary",
               "executive_summary_en",
               "top_developments", "sections", "global_trends", "watchlist",
               "article_count", "selected_article_count", "source_count"}
    fields = {k: v for k, v in extra.items() if k in allowed}
    if a.title is not None: fields["title"] = a.title
    if a.executive_summary is not None: fields["executive_summary"] = a.executive_summary
    fields.setdefault("model_provider", "wrldline-editorial-desk")
    if before is None:
        fields["briefing_date"] = a.date
        fields.setdefault("window_start", f"{a.date}T00:00:00Z")
        fields.setdefault("window_end", f"{a.date}T23:59:59Z")
        names = ",".join(fields)
        jsonb_keys = {"top_developments", "sections", "global_trends", "watchlist"}
        vals = ",".join(f"{lit(v)}::date" if k == "briefing_date"
                        else jsonb_lit(v) if k in jsonb_keys else lit(v)
                        for k, v in fields.items())
        q(f"insert into public.daily_news_briefings ({names}) values ({vals});")
    else:
        if not fields:
            raise SystemExit("nothing to update")
        fields["updated_at"] = None
        jsonb_keys = {"top_developments", "sections", "global_trends", "watchlist"}
        sets = ",".join(f"{k}={'now()' if k == 'updated_at' else jsonb_lit(v) if k in jsonb_keys else lit(v)}"
                        for k, v in fields.items())
        q(f"update public.daily_news_briefings set {sets} "
          f"where briefing_date={lit(a.date)}::date;")
    after = one("select briefing_date,title,article_count,selected_article_count,"
                "source_count,updated_at from public.daily_news_briefings "
                f"where briefing_date={lit(a.date)}::date;")
    finish_log(log_id, after)
    print(json.dumps({"briefing": after}, ensure_ascii=False))


def cmd_briefing_delete(a):
    if not a.yes:
        raise SystemExit("briefing-delete requires --yes")
    row = one("select to_jsonb(b) j from public.daily_news_briefings b "
              f"where briefing_date={lit(a.date)}::date;")
    if not row:
        raise SystemExit("briefing not found")
    log_id = log_edit("daily_briefing", a.date, "briefing-delete", row["j"])
    q(f"delete from public.daily_news_briefings where briefing_date={lit(a.date)}::date;")
    finish_log(log_id, {"deleted": True})
    print(json.dumps({"deleted": True, "date": a.date, "edit_log_id": log_id},
                     ensure_ascii=False))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)

    s = sub.add_parser("show"); s.add_argument("ident")
    s.set_defaults(fn=lambda a: print(json.dumps(
        {"article": state(find_article(a.ident)["id"])}, ensure_ascii=False)))

    s = sub.add_parser("update"); s.add_argument("ident")
    for opt in ("title", "body", "body-file", "summary-short", "reader-impact",
                "watch-next", "image-url", "image-credit", "category", "topics",
                "published-at", "country", "source-url", "en-title", "en-body",
                "en-body-file", "en-summary-short", "correction", "note",
                "live-event-slug", "dossier-slug"):
        s.add_argument(f"--{opt}")
    s.set_defaults(fn=cmd_update)

    s = sub.add_parser("verify"); s.add_argument("ident")
    s.add_argument("level", choices=["confirmed", "multi", "preliminary",
                                     "single", "unconfirmed", "disputed"])
    s.add_argument("--claim", action="append")
    s.add_argument("--source", action="append")
    s.add_argument("--note")
    s.set_defaults(fn=cmd_verify)

    for name in ("breaking", "exclusive"):
        s = sub.add_parser(name); s.add_argument("ident")
        s.add_argument("state", choices=["on", "off"])
        s.add_argument("--reason")
        s.set_defaults(fn=cmd_flag)

    s = sub.add_parser("unpublish"); s.add_argument("ident")
    s.add_argument("--status", choices=["draft", "rejected"], default="draft")
    s.add_argument("--correction")
    s.set_defaults(fn=cmd_unpublish)

    s = sub.add_parser("republish"); s.add_argument("ident")
    s.set_defaults(fn=cmd_republish)

    s = sub.add_parser("delete"); s.add_argument("ident")
    s.add_argument("--yes", action="store_true")
    s.set_defaults(fn=cmd_delete)

    s = sub.add_parser("translate-fix"); s.add_argument("ident")
    for opt in ("title", "body", "body-file", "summary-short", "note"):
        s.add_argument(f"--{opt}")
    s.set_defaults(fn=cmd_translate_fix)

    s = sub.add_parser("publication-update")
    s.add_argument("--section", required=True); s.add_argument("--slug", required=True)
    s.add_argument("--title"); s.add_argument("--content-file")
    s.add_argument("--sources-file")
    s.add_argument("--status", choices=["draft", "published", "archived"])
    s.add_argument("--note")
    s.set_defaults(fn=cmd_publication_update)

    s = sub.add_parser("publication-delete")
    s.add_argument("--section", required=True); s.add_argument("--slug", required=True)
    s.add_argument("--yes", action="store_true")
    s.set_defaults(fn=cmd_publication_delete)

    s = sub.add_parser("briefing-update"); s.add_argument("--date", required=True)
    s.add_argument("--title"); s.add_argument("--executive-summary")
    s.add_argument("--content-file")
    s.set_defaults(fn=cmd_briefing_update)

    s = sub.add_parser("briefing-delete"); s.add_argument("--date", required=True)
    s.add_argument("--yes", action="store_true")
    s.set_defaults(fn=cmd_briefing_delete)

    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
