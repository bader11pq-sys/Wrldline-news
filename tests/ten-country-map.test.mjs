import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const cm = require("../ten-country-map.js");
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("edited-only feed RPC with defensive client filter", () => {
  const js = read("ten-country-map.js");
  assert.match(js, /rpc\/ten_editorial_feed/);
  assert.equal(cm.isEdited({ source_name: "WRLDLINE NEWS" }), true);
  assert.equal(cm.isEdited({ source_name: "BBC عربي" }), false);
  assert.equal(cm.isEdited(null), false);
});

test("five main countries resolve by Arabic name, English name, ISO3 and code", () => {
  for (const name of cm.MAIN_COUNTRIES) {
    const p = cm.PLACES[name];
    assert.equal(cm.resolveCountry(name).ar, name);
    assert.equal(cm.resolveCountry(p.en).ar, name);
    assert.equal(cm.resolveCountry(p.iso3).ar, name);
    assert.equal(cm.resolveCountry(p.code).ar, name);
  }
  assert.equal(cm.resolveCountry("ايران").ar, "إيران"); // hamza-insensitive
  assert.equal(cm.resolveCountry(""), null);
});

test("capital coordinates are geographically sane", () => {
  const ranges = {
    "فلسطين": [29, 33.5, 34, 36], "سوريا": [32, 37.5, 35.5, 42.5],
    "السعودية": [16, 32.5, 34.5, 56], "مصر": [22, 32, 24.5, 37],
    "إيران": [25, 40, 44, 63.5]
  };
  for (const [name, [la0, la1, lo0, lo1]] of Object.entries(ranges)) {
    const p = cm.PLACES[name];
    assert.ok(p.lat >= la0 && p.lat <= la1, name + " lat");
    assert.ok(p.lon >= lo0 && p.lon <= lo1, name + " lon");
  }
});

test("event_country region wins over AI country code (Gulf is not Riyadh)", () => {
  const place = cm.articlePlace({ event_country: "الخليج", ai_country_code: "SA" });
  assert.equal(place.countryAr, "الخليج");
  assert.equal(place.region, true);
  assert.notEqual(place.lat, cm.PLACES["السعودية"].lat);
});

test("story coordinates win over capital fallback", () => {
  const place = cm.articlePlace({ event_country: "العراق", ai_latitude: 36.34, ai_longitude: 43.13, ai_location_name: "الموصل" });
  assert.equal(place.lat, 36.34);
  assert.equal(place.labelAr, "الموصل");
  assert.equal(cm.articlePlace({ event_country: "مكان مجهول" }), null);
});

test("category filter keeps politics/rights/economy exact", () => {
  const rows = [{ category: "politics" }, { category: "rights" }, { category: "economy" }, { category: "sports" }];
  assert.equal(cm.filterCategory(rows, "all").length, 4);
  assert.equal(cm.filterCategory(rows, "rights").length, 1);
  assert.equal(cm.filterCategory(rows, "economy")[0].category, "economy");
});

test("country matching and projection", () => {
  const saudi = cm.resolveCountry("السعودية");
  assert.equal(cm.matchesCountry({ event_country: "السعودية" }, saudi), true);
  assert.equal(cm.matchesCountry({ event_country: "الخليج", ai_country_code: "SA" }, saudi), false);
  const p = cm.project(24.71, 46.68);
  assert.ok(p.x > 600 && p.x < 660 && p.y > 170 && p.y < 190);
});

test("pages wire the live country section, five links and SVG map without map CDNs", () => {
  const country = read("country.html"), countries = read("countries.html"), map = read("news-map.html");
  assert.match(country, /tenCountryLive/);
  assert.match(country, /ten-country-map\.js/);
  assert.match(map, /tenNewsMap/);
  for (const name of cm.MAIN_COUNTRIES) {
    assert.ok(countries.includes(encodeURIComponent(name)) || countries.includes(name), "countries link " + name);
  }
  assert.doesNotMatch(read("ten-country-map.js"), /leaflet|openstreetmap|tile\.|cdn/i);
});
