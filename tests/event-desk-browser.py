"""Front-edition smoke check for the homepage picks.

The old event desk rendered five dossier picks, an event stack and a dossier
reader brief (#reader-brief, #relatedGrid). That page model is retired: the
five picks are now WRLDLINE original stories that link to /news/<uuid> through
[data-article-edition-link], the event stack is gone from the homepage, and the
reader brief and related grid moved to the server-rendered article pages. This
script therefore asserts the front edition the homepage actually renders, and
keeps the guarantees that still apply: five stable picks, one per story, in the
reader's language, with a real href when scripting is off.

The /news/<uuid> targets are produced by the public worker, so they are checked
as links here and not followed: the static fixture server cannot serve them.
"""
import asyncio
import os
import re

from playwright.async_api import async_playwright, expect

SITE = os.environ.get("WRLDLINE_TEST_SITE", "http://127.0.0.1:4173")
PICK = "#heroLayout .front-pick-link"
NEWS_PATH = re.compile(r"^/news/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


async def pick_hrefs(page):
    return [await link.get_attribute("href") for link in await page.locator(PICK).all()]


def story_paths(hrefs, lang):
    """The story a pick points at, plus the edition language it was written for."""
    paths = []
    for href in hrefs:
        path, _, query = href.partition("?")
        assert NEWS_PATH.match(path), href
        assert query in ("", f"lang={lang}"), href
        paths.append(path)
    return paths


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        errors = []

        context = await browser.new_context(viewport={"width": 1280, "height": 900})
        page = await context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(f"{SITE}/index.html")
        await expect(page.locator(PICK)).to_have_count(5)
        await expect(page.locator("#frontEditionTitle")).to_have_text("اختيار المحرر", use_inner_text=True)
        await expect(page.locator("#heroLayout")).to_have_attribute("aria-labelledby", "frontEditionTitle")
        await expect(page.locator(f"{PICK}[data-article-edition-link]")).to_have_count(5)
        await expect(page.locator(f"{PICK} h3")).to_have_count(5)
        await expect(page.locator("#heroLayout time[datetime]")).to_have_attribute("datetime", re.compile(r"^\d{4}-\d{2}-\d{2}$"))
        arabic = story_paths(await pick_hrefs(page), "ar")
        assert len(set(arabic)) == 5, arabic
        for index in range(5):
            headline = (await page.locator(f"{PICK} h3").nth(index).inner_text()).strip()
            assert headline, f"pick {index} has no headline"
            await expect(page.locator(f"{PICK} .front-pick-cta").nth(index)).to_contain_text("اقرأ القصة")

        # The picks are language-managed in place: the English edition keeps the same five
        # stories in the same order and swaps the copy, so no link carries a language suffix.
        await page.goto(f"{SITE}/index.html?lang=en")
        await expect(page.locator("#frontEditionTitle")).to_have_text("Editor’s picks", use_inner_text=True)
        await expect(page.locator(PICK)).to_have_count(5)
        assert story_paths(await pick_hrefs(page), "en") == arabic
        for index in range(5):
            await expect(page.locator(f"{PICK} .front-pick-cta").nth(index)).to_contain_text("Read the story")
            assert (await page.locator(f"{PICK} h3").nth(index).inner_text()).strip()
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        await context.close()

        # Without scripting the picks must still be five real links, one per story.
        context = await browser.new_context(java_script_enabled=False, viewport={"width": 375, "height": 780})
        page = await context.new_page()
        await page.goto(f"{SITE}/index.html")
        await expect(page.locator(PICK)).to_have_count(5)
        assert story_paths(await pick_hrefs(page), "en") == arabic
        assert await page.locator(f"{PICK} h3").count() == 5
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await context.close()
        await browser.close()
    print("Front edition QA passed: five unique story picks, edition title and date, story headlines and call to action, in-place language switch, and no-script links.")


if __name__ == "__main__":
    asyncio.run(main())
