"""Mechanics Lab: a scripted solver for each mode, to check each can be won. python3 tests/mechanics-solve.py [ids...]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
ONLY = sys.argv[1:]
JS_HELP = """
window.__S = {
  M: () => __fp.getM(), G: () => __fp.G, d: () => __fp.G.drone,
  live: () => __fp.sim.fish.filter(f => !f.dead && !f.hidden && !f.guest),
  go(x, y) { const d = __fp.G.drone; d.x = x; d.y = y; d.vx = d.vy = 0; },
  click(label) { const b = [...document.querySelectorAll('#mbtns .mb')].find(b => b.textContent.startsWith(label) && !b.disabled); if (b) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; } return false; },
  stat: () => document.getElementById('mstat').textContent,
  done: () => { const m = __fp.getM(); return m.done ? (m.done.win ? 'WIN ' : 'LOSE ') + m.done.text : null; },
};"""
async def run(pg, mid, body, secs=200):
    await pg.evaluate(f"__fp.startMode('{mid}')")
    res = await pg.evaluate("async () => { " + body + " }")
    for i in range(secs * 5):
        dn = await pg.evaluate("__S.done()")
        if dn: break
        await pg.evaluate("__S.tickFn && __S.tickFn(); __fp.advance(0.2)")
    dn = await pg.evaluate("__S.done()"); st = await pg.evaluate("__S.stat()")
    await pg.evaluate("__S.tickFn = null")
    return dn or ("UNFINISHED · " + st)

SOLVE = {
 "case": ("__S.tickFn = () => { const M = __S.M(); if (M.cases.length === 3) { if (!M.solvedOnce) { M.cases.forEach(c => c.pick = c.eater); M.bk = null; M.solvedOnce = 1; } __S.click('CHECK'); } };", 300),
 "web": ("__S.tickFn = () => { const L = __S.live(), h = L.filter(f => f.target && !f.target.dead).sort((a,b) => Math.hypot(a.x-__S.d().x,a.y-__S.d().y) - Math.hypot(b.x-__S.d().x,b.y-__S.d().y))[0]; if (h) { const d = __S.d(); d.x += (h.x - d.x) * 0.3; d.y += (h.y - d.y) * 0.3; } };", 400),
 "recap": ("__S.tickFn = () => { const M = __S.M(); const L = __S.live().filter(f => f.sp === M.sp); if (M.phase === 1) { const f = L.find(f => !M.marked.has(f)); if (f) { __S.go(f.x, f.y); __S.click('MARK'); } if (M.marked.size >= 14) __S.click('DONE'); } else if (M.phase === 3) { if (M.s2.size >= 14) { const L2 = __S.live().filter(f => f.sp === M.sp); console.warn('mode recap dbg marked ' + M.marked.size + ' alive marked ' + [...M.marked].filter(f => !f.dead && __fp.sim.fish.includes(f)).length + ' s2 ' + M.s2.size + ' rec ' + [...M.s2].filter(f => M.marked.has(f)).length + ' N ' + L2.length); __S.click('ESTIMATE'); return; } const f = L.filter(f => !M.s2.has(f))[Math.floor(Math.random() * L.length)] || L.find(f => !M.s2.has(f)); if (f) { __S.go(f.x, f.y); __S.click('SAMPLE'); } } };", 200),
 "triage": ("__S.tickFn = () => { const L = __S.live(), p = L.filter(f => f.caught).concat(L.filter(f => L.some(h => h.target === f))); if (p[0]) __S.go(p[0].x, p[0].y); };", 100),
 "escort": ("__S.tickFn = () => { const M = __S.M(), d = __S.d(), f = M.flock.filter(f => !f.dead && !f.home); if (!f.length) return; const cx = f.reduce((a, q) => a + q.x, 0) / f.length, cy = f.reduce((a, q) => a + q.y, 0) / f.length, back = Math.hypot(cx - d.x, cy - d.y); const dx = M.dest.x - d.x, dy = M.dest.y - d.y, m = Math.hypot(dx, dy) || 1, step = back > 200 ? 0 : 22; d.x += dx / m * Math.min(step, m); d.y += dy / m * Math.min(step, m); };", 200),
 "decline": ("__S.tickFn = () => { const M = __S.M(); if (!M.sus) return; const best = M.sus.slice().sort((a,b) => (M.ev[b]*5+M.near[b]) - (M.ev[a]*5+M.near[a]))[0]; const v = __S.live().filter(f => f.sp === M.sp)[0]; if (v) __S.go(v.x, v.y); if (M.t > 40 || M.ev[best] >= 2) __S.click('ACCUSE ' + __fp.MODES && document.querySelector('#mbtns .mb') ? [...document.querySelectorAll('#mbtns .mb')].find(b => b.textContent.endsWith(__fp.getM && '') )?.textContent || '' : ''); if (M.t > 40 || M.ev[best] >= 2) { const name = [...document.querySelectorAll('#mbtns .mb')].map(b => b.textContent).sort((a, b) => 0)[M.sus.indexOf(best)]; __S.click(name); } };", 200),
 "guide": ("__S.tickFn = () => { const M = __S.M(), L = __S.live(); const f = L[Math.floor(Math.random() * L.length)]; if (M.t - M.last > 1.3) { __S.go(f.x - 100, f.y); __S.d().ang = 0; __S.click('SNAP'); } };", 200),
 "tracks": ("__S.tickFn = () => { const M = __S.M(), p = M.trail[0], d = __S.d(); const q = M.trail.find(q => Math.hypot(q.x - d.x, q.y - d.y) < 300 && q.t > (M.lastT || 0)) || p; M.lastT = q.t; __S.go(d.x + (q.x - d.x) * 0.4, d.y + (q.y - d.y) * 0.4); };", 200),
 "tri": ("__S.tickFn = () => { const M = __S.M(), d = __S.d(); if (M.beacons.length < 3 && M.used < 6) { __S.go(d.x + 400 * (M.used % 2 ? 1 : -1), d.y + 300 * (M.used > 1 ? 1 : 0)); __S.click('DROP'); return; } const B = M.beacons; if (B.length >= 3) { let bx = d.x, by = d.y, best = 1e9; for (let i = 0; i < 400; i++) { const x = d.x + (Math.random() - .5) * 3000, y = d.y + (Math.random() - .5) * 3000; const e = B.reduce((a, b) => a + Math.abs(Math.hypot(x - b.x, y - b.y) - b.r), 0); if (e < best) { best = e; bx = x; by = y; } } d.x += (bx - d.x) * 0.5; d.y += (by - d.y) * 0.5; } };", 200),
 "nursery": ("__S.tickFn = () => { const M = __S.M(); const L = __S.live(); const t = M.kids.filter(f => !f.dead && L.some(h => h.target === f))[0] || M.kids.find(f => !f.dead); if (t) { __S.go(t.x, t.y); if (M.covers.length < 3 && (M.t > 5 * (M.covers.length + 1))) __S.click('DROP'); } };", 120),
 "home": ("__S.tickFn = () => { const M = __S.M(), G = __S.G(); if (!M.strays) return; if (G.carry) { const s = M.strays.find(s => s.f === G.carry.f); const r = G.regions.filter(r => r.res.some(q => q.sp === s.sp)).sort((a,b) => Math.hypot(a.x-__S.d().x,a.y-__S.d().y)-Math.hypot(b.x-__S.d().x,b.y-__S.d().y))[0]; if (r) { __S.go(r.x, r.y); __fp.labAct(true); } return; } const s = M.strays.find(s => !s.done); if (s) { __S.go(s.f.x, s.f.y); __fp.labAct(true); } };", 200),
 "loop": ("__S.tickFn = () => { const M = __S.M(); if (M.knows) __S.go(M.spot.x, M.spot.y); };", 300),
 "shy": ("__S.tickFn = () => { const M = __S.M(), f = M.tg, d = __S.d(), r = Math.hypot(f.x-d.x,f.y-d.y); if (r > 250) { const k = Math.min(18, r - 240); d.x += (f.x - d.x) / r * k; d.y += (f.y - d.y) / r * k; d.vx = d.vy = 0; } };", 200),
 "decoy": ("__S.tickFn = () => { const M = __S.M(), h = M.h, d = __S.d(); if (!h) return; const dx = h.x - M.n.x, dy = h.y - M.n.y, m = Math.hypot(dx, dy) || 1; __S.go(h.x + dx / m * 300, h.y + dy / m * 300); };", 200),
 "imp": ("__S.tickFn = () => { const M = __S.M(); if (M.t > 5 && !M.tried) { M.tried = 1; __fp.getMode().tap(M, M.imp); } };", 60),
 "ping": ("__S.tickFn = () => { const M = __S.M(); const L = __S.live(); const f = L.find(f => M.want.includes(f.sp) && !M.got.has(f.sp)); if (f) { __S.go(f.x, f.y); __S.click('PING'); } };", 100),
 "predict": ("__S.tickFn = () => { const M = __S.M(); if (M.r && !M.r.pick) { const i = M.r.c.indexOf(M.r.h.target); const L = 'ABC'; __S.click(L[Math.max(0, i)]); } else if (!M.r) { const h = __S.live().filter(f => f.target && !f.target.dead)[0]; if (h) __S.go(h.x - 200, h.y); } };", 400),
 "lineage": ("__S.tickFn = () => { const M = __S.M(); if (M.fail) return; if (M.lens) { __S.click(__fp.getM && (window.orderOfX || ((sp) => '')) && document.querySelector('#mbtns') ? ([...document.querySelectorAll('#mbtns .mb')].find(b => b.textContent === M.ords.find(o => true) && false) || {}).textContent || '' : ''); } };", 10),
 "transect": ("__S.tickFn = () => { const M = __S.M(), d = __S.d(); if (!M.on) __S.go(M.A.x, M.A.y); else if (!M.end) { const k = Math.min(1, M.prog + 0.02); __S.go(M.A.x + (M.B.x - M.A.x) * k, M.A.y + (M.B.y - M.A.y) * k); } else { const c = {}; for (const f of __S.live()) c[f.sp] = (c[f.sp] || 0) + 1; const t = +Object.keys(c).sort((a,b) => c[b]-c[a])[0]; [...document.querySelectorAll('#mbtns .mb')].find(b => b.textContent === M.truth_name)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } };", 200),
 "calls": ("__S.tickFn = () => { const M = __S.M(); if (M.t - M.last > 3.2) __S.click(M.callOf(M.sp)); };", 160),
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 390, "height": 844}); errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.text[:240]) if m.type == "warning" and "mode" in m.text else None)
        await pg.goto("file:///home/claude/interactions_library/games/field-probe/mechanics.html", wait_until="load", timeout=120000)
        await pg.wait_for_function("window.__fp && __fp.G && __fp.Garden3D.droneOk", timeout=180000)
        await pg.evaluate(JS_HELP)
        # helpers needing page names
        await pg.evaluate("""() => { window.__nameOf = (sp) => __fp.sim.speciesRT[sp].name || __fp.sim.speciesRT[sp].key; }""")
        for mid, (body, secs) in SOLVE.items():
            if ONLY and mid not in ONLY: continue
            if mid == "lineage":
                body = "__S.tickFn = () => { const M = __S.M(); if (M.fail || !M.lens) { const L = __S.live().filter(f => M.ords && M.ords.includes(window.__ord(f.sp)) && !Object.values(M.ex).includes(f.sp) && !M.right.has(f.sp) && !M.batch.some(b => b.sp === f.sp)); if (L[0]) __S.go(L[0].x, L[0].y); return; } __S.click(window.__ord(M.lens.sp).toUpperCase()); };"
                secs = 200
                await pg.evaluate("() => { window.__ord = (sp) => { const k = __fp.sim.speciesRT[sp].key; const r = (window.ES || EcologySpecies).SPECIES.find(s => s.key === k); return (r && r.order) || ''; }; }")
            if mid == "transect":
                body = body.replace("b.textContent === M.truth_name", "b.textContent === __nameOf(M.truth)")
            if mid == "decline":
                body = "__S.tickFn = () => { const M = __S.M(); if (!M.sus) return; const v = __S.live().filter(f => f.sp === M.sp)[0]; if (v) __S.go(v.x + 150, v.y); const sc = (k) => M.ev[k] * 6 + M.chase[k] * 3 + M.near[k] * 0.2, best = M.sus.slice().sort((a,b) => sc(b) - sc(a))[0]; if (M.t > 60 || M.ev[best] >= 2 || M.chase[best] >= 4) { console.warn('mode decline dbg X ' + M.X + ' ' + JSON.stringify(M.sus.map(k => [k, M.ev[k], M.chase[k], M.near[k]]))); __S.click('ACCUSE ' + __nameOf(best)); } };"
            if mid == "predict":
                body = "__S.tickFn = () => { const M = __S.M(); if (M.r && !M.r.pick) { const i = Math.max(0, M.r.c.indexOf(M.r.h.target)); __S.click('ABC'[i] + ' '); } else if (!M.r) { const d = __S.d(), h = __S.live().filter(f => f.target && !f.target.dead && f.target.sp !== f.sp).sort((a,b)=>Math.hypot(a.x-d.x,a.y-d.y)-Math.hypot(b.x-d.x,b.y-d.y))[0]; if (h) __S.go(h.x - 150, h.y); } };"
            n0 = len(errs)
            r = await run(pg, mid, body, secs)
            print(f"{mid:9s} {r[:120]}  {errs[n0:][:2]}")
        print("errors", len(errs)); await b.close()
asyncio.run(main())
