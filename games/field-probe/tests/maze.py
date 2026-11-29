"""Reliquary (maze.html): grow the maze, hear tiles, read a tower, wake an ancient, seal towers, end the day.
Run: python3 games/field-probe/tests/maze.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = sys.argv[2] if len(sys.argv) > 2 else "file:///home/claude/interactions_library/games/field-probe/maze.html"
ST = """() => { const G = __fp.G; return { t: Math.round(G.t), en: G.energy, hp: Math.round(G.health), tiles: G.tiles.filter(Boolean).length, fish: __fp.sim.fish.length,
  towers: G.tiles.filter(t => t && t.tower).map(t => [t.tower.lin, t.tower.seen, t.tower.sealed]), omens: G.omens.length, seen: G.omens.filter(o => o.seen).length, woke: G.woke, maw: !!G.maw, sealed: G.sealed, over: G.over }; }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "TUNNEL" not in m.text else None)
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        await pg.evaluate("localStorage.removeItem('field-probe-maze-v1')")
        print("kit parts:", await pg.evaluate("__fp.KIT ? __fp.KIT.parts.length : null"))
        await pg.screenshot(path=OUT + "/mz-0-title.png")
        await pg.click("#start"); await pg.wait_for_timeout(600); await pg.evaluate("__fp.snapCam(true)"); await pg.wait_for_timeout(2500)
        print("start", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/mz-1-start.png")
        # tap a + (the cell north of the landing site) and take the first seed
        pt = await pg.evaluate("() => { const f = __fp.frontier()[0], S = __fp.T.cell; return __fp.project((f.c + 0.5) * S, (f.r + 0.5) * S, __fp.zd()); }")
        await pg.mouse.click(pt[0], pt[1]); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "/mz-2-draft.png")
        await pg.click(".seed >> nth=0"); await pg.wait_for_timeout(300)
        # grow more by code, with plenty of energy, until all three towers stand
        await pg.evaluate("""() => { const G = __fp.G; G.energy = 99; for (let k = 0; k < 40 && G.towersLeft.length; k++) { const fr = __fp.frontier(); if (!fr.length) break; const f = fr[Math.floor(Math.random() * fr.length)], o = __fp.offersFor(f); let i = o.findIndex(q => q.biome === 'spire'); if (i < 0) i = 0; G.woke = 'hold'; __fp.plant(f.c, f.r, i); G.woke = null; G.energy = 99; } }""")
        print("grown", json.dumps(await pg.evaluate(ST)))
        # probes: a sonar on a tower tile, a census on another tile
        cells = await pg.evaluate("() => { const S = __fp.T.cell, z = __fp.zd(); return __fp.G.tiles.filter(Boolean).map(t => [!!t.tower, ...__fp.project((t.c + 0.5) * S, (t.r + 0.5) * S, z)]); }")
        tw = [c for c in cells if c[0]]; other = [c for c in cells if not c[0]]
        await pg.click('[data-tool="sonar"]'); await pg.mouse.click(tw[0][1], tw[0][2])
        await pg.click('[data-tool="census"]'); await pg.mouse.click(other[1][1], other[1][2])
        await pg.click('[data-tool="sonar"]'); await pg.mouse.click(tw[1][1], tw[1][2])
        await pg.wait_for_timeout(2500)
        print("heard", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/mz-3-maze.png")
        # read the tower
        await pg.mouse.click(tw[0][1], tw[0][2]); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + "/mz-4-tower.png")
        print("tower img:", await pg.evaluate("(() => { const i = document.querySelector('.tower-fig img'); return i ? [i.naturalWidth, i.naturalHeight, i.src.length] : null; })()"))
        await pg.click("#towerSeal"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "/mz-5-dial.png")
        await pg.click("#dialClose")
        # the log
        await pg.evaluate("() => { const s = __fp.sim, seen = new Set(); for (const f of s.fish) if (!f.dead && !seen.has(f.sp) && seen.size < 8) { seen.add(f.sp); __fp.tag(f.sp, f); } }")
        await pg.click('[data-tool="log"]'); await pg.wait_for_timeout(400); await pg.screenshot(path=OUT + "/mz-6-log.png")
        await pg.click('[data-tool="log"]')
        # wake something, watch, then a wrong claim, a wrong seal, the right one
        await pg.evaluate("() => { const G = __fp.G; for (const t of G.tiles) if (t && !t.omen && !t.tower && G.omens.length < 4) { G.woke = 'hold'; __fp.addOmen(t, G.lins[0]); G.woke = null; } __fp.wake(); }")
        await pg.evaluate("__fp.advance(8)"); await pg.wait_for_timeout(1200)
        print("awake", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/mz-7-awake.png")
        res = await pg.evaluate("""() => { const G = __fp.G, L = __fp.LINEAGES, t = G.tiles.find(t => t && t.tower && t.tower.lin === G.woke), out = [];
            if (!t) return 'woken lineage has no tower placed: ' + G.woke;
            G.energy = 20; const wrongLin = Object.keys(L).find(k => k !== t.tower.lin), wrongFix = ['lure', 'nursery', 'cure'].find(k => k !== L[t.tower.lin].seal);
            out.push(__fp.fileClaim(t, wrongLin, 'lure')); out.push(__fp.fileClaim(t, t.tower.lin, wrongFix)); out.push(__fp.fileClaim(t, t.tower.lin, L[t.tower.lin].seal)); return out; }""")
        print("claims:", res)
        await pg.evaluate("__fp.advance(12)")
        print("after seal", json.dumps(await pg.evaluate(ST)), "codex:", json.dumps(await pg.evaluate("Object.fromEntries(Object.entries(__fp.guide.ancients).filter(([k, a]) => a.named || Object.keys(a.not).length))")))
        # seal the rest: the day is quiet
        await pg.evaluate("() => { const G = __fp.G, L = __fp.LINEAGES; for (const t of G.tiles) if (t && t.tower && !t.tower.sealed) { G.energy = 20; __fp.fileClaim(t, t.tower.lin, L[t.tower.lin].seal); } }")
        await pg.wait_for_timeout(2200)
        print("end", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/mz-8-end.png")
        print("errors:", errs[:10])
        await b.close()

asyncio.run(main())
