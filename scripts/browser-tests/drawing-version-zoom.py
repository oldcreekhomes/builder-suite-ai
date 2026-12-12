import asyncio
import base64
import json
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).parent
SCREENSHOTS = ROOT / "screenshots"
SCREENSHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)

PROJECT_ID = "a50ae540-913d-481f-8e9f-72b64fa5a362"
USER = {
    "id": "00000000-0000-4000-8000-000000000101",
    "aud": "authenticated",
    "role": "authenticated",
    "email": "drawing-fixture@example.com",
    "email_confirmed_at": "2026-01-01T00:00:00Z",
    "app_metadata": {"provider": "email", "providers": ["email"]},
    "user_metadata": {"first_name": "Drawing", "last_name": "Fixture"},
    "identities": [],
    "created_at": "2026-01-01T00:00:00Z",
}
SHEETS = [
    {"id": "10000000-0000-4000-8000-000000000001", "project_id": PROJECT_ID, "sheet_number": "C-101", "sheet_key": "C101", "title": "Site Plan", "discipline": "Civil", "current_version": 1},
    {"id": "10000000-0000-4000-8000-000000000002", "project_id": PROJECT_ID, "sheet_number": "C-102", "sheet_key": "C102", "title": "Grading Plan", "discipline": "Civil", "current_version": 2},
    {"id": "10000000-0000-4000-8000-000000000003", "project_id": PROJECT_ID, "sheet_number": "A-101", "sheet_key": "A101", "title": "Floor Plan", "discipline": "Architectural", "current_version": 1},
    {"id": "10000000-0000-4000-8000-000000000004", "project_id": PROJECT_ID, "sheet_number": "M-101", "sheet_key": "M101", "title": "HVAC Plan", "discipline": "Mechanical", "current_version": 1},
    {"id": "10000000-0000-4000-8000-000000000005", "project_id": PROJECT_ID, "sheet_number": "P-101", "sheet_key": "P101", "title": "Plumbing Plan", "discipline": "Plumbing", "current_version": 1},
]
VERSIONS = [
    {"id": f"20000000-0000-4000-8000-00000000000{index}", "project_id": PROJECT_ID, "sheet_id": sheet["id"], "version_number": sheet["current_version"], "file_path": f"drawings/fixture/{sheet['sheet_key']}.pdf", "image_path": f"drawings/fixture/{sheet['sheet_key']}.png", "set_name": "Browser fixture", "uploaded_at": "2026-12-12T00:00:00Z", "uploaded_by": USER["id"]}
    for index, sheet in enumerate(SHEETS, 1)
]
VERSIONS.append({**VERSIONS[1], "id": "20000000-0000-4000-8000-000000000099", "version_number": 1, "image_path": "drawings/fixture/C102-v1.png"})
for version in VERSIONS:
    version["file_path"] = ""
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
(ROOT / "fixture.png").write_bytes(PNG)


def response(route, body, status=200, content_type="application/json"):
    return route.fulfill(status=status, content_type=content_type, body=body if isinstance(body, str) else json.dumps(body))


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        page.on("pageerror", lambda e: print("PAGEERROR:", e))
        page.on("console", lambda m: m.type == "error" and print("CONSOLE ERROR:", m.text))

        rpc_payloads = []

        async def mock_backend(route):
            request = route.request
            parsed = urlparse(request.url)
            path = parsed.path
            if path == "/rest/v1/rpc/add_drawing_version":
                rpc_payloads.append(request.post_data_json)
                return await response(route, 1)
            if path == "/auth/v1/user":
                return await response(route, {"user": USER})
            if path == "/functions/v1/detect-sheet-info":
                return await response(route, {"sheet_number": "A-101", "sheet_title": "Uploaded Floor Plan"})
            if path.startswith("/storage/v1/object/"):
                if request.method == "GET":
                    return await route.fulfill(status=200, content_type="image/png", body=PNG)
                return await response(route, {"Key": "fixture", "Id": "fixture"})
            if path.startswith("/rest/v1/"):
                table = path.removeprefix("/rest/v1/").split("/")[0]
                if table == "drawing_sheets":
                    return await response(route, SHEETS)
                if table == "drawing_sheet_versions":
                    return await response(route, VERSIONS)
                single = "application/vnd.pgrst.object+json" in request.headers.get("accept", "")
                if table == "profiles" and single:
                    return await response(route, {"id": USER["id"], "email": USER["email"], "first_name": "Drawing", "last_name": "Fixture", "company_name": "Fixture Builders"})
                if table == "user_notification_preferences" and single:
                    return await response(route, {"user_id": USER["id"]})
                return await response(route, {} if single else [])
            return await response(route, {})

        await page.route("https://nlmnwlvmmkngrgatnzkj.supabase.co/**", mock_backend)

        try:
            await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
            session = {"access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sbW53bHZtbWtuZ3JnYXRuemtqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA2MDU3OTgsImV4cCI6MjA2NjE4MTc5OH0.gleBmte9X1uQWYaTxX-dLWVqk6Hpvb_qjseN_aG6xM0", "refresh_token": "browser-fixture-refresh", "expires_in": 3600, "expires_at": 4102444800, "token_type": "bearer", "user": USER}
            await page.evaluate("([key, value]) => localStorage.setItem(key, value)", ["sb-nlmnwlvmmkngrgatnzkj-auth-token", json.dumps(session)])
            await page.goto(f"http://localhost:8080/project/{PROJECT_ID}/drawings", wait_until="domcontentloaded")

            grading = page.get_by_role("button", name=re.compile(r"^C-102"))
            await expect(grading).to_be_visible()
            await grading.click()
            viewer = page.get_by_role("dialog", name="Sheet 2 of 2 · Grading Plan", exact=True)
            await expect(viewer).to_be_visible()
            fit = viewer.get_by_role("button", name="Fit", exact=True)
            await expect(fit).to_be_visible()
            canvas = fit.locator("../..")
            image = canvas.locator("img")
            await expect(image).to_have_attribute("src", re.compile(r"C102.png$"))
            rect = await canvas.bounding_box()
            await page.mouse.move(rect["x"] + rect["width"] * .6, rect["y"] + rect["height"] * .5)
            await page.mouse.wheel(0, -600)
            await expect(fit.locator("..")).not_to_contain_text("100%")
            await page.mouse.down()
            await page.mouse.move(rect["x"] + rect["width"] * .5, rect["y"] + rect["height"] * .4, steps=5)
            await page.mouse.up()
            before = await image.evaluate("e => e.style.transform")
            percent = await fit.locator("..").inner_text()
            assert "translate(0px, 0px)" not in before, before
            for target, button, suffix in [(1, "V2 (current)", "C102-v1.png"), (2, "V1", "C102.png"), (1, "V2 (current)", "C102-v1.png")]:
                await viewer.get_by_role("button", name=button, exact=True).click()
                await page.get_by_text(f"Version {target}" + (" (current)" if target == 2 else ""), exact=True).click()
                await page.keyboard.press("Escape")
                await expect(image).to_have_attribute("src", re.compile(re.escape(suffix) + r"$"))
                await expect(image).to_have_css("transform", await image.evaluate("e => getComputedStyle(e).transform"))
                assert await image.evaluate("e => e.style.transform") == before
                assert await fit.locator("..").inner_text() == percent
                print(f"check ok: V{target} preserves exact zoom and pan: {before}")
            await viewer.screenshot(path=str(SCREENSHOTS / "version-comparison.png"))
            await viewer.get_by_role("button", name="Previous sheet", exact=True).click()
            viewer = page.get_by_role("dialog", name="Sheet 1 of 2 · Site Plan", exact=True)
            await expect(viewer).to_be_visible()
            await expect(viewer.get_by_role("button", name="Fit", exact=True).locator("..")).to_contain_text("100%")
            print("check ok: a different sheet starts at Fit")
            await viewer.get_by_role("button", name="Next sheet", exact=True).click()
            viewer = page.get_by_role("dialog", name="Sheet 2 of 2 · Grading Plan", exact=True)
            await expect(viewer).to_be_visible()
            await expect(viewer.get_by_role("button", name="Fit", exact=True).locator("..")).to_contain_text("100%")
            print("check ok: returning to a different sheet starts at Fit")
        except Exception:
            print("FAILED at", page.url)
            print(await page.locator("body").aria_snapshot())
            await page.screenshot(path=str(SCREENSHOTS / "failure.png"))
            raise

        await browser.close()


asyncio.run(main())
