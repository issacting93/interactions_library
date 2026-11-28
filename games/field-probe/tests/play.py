"""Plays Field Probe headlessly: probes, tags, a dive, a fault's drift, a right claim, then a collapse. Prints numbers and saves screenshots.
Run from anywhere: python3 games/field-probe/tests/play.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

URL = "file:///home/claude/interactions_library/games/field-probe/index.html"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"

STATE = """() => { const G = __fp.G, s = __fp.sim, live = Array(s.speciesRT.length).fill(0); for (const f of s.fish) if (!f.dead && !f.hidden) live[f.sp]++;
  const F = G.fault, r = F ? F.root : null;
  return { t: Math.round(G.t), health: Math.round(G.health), energy: G.energy, samples: G.samples, tagged: G.tagged.size, meals: Object.keys(G.meals).length,
    fault: F ? { kind: F.kind, root: s.speciesRT[r].key, sev: +F.sev.toFixed(2), fixed: F.fixed,
      rootLive: live[r], rootBase: G.want[r], prey: [...G.web.eats[r]].map(i => [s.speciesRT[i].key, live[i], G.want[i]]),
      hunters: [...G.web.eatenBy[r]].map(i => [s.speciesRT[i].key, live[i], G.want[i]]) } : null,
    fixedN: G.fixedN, over: G.over }; }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_TUNNEL" not in m.text else None)
        await pg.goto(URL, wait_until="load", timeout=120000)
        await pg.wait_for_timeout(2000)
        await pg.evaluate("localStorage.removeItem('field-probe-guide-v1')")
        await pg.click("#start")
        await pg.wait_for_timeout(800)
        # three probes across the tank
        for tool, x, y in (("sonar", 195, 380), ("census", 120, 520), ("sonar", 290, 520)):
            await pg.evaluate("__fp.G.energy = 10")
            await pg.click(f'[data-tool="{tool}"]')
            await pg.mouse.click(x, y)
        # tag every species present inside a probe (as a player tapping would), through the page's own tag()
        n = await pg.evaluate("""() => { const G = __fp.G, s = __fp.sim, seen = new Set();
            for (const f of s.fish) if (!f.dead && !f.hidden && G.probes.some(p => Math.hypot(f.x - p.x, f.y - p.y) < p.r)) seen.add(f.sp);
            for (const sp of seen) __fp.tag(sp); return seen.size; }""")
        print("tagged in probes:", n)
        await pg.evaluate("__fp.advance(20)")
        print("t20", json.dumps(await pg.evaluate(STATE)))
        # a dive into the first tagged species
        await pg.evaluate("() => { const sp = [...__fp.G.tagged][0]; __fp.startDive(sp); }")
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=OUT + "/3-dive.png")
        await pg.evaluate("__fp.advance(25)")
        print("t45", json.dumps(await pg.evaluate(STATE)))
        await pg.evaluate("__fp.advance(50)")
        st = await pg.evaluate(STATE)
        print("t95", json.dumps(st))
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT + "/4-drift.png")
        # open the log
        await pg.click('[data-tool="log"]')
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=OUT + "/5-log.png", full_page=False)
        # the right claim (tag the root first so it can be named)
        await pg.evaluate("""() => { const G = __fp.G; __fp.tag(G.fault.root); G.energy = 10; __fp.ui.claimSp = G.fault.root; __fp.ui.claimKind = G.fault.kind; __fp.fileClaim(); }""")
        await pg.evaluate("__fp.advance(25)")
        print("after claim", json.dumps(await pg.evaluate(STATE)))
        await pg.click('[data-tool="log"]')
        # a wrong claim on the next fault, then let it run out
        await pg.evaluate("__fp.advance(30)")
        print("second fault", json.dumps(await pg.evaluate(STATE)))
        await pg.evaluate("""() => { const G = __fp.G; if (!G.fault) return; G.energy = 10; __fp.ui.claimSp = [...G.tagged].find(i => i !== G.fault.root); __fp.ui.claimKind = 'surge'; __fp.fileClaim(); }""")
        await pg.evaluate("__fp.advance(200)")
        print("end", json.dumps(await pg.evaluate(STATE)))
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=OUT + "/6-end.png")
        print("guide", await pg.evaluate("localStorage.getItem('field-probe-guide-v1').slice(0, 300)"))
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
