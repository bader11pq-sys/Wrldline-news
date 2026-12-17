#!/usr/bin/env python3
"""Free, key-less signal watcher for the breaking-signal room.

Sources (no API keys, no RSS, nothing auto-published):
  usgs     USGS earthquake GeoJSON (primary layer), magnitude >= 4.5.
  stooq    Stooq daily CSV for indices/oil/gold (silent layer); a signal
           fires only when the latest close moved past a per-symbol
           threshold versus the previous close, and each trading day is
           recorded once (state file + DB unique key).
  opensky  OpenSky anonymous states (silent layer) for a few regions; a
           signal fires only on a sharp drop versus a saved baseline
           (median of >= 3 previous samples). Anonymous access is
           rate-limited and may fail — that is reported, never fatal.

A failing source never breaks the others; every source outcome lands in
the JSON report. ``--dry-run`` prints the report and touches neither the
database nor the state file. Normal mode inserts only new signals via
the Supabase Management API helper, exactly like publish.py, relying on
the (source_domain, external_id) unique index against duplicates, then
refreshes each touched candidate. Candidates stop at ready_for_editor;
publishing is an editorial act elsewhere.

Usage:
  python3 editorial-desk/signal_watch.py --dry-run
  python3 editorial-desk/signal_watch.py [--sources usgs,yahoo,opensky]
"""
import argparse
import csv
import io
import json
import os
import re
import statistics
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from signal_logic import find_candidate, group_signals, iso_z, make_signal

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_STATE = os.path.join(HERE, ".signal_watch_state.json")
USER_AGENT = "WRLDLINE-NEWS-signal-watch/1.0 (editorial desk)"

USGS_URL = ("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/"
            "4.5_day.geojson")
DEFAULT_MIN_MAG = 4.5

STOOQ_SYMBOLS = [
    # symbol, name_en, name_ar, event_type, threshold_pct
    ("^spx", "S&P 500", "مؤشر ستاندرد آند بورز 500", "market_move", 1.5),
    ("^dji", "Dow Jones", "مؤشر داو جونز", "market_move", 1.5),
    ("^ndq", "Nasdaq", "مؤشر ناسداك", "market_move", 1.5),
    ("cl.f", "WTI crude oil", "خام غرب تكساس", "oil_move", 3.0),
    ("bz.f", "Brent crude oil", "خام برنت", "oil_move", 3.0),
    ("gc.f", "Gold", "الذهب", "gold_move", 2.0),
]
# All market traces share one place so an oil move and an index move can
# cross into one candidate instead of scattering by exchange city.
MARKET_PLACE = ("Global markets", "الأسواق العالمية", 40.7128, -74.0060)

OPENSKY_URL = "https://opensky-network.org/api/states/all"
OPENSKY_REGIONS = {
    # name: (lamin, lamax, lomin, lomax, label_en, label_ar, centre lat/lng)
    "middle_east": (12, 42, 25, 63, "Middle East airspace",
                    "أجواء الشرق الأوسط", 29.0, 44.0),
    "europe": (36, 60, -10, 30, "European airspace",
               "الأجواء الأوروبية", 48.0, 10.0),
    "north_america": (25, 50, -125, -65, "North American airspace",
                      "أجواء أمريكا الشمالية", 39.0, -98.0),
}
OPENSKY_MIN_BASELINE_SAMPLES = 3
OPENSKY_DROP_PCT = 35.0
OPENSKY_MIN_BASELINE = 50
OPENSKY_MIN_DROP = 30

API = ["python3",
       "/home/hatch/workspace/custom-connectors/custom.supabase/bin/supabase_api.py",
       "POST", "/v1/projects/vmaxbnogmmfyrcucapnq/database/query"]


def fetch_text(url, timeout=25):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read().decode("utf-8", "replace")


def fetch_json(url, timeout=25):
    return json.loads(fetch_text(url, timeout=timeout))


# ---------------------------------------------------------------- USGS
# USGS place strings are English machine geography ("64 km NE of Ossora,
# Russia"). The Arabic candidate title must never carry them raw: keep the
# distance and direction in Arabic and name the country in Arabic; the
# precise place stays in place_name/source link for the editor.
PLACE_AR = {
    "russia": "روسيا", "iran": "إيران", "turkey": "تركيا", "türkiye": "تركيا",
    "philippines": "الفلبين", "indonesia": "إندونيسيا", "japan": "اليابان",
    "japan region": "اليابان", "mexico": "المكسيك", "peru": "بيرو",
    "chile": "تشيلي", "argentina": "الأرجنتين", "papua new guinea": "بابوا غينيا الجديدة",
    "fiji islands": "جزر فيجي", "the fiji islands": "جزر فيجي",
    "easter island": "جزيرة القيامة", "alaska": "ألاسكا", "hawaii": "هاواي",
    "california": "كاليفورنيا", "nevada": "نيفادا", "greece": "اليونان",
    "italy": "إيطاليا", "spain": "إسبانيا", "portugal": "البرتغال",
    "morocco": "المغرب", "algeria": "الجزائر", "egypt": "مصر",
    "saudi arabia": "السعودية", "yemen": "اليمن", "iraq": "العراق",
    "syria": "سوريا", "lebanon": "لبنان", "jordan": "الأردن",
    "afghanistan": "أفغانستان", "pakistan": "باكستان", "india": "الهند",
    "nepal": "نيبال", "china": "الصين", "taiwan": "تايوان",
    "new zealand": "نيوزيلندا", "australia": "أستراليا",
    "solomon islands": "جزر سليمان", "vanuatu": "فانواتو", "tonga": "تونغا",
    "samoa": "ساموا", "guam": "غوام", "puerto rico": "بورتوريكو",
    "dominican republic": "الدومينيكان", "haiti": "هايتي",
    "guatemala": "غواتيمالا", "nicaragua": "نيكاراغوا",
    "costa rica": "كوستاريكا", "panama": "بنما", "colombia": "كولومبيا",
    "ecuador": "الإكوادور", "bolivia": "بوليفيا", "venezuela": "فنزويلا",
    "iceland": "آيسلندا", "romania": "رومانيا", "bulgaria": "بلغاريا",
    "serbia": "صربيا", "croatia": "كرواتيا", "albania": "ألبانيا",
    "myanmar": "ميانمار", "thailand": "تايلاند", "vietnam": "فيتنام",
    "south korea": "كوريا الجنوبية", "north korea": "كوريا الشمالية",
    "mongolia": "منغوليا", "kazakhstan": "كازاخستان",
    "kyrgyzstan": "قرغيزستان", "tajikistan": "طاجيكستان",
    "uzbekistan": "أوزبكستان", "turkmenistan": "تركمانستان",
    "azerbaijan": "أذربيجان", "armenia": "أرمينيا", "georgia": "جورجيا",
    "ethiopia": "إثيوبيا", "kenya": "كينيا", "tanzania": "تنزانيا",
    "south africa": "جنوب أفريقيا", "madagascar": "مدغشقر",
    "canada": "كندا", "united states": "الولايات المتحدة",
}
DIRECTION_AR = {
    "N": "شمال", "NNE": "شمال شمال شرق", "NE": "شمال شرق",
    "ENE": "شرق شمال شرق", "E": "شرق", "ESE": "شرق جنوب شرق",
    "SE": "جنوب شرق", "SSE": "جنوب جنوب شرق", "S": "جنوب",
    "SSW": "جنوب جنوب غرب", "SW": "جنوب غرب", "WSW": "غرب جنوب غرب",
    "W": "غرب", "WNW": "غرب شمال غرب", "NW": "شمال غرب",
    "NNW": "شمال شمال غرب",
    "north": "شمال", "northeast": "شمال شرق", "east": "شرق",
    "southeast": "جنوب شرق", "south": "جنوب", "southwest": "جنوب غرب",
    "west": "غرب", "northwest": "شمال غرب",
}


def arabic_place(place):
    """USGS English place -> Arabic phrase with no Latin geography."""
    text = str(place or "").strip()
    m = re.match(r"^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+.+?,\s*(.+)$", text)
    if m:
        country = PLACE_AR.get(m.group(3).strip().lower())
        direction = DIRECTION_AR.get(m.group(2), "")
        where = f"في {country}" if country else "في منطقة مرصودة"
        return f"{where}، على بعد {m.group(1)} كم {direction} من مدينة قريبة"
    m = re.match(r"^(north|south|east|west|northeast|southeast|southwest|northwest)"
                 r"(?:ern)?\s+of\s+(?:the\s+)?(.+)$", text, re.I)
    if m:
        country = PLACE_AR.get(m.group(2).strip().lower())
        direction = DIRECTION_AR.get(m.group(1).lower(), "")
        return f"{direction} {country}" if country else "في منطقة مرصودة"
    tail = text.rsplit(",", 1)[-1].strip().lower()
    country = PLACE_AR.get(tail) or PLACE_AR.get(text.lower())
    return f"في {country}" if country else "في منطقة مرصودة"


def classify_earthquake(magnitude):
    if magnitude >= 7.0:
        return "major"
    if magnitude >= 6.0:
        return "strong"
    if magnitude >= 5.5:
        return "moderate"
    return "light"


def parse_usgs_geojson(data, min_mag=DEFAULT_MIN_MAG):
    """USGS GeoJSON -> primary-layer earthquake signals at/above min_mag."""
    signals = []
    for feature in (data or {}).get("features") or []:
        props = feature.get("properties") or {}
        mag = props.get("mag")
        if mag is None or float(mag) < min_mag:
            continue
        mag = float(mag)
        coords = (feature.get("geometry") or {}).get("coordinates") or []
        longitude = coords[0] if len(coords) > 0 else None
        latitude = coords[1] if len(coords) > 1 else None
        depth = coords[2] if len(coords) > 2 else None
        place = props.get("place") or "unknown location"
        country = place.rsplit(",", 1)[-1].strip() if "," in place else None
        detail_bits = [f"Magnitude {mag:.1f} ({classify_earthquake(mag)})"]
        if depth is not None:
            detail_bits.append(f"depth {float(depth):.0f} km")
        if props.get("tsunami"):
            detail_bits.append("tsunami flag raised by USGS")
        if props.get("alert"):
            detail_bits.append(f"PAGER alert: {props['alert']}")
        signals.append(make_signal(
            layer="primary",
            event_type="earthquake",
            title=props.get("title") or f"M {mag:.1f} - {place}",
            detail="; ".join(detail_bits),
            signal_at=props.get("time"),
            source_name="USGS",
            source_url=props.get("url") or "https://earthquake.usgs.gov/",
            place_name=place,
            country=country,
            latitude=latitude,
            longitude=longitude,
            external_id=str(feature.get("id") or props.get("code") or ""),
            raw={"mag": mag, "depth_km": depth, "tsunami": props.get("tsunami"),
                 "alert": props.get("alert"), "felt": props.get("felt"),
                 "place": place},
            title_ar=f"زلزال بقوة {mag:.1f} {arabic_place(place)}",
            title_en=f"Magnitude {mag:.1f} earthquake near {place}",
        ))
    return signals


def watch_usgs(min_mag=DEFAULT_MIN_MAG, fetch=None):
    signals = parse_usgs_geojson((fetch or fetch_json)(USGS_URL), min_mag=min_mag)
    return signals, {"ok": True, "signals": len(signals), "min_mag": min_mag}


# ---------------------------------------------------------------- Stooq

def classify_market_move(pct, threshold_pct):
    """None below threshold; else direction + severity for a sharp move."""
    if pct is None or abs(pct) < threshold_pct:
        return None
    return {
        "direction": "up" if pct > 0 else "down",
        "severity": "sharp" if abs(pct) >= threshold_pct * 2 else "notable",
        "pct": round(pct, 2),
    }


def parse_stooq_csv(text, symbol, name_en, name_ar, event_type,
                    threshold_pct, previous_state=None):
    """Stooq daily CSV -> (signal|None, quote). Compares the latest close
    with the previous row's close (falling back to the saved state close),
    and never re-signals a trading day already recorded in state."""
    if (text or "").lstrip().startswith("<"):
        # Stooq sometimes answers datacenter IPs with a JS browser-check
        # page instead of CSV (observed 2026-12-17). Report it as such;
        # do not try to defeat the check.
        raise ValueError("Stooq returned a browser-check page, not CSV")
    rows = [row for row in csv.DictReader(io.StringIO(text or ""))
            if (row.get("Close") or "").strip() not in ("", "N/D")]
    if not rows:
        raise ValueError(f"no rows for {symbol}")
    latest = rows[-1]
    date = (latest.get("Date") or "").strip()
    close = float(latest["Close"])
    quote = {"symbol": symbol, "date": date, "close": close}
    if previous_state and previous_state.get("date") == date:
        quote["already_recorded"] = True
        return None, quote
    previous_close = None
    if len(rows) >= 2:
        previous_close = float(rows[-2]["Close"])
    elif previous_state and previous_state.get("close"):
        previous_close = float(previous_state["close"])
    if not previous_close:
        quote["pct"] = None
        return None, quote
    pct = (close - previous_close) / previous_close * 100.0
    quote.update({"previous_close": previous_close, "pct": round(pct, 2)})
    move = classify_market_move(pct, threshold_pct)
    if not move:
        return None, quote
    place_en, place_ar, lat, lng = MARKET_PLACE
    arrow = "▲" if move["direction"] == "up" else "▼"
    signal = make_signal(
        layer="silent",
        event_type=event_type,
        title=f"{name_en} {arrow} {pct:+.2f}% to {close:g} ({date})",
        detail=(f"{move['severity']} {move['direction']} move of {pct:+.2f}% "
                f"versus previous close {previous_close:g}; "
                f"threshold {threshold_pct:g}%"),
        signal_at=f"{date}T20:00:00Z",
        source_name="Stooq",
        source_url=f"https://stooq.com/q/?s={symbol}",
        place_name=place_en,
        country=None,
        latitude=lat,
        longitude=lng,
        external_id=f"{symbol}:{date}:{move['direction']}",
        raw={"symbol": symbol, "date": date, "close": close,
             "previous_close": previous_close, "pct": round(pct, 2),
             "threshold_pct": threshold_pct},
        title_ar=f"تحرك حاد في {name_ar}: {pct:+.1f}٪",
        title_en=f"Sharp move in {name_en}: {pct:+.1f}%",
    )
    return signal, quote


def watch_stooq(state, fetch=None):
    fetch = fetch or fetch_text
    signals, quotes, errors = [], [], {}
    saved = state.setdefault("stooq", {})
    for symbol, name_en, name_ar, event_type, threshold in STOOQ_SYMBOLS:
        try:
            from urllib.parse import quote
            text = fetch(f"https://stooq.com/q/d/l/?s={quote(symbol)}&i=d")
            signal, quote = parse_stooq_csv(
                text, symbol, name_en, name_ar, event_type, threshold,
                previous_state=saved.get(symbol))
            quotes.append(quote)
            saved[symbol] = {"date": quote["date"], "close": quote["close"]}
            if signal:
                signals.append(signal)
        except Exception as exc:  # one symbol must not sink the source
            errors[symbol] = f"{type(exc).__name__}: {exc}"
    info = {"ok": bool(quotes), "signals": len(signals), "quotes": quotes}
    if errors:
        info["symbol_errors"] = errors
    if not quotes:
        raise RuntimeError(f"all Stooq symbols failed: {errors}")
    return signals, info

# ---------------------------------------------------------------- Yahoo
# Stooq answers this host with a JS browser-check (observed 2026-12-17),
# so the default market watcher is Yahoo Finance's public chart endpoint,
# also key-less. Stooq stays available via --sources stooq.

YAHOO_SYMBOLS = [
    ("^GSPC", "S&P 500", "مؤشر ستاندرد آند بورز 500", "market_move", 1.5),
    ("^DJI", "Dow Jones", "مؤشر داو جونز", "market_move", 1.5),
    ("^IXIC", "Nasdaq", "مؤشر ناسداك", "market_move", 1.5),
    ("CL=F", "WTI crude oil", "خام غرب تكساس", "oil_move", 3.0),
    ("BZ=F", "Brent crude oil", "خام برنت", "oil_move", 3.0),
    ("GC=F", "Gold", "الذهب", "gold_move", 2.0),
]


def parse_yahoo_chart(payload, symbol, name_en, name_ar, event_type,
                      threshold_pct, previous_state=None):
    """Yahoo chart JSON -> (signal|None, quote). Move is the live price
    versus the previous close; one signal per symbol per trading day."""
    result = ((payload or {}).get("chart") or {}).get("result") or []
    if not result:
        raise ValueError(f"no chart result for {symbol}")
    meta = result[0].get("meta") or {}
    price = meta.get("regularMarketPrice")
    market_time = meta.get("regularMarketTime") or 0
    # chartPreviousClose is the close before the requested range, not
    # yesterday: the previous close is the last completed daily close in
    # the series before the live price.
    series = list(zip(result[0].get("timestamp") or [],
                      ((result[0].get("indicators") or {}).get("quote")
                       or [{}])[0].get("close") or []))
    completed = [c for ts, c in series if c]
    while completed and price and abs(completed[-1] - price) <= abs(price) * 1e-4:
        completed.pop()  # today's close restating the live price
    previous = completed[-1] if completed else meta.get("previousClose")
    if not price or not previous or not market_time:
        raise ValueError(f"incomplete quote for {symbol}")
    day = datetime.fromtimestamp(market_time, timezone.utc).strftime("%Y-%m-%d")
    quote = {"symbol": symbol, "date": day, "close": price}
    if previous_state and previous_state.get("date") == day:
        quote["already_recorded"] = True
        return None, quote
    pct = (price - previous) / previous * 100.0
    quote.update({"previous_close": previous, "pct": round(pct, 2)})
    move = classify_market_move(pct, threshold_pct)
    if not move:
        return None, quote
    place_en, place_ar, lat, lng = MARKET_PLACE
    arrow = "▲" if move["direction"] == "up" else "▼"
    from urllib.parse import quote as urlquote
    signal = make_signal(
        layer="silent", event_type=event_type,
        title=f"{name_en} {arrow} {pct:+.2f}% to {price:g} ({day})",
        detail=(f"{move['severity']} {move['direction']} move of {pct:+.2f}% "
                f"versus previous close {previous:g}; "
                f"threshold {threshold_pct:g}%"),
        signal_at=datetime.fromtimestamp(market_time, timezone.utc),
        source_name="Yahoo Finance",
        source_url=f"https://finance.yahoo.com/quote/{urlquote(symbol)}",
        place_name=place_en, country=None, latitude=lat, longitude=lng,
        external_id=f"{symbol}:{day}:{move['direction']}",
        raw={"symbol": symbol, "date": day, "price": price,
             "previous_close": previous, "pct": round(pct, 2),
             "threshold_pct": threshold_pct},
        title_ar=f"تحرك حاد في {name_ar}: {pct:+.1f}٪",
        title_en=f"Sharp move in {name_en}: {pct:+.1f}%",
    )
    return signal, quote


def watch_yahoo(state, fetch=None):
    fetch = fetch or fetch_json
    signals, quotes, errors = [], [], {}
    saved = state.setdefault("yahoo", {})
    for symbol, name_en, name_ar, event_type, threshold in YAHOO_SYMBOLS:
        try:
            from urllib.parse import quote
            payload = fetch("https://query1.finance.yahoo.com/v8/finance/chart/"
                            f"{quote(symbol)}?interval=1d&range=5d")
            signal, quote = parse_yahoo_chart(
                payload, symbol, name_en, name_ar, event_type, threshold,
                previous_state=saved.get(symbol))
            quotes.append(quote)
            saved[symbol] = {"date": quote["date"], "close": quote["close"]}
            if signal:
                signals.append(signal)
        except Exception as exc:
            errors[symbol] = f"{type(exc).__name__}: {exc}"
    info = {"ok": bool(quotes), "signals": len(signals), "quotes": quotes}
    if errors:
        info["symbol_errors"] = errors
    if not quotes:
        raise RuntimeError(f"all Yahoo symbols failed: {errors}")
    return signals, info


# ---------------------------------------------------------------- OpenSky

def count_airborne(states):
    """OpenSky state vectors: index 8 is on_ground."""
    return sum(1 for state in states or []
               if state and len(state) > 8 and not state[8])


def evaluate_opensky_drop(region, count, history, now=None):
    """(signal|None, baseline|None): sharp drop vs saved baseline only.
    With fewer than 3 previous samples there is no baseline and no signal
    — the first runs just learn what normal looks like."""
    samples = [float(h) for h in (history or []) if h is not None]
    if len(samples) < OPENSKY_MIN_BASELINE_SAMPLES:
        return None, None
    baseline = statistics.median(samples)
    if baseline < OPENSKY_MIN_BASELINE:
        return None, baseline
    drop = baseline - count
    drop_pct = drop / baseline * 100.0 if baseline else 0.0
    if drop < OPENSKY_MIN_DROP or drop_pct < OPENSKY_DROP_PCT:
        return None, baseline
    _, _, _, _, label_en, label_ar, lat, lng = OPENSKY_REGIONS[region]
    now = now or datetime.now(timezone.utc)
    signal = make_signal(
        layer="silent",
        event_type="airspace_drop",
        title=(f"{label_en}: airborne aircraft down {drop_pct:.0f}% "
               f"({count} vs baseline {baseline:.0f})"),
        detail=(f"OpenSky anonymous count {count} versus median baseline "
                f"{baseline:.0f} over {len(samples)} saved samples "
                f"(-{drop_pct:.1f}%)"),
        signal_at=now,
        source_name="OpenSky Network",
        source_url="https://opensky-network.org/",
        place_name=label_en,
        latitude=lat,
        longitude=lng,
        external_id=f"{region}:{now.strftime('%Y-%m-%dT%H')}:drop",
        raw={"region": region, "count": count, "baseline": baseline,
             "drop_pct": round(drop_pct, 1), "samples": len(samples)},
        title_ar=f"هبوط حاد في حركة الطيران فوق {label_ar}",
        title_en=f"Sharp drop in air traffic over {label_en}",
    )
    return signal, baseline


def watch_opensky(state, fetch=None, now=None):
    fetch = fetch or fetch_json
    signals, regions, errors = [], {}, {}
    saved = state.setdefault("opensky", {})
    for region, (lamin, lamax, lomin, lomax, *_rest) in OPENSKY_REGIONS.items():
        try:
            url = (f"{OPENSKY_URL}?lamin={lamin}&lamax={lamax}"
                   f"&lomin={lomin}&lomax={lomax}")
            data = fetch(url)
            count = count_airborne((data or {}).get("states"))
            entry = saved.setdefault(region, {"history": []})
            signal, baseline = evaluate_opensky_drop(
                region, count, entry.get("history"), now=now)
            entry["history"] = (entry.get("history") or [])[-23:] + [count]
            entry["updated_at"] = iso_z(now or datetime.now(timezone.utc))
            regions[region] = {"airborne": count, "baseline": baseline,
                               "samples": len(entry["history"])}
            if signal:
                signals.append(signal)
        except Exception as exc:  # anonymous OpenSky often rate-limits
            errors[region] = f"{type(exc).__name__}: {exc}"
    info = {"ok": bool(regions), "signals": len(signals), "regions": regions}
    if errors:
        info["region_errors"] = errors
    if not regions:
        raise RuntimeError(f"all OpenSky regions failed: {errors}")
    return signals, info


# ---------------------------------------------------------------- state

def load_state(path):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return {}


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        json.dump(state, handle, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


# ---------------------------------------------------------------- database

def q(sql):
    """Run SQL through the Supabase Management API helper, like publish.py."""
    out = subprocess.run(API + [json.dumps({"query": sql})],
                         capture_output=True, text=True, timeout=120)
    text = out.stdout.strip()
    if text.startswith("HTTP") or out.returncode != 0:
        raise RuntimeError(f"SQL failed: {(text or out.stderr.strip())[:800]}")
    return json.loads(text) if text else []


def lit(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, dict):
        return "'" + json.dumps(value, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(value).replace("'", "''") + "'"


SIGNAL_COLUMNS = ("candidate_id", "fingerprint", "layer", "event_type",
                  "place_name", "country", "country_code", "latitude",
                  "longitude", "source_name", "source_url", "source_domain",
                  "title", "detail", "signal_at", "external_id", "raw")


def record_signals(signals, query=q):
    """Insert only new signals, grouped into existing/new candidates.
    Returns counts; duplicates (same domain+external_id) are skipped."""
    existing = query(
        "select id, fingerprint, title_ar, title_en, event_type, place_name,"
        " country, country_code, latitude, longitude, first_seen_at,"
        " last_seen_at, status, article_id from public.breaking_candidates"
        " where last_seen_at >= now() - interval '48 hours'"
        " and status not in ('published','dismissed');")
    known = {(row["source_domain"], row["external_id"]) for row in query(
        "select source_domain, external_id from public.breaking_signals"
        " where external_id is not null"
        " and signal_at >= now() - interval '7 days';")}
    candidates = [dict(row, signals=[]) for row in existing]
    inserted = duplicates = created = 0
    touched = []
    for signal in sorted(signals, key=lambda s: s.get("signal_at") or ""):
        key = (signal["source_domain"], signal.get("external_id"))
        if signal.get("external_id") and key in known:
            duplicates += 1
            continue
        match = find_candidate(signal, candidates)
        if match is None:
            rows = query(
                "insert into public.breaking_candidates"
                " (fingerprint, title_ar, title_en, event_type, place_name,"
                "  country, country_code, latitude, longitude,"
                "  first_seen_at, last_seen_at) values ("
                + ",".join(lit(v) for v in (
                    signal["fingerprint"],
                    signal.get("title_ar") or signal["title"],
                    signal.get("title_en") or signal["title"],
                    signal["event_type"], signal.get("place_name"),
                    signal.get("country"), signal.get("country_code"),
                    signal.get("latitude"), signal.get("longitude"),
                    signal["signal_at"], signal["signal_at"]))
                + ") on conflict (fingerprint) do update"
                  " set last_seen_at = greatest("
                  "   public.breaking_candidates.last_seen_at, excluded.last_seen_at)"
                  " returning id, fingerprint, event_type, place_name, country,"
                  " latitude, longitude, first_seen_at, last_seen_at, status;")
            match = dict(rows[0], signals=[])
            candidates.append(match)
            created += 1
        values = [match["id"]] + [signal.get(col) for col in SIGNAL_COLUMNS[1:]]
        rows = query(
            f"insert into public.breaking_signals ({','.join(SIGNAL_COLUMNS)})"
            f" values ({','.join(lit(v) for v in values)})"
            " on conflict (source_domain, external_id)"
            " where external_id is not null do nothing returning id;")
        if rows:
            inserted += 1
            known.add(key)
            match["last_seen_at"] = max(match.get("last_seen_at") or "",
                                        signal["signal_at"])
            if match["id"] not in touched:
                touched.append(match["id"])
        else:
            duplicates += 1
    for candidate_id in touched:
        query(f"select public.refresh_breaking_candidate({lit(candidate_id)});")
    return {"inserted_signals": inserted, "duplicates_skipped": duplicates,
            "candidates_created": created, "candidates_touched": touched}


# ---------------------------------------------------------------- main

WATCHERS = ("usgs", "yahoo", "opensky")


def run(sources=WATCHERS, min_mag=DEFAULT_MIN_MAG, state=None, now=None):
    state = {} if state is None else state
    signals, report = [], {}
    runners = {
        "usgs": lambda: watch_usgs(min_mag=min_mag),
        "yahoo": lambda: watch_yahoo(state),
        "stooq": lambda: watch_stooq(state),
        "opensky": lambda: watch_opensky(state, now=now),
    }
    for name in sources:
        try:
            found, info = runners[name]()
            signals.extend(found)
            report[name] = info
        except Exception as exc:  # a dead source never breaks the rest
            report[name] = {"ok": False, "signals": 0,
                            "error": f"{type(exc).__name__}: {exc}"}
    return signals, report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true",
                        help="print JSON only; no database, no state write")
    parser.add_argument("--sources", default=",".join(WATCHERS),
                        help="comma list of usgs,yahoo,stooq,opensky")
    parser.add_argument("--min-mag", type=float, default=DEFAULT_MIN_MAG)
    parser.add_argument("--state-file", default=DEFAULT_STATE)
    args = parser.parse_args(argv)
    sources = [s.strip() for s in args.sources.split(",") if s.strip()]
    unknown = [s for s in sources if s not in WATCHERS]
    if unknown:
        parser.error(f"unknown sources: {unknown}")

    state = load_state(args.state_file)
    signals, sources_report = run(sources, min_mag=args.min_mag, state=state)
    report = {
        "generated_at": iso_z(datetime.now(timezone.utc)),
        "dry_run": args.dry_run,
        "sources": sources_report,
        "signals": signals,
        "candidates": group_signals(signals),
    }
    if not args.dry_run:
        try:
            report["database"] = record_signals(signals)
        except Exception as exc:
            report["database"] = {"ok": False,
                                  "error": f"{type(exc).__name__}: {exc}"}
            print(json.dumps(report, ensure_ascii=False, indent=2))
            return 1
        save_state(args.state_file, state)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if sources and all(not sources_report[s]["ok"] for s in sources):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
