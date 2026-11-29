"""Field Probe's sonar echo: start a run, place a sonar probe, and take screenshots through a ping (wavefront, lit creatures, fade).
Run: python3 games/field-probe/tests/echo.py /tmp/fpt [page-path]"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = sys.argv[2] if len(sys.argv) > 2 else "/home/claude/interactions_library/games/field-probe/index.html"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        pg.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type in ("error", "warning") and "ERR_TUNNEL" not in m.text and "GL Driver" not in m.text else None)
        await pg.goto("file://" + PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=120000)
        print("warm ms:", await pg.evaluate("window.__fpWarmMs"))
        await pg.click("#start")
        await pg.wait_for_timeout(500)
        await pg.click('[data-tool="sonar"]')
        await pg.mouse.click(195, 420)
        await pg.click('[data-tool="census"]')
        await pg.mouse.click(150, 560)
        for k in range(6):
            await pg.wait_for_timeout(700)
            st = await pg.evaluate("() => ({ t: +__fp.G.t.toFixed(2), pulses: __fp.G.pulses.length, pinged: __fp.G.pinged.size })")
            print(k, json.dumps(st))
            await pg.screenshot(path=f"{OUT}/echo-{k}.png")
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
