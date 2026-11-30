"""Mechanics Lab smoke run: every mode set up, run 40 s with the drone on auto, statuses and errors. python3 tests/mechanics.py /tmp/mech [url]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/mech"
PAGE = next((a for a in sys.argv[2:] if a.startswith(("file:", "http"))), "file:///home/claude/interactions_library/games/field-probe/mechanics.html")
SECS = 40
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 390, "height": 844}); errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.text[:240]) if m.type in ("error", "warning") and "TUNNEL" not in m.text and "GPU" not in m.text and "WebGL" not in m.text else None)
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_function("window.__fp && __fp.G && __fp.Garden3D.droneOk", timeout=180000)
        await pg.screenshot(path=OUT + "/m-00-picker.png")
        ids = await pg.evaluate("__fp.MODES.map(m => m.id)")
        for i, mid in enumerate(ids):
            n0 = len(errs)
            await pg.evaluate(f"__fp.startMode('{mid}')"); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"{OUT}/m-{i+1:02d}-{mid}-a.png")
            await pg.click("#mbrief") if await pg.is_visible("#mbrief") else None
            await pg.evaluate("__fp.setAuto(true)")
            for s in range(SECS):
                await pg.evaluate("__fp.advance(1)")
                # press the first mode button now and then, as a careless player would
                if s % 7 == 3: await pg.evaluate("(() => { const b = document.querySelector('#mbtns .mb:not(:disabled)'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); })()")
            await pg.evaluate("__fp.setAuto(false)"); await pg.wait_for_timeout(300)
            st = await pg.evaluate("[document.getElementById('mstat').textContent, document.getElementById('mbtns').innerText.replace(/\\n/g,' | ')]")
            await pg.screenshot(path=f"{OUT}/m-{i+1:02d}-{mid}-b.png")
            print(f"{i+1:02d} {mid:9s} | {st[0][:110]} | BTN {st[1][:80]} | new errors {errs[n0:][:3]}")
        print("errors total", len(errs))
        await b.close()
asyncio.run(main())
