"""Smoke check for the live war room at /map.html.

Why this file was rewritten
---------------------------
This script used to drive the World Monitor page: #statEvents, #eventList,
#worldMap, #zoomIn/#zoomOut, #severityDistribution, #reportTimeline, #eventOrder,
#countryLeaders, #monitorShareURL, #countrySummary, #analysisTitle. None of those
exist on any page in the repository any more; map.html is now the live war room,
built by war-room.js around #wrList, #wrWorld, #wrDay, #wrRegion and #wrLang.

Retired with that page: the zoom controls and their disabled states, the severity
distribution panel, the report timeline, the country leaderboard, the share-URL
field, the country summary block, the monitor compare selectors, and the
"monitor" theme toggle. Those were interactions of a page that no longer exists,
not guarantees of the current one, so they are not asserted here. The behaviours
that still exist are kept, in the current page's own terms:

  * the feed is requested from the public RPC with a bounded window and limit;
  * one list item per returned event, with its title;
  * the breaking marker on a breaking event and the correction marker on a
    corrected one (the honest-label guarantees this file always protected);
  * an honest failure state and an honest empty state, with no page errors;
  * a language switch that re-labels the page without refetching the feed;
  * items are real buttons, so they are keyboard reachable;
  * no horizontal overflow at desktop and phone widths.

The map surface itself is Leaflet and its tiles are not asserted here; the map
data path is covered by tests/world-monitor-model.test.js and
tests/world-monitor-public-rpc.test.js.
"""
import asyncio
import json
import os
from playwright.async_api import async_playwright, expect

SITE = "http://127.0.0.1:4173"
FEED = "**/rest/v1/rpc/public_war_room_feed"
CANDIDATES = "**/rest/v1/rpc/public_breaking_candidates"

ITEMS = [
    {"id": "40000000-0000-4000-8000-000000000001", "title": "خبر حرج مترجم", "title_en": "Critical report",
     "category": "politics", "event_type": "conflict", "is_breaking": True,
     "location_name": "السودان", "latitude": 15.5, "longitude": 32.5,
     "published_at": "2026-12-20T09:00:00Z", "summary": "ملخص تجريبي"},
    {"id": "40000000-0000-4000-8000-000000000002", "title": "خبر مصحح", "title_en": "Corrected report",
     "category": "economy", "event_type": "report", "correction_note": "صححنا الرقم",
     "location_name": "مصر", "latitude": 26.8, "longitude": 30.8,
     "published_at": "2026-12-20T10:00:00Z", "summary": "ملخص تجريبي"},
    {"id": "40000000-0000-4000-8000-000000000003", "title": "خبر عادي", "title_en": "Routine report",
     "category": "politics", "event_type": "statement", "country": "SAU",
     "latitude": 24.7, "longitude": 46.7,
     "published_at": "2026-12-20T11:00:00Z", "summary": "ملخص تجريبي"},
]


async def context_for(browser, width, feed_status=200, items=None):
    context = await browser.new_context(viewport={"width": width, "height": 900}, service_workers="block")
    state = {"feed_requests": [], "bodies": []}

    async def route(request):
        url = request.request.url
        if url.startswith(SITE + "/"):
            return await request.continue_()
        if "rpc/public_war_room_feed" in url:
            try:
                state["feed_requests"].append(json.loads(request.request.post_data or "{}"))
            except Exception:
                state["feed_requests"].append({})
            payload = ITEMS if items is None else items
            if feed_status != 200:
                return await request.fulfill(status=feed_status, json={"message": "fixture outage"})
            return await request.fulfill(status=200, json=payload)
        if "rpc/public_breaking_candidates" in url:
            return await request.fulfill(status=200, json=[])
        if "supabase.co" in url:
            return await request.fulfill(status=200, json=[])
        return await request.abort()

    await context.route("**/*", route)
    page = await context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    return context, page, state, errors


async def main():
    async with async_playwright() as p:
        executable = os.environ.get("WRLDLINE_CHROMIUM_PATH") or None
        browser = await p.chromium.launch(headless=True, executable_path=executable)

        # 1. The route renders the feed it is given.
        ctx, page, state, errors = await context_for(browser, 1440)
        await page.goto(f"{SITE}/map.html", wait_until="domcontentloaded")
        await expect(page.locator(".wr-item")).to_have_count(len(ITEMS))
        body = state["feed_requests"][0]
        assert set(body) == {"p_from", "p_to", "p_limit"}, body
        assert body["p_limit"] == 300, body
        assert body["p_from"] < body["p_to"], body
        titles = await page.locator(".wr-item h3").all_text_contents()
        assert titles == [item["title"] for item in ITEMS], titles
        # Honest markers survive on the current route.
        assert await page.locator(".wr-item .wr-badge.breaking").count() == 1
        assert await page.locator(".wr-item .wr-correction").count() == 1
        # Items are buttons, so they are keyboard reachable.
        tag = await page.locator(".wr-item").first.evaluate("el => el.tagName")
        assert tag == "BUTTON", tag
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        await ctx.close()

        # 2. An honest failure state, and no crash.
        ctx, page, state, errors = await context_for(browser, 375, feed_status=503)
        await page.goto(f"{SITE}/map.html", wait_until="domcontentloaded")
        await expect(page.locator("#wrList")).to_contain_text("تعذر التحميل")
        await expect(page.locator("#wrUpdated")).to_contain_text("تعذر التحديث")
        assert await page.locator(".wr-item").count() == 0
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        await ctx.close()

        # 3. An honest empty state.
        ctx, page, state, errors = await context_for(browser, 375, items=[])
        await page.goto(f"{SITE}/map.html", wait_until="domcontentloaded")
        await expect(page.locator("#wrList")).to_contain_text("لا أحداث في هذه الفترة")
        assert await page.locator(".wr-item").count() == 0
        assert not errors, errors
        await ctx.close()

        # 4. English route re-labels the page and does not refetch.
        ctx, page, state, errors = await context_for(browser, 1440)
        await page.goto(f"{SITE}/map.html?lang=en", wait_until="domcontentloaded")
        await expect(page.locator(".wr-item")).to_have_count(len(ITEMS))
        await expect(page.locator("#wrTitle")).to_have_text("Live War Room")
        titles = await page.locator(".wr-item h3").all_text_contents()
        assert titles == [item["title_en"] for item in ITEMS], titles
        assert len(state["feed_requests"]) == 1, state["feed_requests"]
        assert not errors, errors
        await ctx.close()

        await browser.close()


asyncio.run(main())
