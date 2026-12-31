#!/usr/bin/env python3
"""
Merge Seshat Cliopatria (CC BY 4.0) polities into WRLDLINE NEWS atlas-data/.

Usage:
  python3 scripts/merge-cliopatria-atlas.py --cliopatria /path/to/cliopatria.geojson.zip --atlas-dir atlas-data

Design:
- Keeps all existing historical-basemaps records untouched (prefers existing data on overlap).
- Adds missing non-parenthetical Cliopatria POLITY records to existing years after
  triple deduplication (normalized name, Arabic label, and spatial centroid/area/bbox overlap).
- Computes a greedy hitting set of additional snapshot years (including -3400 and 2024)
  so every non-parenthetical Cliopatria polity appears on at least one map snapshot.
- Simplifies polygons with Douglas-Peucker and 2-decimal rounding to keep per-year JSON small.
- Fetches Arabic labels via Cliopatria's Wikidata QIDs (with Wikipedia langlinks fallback).
"""

import argparse
import collections
import json
import math
import os
import re
import unicodedata
import urllib.parse
import urllib.request
import zipfile


STRIP_PHRASES = [
    r"\b(arab|people's|islamic|federal|democratic|socialist|bolivarian|cooperative|plurinational)\s+republic\s+of\b",
    r"\b(kingdom|empire|republic|sultanate|caliphate|principality|duchy|grand\s+duchy|county|state|states|dynasty|confederacy|confederation|khanate|emirate|tsardom|commonwealth|dominion|protectorate|federation|union|viceroyalty|crown)\s+of\b",
    r"\b(kingdom|empire|republic|sultanate|caliphate|principality|duchy|dynasty|confederacy|confederation|khanate|emirate|federation|state)\b",
    r"\bthe\b",
]


def norm_name(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r'''[-–—_/,:;'"`]+''', ' ', s)
    for pat in STRIP_PHRASES:
        s = re.sub(pat, " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def dp_simplify(pts, tol):
    if len(pts) <= 4 or tol <= 0:
        return pts
    tol2 = tol * tol
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        x1, y1 = pts[i]
        x2, y2 = pts[j]
        dx, dy = x2 - x1, y2 - y1
        d2 = dx * dx + dy * dy
        max_d2 = -1.0
        idx = -1
        for k in range(i + 1, j):
            x0, y0 = pts[k]
            if d2 == 0:
                dist2 = (x0 - x1) ** 2 + (y0 - y1) ** 2
            else:
                t = ((x0 - x1) * dx + (y0 - y1) * dy) / d2
                if t < 0:
                    px, py = x1, y1
                elif t > 1:
                    px, py = x2, y2
                else:
                    px, py = x1 + t * dx, y1 + t * dy
                dist2 = (x0 - px) ** 2 + (y0 - py) ** 2
            if dist2 > max_d2:
                max_d2 = dist2
                idx = k
        if max_d2 > tol2 and idx != -1:
            keep[idx] = True
            stack.append((i, idx))
            stack.append((idx, j))
    return [pts[k] for k in range(len(pts)) if keep[k]]


def ring_area(ring):
    s = 0.0
    for i in range(len(ring) - 1):
        s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return abs(s) * 0.5


def ring_centroid(ring):
    if not ring:
        return [0.0, 0.0]
    a2 = 0.0
    cx = 0.0
    cy = 0.0
    for i in range(len(ring) - 1):
        x0, y0 = ring[i]
        x1, y1 = ring[i + 1]
        c = x0 * y1 - x1 * y0
        a2 += c
        cx += (x0 + x1) * c
        cy += (y0 + y1) * c
    if abs(a2) > 1e-9:
        return [
            clamp(round(cx / (3.0 * a2), 2), -180.0, 180.0),
            clamp(round(cy / (3.0 * a2), 2), -90.0, 90.0),
        ]
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return [
        clamp(round(sum(xs) / len(xs), 2), -180.0, 180.0),
        clamp(round(sum(ys) / len(ys), 2), -90.0, 90.0),
    ]


def clean_ring(raw_ring, is_outer=True, tol_large=0.10):
    pts = []
    for p in raw_ring:
        if len(p) >= 2 and math.isfinite(p[0]) and math.isfinite(p[1]):
            pts.append((clamp(float(p[0]), -180.0, 180.0), clamp(float(p[1]), -90.0, 90.0)))
    if len(pts) < 3:
        return None
    if pts[0] != pts[-1]:
        pts.append(pts[0])
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    span = max(max(xs) - min(xs), max(ys) - min(ys))
    tol = tol_large if span > 4.0 else (0.04 if span > 1.0 else 0.01)
    simp = dp_simplify(pts, tol)
    prec = 2 if span >= 0.05 else 3
    out = []
    for x, y in simp:
        rx, ry = round(x, prec), round(y, prec)
        if not out or out[-1][0] != rx or out[-1][1] != ry:
            out.append([rx, ry])
    if len(out) >= 2 and out[0] != out[-1]:
        out.append(out[0][:])
    if len(out) < 4:
        if not is_outer:
            return None
        minx, maxx = round(min(xs), 3), round(max(xs), 3)
        miny, maxy = round(min(ys), 3), round(max(ys), 3)
        if maxx - minx < 0.02:
            cx = round((minx + maxx) / 2, 3)
            minx, maxx = clamp(round(cx - 0.015, 3), -180.0, 180.0), clamp(round(cx + 0.015, 3), -180.0, 180.0)
        if maxy - miny < 0.02:
            cy = round((miny + maxy) / 2, 3)
            miny, maxy = clamp(round(cy - 0.015, 3), -90.0, 90.0), clamp(round(cy + 0.015, 3), -90.0, 90.0)
        out = [[minx, miny], [maxx, miny], [maxx, maxy], [minx, maxy], [minx, miny]]
    return out


def extract_polygons(geom, tol_large=0.10):
    if not geom:
        return []
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    raw_polys = [coords] if gtype == "Polygon" else (coords if gtype == "MultiPolygon" else [])
    polys = []
    for poly in raw_polys:
        if not poly:
            continue
        outer = clean_ring(poly[0], is_outer=True, tol_large=tol_large)
        if not outer:
            continue
        # Drop tiny sliver islands when there are many polygons later
        rings = [outer]
        for hole in poly[1:]:
            hr = clean_ring(hole, is_outer=False, tol_large=tol_large)
            if hr and ring_area(hr) >= 0.1:
                rings.append(hr)
        polys.append(rings)
    # If entity has many tiny islands, keep the largest 12 polygons so file size stays compact
    if len(polys) > 12:
        polys.sort(key=lambda r: ring_area(r[0]), reverse=True)
        polys = polys[:12]
    return polys


def in_ring(ring, x, y):
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            c = not c
        j = i
    return c


def in_record(rec, x, y):
    for poly in rec["p"]:
        if in_ring(poly[0], x, y) and not any(in_ring(h, x, y) for h in poly[1:]):
            return True
    return False


def record_bbox(rec):
    minx, miny, maxx, maxy = 180.0, 90.0, -180.0, -90.0
    for poly in rec["p"]:
        for x, y in poly[0]:
            if x < minx: minx = x
            if x > maxx: maxx = x
            if y < miny: miny = y
            if y > maxy: maxy = y
    return (minx, miny, maxx, maxy)


def bbox_iou(b1, b2):
    ix1, iy1 = max(b1[0], b2[0]), max(b1[1], b2[1])
    ix2, iy2 = min(b1[2], b2[2]), min(b1[3], b2[3])
    if ix2 <= ix1 or iy2 <= iy1:
        return 0.0
    inter = (ix2 - ix1) * (iy2 - iy1)
    a1 = max(1e-9, (b1[2] - b1[0]) * (b1[3] - b1[1]))
    a2 = max(1e-9, (b2[2] - b2[0]) * (b2[3] - b2[1]))
    return inter / (a1 + a2 - inter)


def build_clio_record(name, feats, year):
    polys = []
    subj = name
    for f in feats:
        p = f.get("properties") or {}
        mem = (p.get("MemberOf") or "").strip().strip("()")
        if mem:
            subj = mem
        polys.extend(extract_polygons(f.get("geometry"), tol_large=0.10))
    if not polys:
        return None
    if len(polys) > 12:
        polys.sort(key=lambda r: ring_area(r[0]), reverse=True)
        polys = polys[:12]
    total_area = 0.0
    best_a = -1.0
    best_ring = polys[0][0]
    for poly in polys:
        a = ring_area(poly[0])
        for hole in poly[1:]:
            a = max(0.0, a - ring_area(hole))
        total_area += a
        if a > best_a:
            best_a = a
            best_ring = poly[0]
    c = ring_centroid(best_ring)
    q = 3 if year >= 1800 else (2 if year >= -500 else 1)
    return {
        "n": name,
        "s": subj,
        "q": q,
        "p": polys,
        "c": c,
        "a": round(total_area, 1),
    }


def fetch_wikidata_arabic(qid_map):
    """qid_map: {name: qid} -> {name: arabic_label}"""
    headers = {"User-Agent": "WrldlineNewsAtlasBot/1.0 (https://al-ghaib.us.ci)"}
    qids = sorted(set(qid_map.values()))
    qid_to_ar = {}
    for i in range(0, len(qids), 50):
        batch = qids[i : i + 50]
        params = urllib.parse.urlencode({
            "action": "wbgetentities",
            "ids": "|".join(batch),
            "props": "labels",
            "languages": "ar",
            "format": "json",
        })
        url = "https://www.wikidata.org/w/api.php?" + params
        try:
            req = urllib.request.Request(url, headers=headers)
            data = json.loads(urllib.request.urlopen(req, timeout=25).read())
            for qid, ent in (data.get("entities") or {}).items():
                lbl = (ent.get("labels") or {}).get("ar", {}).get("value")
                if lbl:
                    qid_to_ar[qid] = lbl
        except Exception as e:
            print("Wikidata batch error:", e)
    return {n: qid_to_ar[q] for n, q in qid_map.items() if q in qid_to_ar}


def fetch_wikipedia_arabic(wiki_map):
    """wiki_map: {name: wiki_title} -> {name: arabic_label}"""
    headers = {"User-Agent": "WrldlineNewsAtlasBot/1.0 (https://al-ghaib.us.ci)"}
    titles = list(set(wiki_map.values()))
    title_to_ar = {}
    for i in range(0, len(titles), 50):
        batch = titles[i : i + 50]
        params = urllib.parse.urlencode({
            "action": "query",
            "titles": "|".join(batch),
            "prop": "langlinks",
            "lllang": "ar",
            "redirects": "1",
            "format": "json",
            "formatversion": "2",
        })
        url = "https://en.wikipedia.org/w/api.php?" + params
        try:
            req = urllib.request.Request(url, headers=headers)
            data = json.loads(urllib.request.urlopen(req, timeout=25).read())
            q = data.get("query", {})
            norm = {x["from"]: x["to"] for x in q.get("normalized", [])}
            redir = {x["from"]: x["to"] for x in q.get("redirects", [])}
            pages_ar = {}
            for page in q.get("pages", []):
                ll = page.get("langlinks")
                if ll and ll[0].get("title"):
                    pages_ar[page["title"]] = ll[0]["title"]
            for orig in batch:
                t = redir.get(norm.get(orig, orig), norm.get(orig, orig))
                if t in pages_ar:
                    title_to_ar[orig] = pages_ar[t]
        except Exception as e:
            print("Wikipedia batch error:", e)
    return {n: title_to_ar[t] for n, t in wiki_map.items() if t in title_to_ar}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cliopatria", required=True, help="Path to cliopatria.geojson.zip or .geojson")
    ap.add_argument("--atlas-dir", default="atlas-data", help="Path to atlas-data directory")
    ap.add_argument("--no-network", action="store_true", help="Skip Wikidata/Wikipedia Arabic label lookups")
    args = ap.parse_args()

    atlas_dir = args.atlas_dir
    idx_path = os.path.join(atlas_dir, "index.json")
    idx = json.load(open(idx_path, encoding="utf-8"))
    existing_years = list(idx["years"])
    existing_year_set = set(existing_years)

    print("Loading Cliopatria from", args.cliopatria)
    if args.cliopatria.endswith(".zip"):
        with zipfile.ZipFile(args.cliopatria) as z:
            clio_data = json.loads(z.read(z.infolist()[0]))
    else:
        clio_data = json.load(open(args.cliopatria, encoding="utf-8"))

    # Filter to non-parenthetical POLITY features with valid geometry
    feats_by_name = collections.defaultdict(list)
    qid_by_name = {}
    wiki_by_name = {}
    for f in clio_data["features"]:
        p = f.get("properties") or {}
        if p.get("Type") != "POLITY" or not f.get("geometry"):
            continue
        name = (p.get("Name") or "").strip()
        if not name or (name.startswith("(") and name.endswith(")")):
            continue
        feats_by_name[name].append(f)
        qid = (p.get("Wikidata") or "").strip()
        if qid.startswith("Q") and name not in qid_by_name:
            qid_by_name[name] = qid
        wk = (p.get("Wikipedia") or "").strip()
        if wk and name not in wiki_by_name:
            wiki_by_name[name] = wk.replace("_", " ")

    print(f"Cliopatria non-parenthetical POLITY count: {len(feats_by_name)}")

    # Fetch Arabic labels for all Cliopatria entities not already in index.json
    ar_map = {}
    norm_existing_ar = {norm_name(k): v[0] for k, v in idx["names"].items() if norm_name(k)}
    need_lookup = [n for n in feats_by_name if n not in idx["names"]]
    if not args.no_network and need_lookup:
        wd_in = {n: qid_by_name[n] for n in need_lookup if n in qid_by_name}
        ar_map.update(fetch_wikidata_arabic(wd_in))
        still = [n for n in need_lookup if n not in ar_map and n in wiki_by_name]
        if still:
            ar_map.update(fetch_wikipedia_arabic({n: wiki_by_name[n] for n in still}))
    for n in need_lookup:
        if n not in ar_map:
            nn = norm_name(n)
            if nn in norm_existing_ar:
                ar_map[n] = norm_existing_ar[nn]

    # Step 1: Augment existing years (prefer existing historical-basemaps on overlap)
    added_to_existing = 0
    deduped_in_existing = 0
    covered_polities = set()

    for y in existing_years:
        yp = os.path.join(atlas_dir, f"{y}.json")
        cur = json.load(open(yp, encoding="utf-8"))
        cur_exact = {r["n"] for r in cur}
        cur_norm = {norm_name(r["n"]) for r in cur if norm_name(r["n"])}
        cur_ar = {idx["names"][r["n"]][0] for r in cur if r["n"] in idx["names"]}
        cur_meta = [(r, record_bbox(r), max(0.05, float(r.get("a") or 0.05))) for r in cur]

        active = {}
        for name, flist in feats_by_name.items():
            matched = [f for f in flist if int(f["properties"]["FromYear"]) <= y <= int(f["properties"]["ToYear"])]
            if matched:
                active[name] = matched

        added_here = 0
        for name, matched in active.items():
            nn = norm_name(name)
            cand_ar = idx["names"][name][0] if name in idx["names"] else ar_map.get(name)
            if name in cur_exact or (nn and nn in cur_norm) or (cand_ar and cand_ar in cur_ar):
                deduped_in_existing += 1
                covered_polities.add(name)
                continue
            rec = build_clio_record(name, matched, y)
            if not rec:
                continue
            cb = record_bbox(rec)
            ca = max(0.05, float(rec["a"] or 0.05))
            cx, cy = rec["c"]
            overlap = False
            for er, eb, ea in cur_meta:
                # Quick bbox reject
                if cb[2] < eb[0] or cb[0] > eb[2] or cb[3] < eb[1] or cb[1] > eb[3]:
                    continue
                iou = bbox_iou(cb, eb)
                ratio = ca / ea
                if iou >= 0.45:
                    overlap = True
                    break
                if 0.2 <= ratio <= 5.0:
                    if in_record(er, cx, cy) or in_record(rec, er["c"][0], er["c"][1]):
                        overlap = True
                        break
            if overlap:
                deduped_in_existing += 1
                covered_polities.add(name)
                continue
            cur.append(rec)
            cur_meta.append((rec, cb, ca))
            added_here += 1
            added_to_existing += 1
            covered_polities.add(name)

        if added_here:
            cur.sort(key=lambda r: r.get("a", 0), reverse=True)
            with open(yp, "w", encoding="utf-8") as out:
                json.dump(cur, out, ensure_ascii=False, separators=(",", ":"))

    # Step 2: Greedy hitting set of new years so EVERY Cliopatria polity appears at least once
    uncovered = {}
    for name, flist in feats_by_name.items():
        if name not in covered_polities:
            uncovered[name] = [(int(f["properties"]["FromYear"]), int(f["properties"]["ToYear"])) for f in flist]

    extra_years = []
    for anchor in (-3400, 2024):
        if anchor not in existing_year_set:
            extra_years.append(anchor)
            uncovered = {n: ivs for n, ivs in uncovered.items() if not any(a <= anchor <= b for a, b in ivs)}

    while uncovered:
        cand = set()
        for ivs in uncovered.values():
            for a, b in ivs:
                cand.add(a)
                cand.add(b)
                cand.add((a + b) // 2)
        cand -= existing_year_set
        cand -= set(extra_years)
        best_y = max(cand, key=lambda y: sum(1 for ivs in uncovered.values() if any(a <= y <= b for a, b in ivs)))
        extra_years.append(best_y)
        uncovered = {n: ivs for n, ivs in uncovered.items() if not any(a <= best_y <= b for a, b in ivs)}

    extra_years = sorted(set(extra_years))
    new_year_records = 0
    for y in extra_years:
        recs = []
        for name, flist in feats_by_name.items():
            matched = [f for f in flist if int(f["properties"]["FromYear"]) <= y <= int(f["properties"]["ToYear"])]
            if matched:
                rec = build_clio_record(name, matched, y)
                if rec:
                    recs.append(rec)
        recs.sort(key=lambda r: r.get("a", 0), reverse=True)
        with open(os.path.join(atlas_dir, f"{y}.json"), "w", encoding="utf-8") as out:
            json.dump(recs, out, ensure_ascii=False, separators=(",", ":"))
        new_year_records += len(recs)

    # Step 3: Rebuild index.json
    all_years = sorted(existing_year_set | set(extra_years))
    name_years = collections.defaultdict(list)
    for y in all_years:
        recs = json.load(open(os.path.join(atlas_dir, f"{y}.json"), encoding="utf-8"))
        seen = set()
        for r in recs:
            n = r["n"]
            if n not in seen:
                seen.add(n)
                name_years[n].append(y)

    new_index_names = {}
    new_unique = 0
    new_unique_with_ar = 0
    for n, ys in name_years.items():
        if n in idx["names"]:
            ar = idx["names"][n][0]
        else:
            new_unique += 1
            ar = ar_map.get(n, n)
            if ar != n:
                new_unique_with_ar += 1
        new_index_names[n] = [ar, ys]

    idx["years"] = all_years
    idx["names"] = new_index_names
    with open(idx_path, "w", encoding="utf-8") as out:
        json.dump(idx, out, ensure_ascii=False, separators=(",", ":"))

    print("=== Cliopatria Merge Summary ===")
    print("Added to existing years:", added_to_existing, "(deduped/skipped overlaps:", deduped_in_existing, ")")
    print("Extra snapshot years created:", len(extra_years), "records:", new_year_records)
    print("Total years now:", len(all_years))
    print("New unique entity names added:", new_unique, "| with Arabic label:", new_unique_with_ar)
    print("Total unique entity names now:", len(new_index_names))


if __name__ == "__main__":
    main()
