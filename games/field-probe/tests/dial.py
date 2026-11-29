"""Field Probe's claim dial: open it, turn the rings by drag and by label, lock a wrong claim, then the right one. Screenshots and numbers.
Run: python3 games/field-probe/tests/dial.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = "file:///home/claude/interactions_library/games/field-probe/index.html"
SEL = "() => { const D = __fp.DIAL; return D.rings ? Object.fromEntries(Object.entries(D.rings).map(([k, g]) => [k, g.items[g.sel].t])) : null; }"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        await pg.evaluate("localStorage.removeItem('field-probe-guide-v1')")
        await pg.click("#start")
        await pg.wait_for_timeout(400)
        # tag six species and start a fault
        await pg.evaluate("() => { const s = __fp.sim, seen = new Set(); for (const f of s.fish) if (!f.dead && seen.size < 6) seen.add(f.sp); for (const sp of seen) __fp.tag(sp); __fp.startFault(); __fp.G.energy = 10; __fp.tag(__fp.G.fault.root); }")
        fault = await pg.evaluate("() => ({ root: __fp.sim.speciesRT[__fp.G.fault.root].name, kind: __fp.G.fault.kind })")
        print("fault:", fault)
        # open from the log
        await pg.click('[data-tool="log"]')
        await pg.wait_for_timeout(300)
        await pg.click("#openDial")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "/dial-1.png")
        print("start:", json.dumps(await pg.evaluate(SEL)))
        # drag the outer ring a quarter turn (clockwise) and see the gear knock the middle
        box = await pg.locator("#dialSvg").bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] * (158 / 312)
        k = box["width"] / 300
        await pg.mouse.move(cx, cy - 116 * k); await pg.mouse.down()
        for i in range(1, 13):
            import math
            a = math.radians(i * 7.5)
            await pg.mouse.move(cx + math.sin(a) * 116 * k, cy - math.cos(a) * 116 * k)
        await pg.mouse.up()
        await pg.wait_for_timeout(400)
        print("after outer drag 90 deg:", json.dumps(await pg.evaluate(SEL)), "angles:", await pg.evaluate("() => Object.fromEntries(Object.entries(__fp.DIAL.rings).map(([k, g]) => [k, Math.round(g.a)]))"))
        await pg.screenshot(path=OUT + "/dial-2.png")
        # a wrong claim: aim a non-root species
        await pg.evaluate("() => { const R = __fp.DIAL.rings, i = R.outer.items.findIndex(it => it.v !== __fp.G.fault.root); __fp.turnTo('outer', i); }")
        await pg.wait_for_timeout(400)
        h0 = await pg.evaluate("__fp.G.health")
        await pg.click("#dialCore")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + "/dial-3-jam.png")
        print("wrong claim: health", h0, "->", await pg.evaluate("__fp.G.health"), "state:", await pg.evaluate("document.getElementById('dialStateTx').textContent"))
        await pg.wait_for_timeout(1800)
        # the right claim
        await pg.evaluate("__fp.G.energy = 10")
        await pg.evaluate("__fp.openDial()")
        await pg.evaluate("""() => { const G = __fp.G, R = __fp.DIAL.rings, fix = { surge: 'lure', vanish: 'nursery', blight: 'cure' }[G.fault.kind];
            __fp.turnTo('outer', R.outer.items.findIndex(it => it.v === G.fault.root)); }""")
        await pg.wait_for_timeout(300)
        await pg.evaluate("""() => { const G = __fp.G, R = __fp.DIAL.rings; __fp.turnTo('middle', R.middle.items.findIndex(it => it.v === G.fault.kind)); }""")
        await pg.wait_for_timeout(300)
        await pg.evaluate("""() => { const G = __fp.G, R = __fp.DIAL.rings, fix = { surge: 'lure', vanish: 'nursery', blight: 'cure' }[G.fault.kind]; __fp.turnTo('inner', R.inner.items.findIndex(it => it.v === fix)); }""")
        await pg.wait_for_timeout(400)
        print("aligned:", json.dumps(await pg.evaluate(SEL)))
        await pg.screenshot(path=OUT + "/dial-4-aligned.png")
        await pg.click("#dialCore")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + "/dial-5-ok.png")
        print("right claim:", await pg.evaluate("document.getElementById('dialStateTx').textContent"), "fixed:", await pg.evaluate("__fp.G.fixedN"))
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
