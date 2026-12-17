#!/usr/bin/env python3
"""Tests for the breaking-signal room: signal_logic + signal_watch parsers.

All data is fabricated; no network, no database.
Run: python3 -m unittest tests.test_signal_watch  (from repo root)
 or: python3 tests/test_signal_watch.py
"""
import os
import sys
import unittest
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                "..", "editorial-desk"))

import signal_logic as logic
import signal_watch as watch

T0 = "2026-12-17T00:00:00Z"


def sig(layer="primary", event_type="earthquake", domain="usgs.gov",
        lat=35.6, lng=140.1, at=T0, place="near Tokyo, Japan"):
    return logic.make_signal(
        layer=layer, event_type=event_type, title="t", signal_at=at,
        source_name=domain, source_url=f"https://{domain}/x",
        place_name=place, country="Japan", latitude=lat, longitude=lng,
        external_id=f"{domain}-{layer}-{at}")


class FingerprintTests(unittest.TestCase):
    def test_stable_for_nearby_same_bucket(self):
        a = logic.fingerprint("earthquake", latitude=35.61, longitude=140.12,
                              signal_at=T0)
        b = logic.fingerprint("earthquake", latitude=35.64, longitude=140.08,
                              signal_at="2026-12-17T02:30:00Z")
        self.assertEqual(a, b)

    def test_differs_by_type_place_and_bucket(self):
        base = logic.fingerprint("earthquake", latitude=35.6, longitude=140.1,
                                 signal_at=T0)
        self.assertNotEqual(base, logic.fingerprint(
            "explosion", latitude=35.6, longitude=140.1, signal_at=T0))
        self.assertNotEqual(base, logic.fingerprint(
            "earthquake", latitude=51.5, longitude=-0.1, signal_at=T0))
        self.assertNotEqual(base, logic.fingerprint(
            "earthquake", latitude=35.6, longitude=140.1,
            signal_at="2026-12-17T07:00:00Z"))

    def test_market_group_shares_fingerprint_space(self):
        oil = logic.fingerprint("oil_move", latitude=40.71, longitude=-74.01,
                                signal_at=T0)
        idx = logic.fingerprint("market_move", latitude=40.71, longitude=-74.01,
                                signal_at=T0)
        self.assertEqual(oil, idx)

    def test_place_fallback_without_coords(self):
        a = logic.fingerprint("explosion", place_name="Beirut Port",
                              signal_at=T0)
        b = logic.fingerprint("explosion", place_name=" beirut  port ",
                              signal_at=T0)
        self.assertEqual(a, b)


class MatchingTests(unittest.TestCase):
    def candidate(self, **over):
        base = {"event_type": "earthquake", "latitude": 35.6,
                "longitude": 140.1, "first_seen_at": T0,
                "last_seen_at": T0, "status": "watching",
                "place_name": "near Tokyo, Japan", "country": "Japan"}
        base.update(over)
        return base

    def test_nearby_same_type_matches(self):
        s = sig(lat=36.0, lng=140.5, at="2026-12-17T03:00:00Z")
        self.assertTrue(logic.candidate_matches(s, self.candidate()))

    def test_far_away_does_not_match(self):
        s = sig(lat=51.5, lng=-0.1)
        self.assertFalse(logic.candidate_matches(s, self.candidate()))

    def test_other_event_group_does_not_match(self):
        s = sig(event_type="market_move")
        self.assertFalse(logic.candidate_matches(s, self.candidate()))

    def test_stale_candidate_does_not_match(self):
        s = sig(at="2026-12-18T13:00:00Z")  # >12h after last sighting
        self.assertFalse(logic.candidate_matches(s, self.candidate()))

    def test_market_types_cross_match(self):
        cand = self.candidate(event_type="oil_move", latitude=40.7128,
                              longitude=-74.0060)
        s = sig(event_type="market_move", lat=40.7128, lng=-74.0060)
        self.assertTrue(logic.candidate_matches(s, cand))

    def test_find_candidate_skips_terminal(self):
        cand = self.candidate(status="dismissed")
        self.assertIsNone(logic.find_candidate(sig(), [cand]))
        cand["status"] = "watching"
        self.assertIs(logic.find_candidate(sig(), [cand]), cand)


class ScoreStatusTests(unittest.TestCase):
    def test_single_layer_watches(self):
        signals = [sig()]
        self.assertEqual(logic.crossing_score(signals), 40.0)
        self.assertEqual(logic.candidate_status(signals), "watching")

    def test_repeats_same_layer_same_domain_add_nothing(self):
        signals = [sig(at=T0), sig(at="2026-12-17T01:00:00Z"),
                   sig(at="2026-12-17T02:00:00Z")]
        self.assertEqual(logic.crossing_score(signals), 40.0)
        self.assertEqual(logic.candidate_status(signals), "watching")

    def test_two_domains_same_layer_is_crossing_not_ready(self):
        signals = [sig(), sig(domain="emsc.eu")]
        self.assertEqual(logic.crossing_score(signals), 45.0)
        self.assertEqual(logic.candidate_status(signals), "crossing")

    def test_primary_plus_silent_other_domain_ready(self):
        signals = [sig(), sig(layer="silent", domain="stooq.com")]
        self.assertEqual(logic.crossing_score(signals), 70.0)
        self.assertEqual(logic.candidate_status(signals), "ready_for_editor")

    def test_two_layers_same_domain_not_ready(self):
        signals = [sig(), sig(layer="independent")]
        self.assertEqual(logic.candidate_status(signals), "crossing")

    def test_all_layers_capped_at_100(self):
        signals = [sig(), sig(layer="independent", domain="a.example"),
                   sig(layer="silent", domain="b.example"),
                   sig(layer="silent", domain="c.example"),
                   sig(layer="silent", domain="d.example"),
                   sig(layer="silent", domain="e.example")]
        self.assertLessEqual(logic.crossing_score(signals), 100.0)

    def test_never_auto_publishes_and_preserves_terminal(self):
        signals = [sig(), sig(layer="independent", domain="a.example"),
                   sig(layer="silent", domain="b.example")]
        self.assertNotEqual(logic.candidate_status(signals), "published")
        self.assertEqual(logic.candidate_status(signals, "published"),
                         "published")
        self.assertEqual(logic.candidate_status(signals, "dismissed"),
                         "dismissed")

    def test_group_signals_merges_nearby(self):
        grouped = logic.group_signals([
            sig(), sig(layer="independent", domain="emsc.eu",
                       lat=35.8, lng=140.3, at="2026-12-17T01:00:00Z"),
            sig(lat=-33.4, lng=-70.6, place="near Santiago, Chile")])
        self.assertEqual(len(grouped), 2)
        merged = max(grouped, key=lambda c: c["signal_count"])
        self.assertEqual(merged["signal_count"], 2)
        self.assertEqual(merged["status"], "ready_for_editor")


USGS_FIXTURE = {
    "features": [
        {"id": "us7000abcd",
         "properties": {"mag": 6.2, "place": "80 km E of Tokyo, Japan",
                        "time": 1765936800000, "tsunami": 0, "alert": "green",
                        "url": "https://earthquake.usgs.gov/earthquakes/"
                               "eventpage/us7000abcd"},
         "geometry": {"coordinates": [140.9, 35.7, 42.0]}},
        {"id": "us7000small",
         "properties": {"mag": 4.1, "place": "10 km W of Reno, Nevada",
                        "time": 1765936800000,
                        "url": "https://earthquake.usgs.gov/x"},
         "geometry": {"coordinates": [-119.9, 39.5, 8.0]}},
        {"id": "us7000big",
         "properties": {"mag": 7.4, "place": "offshore Maule, Chile",
                        "time": 1765936800000, "tsunami": 1,
                        "url": "https://earthquake.usgs.gov/y"},
         "geometry": {"coordinates": [-72.5, -36.1, 25.0]}},
    ]
}


class UsgsTests(unittest.TestCase):
    def test_threshold_filters_small(self):
        signals = watch.parse_usgs_geojson(USGS_FIXTURE, min_mag=4.5)
        self.assertEqual([s["external_id"] for s in signals],
                         ["us7000abcd", "us7000big"])
        first = signals[0]
        self.assertEqual(first["layer"], "primary")
        self.assertEqual(first["source_domain"], "earthquake.usgs.gov")
        self.assertEqual(first["country"], "Japan")
        self.assertEqual((first["latitude"], first["longitude"]), (35.7, 140.9))
        self.assertIn("زلزال بقوة 6.2", first["title_ar"])

    def test_classification(self):
        self.assertEqual(watch.classify_earthquake(7.4), "major")
        self.assertEqual(watch.classify_earthquake(6.2), "strong")
        self.assertEqual(watch.classify_earthquake(5.6), "moderate")
        self.assertEqual(watch.classify_earthquake(4.6), "light")
        big = watch.parse_usgs_geojson(USGS_FIXTURE)[1]
        self.assertIn("tsunami flag", big["detail"])

    def test_arabic_title_has_no_english_geography(self):
        cases = {
            "64 km NE of Ossora, Russia": "في روسيا، على بعد 64 كم شمال شرق",
            "11 km NW of Shahrud, Iran": "في إيران، على بعد 11 كم شمال غرب",
            "southeast of Easter Island": "جنوب شرق جزيرة القيامة",
            "south of the Fiji Islands": "جنوب جزر فيجي",
            "Rat Islands, Aleutian Islands, Alaska": "في ألاسكا",
        }
        for place, expected in cases.items():
            with self.subTest(place=place):
                result = watch.arabic_place(place)
                self.assertIn(expected, result)
                self.assertNotRegex(result, r"[A-Za-z]")


STOOQ_CSV = ("Date,Open,High,Low,Close,Volume\n"
             "2026-12-15,70,71,69,70.0,1000\n"
             "2026-12-16,70,74,70,73.5,2000\n")


class StooqTests(unittest.TestCase):
    def parse(self, text=STOOQ_CSV, threshold=3.0, state=None):
        return watch.parse_stooq_csv(text, "cl.f", "WTI crude oil",
                                     "خام غرب تكساس", "oil_move", threshold,
                                     previous_state=state)

    def test_sharp_move_signals(self):
        signal, quote = self.parse()
        self.assertIsNotNone(signal)
        self.assertEqual(signal["layer"], "silent")
        self.assertEqual(signal["external_id"], "cl.f:2026-12-16:up")
        self.assertEqual(quote["pct"], 5.0)
        self.assertIn("تحرك حاد", signal["title_ar"])

    def test_calm_move_no_signal(self):
        calm = STOOQ_CSV.replace("73.5", "70.7")  # +1% < 3% threshold
        signal, quote = self.parse(text=calm)
        self.assertIsNone(signal)
        self.assertEqual(quote["pct"], 1.0)

    def test_same_day_not_resignalled(self):
        signal, quote = self.parse(
            state={"date": "2026-12-16", "close": 73.5})
        self.assertIsNone(signal)
        self.assertTrue(quote["already_recorded"])

    def test_classify_market_move(self):
        self.assertIsNone(watch.classify_market_move(1.4, 1.5))
        self.assertEqual(watch.classify_market_move(-3.2, 1.5)["direction"],
                         "down")
        self.assertEqual(watch.classify_market_move(-3.2, 1.5)["severity"],
                         "sharp")
        self.assertEqual(watch.classify_market_move(1.6, 1.5)["severity"],
                         "notable")


class OpenSkyTests(unittest.TestCase):
    NOW = datetime(2026, 12, 17, 3, 0, tzinfo=timezone.utc)

    def test_no_baseline_no_signal(self):
        signal, baseline = watch.evaluate_opensky_drop(
            "middle_east", 10, [500, 510], now=self.NOW)
        self.assertIsNone(signal)
        self.assertIsNone(baseline)

    def test_sharp_drop_signals(self):
        signal, baseline = watch.evaluate_opensky_drop(
            "middle_east", 200, [500, 520, 480, 510], now=self.NOW)
        self.assertIsNotNone(signal)
        self.assertEqual(signal["layer"], "silent")
        self.assertEqual(signal["event_type"], "airspace_drop")
        self.assertEqual(baseline, 505.0)

    def test_normal_variation_no_signal(self):
        signal, _ = watch.evaluate_opensky_drop(
            "europe", 900, [1000, 980, 1020], now=self.NOW)
        self.assertIsNone(signal)

    def test_count_airborne(self):
        states = [["a"] * 8 + [False], ["b"] * 8 + [True], None, ["short"]]
        self.assertEqual(watch.count_airborne(states), 1)


class YahooTests(unittest.TestCase):
    def payload(self, price, closes):
        return {"chart": {"result": [{
            "meta": {"regularMarketPrice": price,
                     "chartPreviousClose": 999.0,
                     "regularMarketTime": 1797465600},
            "timestamp": [1797292800, 1797379200, 1797465600],
            "indicators": {"quote": [{"close": closes}]},
        }]}}

    def test_previous_close_is_last_completed_close_not_range_start(self):
        signal, quote = watch.parse_yahoo_chart(
            self.payload(103.5, [98.0, 100.0, None]),
            "CL=F", "WTI crude oil", "خام غرب تكساس", "oil_move", 3.0)
        self.assertEqual(quote["previous_close"], 100.0)
        self.assertIsNotNone(signal)
        self.assertEqual(signal["layer"], "silent")

    def test_below_threshold_no_signal(self):
        signal, quote = watch.parse_yahoo_chart(
            self.payload(101.0, [98.0, 100.0, None]),
            "CL=F", "WTI crude oil", "خام غرب تكساس", "oil_move", 3.0)
        self.assertIsNone(signal)


class RunIsolationTests(unittest.TestCase):
    def test_one_dead_source_does_not_break_others(self):
        original = watch.fetch_json

        def flaky(url, timeout=25):
            if "usgs" in url:
                raise OSError("boom")
            raise OSError("also boom")

        watch.fetch_json = flaky
        try:
            signals, report = watch.run(("usgs", "opensky"), state={})
        finally:
            watch.fetch_json = original
        self.assertEqual(signals, [])
        self.assertFalse(report["usgs"]["ok"])
        self.assertIn("boom", report["usgs"]["error"])
        self.assertFalse(report["opensky"]["ok"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
