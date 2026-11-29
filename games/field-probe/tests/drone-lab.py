"""Drone Lab (drone-lab.html): the five drones, each with its own sense, reaction, hands. Run: python3 games/field-probe/tests/drone-lab.py /tmp/dl"""
import asyncio, json, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dl"
PAGE = next((a for a in sys.argv[2:] if a.startswith("file:") or a.startswith("http")), "file:///home/claude/interactions_library/games/field-probe/drone-lab.html")
# put a ring of creatures round the drone: a few small and a few big, so every sense has something to find
SET = """() => { const G = __fp.G, sim = __fp.sim, d = G.drone, out = { n: 0 };
  const small = sim.fish.filter(f => !f.dead && EcologySim.bodyLen(sim, f) < sim.cfg.size * 1.1), big = sim.fish.filter(f => !f.dead && EcologySim.bodyLen(sim, f) > sim.cfg.size * 1.4 && EcologySim.bodyLen(sim, f) < sim.cfg.size * 3);
  const put = (f, r, a) => { f.x = d.x + Math.cos(a) * r; f.y = d.y + Math.sin(a) * r; f.vx = f.vy = 0; out.n++; };
  small.slice(0, 8).forEach((f, i) => put(f, 90 + i * 40, d.ang + (i - 4) * 0.25)); big.slice(0, 4).forEach((f, i) => put(f, 300 + i * 60, d.ang + (i - 2) * 0.5)); out.small = small.length; out.big = big.length; return out; }"""
ST = """() => { const G = __fp.G; return { kind: __fp.LAB.kind, lit: G.pinged.size, carry: G.carry ? G.carry.sp : null, drone: [Math.round(G.drone.x), Math.round(G.drone.y)], droneOk: __fp.Garden3D.droneOk }; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type in ("error", "warning") and "TUNNEL" not in m.text and "GPU" not in m.text and "WebGL" not in m.text else None)
        await pg.goto(PAGE, wait_until="load", timeout=120000)
        await pg.wait_for_function("window.__fp && __fp.G && __fp.Garden3D.droneOk", timeout=180000)
        await pg.evaluate("__fp.snapCam()"); await pg.wait_for_timeout(1500)
        for k in ["watcher", "shell", "servitor", "warden", "lancer"]:
            await pg.click(f'.lb[data-k="{k}"]'); await pg.wait_for_timeout(300)
            await pg.evaluate("__fp.G.drone.ang = 0"); await pg.evaluate("__fp.G.drone.vx = 0")
            print(k, "set", json.dumps(await pg.evaluate(SET)))
            await pg.evaluate("__fp.advance(0.1)")
            if k == "watcher": await pg.evaluate("__fp.advance(3.5)")
            if k == "shell": await pg.evaluate("__fp.advance(2.5)")
            if k in ("servitor", "warden"): await pg.evaluate("__fp.advance(1.5)")
            if k == "lancer":
                await pg.evaluate("__fp.labAct(true)"); await pg.evaluate("__fp.advance(1.2)")
            await pg.wait_for_timeout(600)
            print(k, "sensed", json.dumps(await pg.evaluate(ST)))
            await pg.screenshot(path=f"{OUT}/dl-{k}-1.png")
            # the hands
            if k in ("watcher", "warden"):
                await pg.evaluate("__fp.labAct(true)"); print(k, "grab", json.dumps(await pg.evaluate(ST))); await pg.evaluate("__fp.labAct(true)"); print(k, "drop", json.dumps(await pg.evaluate(ST)))
            if k in ("shell", "servitor"):
                await pg.evaluate("__fp.labAct(true)"); await pg.evaluate("__fp.advance(0.5)"); await pg.wait_for_timeout(500)
                await pg.screenshot(path=f"{OUT}/dl-{k}-2.png")
            if k == "lancer": await pg.evaluate("__fp.labAct(false)")
        await pg.keyboard.down("d"); await pg.evaluate("__fp.advance(1)"); await pg.keyboard.up("d")
        # feedback: arms and effects mid-action, for each kind
        for k in ["watcher", "shell", "servitor", "warden", "lancer"]:
            await pg.click(f'.lb[data-k="{k}"]'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fp.G.drone.ang = 0"); await pg.evaluate(SET); await pg.evaluate("__fp.advance(0.4)")
            arms = await pg.evaluate("(() => { const r = __fp.Garden3D.D.rig; return r.arms.length; })()")
            if k == "lancer": await pg.evaluate("__fp.labAct(true)")
            else: await pg.evaluate("__fp.labAct(true)")
            await pg.evaluate("__fp.advance(0.35)"); await pg.wait_for_timeout(250)
            print(k, "arms", arms, "fx", await pg.evaluate("[__fp.LAB.fx.length, __fp.LAB.rings.length, __fp.LAB.marks.length]"))
            await pg.screenshot(path=f"{OUT}/dl-fx-{k}.png")
            if k == "lancer": await pg.evaluate("__fp.labAct(false)")
            if k in ("watcher", "warden"): await pg.evaluate("__fp.labAct(true)")
        # auto move: it flies itself, and a key takes over
        for k in ["watcher", "warden", "lancer"]:
            await pg.click(f'.lb[data-k="{k}"]'); p0 = await pg.evaluate("[__fp.G.drone.x, __fp.G.drone.y]")
            await pg.click("#labauto"); await pg.evaluate("__fp.advance(8)"); p1 = await pg.evaluate("[__fp.G.drone.x, __fp.G.drone.y]")
            print(k, "auto moved", round(((p1[0]-p0[0])**2 + (p1[1]-p0[1])**2) ** 0.5), "units")
            await pg.click("#labauto")
        await pg.screenshot(path=OUT + "/dl-auto.png")
        print("errors:", errs)
        await b.close()
asyncio.run(main())
