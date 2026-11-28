"""Load every public page at phone, tablet and desktop sizes in one browser engine.

Fails on horizontal overflow, broken images, page errors, failed requests,
a missing shared header, or a phone menu that does not open.
Usage: python3 scripts/site_matrix_check.py [chromium|webkit|firefox]
"""

import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BOARDEJECT_TEST_URL", "http://127.0.0.1:5190").rstrip("/")
ENGINE = sys.argv[1] if len(sys.argv) > 1 else "chromium"
PAGES = [
    "/",
    "/open",
    "/test-capture",
    "/mac-helper",
    "/support",
    "/privacy",
    "/terms",
    "/license",
    "/samples/source",
    "/backup-freeform-boards",
    "/export-freeform-to-excalidraw",
]
DEVICES = {
    "iphone-se": (375, 667, True),
    "iphone": (393, 852, True),
    "android": (412, 915, True),
    "ipad": (820, 1180, True),
    "ipad-landscape": (1180, 820, True),
    "laptop": (1280, 800, False),
    "desktop": (1440, 900, False),
    "wide": (1920, 1080, False),
}
HELPER = "127.0.0.1:48117"
INSPECT = """() => {
  const width = document.documentElement.clientWidth;
  const overflowing = [...document.querySelectorAll('body *')]
    .filter(element => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.right > width + 1 &&
        getComputedStyle(element).position !== 'fixed' &&
        !element.closest('details:not([open]), .topbar-menu');
    })
    .slice(0, 3)
    .map(element => element.tagName + '.' + (element.className.baseVal ?? element.className));
  return {
    scrollWidth: document.documentElement.scrollWidth,
    width,
    overflowing,
    brokenImages: [...document.images]
      .filter(image => image.complete && image.naturalWidth === 0 && image.loading !== 'lazy')
      .map(image => image.src),
    header: Boolean(document.querySelector('header.topbar .brand img')),
  };
}"""

problems = []
with sync_playwright() as playwright:
    browser = getattr(playwright, ENGINE).launch()
    for device, (width, height, touch) in DEVICES.items():
        context = browser.new_context(
            viewport={"width": width, "height": height}, has_touch=touch
        )
        for path in PAGES:
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on(
                "requestfailed",
                lambda request: HELPER not in request.url
                and "cloudflareinsights" not in request.url
                and "ABORT" not in (request.failure or "").upper()
                and errors.append(f"request failed {request.url}"),
            )
            page.on(
                "response",
                lambda response: response.status >= 400
                and errors.append(f"{response.status} {response.url}"),
            )
            page.goto(BASE + path, wait_until="load")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(600)
            info = page.evaluate(INSPECT)
            if info["scrollWidth"] > info["width"]:
                errors.append(f"horizontal overflow {info['overflowing']}")
            if info["brokenImages"]:
                errors.append(f"broken images {info['brokenImages']}")
            if not info["header"]:
                errors.append("shared header missing")
            if errors:
                problems.append(f"{device} {path}: {errors[:3]}")
            page.close()
        page = context.new_page()
        # Cloudflare serves this file for unknown paths; vite preview does not.
        page.goto(BASE + "/404.html", wait_until="load")
        if not page.locator("header.topbar .brand").count():
            problems.append(f"{device}: 404 page is missing the shared header")
        page.close()
        page = context.new_page()
        page.goto(BASE + "/test-capture", wait_until="load")
        page.wait_for_timeout(300)
        if not page.locator(".topbar a[aria-current='page'][href='/test-capture']").count():
            problems.append(f"{device}: current page is not marked in the navigation")
        page.close()
        if width <= 900:
            page = context.new_page()
            page.goto(BASE + "/", wait_until="load")
            page.locator(".topbar-menu summary").click()
            if not page.locator(".topbar-menu nav a").first.is_visible():
                problems.append(f"{device}: phone menu did not open")
            page.keyboard.press("Escape")
            if page.locator(".topbar-menu[open]").count():
                problems.append(f"{device}: Escape did not close the menu")
            page.locator(".topbar-menu summary").click()
            page.mouse.click(width // 2, height - 40)
            if page.locator(".topbar-menu[open]").count():
                problems.append(f"{device}: tapping outside did not close the menu")
            page.close()
            page = context.new_page()
            page.goto(BASE + "/privacy", wait_until="load")
            page.locator(".topbar-menu summary").click()
            page.locator(".topbar-menu nav a[href='/test-capture']").click()
            page.wait_for_url("**/test-capture")
            page.go_back(wait_until="load")
            if page.locator(".topbar-menu[open]").count():
                problems.append(f"{device}: static menu stayed open after a link tap")
            page.close()
        context.close()
    browser.close()

if problems:
    raise SystemExit("\n".join(problems))
print(f"PASS {ENGINE}: {len(PAGES)} pages x {len(DEVICES)} viewports")
