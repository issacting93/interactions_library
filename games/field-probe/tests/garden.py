"""Reliquary Garden (garden.html): fly the drone, drop probes, read the map, find and seal towers, wake an ancient, end the day.
Run: python3 games/field-probe/tests/garden.py /tmp/fpt"""
import asyncio, json, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fpt"
PAGE = next((a for a in sys.argv[2:] if a.startswith("file:") or a.startswith("http")), "file:///home/claude/interactions_library/games/field-probe/garden.html")
ST = """() => { const G = __fp.G; return { t: Math.round(G.t), en: G.energy, hp: Math.round(G.health), drone: [Math.round(G.drone.x), Math.round(G.drone.y)], probes: G.probes.map(p => p.type[0] + (p.carried ? '*' : p.fixed ? '!' : p.id)),
  towers: G.tiles.filter(t => t.tower).map(t => [t.name, t.tower.lin, t.tower.seen, t.tower.sealed]), regions: G.regions.filter(g => g.seen).length, fish: __fp.sim.fish.length, omens: G.omens.length, woke: G.woke, sealed: G.sealed, over: G.over }; }"""
GO = """(n) => { const G = __fp.G, t = G.tiles.filter(t => t.tower)[n]; G.drone.x = t.x - 120; G.drone.y = t.y + 60; __fp.advance(4); return t.name; }"""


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
        await pg.screenshot(path=OUT + "/gd-0-title.png")
        await pg.click("#start"); await pg.wait_for_timeout(500)
        await pg.evaluate("__fp.snapCam()"); await pg.wait_for_timeout(2500)
        print("start", json.dumps(await pg.evaluate(ST)))
        print("drone art:", await pg.evaluate("(() => { const a = __fp.droneArt(); return [a.complete, a.naturalWidth]; })()"))
        g3 = await pg.evaluate("(() => { const g = __fp.Garden3D; return { ok: g.ok, drone: g.droneOk, kit: !!g.S.kit, plants: g.S.stats.plants, towers: g.S.towers.filter(t => t.m).length }; })()")
        print("3D:", json.dumps(g3)); assert g3["ok"] and g3["drone"] and g3["kit"] and g3["plants"] > 1000 and g3["towers"] == 3, g3
        await pg.screenshot(path=OUT + "/gd-1-start.png")
        # fly: hold a key, then a drag
        await pg.keyboard.down("d"); await pg.evaluate("__fp.advance(3)"); await pg.keyboard.up("d")
        print("after 3 s of D:", await pg.evaluate("[Math.round(__fp.G.drone.x), Math.round(__fp.G.drone.y)]"))
        await pg.mouse.move(195, 500); await pg.mouse.down(); await pg.mouse.move(195, 420, steps=4); await pg.evaluate("__fp.advance(2)"); await pg.mouse.up()
        print("after a 2 s drag up:", await pg.evaluate("[Math.round(__fp.G.drone.x), Math.round(__fp.G.drone.y)]"))
        # drop probes with the buttons
        await pg.click('[data-tool="sonar"]')
        await pg.evaluate("() => { __fp.G.drone.x += 500; __fp.advance(1); }")
        await pg.click('[data-tool="census"]')
        await pg.evaluate("__fp.advance(5); __fp.snapCam()"); await pg.wait_for_timeout(2500)
        print("probes", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/gd-2-probes.png")
        await pg.mouse.click(390 - 80, 130); await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT + "/gd-3-bigmap.png")
        await pg.mouse.click(390 - 150, 130); await pg.wait_for_timeout(300)
        # go to a tower: the drone's own pulse finds it, the button reads it
        name = await pg.evaluate(GO, 0)
        await pg.evaluate("__fp.snapCam()"); await pg.wait_for_timeout(2500)
        print("at tower", name, json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/gd-4-tower.png")
        await pg.click("#act"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "/gd-5-read.png")
        # feed the tower: grab a creature, drop the wrong one (refused), then the one it wants (sealed)
        res = await pg.evaluate("""() => { const G = __fp.G, sim = __fp.sim, ts = G.tiles.filter(t => t.tower), t = ts[0], out = [];
          const small = (f) => !f.dead && EcologySim.bodyLen(sim, f) < sim.cfg.size * 1.5, want = t.tower.want, other = sim.speciesRT.findIndex((s, i) => i !== want && sim.fish.some(f => f.sp === i && small(f)));
          const put = (sp) => { const f = sim.fish.find(f => f.sp === sp && small(f)); if (f) { f.x = G.drone.x; f.y = G.drone.y; f.vx = f.vy = 0; } return !!f; };
          out.push('want ' + want + ' other ' + other);
          const n0 = sim.fish.filter(f => !f.dead).length;
          out.push(put(other)); __fp.grabOrDrop(); out.push('carry ' + (G.carry && G.carry.sp) + ' alive ' + (sim.fish.filter(f => !f.dead).length - n0));
          const h0 = G.health; __fp.grabOrDrop(); out.push('wrong drop: carry ' + G.carry + ' health ' + h0 + '->' + G.health + ' sealed ' + t.tower.sealed);
          out.push(put(want)); __fp.grabOrDrop(); out.push('carry ' + (G.carry && G.carry.sp)); __fp.grabOrDrop(); out.push('right drop: carry ' + G.carry + ' sealed ' + t.tower.sealed + ' count ' + G.sealed); return out; }""")
        print("feed:", res)
        await pg.screenshot(path=OUT + "/gd-6-fed.png")
                # wake what the second tower holds, beside the drone, and look
        await pg.evaluate(GO, 1)
        await pg.evaluate("""() => { const G = __fp.G; G.omens = G.omens.filter(o => o.lin === G.tiles.filter(t => t.tower)[1].tower.lin); __fp.wake(); G.maw.x = G.drone.x + 200; G.maw.y = G.drone.y - 60; G.maw.def = Object.assign({}, G.maw.def, { speed: 3, target: 'outpost' }); __fp.advance(3.4); __fp.snapCam(); }""")
        await pg.wait_for_timeout(2500)
        print("awake", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/gd-7-awake.png")
        res = await pg.evaluate("""() => { const G = __fp.G, L = __fp.LINEAGES, out = []; G.energy = 60; for (let n = 1; n < 3; n++) { const t = G.tiles.filter(t => t.tower)[n]; G.drone.x = t.x - 100; G.drone.y = t.y; out.push(__fp.fileClaim(t, t.tower.lin, L[t.tower.lin].seal)); } return out; }""")
        print("sealing the rest:", res)
        await pg.wait_for_timeout(2600); await pg.evaluate("__fp.advance(1)"); await pg.wait_for_timeout(600)
        print("end", json.dumps(await pg.evaluate(ST)))
        await pg.screenshot(path=OUT + "/gd-8-end.png")
        print("errors:", errs)
        await b.close()

asyncio.run(main())
