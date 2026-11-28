"""Smoke test for Field Probe: load the page, start a run, place probes, check the state and take screenshots.
Run from the repo root with a static server on :8765 (python3 -m http.server 8765)."""
import asyncio, json, sys
from playwright.async_api import async_playwright

URL = "file:///home/claude/interactions_library/games/field-probe/index.html"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        logs = []
        pg.on("console", lambda m: logs.append(m.type + ": " + m.text))
        pg.on("pageerror", lambda e: logs.append("PAGEERROR: " + str(e)))
        await pg.goto(URL, wait_until="load", timeout=120000)
        await pg.wait_for_timeout(3000)
        await pg.screenshot(path=OUT + "/1-title.png")
        await pg.click("#start")
        await pg.wait_for_timeout(1500)
        await pg.click('[data-tool="sonar"]')
        await pg.mouse.click(195, 380)
        await pg.click('[data-tool="census"]')
        await pg.mouse.click(120, 520)
        await pg.wait_for_timeout(5000)
        await pg.screenshot(path=OUT + "/2-probes.png")
        info = await pg.evaluate("""() => { const G = __fp.G, s = __fp.sim; return { t: G.t, probes: G.probes.map(p => [p.type, Math.round(p.x), Math.round(p.y)]),
            fish: s.fish.length, meals: Object.keys(G.meals).length, links: G.web.eats.map(x => x.size).reduce((a, b) => a + b, 0),
            roots: G.want.filter(x => x >= 3).length, species: s.speciesRT.length, bounds: s.bounds }; }""")
        print(json.dumps(info))
        print("\n".join(logs[:30]))
        await b.close()

asyncio.run(main())
