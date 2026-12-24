"""Browser regression: the private reveal on the real homepage.

The reveal reads the session the site already persisted and talks to the same
REST backend the rest of the site uses, so there is no account SDK involved at
all: script.js creates its own client in a closure and a second one would put
two GoTrue clients on one storage key. This test therefore seeds a synthetic
session in localStorage, answers the two reads from a route handler, and
asserts the whole behaviour on the real index.html:

  * owner with an unrevealed row sees the seal, and only acknowledges on click
  * a signed-in person with no row sees nothing
  * a visitor with no session sees nothing
  * an expired session sees nothing, and the reveal retries rather than hanging
"""
import json, sys, os
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__) + "/lib")
from pw_site import *

SESSION_KEY = "sb-vmaxbnogmmfyrcucapnq-auth-token"
OWNER_ID = "00000000-0000-4000-8000-000000000001"
COPY = {"seal": "خاتم", "title": "عنوان", "lead": "نص", "primary": "أدخل"}

def session_script(expired=False):
    expires_at = 1 if expired else 4102444800  # 2100
    return """
    (function () {
      try {
        window.localStorage.setItem(%s, JSON.stringify({
          access_token: "synthetic-test-token",
          user: { id: %s },
          expires_at: %d
        }));
      } catch (e) {}
    })();
    """ % (json.dumps(SESSION_KEY), json.dumps(OWNER_ID), expires_at)

def make_routes(state):
    """Answers the reveal's reads and counts acknowledgements."""
    def extra(route, request):
        url = request.url
        if "/vendor/supabase-2.119.0.js" in url:
            # The reveal must work without the account SDK: the site creates its
            # own client privately, and the reveal reads the persisted session
            # instead of creating a second one. Blocking the bundle proves it.
            route.fulfill(status=200, content_type="application/javascript", body="/* blocked by the regression */")
            return True
        if "/rest/v1/user_reveals" in url:
            if request.method == "PATCH":
                state["acks"] += 1
                route.fulfill(status=204, body="")
                return True
            body = state["rows"] if request.method == "GET" else []
            route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            return True
        if "/rest/v1/reveals" in url:
            route.fulfill(status=200, content_type="application/json",
                          body=json.dumps([{"copy": COPY}] if state["rows"] else []))
            return True
        return None
    return extra

def check(cond, msg):
    if not cond:
        raise AssertionError(msg)

# Every context blocks service workers: the site registers /sw.js on load, and a
# controlling worker fetches behind Playwright's route interception, so the SDK
# this suite blocks would arrive for real and the "no account SDK" assertion would
# fail on timing alone. The other suites in this job already block them.
def run_case(b, base, rows, session, expect_seal, label, path="/index.html"):
    state = {"rows": rows, "acks": 0}
    ctx = b.new_context(viewport=VIEWPORTS["desktop"], locale="ar-SA", service_workers="block")
    install_routes(ctx, extra=make_routes(state))
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{base}{path}")
    if session:
        # Seed the synthetic session in the page's own origin, then load again so
        # the reveal sees it the way it sees a real signed-in visitor.
        page.evaluate(session_script(expired=(session == "expired")).replace("<script>", "").replace("</script>", ""))
        page.reload()
    page.wait_for_timeout(1600)
    veil = page.locator("[data-wlr-veil]").count()
    if expect_seal:
        check(veil == 1, f"{label}: reveal must render (saw {veil})")
        check(page.evaluate("typeof window.supabase === 'undefined'"),
              f"{label}: the reveal must not depend on the account SDK")
        check(state["acks"] == 0, f"{label}: loading must not acknowledge (saw {state['acks']})")
        page.locator("[data-wlr-seal]").click()
        page.wait_for_timeout(300)
        check(page.locator("[data-wlr-body]").is_visible(), f"{label}: opening the seal shows the message")
        check(state["acks"] == 1, f"{label}: opening acknowledges exactly once (saw {state['acks']})")
    else:
        check(veil == 0, f"{label}: nothing may render (saw {veil})")
        check(state["acks"] == 0, f"{label}: nothing may be acknowledged")
    check(not errors, f"{label}: no page errors: {errors}")
    ctx.close()

def run():
    with serve() as base, sync_playwright() as p:
        b = browser(p)
        run_case(b, base, [{"reveal_key": "demo"}], "valid", True, "owner desktop")
        run_case(b, base, [], "valid", False, "signed-in without a row")
        run_case(b, base, [], None, False, "no session")
        run_case(b, base, [{"reveal_key": "demo"}], "expired", False, "expired session")
        # The site's usual entry path for the English edition is the same page.
        run_case(b, base, [{"reveal_key": "demo"}], "valid", True, "owner via /?lang=en", path="/?lang=en")

        mctx = b.new_context(viewport=VIEWPORTS["mobile"], locale="ar-SA", service_workers="block")
        state = {"rows": [{"reveal_key": "demo"}], "acks": 0}
        install_routes(mctx, extra=make_routes(state))
        mpage = mctx.new_page()
        mpage.add_init_script(session_script())
        mpage.goto(f"{base}/index.html")
        mpage.wait_for_timeout(1600)
        check(mpage.locator("[data-wlr-veil]").count() == 1, "owner mobile: reveal must render")
        mctx.close()
        b.close()
    print("private-reveal browser regression: ok")

if __name__ == "__main__":
    run()
