#!/usr/bin/env python3
"""Pure logic for the WRLDLINE NEWS breaking-signal room (غرفة الرصد المتقاطع).

No I/O, no network, no database, and — by design — no auto-publishing:
this module only fingerprints signals, matches them to a nearby candidate
in time and place, scores how independently the layers cross, and derives
a candidate status that stops at ``ready_for_editor``. Publishing stays a
human editorial decision (see EDITORIAL_DESK.md: verification grades are
derived from documented sources, never claimed).

Signal layers
-------------
primary      a primary/official record of the event itself (e.g. USGS).
independent  an independent corroborating source on the same event.
silent       an indirect trace (market move, airspace thinning) that
             suggests something happened before anyone says so.

A candidate is only ``ready_for_editor`` when at least two *different*
layers from at least two *different* domains cross on it. One loud source
repeated ten times never crosses.
"""
import hashlib
import math
import re
from datetime import datetime, timezone
from urllib.parse import urlparse

LAYERS = ("primary", "independent", "silent")
STATUSES = ("watching", "crossing", "ready_for_editor", "published", "dismissed")
# Editorial end-states are never overwritten by recomputation.
TERMINAL_STATUSES = ("published", "dismissed")

LAYER_WEIGHTS = {"primary": 40.0, "independent": 35.0, "silent": 25.0}
DOMAIN_BONUS_PER_EXTRA = 5.0
DOMAIN_BONUS_CAP = 15.0
READY_SCORE = 65.0

# Event types that may describe the same underlying event from different
# layers. Matching and fingerprinting use the group, so e.g. an oil move
# and an index move can cross, while an earthquake never absorbs a market.
EVENT_GROUPS = {
    "earthquake": "earthquake",
    "market_move": "markets",
    "oil_move": "markets",
    "gold_move": "markets",
    "airspace_drop": "airspace",
    "explosion": "violence",
    "airstrike": "violence",
    "shelling": "violence",
    "fire": "fire",
    "flood": "weather",
    "storm": "weather",
}

# How far apart (km) two signals of a group may be and still be one event.
GROUP_RADIUS_KM = {
    "earthquake": 300.0,
    "markets": 250.0,
    "airspace": 600.0,
    "violence": 150.0,
    "fire": 100.0,
    "weather": 400.0,
}
DEFAULT_RADIUS_KM = 150.0
DEFAULT_WINDOW_HOURS = 12.0
FINGERPRINT_BUCKET_HOURS = 6


def event_group(event_type):
    return EVENT_GROUPS.get((event_type or "").strip().lower(),
                            (event_type or "unknown").strip().lower())


def domain_of(url):
    """Registrable-ish host of a URL, lower-cased, without a leading www."""
    host = (urlparse(url or "").hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def normalize_place(place):
    text = re.sub(r"[^\w\s؀-ۿ]", " ", (place or "").lower(), flags=re.UNICODE)
    return re.sub(r"\s+", " ", text).strip()


def parse_time(value):
    """Accept datetime / ISO string / epoch seconds-or-ms; return aware UTC."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, (int, float)):
        seconds = value / 1000.0 if value > 1e11 else float(value)
        return datetime.fromtimestamp(seconds, tz=timezone.utc)
    text = str(value).strip().replace("Z", "+00:00")
    parsed = datetime.fromisoformat(text)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def iso_z(value):
    parsed = parse_time(value)
    return parsed.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if parsed else None


def fingerprint(event_type, place_name=None, country=None,
                latitude=None, longitude=None, signal_at=None,
                bucket_hours=FINGERPRINT_BUCKET_HOURS):
    """Stable bucket fingerprint: event group + coarse place + time bucket.

    Coordinates are rounded to one decimal (~11 km) so nearby reports of
    the same event share a fingerprint; without coordinates the
    normalized place/country is used. Time is bucketed (default 6 h) —
    signals straddling a bucket boundary get different fingerprints, which
    is why candidate matching below uses real time/distance proximity and
    never fingerprint equality alone.
    """
    if latitude is not None and longitude is not None:
        where = f"{round(float(latitude), 1):.1f},{round(float(longitude), 1):.1f}"
    else:
        where = normalize_place(place_name) or normalize_place(country) or "unknown"
    when = parse_time(signal_at)
    bucket = int(when.timestamp()) // (bucket_hours * 3600) if when else 0
    raw = f"{event_group(event_type)}|{where}|{bucket}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:24]


def haversine_km(lat1, lng1, lat2, lng2):
    radius = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * radius * math.asin(min(1.0, math.sqrt(a)))


def _coords(item):
    lat, lng = item.get("latitude"), item.get("longitude")
    if lat is None or lng is None:
        return None
    try:
        return float(lat), float(lng)
    except (TypeError, ValueError):
        return None


def candidate_matches(signal, candidate,
                      window_hours=DEFAULT_WINDOW_HOURS, radius_km=None):
    """True when a signal plausibly belongs to an existing candidate:
    same event group, within the time window of the candidate's
    first/last sighting, and within the group's radius (or same
    normalized place/country when coordinates are missing)."""
    if event_group(signal.get("event_type")) != event_group(candidate.get("event_type")):
        return False
    when = parse_time(signal.get("signal_at"))
    first = parse_time(candidate.get("first_seen_at") or candidate.get("signal_at"))
    last = parse_time(candidate.get("last_seen_at") or candidate.get("signal_at")) or first
    if when and first and last:
        slack = window_hours * 3600
        if when.timestamp() < first.timestamp() - slack:
            return False
        if when.timestamp() > last.timestamp() + slack:
            return False
    sig_xy, cand_xy = _coords(signal), _coords(candidate)
    if sig_xy and cand_xy:
        limit = radius_km if radius_km is not None else GROUP_RADIUS_KM.get(
            event_group(signal.get("event_type")), DEFAULT_RADIUS_KM)
        return haversine_km(sig_xy[0], sig_xy[1], cand_xy[0], cand_xy[1]) <= limit
    sig_place = normalize_place(signal.get("place_name")) or normalize_place(signal.get("country"))
    cand_place = normalize_place(candidate.get("place_name")) or normalize_place(candidate.get("country"))
    return bool(sig_place) and sig_place == cand_place


def find_candidate(signal, candidates, **kwargs):
    """Best matching candidate (nearest in space, then time), or None.
    Dismissed/published candidates are never re-opened by a new signal."""
    matches = [c for c in candidates
               if c.get("status") not in TERMINAL_STATUSES
               and candidate_matches(signal, c, **kwargs)]
    if not matches:
        return None
    sig_xy = _coords(signal)
    when = parse_time(signal.get("signal_at"))

    def rank(candidate):
        cand_xy = _coords(candidate)
        dist = (haversine_km(sig_xy[0], sig_xy[1], cand_xy[0], cand_xy[1])
                if sig_xy and cand_xy else 1e9)
        last = parse_time(candidate.get("last_seen_at") or candidate.get("signal_at"))
        gap = abs((when - last).total_seconds()) if when and last else 1e18
        return (dist, gap)

    return min(matches, key=rank)


def crossing_score(signals):
    """0–100 crossing score from *distinct* layers and *distinct* domains.

    Each distinct layer contributes its weight once (repeats of the same
    layer add nothing); each extra independent domain adds a small bonus.
    Mirrored in SQL by refresh_breaking_candidate() — keep both in step.
    """
    layers = {s.get("layer") for s in signals if s.get("layer") in LAYER_WEIGHTS}
    domains = {s.get("source_domain") or domain_of(s.get("source_url"))
               for s in signals}
    domains.discard("")
    domains.discard(None)
    score = sum(LAYER_WEIGHTS[layer] for layer in layers)
    if len(domains) > 1:
        score += min((len(domains) - 1) * DOMAIN_BONUS_PER_EXTRA, DOMAIN_BONUS_CAP)
    return round(min(100.0, score), 2)


def candidate_status(signals, current_status=None):
    """Derive status from crossing evidence. Never returns ``published``:
    that (and ``dismissed``) is an editorial act, preserved if already set.
    """
    if current_status in TERMINAL_STATUSES:
        return current_status
    layers = {s.get("layer") for s in signals if s.get("layer") in LAYER_WEIGHTS}
    domains = {s.get("source_domain") or domain_of(s.get("source_url"))
               for s in signals}
    domains.discard("")
    domains.discard(None)
    if len(layers) >= 2 and len(domains) >= 2 and crossing_score(signals) >= READY_SCORE:
        return "ready_for_editor"
    if len(layers) >= 2 or len(domains) >= 2:
        return "crossing"
    return "watching"


def summarize_candidate(signals, current_status=None):
    """Aggregate counts/score/status/times for a candidate's signals."""
    times = sorted(t for t in (parse_time(s.get("signal_at")) for s in signals) if t)
    layers = {s.get("layer") for s in signals if s.get("layer") in LAYER_WEIGHTS}
    domains = {s.get("source_domain") or domain_of(s.get("source_url"))
               for s in signals}
    domains.discard("")
    domains.discard(None)
    return {
        "signal_count": len(signals),
        "layer_count": len(layers),
        "domain_count": len(domains),
        "score": crossing_score(signals),
        "status": candidate_status(signals, current_status),
        "first_seen_at": iso_z(times[0]) if times else None,
        "last_seen_at": iso_z(times[-1]) if times else None,
    }


def make_signal(layer, event_type, title, signal_at, source_name, source_url,
                detail=None, place_name=None, country=None, country_code=None,
                latitude=None, longitude=None, external_id=None, raw=None,
                title_ar=None, title_en=None):
    """Build a signal dict in the breaking_signals column shape (+ the
    candidate titles a watcher proposes, stripped before DB insert)."""
    if layer not in LAYERS:
        raise ValueError(f"layer must be one of {LAYERS}, got {layer!r}")
    return {
        "fingerprint": fingerprint(event_type, place_name, country,
                                   latitude, longitude, signal_at),
        "layer": layer,
        "event_type": event_type,
        "place_name": place_name,
        "country": country,
        "country_code": country_code,
        "latitude": latitude,
        "longitude": longitude,
        "source_name": source_name,
        "source_url": source_url,
        "source_domain": domain_of(source_url),
        "title": title,
        "detail": detail,
        "signal_at": iso_z(signal_at),
        "external_id": external_id,
        "raw": raw or {},
        "title_ar": title_ar,
        "title_en": title_en or title,
    }


def group_signals(signals, existing_candidates=()):
    """Group signals into candidates (in-memory; used by --dry-run and as
    the shape the DB writer follows). Existing candidates keep their id
    and editorial status; new ones are proposed from their first signal.
    Returns candidate dicts each carrying their ``signals`` list."""
    candidates = []
    for existing in existing_candidates:
        clone = dict(existing)
        clone["signals"] = list(existing.get("signals") or [])
        candidates.append(clone)
    for signal in sorted(signals, key=lambda s: s.get("signal_at") or ""):
        match = find_candidate(signal, candidates)
        if match is None:
            match = {
                "id": None,
                "fingerprint": signal["fingerprint"],
                "title_ar": signal.get("title_ar") or signal.get("title"),
                "title_en": signal.get("title_en") or signal.get("title"),
                "event_type": signal.get("event_type"),
                "place_name": signal.get("place_name"),
                "country": signal.get("country"),
                "country_code": signal.get("country_code"),
                "latitude": signal.get("latitude"),
                "longitude": signal.get("longitude"),
                "first_seen_at": signal.get("signal_at"),
                "last_seen_at": signal.get("signal_at"),
                "status": "watching",
                "article_id": None,
                "signals": [],
            }
            candidates.append(match)
        match["signals"].append(signal)
        summary = summarize_candidate(match["signals"], match.get("status"))
        match.update(summary)
    return candidates
