"""Field Probe: a dive's camera (Cybernetic Ecology's Follow view). Screenshots going in, riding, and coming back out.
Run: python3 games/field-probe/tests/dive.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
CAM = "() => { const c = __fp.cam; return { tilt: +c.tilt.toFixed(1), yaw: +c.yaw.toFixed(1), zoom: +c.zoom.toFixed(2), z: c.z == null ? null : Math.round(c.z) }; }"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        await pg.goto("file:///home/claude/interactions_library/games/field-probe/index.html", wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        await pg.click("#start"); await pg.wait_for_timeout(300)
        # a koi-sized swimmer to ride
        await pg.evaluate("() => { const s = __fp.sim, f = s.fish.find(f => !f.dead && s.speciesRT[f.sp].key === 'koi') || s.fish[0]; __fp.tag(f.sp); __fp.G.samples = 2; __fp.startDive(f.sp); }")
        for k, wait in enumerate((600, 1500, 2500)):
            await pg.wait_for_timeout(wait)
            print("in", k, json.dumps(await pg.evaluate(CAM)))
            await pg.screenshot(path=f"{OUT}/dive-{k}.png")
        await pg.evaluate("() => { __fp.G.dive.left = 0.01; }")
        await pg.wait_for_timeout(3500)
        print("out", json.dumps(await pg.evaluate(CAM)))
        await pg.screenshot(path=f"{OUT}/dive-out.png")
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
