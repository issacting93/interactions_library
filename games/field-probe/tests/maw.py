"""Field Probe: structures, the Maw, two-step cascades, unlocks. Drives the game through __fp and prints what happened.
Run: python3 games/field-probe/tests/maw.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = "file:///home/claude/interactions_library/games/field-probe/index.html"
FIX = "{ surge: 'lure', vanish: 'nursery', blight: 'cure' }"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        # a guide that has earned every unlock
        await pg.evaluate("""() => { const sp = {}, web = {}; __fp.sim.speciesRT.slice(0, 14).forEach(s => sp[s.key] = 1); for (let i = 0; i < 7; i++) web['a' + i + '>b'] = 1;
            localStorage.setItem('field-probe-guide-v1', JSON.stringify({ species: sp, web, runs: 4, best: 0, causes: [] })); location.reload(); }""")
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        print("unlocks on title:", await pg.evaluate("document.getElementById('unlockList').innerText.replace(/\\n/g, ' | ')"))
        await pg.screenshot(path=OUT + "/maw-0-title.png")
        await pg.click("#start"); await pg.wait_for_timeout(500)
        print("run kit:", await pg.evaluate("({ slots: __fp.G.slots, regen: __fp.G.regen, energy: __fp.G.energy })"))
        print("hint:", await pg.evaluate("document.getElementById('hint').textContent"))
        for tool, x, y in (("sonar", 195, 380), ("census", 120, 520), ("sonar", 290, 540), ("census", 200, 640)):
            await pg.evaluate("__fp.G.energy = 10"); await pg.click(f'[data-tool="{tool}"]'); await pg.mouse.click(x, y)
        print("probes kept:", await pg.evaluate("__fp.G.probes.length"))
        # fault 1, fixed right: a structure that acts
        await pg.evaluate("__fp.advance(40)")
        f1 = await pg.evaluate("({ kind: __fp.G.fault.kind, root: __fp.sim.speciesRT[__fp.G.fault.root].key, depth: __fp.G.fault.depth })")
        await pg.evaluate(f"() => {{ const G = __fp.G; G.energy = 10; __fp.tag(G.fault.root); return __fp.fileClaim(G.fault.root, G.fault.kind, {FIX}[G.fault.kind]); }}")
        print("fault 1", f1, "structures:", await pg.evaluate("__fp.G.structs.map(s => [s.name, s.ok, Math.round(s.until - __fp.G.t)])"), "vortices:", await pg.evaluate("__fp.sim.vortices.length"))
        await pg.wait_for_timeout(1500); await pg.screenshot(path=OUT + "/maw-1-structure.png")
        # faults 2 and 3: the third reaches two steps
        await pg.evaluate("__fp.advance(45)")
        await pg.evaluate(f"() => {{ const G = __fp.G; if (!G.fault) return; G.energy = 10; __fp.tag(G.fault.root); __fp.fileClaim(G.fault.root, G.fault.kind, {FIX}[G.fault.kind]); }}")
        await pg.evaluate("__fp.advance(45)")
        print("fault 3:", await pg.evaluate("__fp.G.fault && ({ kind: __fp.G.fault.kind, depth: __fp.G.fault.depth, n: __fp.G.faultN })"))
        # let it go: the Maw should come in under 30 health
        for k in range(14):
            await pg.evaluate("__fp.advance(10)")
            st = await pg.evaluate("({ t: Math.round(__fp.G.t), h: Math.round(__fp.G.health), maw: !!__fp.G.maw, eaten: __fp.G.maw ? __fp.G.maw.eaten : 0, probes: __fp.G.probes.length, over: __fp.G.over })")
            print(json.dumps(st))
            if st["maw"] and not st.get("shot"):
                await pg.wait_for_timeout(900); await pg.screenshot(path=OUT + f"/maw-2-{k}.png")
            if st["over"]: break
        await pg.wait_for_timeout(800); await pg.screenshot(path=OUT + "/maw-3-end.png")
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
