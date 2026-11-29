"""Reliquary (maze.html): the six ancients' bodies, the outpost and its modules, and how long each ancient takes to end a day.
Run: python3 games/field-probe/tests/outpost.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = next((a for a in sys.argv[2:] if a.startswith("file:") or a.startswith("http")), "file:///home/claude/interactions_library/games/field-probe/maze.html")
GROW = """() => { const G = __fp.G; G.energy = 99; for (let k = 0; k < 40 && (G.towersLeft.length || G.tiles.filter(Boolean).length < 7); k++) { const fr = __fp.frontier(); if (!fr.length) break; const f = fr[Math.floor(Math.random() * fr.length)], o = __fp.offersFor(f); let i = o.findIndex(q => q.biome === 'spire'); if (i < 0) i = 0; G.woke = 'hold'; __fp.plant(f.c, f.r, i); G.woke = null; G.energy = 99; } }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type in ("error", "warning") and "TUNNEL" not in m.text and "GPU" not in m.text and "WebGL" not in m.text else None)
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_selector("#title:not([hidden])", timeout=180000)
        await pg.evaluate("localStorage.removeItem('field-probe-maze-v1')")
        # the six bodies, side by side
        n = await pg.evaluate("""async () => { const d = document.createElement('div'); d.id = 'gallery'; d.style.cssText = 'position:fixed;inset:0;z-index:99;background:#161618;display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:8px;font:10px monospace;color:#8C8981';
          let ok = 0; for (const L of __fp.LINS) { const a = __fp.ancientArt(L); await new Promise(r => { if (a.img.complete) r(); else { a.img.onload = r; a.img.onerror = r; } }); if (a.img.naturalWidth) ok++; const c = document.createElement('div'); c.innerHTML = `<img src="${a.src}" style="width:100%"><div>${L} · ${__fp.LINEAGES[L].name}</div>`; d.appendChild(c); }
          document.body.appendChild(d); return ok; }""")
        print("ancient bodies drawn:", n, "of 6")
        await pg.screenshot(path=OUT + "/op-0-bodies.png")
        await pg.evaluate("document.getElementById('gallery').remove()")
        # a day, ended at dusk with samples: they are banked
        await pg.click("#start"); await pg.wait_for_timeout(400); await pg.evaluate("__fp.snapCam(true)"); await pg.wait_for_timeout(2500)
        await pg.evaluate("() => { __fp.G.samples = 9; __fp.endDay('dusk'); }")
        print("bank after dusk with 9 samples:", await pg.evaluate("__fp.guide.bank"))
        await pg.screenshot(path=OUT + "/op-1-dusk.png")
        await pg.click("#again"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + "/op-2-title.png")
        await pg.click('#unlockList [data-build="cell"]'); await pg.wait_for_timeout(200)
        print("built on the title:", await pg.evaluate("[Object.keys(__fp.guide.built), __fp.guide.bank]"))
        await pg.click("#start"); await pg.wait_for_timeout(400); await pg.evaluate("__fp.snapCam(true)"); await pg.wait_for_timeout(2500)
        print("day 2 energy (36 + 6):", await pg.evaluate("__fp.G.energy"))
        # in the day: tap the landing site, build the mast
        await pg.evaluate("__fp.guide.bank = 40")
        pt = await pg.evaluate("() => { const h = __fp.G.home, S = __fp.T.cell; return __fp.project((h.c + 0.5) * S, (h.r + 0.5) * S, __fp.zd()); }")
        await pg.mouse.click(pt[0], pt[1]); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + "/op-3-outpost.png")
        for m in ("mast", "rack", "ward", "archive"):
            await pg.click(f'#outpostSheet [data-build="{m}"]'); await pg.wait_for_timeout(150)
        await pg.click("#outpostClose")
        print("after building:", await pg.evaluate("[Object.keys(__fp.guide.built), __fp.guide.bank, __fp.G.slots, __fp.G.probes.map(p => [p.type, !!p.fixed])]"))
        # the mast is in no slot: four more probes all stand
        await pg.evaluate(GROW)
        cells = await pg.evaluate("() => { const S = __fp.T.cell, z = __fp.zd(); return __fp.G.tiles.filter(t => t && t !== __fp.G.home).map(t => __fp.project((t.c + 0.5) * S, (t.r + 0.5) * S, z)); }")
        for c in cells[:4]:
            await pg.click('[data-tool="sonar"]'); await pg.mouse.click(c[0], c[1])
        print("probes with the mast and four slots:", await pg.evaluate("__fp.G.probes.length"))
        # wake something beside a sonar and look at it
        await pg.evaluate("""() => { const G = __fp.G; for (const t of G.tiles) if (t && !t.omen && !t.tower && G.omens.length < 4) { G.woke = 'hold'; __fp.addOmen(t, G.lins[0]); G.woke = null; } __fp.wake(); __fp.advance(0.1); const p = G.probes.find(q => q.type === 'sonar' && !q.fixed); G.maw.x = p.x + 150; G.maw.y = p.y + 100; G.maw.def = Object.assign({}, G.maw.def, { speed: 3 }); __fp.advance(3.6); }""")
        await pg.wait_for_timeout(2500)
        print("awake:", await pg.evaluate("(() => { const G = __fp.G, M = G.maw; return [G.woke, M && M.seenT, M && [M.x, M.y, M.f.x, M.f.y], G.probes.map(p => [p.type, p.x, p.y]), G.pulses.length, G.t, G.over]; })()"))
        await pg.screenshot(path=OUT + "/op-4-awake.png")
        await pg.evaluate("__fp.endDay('lost')"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + "/op-5-end.png")
        await pg.click("#again"); await pg.click("#start"); await pg.wait_for_timeout(300); await pg.evaluate("__fp.snapCam(true)"); await pg.wait_for_timeout(2500); await pg.evaluate("__fp.snapCam(true)"); await pg.wait_for_timeout(2500)
        await pg.click('[data-tool="log"]'); await pg.wait_for_timeout(300)
        await pg.evaluate("document.getElementById('logSheet').scrollTop = 330")
        await pg.screenshot(path=OUT + "/op-6-codex.png")
        await pg.click('[data-tool="log"]')
        # pacing: each ancient, woken in a nine-tile maze with two probes out and no answer from the player. Seconds until the day is lost.
        res = {}
        for L in (await pg.evaluate("__fp.LINS") if "--pace" in sys.argv else []):
            times = []
            for trial in range(3):
                t = await pg.evaluate("""(L) => { __fp.guide.built = {}; __fp.newDay(); const G = __fp.G; G.lins = [L, ...__fp.LINS.filter(x => x !== L).slice(0, 2)]; G.towersLeft = G.lins.slice();
                  G.energy = 99; for (let k = 0; k < 60 && (G.towersLeft.length || G.tiles.filter(Boolean).length < 9); k++) { const fr = __fp.frontier(); if (!fr.length) break; const f = fr[Math.floor(Math.random() * fr.length)], o = __fp.offersFor(f); let i = o.findIndex(q => q.biome === 'spire'); if (i < 0) i = 0; G.woke = 'hold'; __fp.plant(f.c, f.r, i); G.woke = null; G.energy = 99; }
                  const ts = G.tiles.filter(t => t && t !== G.home); for (const t of ts.slice(0, 2)) G.probes.push({ type: 'sonar', x: (t.c + 0.5) * __fp.T.cell, y: (t.r + 0.5) * __fp.T.cell, r: __fp.T.probeR, t: 0, nextPing: 0.2 });
                  G.omens.length = 0; for (const t of ts.slice(0, 4)) { G.woke = 'hold'; __fp.addOmen(t, L); G.woke = null; }
                  __fp.wake(); if (G.woke !== L) return -1; const t0 = G.t; __fp.advance(400); return G.over ? Math.round(G.t - t0) : 999; }""", L)
                times.append(t)
            res[L] = times
        print("seconds from waking to a lost day, no response:", json.dumps(res))
        print("errors:", errs)
        await b.close()

asyncio.run(main())
