"""English story page: the by-id read and every fail-closed refusal.

The page is driven entirely by fixtures. No live story, no database and no
editorial record is read: every Supabase call is answered from FIXTURE ONLY
data below, so a sensitive real example can never enter CI.
"""
import asyncio
import json
import os
from urllib.parse import urlparse

from playwright.async_api import async_playwright, expect

SITE = os.environ.get("WRLDLINE_TEST_SITE", "http://127.0.0.1:4173").rstrip("/")
ORIGIN = urlparse(SITE).netloc
STORY = "/en/story.html?id=00000000-0000-4000-8000-000000000000"

BASE_TRUST = {
    "id": "00000000-0000-4000-8000-000000000000",
    "canonical_url": "/news/00000000-0000-4000-8000-000000000000",
    "lang": "ar",
    "source_language": "ar",
    "source_name": "FIXTURE ONLY publisher label",
    "source_url": "https://one.example/fixture-story",
    "sources": [{"name": "FIXTURE ONLY source name", "url": "https://one.example/fixture-story"}],
    "verification": "confirmed",
    "verification_source_count": 1,
    "verification_independent_count": 1,
    "editorial_trust_status": "confirmed",
    "trust_needs_review": False,
    "trust_reviewed_at": "2026-12-20T19:14:04+00:00",
    "correction_note": None,
    "corrected_at": None,
    "evidence": [],
    "claims": [],
    "reviewed_translation": {
        "lang": "en",
        "title": "FIXTURE ONLY headline for the English reading page",
        "summary": "FIXTURE ONLY first sentence of the body. A second sentence follows so the standfirst has something to cut on.",
        "translation_source": "editorial",
        "reviewed_at": "2026-12-20T19:14:04+00:00",
    },
}
BASE_ARTICLE = {
    "id": "00000000-0000-4000-8000-000000000000",
    "category": "rights",
    "published_at": "2026-12-20T19:52:00+00:00",
    "verification": "confirmed",
    "verification_note": "FIXTURE ONLY note in Arabic",
    "verification_note_en": "FIXTURE ONLY editor verification note.",
    "ten_why_it_matters_en": "FIXTURE ONLY why it matters.",
    "ten_what_next_en": "FIXTURE ONLY what next.",
    "sources": [{"name": "FIXTURE ONLY source name", "url": "https://one.example/fixture-story"}],
}
BASE_READING = {
    "body": "FIXTURE ONLY first sentence of the body. A second sentence follows so the standfirst has something to cut on.\n\nFIXTURE ONLY second paragraph.",
    "complete": True,
}


def fixture(scenario, rpc):
    """Answer one RPC for one scenario. Copy-on-read: never mutate the bases."""
    trust = {**BASE_TRUST, "sources": list(BASE_TRUST["sources"]),
             "reviewed_translation": dict(BASE_TRUST["reviewed_translation"])}
    article = {**BASE_ARTICLE, "sources": list(BASE_ARTICLE["sources"])}
    reading = dict(BASE_READING)

    if rpc == "get_public_article_trust":
        if scenario == "withdrawn":
            return None
        if scenario == "not_reviewed":
            trust["reviewed_translation"] = None
        if scenario == "needs_review":
            trust["trust_needs_review"] = True
            trust["verification"] = "unconfirmed"
        if scenario == "no_source":
            trust["sources"] = []
            trust["source_url"] = None
        if scenario == "corroborated":
            trust["verification_source_count"] = 2
            trust["sources"] = [{"name": "FIXTURE ONLY source A", "url": "https://one.example/a"},
                                {"name": "FIXTURE ONLY source B", "url": "https://two.example/b"}]
            trust["evidence"] = [
                {"publisher": "FIXTURE A", "evidence_url": "https://one.example/a", "independence_recorded": True},
                {"publisher": "FIXTURE B", "evidence_url": "https://two.example/b", "independence_recorded": True},
            ]
        return trust

    if rpc == "public_news_article":
        if scenario == "withdrawn":
            return None
        if scenario == "no_note_en":
            article["verification_note_en"] = None
        if scenario == "no_why":
            article["ten_why_it_matters_en"] = None
        return article

    if rpc == "public_article_reading":
        if scenario == "withdrawn":
            return None
        if scenario == "partial_body":
            reading["complete"] = False
        return reading

    return None


async def install(page, scenario, errors):
    """Answer the three RPCs from fixtures and shut every other origin out."""

    async def handler(route):
        target = urlparse(route.request.url)
        if target.netloc == ORIGIN:
            return await route.continue_()
        if (target.hostname or "").endswith("supabase.co"):
            name = route.request.url.rsplit("/", 1)[-1]
            # A SQL null comes back from PostgREST as the JSON body "null".
            return await route.fulfill(body=json.dumps(fixture(scenario, name)),
                                       headers={"access-control-allow-origin": "*",
                                                "content-type": "application/json"})
        return await route.fulfill(status=200, body="")

    await page.route("**/*", handler)
    page.on("pageerror", lambda error: errors.append(str(error)))
    return page


async def open_scenario(browser, scenario):
    errors = []
    context = await browser.new_context(viewport={"width": 390, "height": 900},
                                        reduced_motion="reduce", service_workers="block")
    page = await context.new_page()
    await install(page, scenario, errors)
    await page.goto(SITE + STORY)
    return context, page, errors


async def main():
    async with async_playwright() as p:
        executable = os.environ.get("WRLDLINE_CHROMIUM_PATH") or None
        browser = await p.chromium.launch(headless=True, executable_path=executable)

        # 1. The by-id read renders the published English fields.
        context, page, errors = await open_scenario(browser, "good")
        await expect(page.locator("h1")).to_have_text("FIXTURE ONLY headline for the English reading page")
        await expect(page.locator(".summary")).to_contain_text("FIXTURE ONLY first sentence")
        await expect(page.locator(".body p")).to_have_count(2)
        await expect(page.get_by_role("heading", name="Why it matters")).to_be_visible()
        await expect(page.get_by_role("heading", name="What next")).to_be_visible()
        await expect(page.locator(".trust")).to_contain_text("FIXTURE ONLY editor verification note.")
        # 2. One source never claims independence.
        await expect(page.locator(".meta")).to_contain_text("Single source · no independent corroboration")
        await expect(page.locator(".meta")).not_to_contain_text("independent: 1")
        await expect(page.locator(".trust")).to_contain_text("independent corroboration recorded: 0")
        # 3. Attribution is the recorded source, never the publisher label.
        await expect(page.locator(".sources a.host")).to_have_attribute("href", "https://one.example/fixture-story")
        await expect(page.locator(".sources a.host")).to_have_text("one.example")
        await expect(page.locator(".sources")).to_contain_text("FIXTURE ONLY source name")
        await expect(page.locator(".sources")).not_to_contain_text("FIXTURE ONLY publisher label")
        await expect(page.locator("a.switch")).to_have_attribute("href", "/news/00000000-0000-4000-8000-000000000000")
        assert not errors, errors
        await context.close()

        # 4. Reviewed independence records are the only path to a corroborated claim.
        context, page, errors = await open_scenario(browser, "corroborated")
        await expect(page.locator(".meta")).to_contain_text("Corroborated · 2 independent")
        await expect(page.locator(".trust")).to_contain_text("Corroborated by 2 independently recorded sources")
        assert not errors, errors
        await context.close()

        # 5. Every missing fact refuses the whole story, with its own reason.
        refusals = [
            ("withdrawn", "english headline"),
            ("not_reviewed", "english headline"),
            ("needs_review", "trust flagged for review"),
            ("no_note_en", "english verification note"),
            ("no_why", "english why it matters"),
            ("partial_body", "complete english body"),
            ("no_source", "documented source link"),
        ]
        for scenario, reason in refusals:
            context, page, errors = await open_scenario(browser, scenario)
            await expect(page.locator(".refuse h1")).to_have_text("Not available in English")
            await expect(page.locator(".refuse")).to_contain_text(reason)
            await expect(page.locator("h1")).not_to_have_count(2)
            assert not errors, (scenario, errors)
            await context.close()

        # 6. No id means no request and no story.
        context = await browser.new_context(viewport={"width": 390, "height": 900})
        page = await context.new_page()
        await install(page, "good", [])
        await page.goto(f"{SITE}/en/story.html")
        await expect(page.locator(".refuse")).to_contain_text("article id")
        await context.close()

        await browser.close()


asyncio.run(main())
