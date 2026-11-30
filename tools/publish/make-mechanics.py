D = "/home/claude/interactions_library/games/field-probe/"
s = open(D + "drone-lab.html").read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70]); s = s.replace(a, b)
rep('const GKEY = "field-probe-lab-v1";', 'const GKEY = "field-probe-mech-v1";')
s = s.replace("<title>Drone Lab · ", "<title>Mechanics Lab · ", 1)
rep('<small id="dayLbl">DRONE LAB</small>', '<small id="dayLbl">MECHANICS LAB</small>')
rep("</style>", '''#mini { display: none !important; } #fixed, #fixed + small, div:has(> #fixed) { display: none !important; }
#tick { top: calc(var(--safe-t) + 168px) !important; right: 16px !important; }
#hint { bottom: calc(206px + env(safe-area-inset-bottom)) !important; }
#mhud { position: fixed; z-index: 6; left: 10px; right: 10px; top: calc(var(--safe-t) + 68px); background: var(--t8-panel); border: 1px solid var(--t8-line-2); border-radius: 12px; padding: 8px 10px; display: grid; grid-template-columns: 1fr auto; gap: 4px 10px; align-items: start; }
#mname { font: 500 11px 'Martian Mono', monospace; letter-spacing: .1em; color: var(--t8-accent); }
#mstat { grid-column: 1; font: 400 10px 'IBM Plex Mono', monospace; letter-spacing: .1em; color: var(--t8-ink); text-transform: uppercase; line-height: 1.4; }
#mstat.win { color: var(--t8-loop); } #mstat.lose { color: var(--t8-rec); }
#mopen { grid-column: 2; grid-row: 1 / span 2; min-width: 72px; height: 44px; border-radius: 10px; border: 1px solid var(--t8-line-4); background: transparent; color: var(--t8-ink); font: 600 10px 'IBM Plex Mono', monospace; letter-spacing: .2em; }
#mpanel { grid-column: 1 / span 2; border-top: 1px solid var(--t8-line-1); padding-top: 4px; max-height: 108px; overflow: auto; }
.pr { font: 400 9px 'IBM Plex Mono', monospace; letter-spacing: .08em; color: var(--t8-ink); text-transform: uppercase; padding: 2px 0; display: flex; align-items: center; gap: 6px; } .pr.dim { color: var(--t8-ink-2); } .pr b { color: var(--t8-accent); font-weight: 500; } .pr img { height: auto; }
#mbtns { position: fixed; z-index: 6; left: 8px; right: 8px; bottom: calc(148px + env(safe-area-inset-bottom)); display: flex; flex-wrap: wrap; gap: 6px; }
.mb { flex: 1 1 30%; min-height: 44px; border-radius: 10px; border: 1px solid var(--t8-accent); background: var(--t8-bar); color: var(--t8-accent); font: 600 10px 'IBM Plex Mono', monospace; letter-spacing: .14em; padding: 4px 6px; }
.mb.on { background: var(--t8-accent); color: var(--t8-on-signal); } .mb:disabled { opacity: .35; }
#mbrief { position: fixed; z-index: 7; left: 16px; right: 16px; top: 38%; background: var(--t8-panel); border: 1px solid var(--t8-line-3); border-radius: 18px; padding: 16px; font: 400 12px/1.5 'IBM Plex Mono', monospace; color: var(--t8-ink); }
#mbrief::after { content: "TAP TO CLOSE"; display: block; margin-top: 10px; font-size: 9px; letter-spacing: .24em; color: var(--t8-ink-2); }
#mpick { position: fixed; z-index: 9; inset: 0; background: var(--t8-ground); overflow: auto; padding: calc(var(--safe-t) + 16px) 14px 40px; }
#mpick h2 { font: 400 15px 'Martian Mono', monospace; letter-spacing: .12em; margin: 0 0 4px; color: var(--t8-ink); }
#mpick p { font: 400 10px 'IBM Plex Mono', monospace; letter-spacing: .1em; color: var(--t8-ink-2); margin: 0 0 14px; text-transform: uppercase; }
#mclose { position: absolute; right: 14px; top: calc(var(--safe-t) + 10px); height: 44px; min-width: 72px; border-radius: 10px; border: 1px solid var(--t8-line-4); background: transparent; color: var(--t8-ink); font: 600 10px 'IBM Plex Mono', monospace; letter-spacing: .2em; }
.mcard { display: block; width: 100%; text-align: left; background: var(--t8-panel); border: 1px solid var(--t8-line-2); border-radius: 12px; padding: 12px; margin: 0 0 8px; color: var(--t8-ink); }
.mcard b { display: block; font: 500 12px 'Martian Mono', monospace; letter-spacing: .08em; color: var(--t8-accent); }
.mcard small { display: block; font: 400 9px 'IBM Plex Mono', monospace; letter-spacing: .2em; color: var(--t8-ink-2); text-transform: uppercase; margin: 3px 0 6px; }
.mcard span { font: 400 11px/1.45 'IBM Plex Mono', monospace; color: var(--t8-ink); }
</style>''')
rep('<nav id="labbar">', '''<div id="mhud" hidden><div id="mname"></div><button id="mopen" aria-label="Choose a mechanic">MODES</button><div id="mstat"></div><div id="mpanel" hidden></div></div>
<div id="mbtns" hidden></div>
<div id="mbrief" hidden></div>
<div id="mpick" hidden><button id="mclose">CLOSE</button><h2>MECHANICS LAB</h2><p>Twenty small games on the same garden · pick one, play it, judge it</p><div id="mpicklist"></div></div>
<nav id="labbar">''')
MODES = open(D + "lib/mechanics-modes.src.js").read()
rep("/* auto move: the drone flies itself", MODES + "\n/* auto move: the drone flies itself")
rep("  autoMove(); autoUse(dt); stepDrone(dt); stepLab(dt); labFx(dt);", "  autoMove(); autoUse(dt); stepDrone(dt); stepLab(dt); labFx(dt); stepMode(dt);")
rep("  if (!G.dive) { labOverlay(P, zd); labDrawFx(P, zd); }", "  if (!G.dive) { labOverlay(P, zd); labDrawFx(P, zd); drawMode(); }")
rep("  if (!G || G.over || !a || !b) return;\n  const bySonar", "  if (!G || G.over || !a || !b) return;\n  if (MODE && MODE.meal && M && !M.done) { try { MODE.meal(M, a, b); } catch (e) { console.warn('mode meal', e); } }\n  const bySonar")
rep("  const d = G.drone, R = GUARD[LAB.kind];", "  if (MODE && MODE.noGuard && M && !M.done) return;\n  const d = G.drone, R = (MODE && MODE.guardR) || GUARD[LAB.kind];")
rep("nearFish = sim.fish.filter((f) => !f.dead && !f.hidden", "nearFish = sim.fish.filter((f) => !(MODE && MODE.hide && MODE.hide(f)) && !f.dead && !f.hidden")
rep("function labReveal(f, a) {", "function labReveal(f, a) { if (MODE && MODE.hide && MODE.hide(f)) return;")
rep("function tapAt(e) {\n  if (!G || G.over || G.dive) return;", "function tapAt(e) {\n  if (!G || G.over || G.dive) return;\n  if (MODE && MODE.tap && M && !M.done) { const f = fishAtScreen(e.clientX, e.clientY, 46); if (MODE.tap(M, f)) return; }")
rep('if (G && !G.dive && !G.over) { h.textContent = G.carry ?', 'if (G && !G.dive && !G.over) { if (MODE) { h.textContent = G.carry ? "CARRYING " + nameOf(G.carry.sp) : KIND().name + " · " + KIND().act; return; } h.textContent = G.carry ?')
rep('newDay(); setKind(LAB.kind); requestAnimationFrame(frame); });', 'newDay(); setKind(LAB.kind); buildPicker(); $("mpick").hidden = false; requestAnimationFrame(frame); });')
rep("window.__fp = { armPose,", "window.__fp = { MODES, startMode, getM: () => M, getMode: () => MODE, fishAtScreen, armPose,")
open(D + "mechanics.html", "w").write(s)
import re; open("/tmp/mech-check.js", "w").write(re.findall(r"<script>(.*?)</script>", s, re.S)[-1])
print("ok")
