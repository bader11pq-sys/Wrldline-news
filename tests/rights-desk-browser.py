"""Rights desk, reader-first homepage, and opt-in preview fetches."""
import asyncio
import json
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from playwright.async_api import async_playwright, expect

BASE = os.environ.get("WRLDLINE_TEST_SITE", "http://127.0.0.1:4173").rstrip("/")
SOURCE = "https://www.coe.int/en/web/octopus/-/jordan"


# The populated lead only exists when the feed returns stories, which the main
# fixture above deliberately does not do (it answers every Supabase call with []).
# These bounds apply only to that populated case; the empty-feed page keeps the
# original #newsSection < 620 assertion untouched.
LEAD_FEED_BOUNDS = {375: 1.55, 1440: 1.35}
# Measured 2026-12-24 with webfonts blocked, the way CI runs them, on a 900px-tall
# viewport: with the three-row fixture above, #newsSection top was 1214px at 375
# and 943px at 1440. The published lead card (lead-v6: photo plus a two-line
# headline) is taller than the r7 model these bounds were first written against;
# the same page with the live feed puts the feed at about 1349px on a 390-wide
# screen and about 1100px at 1440. The bound is a viewport multiple rather than a
# pixel count so it keeps its meaning if the test viewport changes, and it sits
# above the worst measured case while still catching a lead that runs away past
# a screen and a half on a phone.


def home_news_rows(count=3):
    """Rows in the shape public_home_news_recent_v3 returns, dated now."""
    now = datetime.now(timezone.utc)
    rows = []
    for index in range(count):
        published = (now - timedelta(minutes=25 + index * 20)).isoformat()
        rows.append({
            "id": f"00000000-0000-4000-8000-00000000000{index}",
            "title": f"خبر تجريبي رقم {index + 1} للتحقق من ترتيب الصفحة",
            "summary": "ملخص تجريبي قصير يتحقق من ارتفاع بطاقة الخبر الرئيسي ومن موضع آخر الأخبار تحتها.",
            "ai_summary": None,
            "source_name": "WRLDLINE NEWS",
            "source_url": "https://example.invalid/fixture/story",
            "url": f"fixture-story-{index + 1}",
            "published_at": published,
            "image_url": None,
            "image_credit": None,
            "category": "سياسة",
            "country": "مصر",
            "event_country": "مصر",
            "is_breaking": False,
            "is_exclusive": False,
            "exclusive_type": None,
            "lang": "ar",
            "content_type": "article",
            "media_type": "text",
            "source_language": "ar",
            "source_scope": "international",
            "sources": [],
            "verification_source_count": 2,
            "verification_independent_count": 1,
            "verification_official_count": 1,
            "verification_conflict_count": 0,
            "verification_correction_count": 0,
            "verification_retraction_count": 0,
            "editorial_trust_status": "verified",
            "trust_needs_review": False,
        })
    return rows


async def check_populated_lead(pw, browser):
    """The lead sits above the feed and the feed still starts inside the first screen and a bit."""
    for width, factor in LEAD_FEED_BOUNDS.items():
        context = await browser.new_context(viewport={"width": width, "height": 900}, service_workers="block",
                                            has_touch=width == 375, reduced_motion="reduce")
        rows = home_news_rows()

        async def route_fixture(route):
            req = route.request
            target = urlparse(req.url)
            if target.netloc == urlparse(BASE).netloc:
                await route.continue_()
            elif target.hostname and target.hostname.endswith(".supabase.co"):
                cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
                body = json.dumps(rows) if "public_home_news_recent_v3" in req.url else "[]"
                await route.fulfill(status=204 if req.method == "OPTIONS" else 200, headers=cors,
                                    content_type="application/json", body=body)
            else:
                await route.abort()

        await context.route("**/*", route_fixture)
        page = await context.new_page()
        page.set_default_timeout(15000)
        await page.goto(f"{BASE}/index.html", wait_until="load")
        decline = page.locator(".wrldline-consent [data-choice=denied]")
        if await decline.is_visible():
            await decline.click()
        # the published lead card (lead-v6) is the one that ships; this fixture
        # only proves where it sits, not how it looks
        await expect(page.locator(".wl-r6-hero .wl-lead-card.lead-v6")).to_be_visible()
        geometry = await page.evaluate(
            """() => {
                const opening = document.querySelector('main .wl-hero').getBoundingClientRect();
                const lead = document.querySelector('.wl-r6-hero').getBoundingClientRect();
                const feed = document.querySelector('#newsSection').getBoundingClientRect();
                return {openingTop: opening.top, openingBottom: opening.bottom,
                        leadTop: lead.top, leadBottom: lead.bottom, feedTop: feed.top,
                        viewport: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
                        clock: (document.querySelector('.lead-v6-clock') || {}).textContent || '',
                        liveBadges: document.querySelectorAll('.lead-v6-live').length};
            }"""
        )
        print(f"populated lead at {width}: {geometry}")
        assert geometry["openingTop"] < geometry["leadTop"], (width, geometry)
        assert geometry["leadTop"] < geometry["feedTop"], (width, geometry)
        gap = geometry["feedTop"] - geometry["leadBottom"]
        assert 0 <= gap <= 48, (width, gap)
        assert geometry["feedTop"] < factor * geometry["viewport"], (width, factor, geometry)
        assert geometry["overflow"] <= 0, (width, geometry)
        assert geometry["clock"].strip(), (width, geometry)
        assert geometry["liveBadges"] == 0, (width, geometry)
        await context.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.environ.get("WRLDLINE_CHROMIUM_PATH") or None)
        await check_populated_lead(pw, browser)
        for width in (375, 1440):
            context = await browser.new_context(viewport={"width": width, "height": 900}, service_workers="block",
                                                has_touch=width == 375, reduced_motion="reduce")

            async def route_fixture(route):
                req = route.request
                target = urlparse(req.url)
                if target.netloc == urlparse(BASE).netloc:
                    await route.continue_()
                elif req.url == SOURCE:
                    await route.fulfill(status=200, content_type="text/plain", body="Council of Europe test endpoint")
                elif target.hostname and target.hostname.endswith(".supabase.co"):
                    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
                    await route.fulfill(status=204 if req.method == "OPTIONS" else 200, headers=cors,
                                        content_type="application/json", body="[]")
                else:
                    await route.abort()

            await context.route("**/*", route_fixture)
            page = await context.new_page()
            page.set_default_timeout(10000)
            errors, requests = [], []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.on("request", lambda req: requests.append(req.url))
            await page.goto(f"{BASE}/index.html", wait_until="load")
            decline = page.locator(".wrldline-consent [data-choice=denied]")
            if await decline.is_visible():
                await decline.click()
            await expect(page.locator(".rf-intro h1")).to_have_text("صوت للي ماله صوت", use_inner_text=True)
            await page.wait_for_function("""() => {
                const mark = document.querySelector('header .wl-brand-mark img');
                return mark?.complete && mark.naturalWidth === 132 && mark.currentSrc.endsWith('.webp');
            }""")
            assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert await page.locator("#newsSection").evaluate("(e) => e.getBoundingClientRect().top < 620")
            await expect(page.locator("#heroLayout .front-pick-link")).to_have_count(5)
            assert await page.locator("#heroLayout").evaluate(
                """(picks) => !!(picks.compareDocumentPosition(document.querySelector('#newsSection'))
                & Node.DOCUMENT_POSITION_PRECEDING)"""
            )
            preview_paths = ("/watch-strip.js", "/editorial-publications.js", "/dossier/index.json")
            assert not any(urlparse(u).path.endswith(preview_paths) for u in requests)
            await page.locator('.rf-start a[href="#newsSection"]').click()
            await expect(page.locator("#newsSection")).to_be_focused()
            await page.locator("#languageButton").click()
            await expect(page.locator(".rf-intro h1")).to_have_text("A voice for the voiceless", use_inner_text=True)

            if width == 375:
                # The chips mirror the registry primary bar link for link, and the Sections
                # tab opens the shared sections sheet, which is the only all-sections surface.
                # The old drawer (#siteDrawer with <summary> groups and a directory link) is
                # retired; the sheet lists every registry section directly.
                chips = page.locator(".wlm-chips")
                primary = page.locator(".wl-nav-scroll a")
                chip_hrefs = await chips.locator("a").evaluate_all("els => els.map(e => e.getAttribute('href'))")
                primary_hrefs = await primary.evaluate_all("els => els.map(e => e.getAttribute('href'))")
                assert chip_hrefs == primary_hrefs, (chip_hrefs, primary_hrefs)
                await expect(chips.locator('a[href="/section/rights"]')).to_have_text("Rights & Freedoms")
                sections_tab = page.locator('.wlm-tab[aria-controls="wlmSectionsSheet"]')
                await sections_tab.click()
                sheet = page.locator("#wlmSectionsSheet")
                await expect(sheet).to_be_visible()
                await expect(sheet.locator('a[href="/section/rights"]').first).to_be_visible()
                await expect(sheet.locator('a[href="/section/politics"]').first).to_be_visible()
                await sheet.locator(".wlm-close").click()
                await expect(sheet).not_to_be_visible()
                await expect(sections_tab).to_be_focused()

            extras_summary = page.locator("#homeExtras > summary")
            async def toggle_extras():
                # Scroll into the usable viewport, not underneath the sticky header or mobile dock.
                await extras_summary.evaluate("(el) => el.scrollIntoView({block:'center',behavior:'instant'})")
                if width == 375:
                    await extras_summary.tap()
                else:
                    await extras_summary.click()
            async with page.expect_request(lambda req: urlparse(req.url).path.endswith("/dossier/index.json")):
                await toggle_extras()
            await expect(page.locator("#dossierStripGrid .dossier-strip-card").first).to_be_visible()
            await toggle_extras()
            assert not await page.locator("#homeExtras").evaluate("(e) => e.open")
            await page.goto(f"{BASE}/index.html#contextBand")
            await expect(page.locator("#contextBand")).to_be_visible()

            desk_requests = []
            page.on("request", lambda req: desk_requests.append(req.url)
                    if req.is_navigation_request() or urlparse(req.frame.url).path.endswith("/rights.html") else None)
            # The hero no longer carries the rights desk card (Badr, 2026-12-23:
            # the hero is the slogan plus the detainees card), so the desk page
            # is opened directly; everything below still checks the desk itself.
            await page.goto(f"{BASE}/rights.html")
            await expect(page.locator("#rightsTitle")).to_be_visible()
            await page.wait_for_function("document.querySelector('.rd-hero img')?.naturalWidth > 0")
            assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert await page.evaluate("document.documentElement.dir === 'ltr'")  # English chosen above; the desk is now translated
            await expect(page.locator('meta[name="referrer"]')).to_have_attribute("content", "no-referrer")
            assert desk_requests and all(urlparse(u).netloc == urlparse(BASE).netloc for u in desk_requests), desk_requests
            await expect(page.locator(".rd-files article")).to_have_count(3)
            await expect(page.locator(".rd-guide:visible")).to_have_count(9)
            await page.locator('.rd-jumps a[href="#rightsGuides"]').click()
            await expect(page.locator("#rightsGuides")).to_be_focused()
            await page.locator("#rightsTopic").select_option("political")
            await expect(page.locator(".rd-guide:visible")).to_have_count(2)
            await expect(page.locator("#rightsCount")).to_have_text("2 of 9")
            await page.locator("#rightsReset").click()
            await expect(page.locator("#rightsTopic")).to_be_focused()
            await expect(page.locator(".rd-guide:visible")).to_have_count(9)
            await page.locator('#expression a[href="#jordan-expression"]').click()
            await expect(page.locator("#jordan-expression details[open]")).to_be_visible()
            async with page.expect_request(SOURCE) as source_request:
                await page.locator(f'#jordan-expression a[href="{SOURCE}"]').click()
            assert "referer" not in (await source_request.value).headers
            await expect(page.locator("body")).to_have_text("Council of Europe test endpoint")
            assert page.url == SOURCE
            assert not errors, errors
            await context.close()

        context = await browser.new_context(java_script_enabled=False, color_scheme="dark",
                                            viewport={"width": 320, "height": 740},
                                            service_workers="block")
        page = await context.new_page()
        await page.goto(f"{BASE}/rights.html")
        await expect(page.locator("#rightsFilter")).to_be_hidden()
        await expect(page.locator(".rd-guide:visible")).to_have_count(9)
        await page.locator("#qatar-wages summary").press("Enter")
        await expect(page.locator("#qatar-wages details[open] dt")).to_have_count(3)
        await expect(page.locator("#qatar-wages details[open] .rd-sources a").first).to_be_visible()
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await page.locator(".rd-nav a[href='sections.html']").click()
        # The generated directory shows the six registry desks and their subsections.
        await expect(page.locator(".sec-card")).to_have_count(6)
        for slug in ["politics", "economy", "rights", "tech", "society", "environment"]:
            await expect(page.locator(f'.sec-card a[href="/section/{slug}"]')).to_be_visible()
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await page.locator(".sec-card a[href='rights-cases/index.html']").click()
        await expect(page.locator("#files .hn-card")).to_have_count(6)
        await expect(page.locator("#labels .hn-badge")).to_have_count(6)
        await page.locator(".hn-card a[href='qatar-wages.html']").click()
        await page.locator('.hn-jumps a[href="#evidence"]').click()
        assert page.url.endswith("#evidence")
        await expect(page.locator("#followup .hn-badge[data-kind=official]")).to_be_visible()
        await expect(page.locator("#sources .hn-source-link").first).to_have_attribute("rel", "noreferrer")
        await expect(page.locator("#evidence .hn-badge[data-kind=official]")).to_have_count(0)
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await page.locator(".hn-foot-nav a[href='index.html']").click()
        await page.locator(".hn-note a").click()
        await expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,follow")
        await expect(page.locator("header.hn-head")).to_contain_text("مثال تعليمي، ليس خبرًا")
        await expect(page.locator("#evidence [data-kind=unverified]")).to_be_visible()
        await expect(page.locator("#sources a")).to_have_count(0)
        await context.close()
        await browser.close()
        print("PASS: light homepage, bilingual navigation, disclosure-only requests, rights filters, coverage map, attributed dossier labels, no-JS and no third-party desk requests")


if __name__ == "__main__":
    asyncio.run(main())
