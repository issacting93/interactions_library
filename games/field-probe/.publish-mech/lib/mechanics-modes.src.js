
/* ---------- mechanics: twenty small games on the same garden, to try one after another ---------- */
let MODE = null, M = null;
const rel = (f) => EcologySim.bodyLen(sim, f) / sim.cfg.size;
const live = () => sim.fish.filter((f) => !f.dead && !f.hidden && !f.guest);
const dD = (f) => Math.hypot(f.x - G.drone.x, f.y - G.drone.y);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const eats = (a, b) => { try { const r = sim.hooks.eats ? sim.hooks.eats(a, b) : undefined; if (r !== undefined) return !!r; } catch (e) {} const s = SP()[a.sp]; return !!(s && s.preySet && s.preySet.has(b.sp)); };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const countBy = () => { const c = {}; for (const f of live()) c[f.sp] = (c[f.sp] || 0) + 1; return c; };
const mmss = (t) => { t = Math.max(0, Math.floor(t)); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
const thumbImg = (sp, w) => { const u = wantThumb(sp, (w || 60) * 2, Math.round((w || 60) * 0.75)); return u ? `<img alt="" src="${u}" style="width:${w || 60}px">` : ""; };
const cx0 = () => FIELD.W / 2;
function place(f, x, y) { f.x = x; f.y = y; f.vx = f.vy = 0; if (f.chain) for (let k = 0; k < f.chain.length; k += 2) { f.chain[k] = x - Math.cos(f.ang || 0) * k * 4; f.chain[k + 1] = y - Math.sin(f.ang || 0) * k * 4; } }
function spotAt(r0, r1, from) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (FIELD.R - 300), x = cx0() + Math.cos(a) * r, y = cx0() + Math.sin(a) * r, dd = Math.hypot(x - from.x, y - from.y); if (dd >= r0 && dd <= r1) return { x, y }; } return { x: cx0(), y: cx0() }; }
function spawnNear(sp, x, y, n, r) { const out = []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = Math.random() * (r || 120); const f = EcologySim.spawnAt(sim, sp, x + Math.cos(a) * q, y + Math.sin(a) * q); if (f) out.push(f); } return out; }
function finish(win, text) { if (M.done) return; M.done = { win, text }; say((win ? "SOLVED · " : "NOT THIS TIME · ") + text); setBtns([{ label: "AGAIN", fn: () => startMode(MODE.id) }, { label: "NEXT MODE", fn: () => startMode(MODES[(MODES.indexOf(MODE) + 1) % MODES.length].id) }]); drawHud(true); }
function setBtns(list) { const el = $("mbtns"); el.innerHTML = ""; for (const b of list || []) { const x = document.createElement("button"); x.className = "mb" + (b.on ? " on" : ""); x.innerHTML = b.label; x.disabled = !!b.off; x.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); if (!x.disabled) b.fn(); }); el.appendChild(x); } el.hidden = !(list && list.length); }
function btns(key, list) { if (M.bk === key) return; M.bk = key; setBtns(list); }
// drawing on the ground and at the screen's edge
function gRing(x, y, r, col, dash, w, fill) { const q = ringPts(x, y, r, gz()); if (!q) return; ctx.save(); if (fill) { ctx.fillStyle = fill; ringPath(q); ctx.fill(); } ctx.strokeStyle = col; ctx.lineWidth = w || 1.2; if (dash) ctx.setLineDash(dash); ringPath(q); ctx.stroke(); ctx.restore(); }
function gText(x, y, t, col, z) { const q = project(x, y, z == null ? gz() : z); if (!q) return; ctx.save(); ctx.font = "500 9px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(22,22,24,.8)"; ctx.strokeText(t, q[0], q[1]); ctx.fillStyle = col || "#ECE8DE"; ctx.fillText(t, q[0], q[1]); ctx.restore(); }
function gLine(a, b, col, dash, w) { const p = project(a.x, a.y, gz()), q = project(b.x, b.y, gz()); if (!p || !q) return; ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w || 1.2; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.restore(); }
function edge(x, y, col, label) {   // a point off the screen gets an arrow at the edge, pointing to it
  const q = project(x, y, gz()), W = innerWidth, H = innerHeight, m = 26; if (q && q[0] > m && q[0] < W - m && q[1] > 120 && q[1] < H - 230) return;
  const d = G.drone, a = Math.atan2(y - d.y, x - d.x), c = P0(), ang = q ? Math.atan2(q[1] - c[1], q[0] - c[0]) : a; const ex = Math.cos(ang), ey = Math.sin(ang);
  const t = Math.min((ex > 0 ? (W - m - c[0]) : (c[0] - m)) / Math.max(1e-3, Math.abs(ex)), (ey > 0 ? (H - 230 - c[1]) : (c[1] - 120)) / Math.max(1e-3, Math.abs(ey)));
  const px = c[0] + ex * t, py = c[1] + ey * t; ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
  if (label) { ctx.save(); ctx.font = "500 8px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.fillStyle = col; ctx.fillText(label + " · " + Math.round(Math.hypot(x - d.x, y - d.y)), px - ex * 22, py - ey * 14 + 3); ctx.restore(); }
}
const P0 = () => project(G.drone.x, G.drone.y, gz()) || [innerWidth / 2, innerHeight / 2];
function markHunters(r, col) { for (const f of live()) if ((f.target && !f.target.dead) && dD(f) < r) markAdd(f, col || "255,77,94", "", 0.25); }
const behOf = (f) => f.holding ? "CATCHING" : f.gulp > 0.2 ? "FEEDING" : f.target && !f.target.dead ? "HUNTING" : f.dashT > 0 ? "FLEEING" : f.full > 0 ? "RESTING" : "SWIMMING";
function smallKinds(min) { const c = countBy(); return Object.keys(c).map(Number).filter((sp) => c[sp] >= (min || 4) && live().some((f) => f.sp === sp && rel(f) < 1.2)); }
function eaterOf(preySp, present) { const prey = live().find((f) => f.sp === preySp); if (!prey) return null; const kinds = [...new Set(live().map((f) => f.sp))].filter((sp) => sp !== preySp && (!present || present.includes(sp))); return shuffle(kinds).find((sp) => { const a = live().find((f) => f.sp === sp); return a && eats(a, prey); }) ?? null; }
function regionOf(x, y) { let best = null, bd = 1e9; for (const g of G.regions) { const dd = Math.hypot(g.x - x, g.y - y); if (dd < bd) { bd = dd; best = g; } } return best; }

const MODES = [
/* 1 */ { id: "case", name: "CASE FILE", from: "Return of the Obra Dinn", kind: "watcher", noGuard: true, view: 380,
  brief: "Three creatures vanish somewhere in the garden. Fly to each set of remains and name who took it from three suspects. Your answers are only checked three at a time, so you never learn which one was wrong.",
  setup(M) { M.cases = []; M.tries = 0; },
  meal(M, a, b) { if (M.cases.length >= 3 || M.t < 1) return; const others = [...new Set(live().filter((f) => f.sp !== a.sp && f.sp !== b.sp && dist(f, b) < 1100).sort((p, q) => dist(p, b) - dist(q, b)).map((f) => f.sp))].slice(0, 2); if (others.length < 2) return;
    M.cases.push({ x: b.x, y: b.y, prey: b.sp, eater: a.sp, sus: shuffle([a.sp, ...others]), pick: null }); ringAdd(b.x, b.y, 160, "255,77,94", 1.2, 2); say("REMAINS · A " + nameOf(b.sp) + " HAS VANISHED"); },
  step(M) { const d = G.drone; M.at = M.cases.find((c) => Math.hypot(c.x - d.x, c.y - d.y) < 240) || null; const all = M.cases.length === 3 && M.cases.every((c) => c.pick != null);
    const check = { label: "CHECK ALL THREE", fn: () => { M.tries++; const n = M.cases.filter((c) => c.pick === c.eater).length; if (n === 3) finish(true, "ALL THREE RIGHT · " + M.tries + " CHECK" + (M.tries > 1 ? "S" : "")); else { say(n + " OF 3 RIGHT · IT WILL NOT SAY WHICH"); M.bk = null; } } };
    btns((M.at ? M.cases.indexOf(M.at) + ":" + M.at.pick : "-") + all, (M.at ? M.at.sus.map((sp) => ({ label: nameOf(sp), on: M.at.pick === sp, fn: () => { M.at.pick = sp; M.bk = null; } })) : []).concat(all ? [check] : [])); },
  status(M) { return M.cases.length < 3 ? "WAITING FOR DISAPPEARANCES · " + M.cases.length + " / 3" : M.at ? "AT REMAINS OF " + nameOf(M.at.prey) + " · WHO TOOK IT?" : M.cases.filter((c) => c.pick != null).length + " / 3 NAMED · FLY TO EACH ×"; },
  draw(M) { M.cases.forEach((c, i) => { gRing(c.x, c.y, 70, c.pick != null ? "rgba(91,227,154,.9)" : "rgba(255,77,94,.9)", [3, 4], 1.5); gText(c.x, c.y, "× " + (i + 1) + " " + nameOf(c.prey) + (c.pick != null ? " · " + nameOf(c.pick) + "?" : "")); edge(c.x, c.y, c.pick != null ? "#5BE39A" : "#FF4D5E", "× " + (i + 1)); }); } },

/* 2 */ { id: "web", name: "FOOD WEB", from: "Outer Wilds (the ship log)", kind: "watcher", noGuard: true, view: 440,
  brief: "No upgrades, only knowledge. Every meal you see near the drone adds a who-eats-whom link to the web. Kinds you have seen but not linked show as questions. Find six links.",
  setup(M) { M.links = new Map(); M.seen = new Set(); },
  meal(M, a, b) { if (dD(b) > 540) return; const k = a.sp + ">" + b.sp; if (M.links.has(k)) return; M.links.set(k, [a.sp, b.sp]); ringAdd(b.x, b.y, 130, "91,227,154", 1, 2); say("NEW LINK · " + nameOf(a.sp) + " EATS " + nameOf(b.sp)); if (M.links.size >= 6) finish(true, "SIX LINKS IN " + mmss(M.t)); },
  step(M) { for (const f of live()) if (dD(f) < 440) M.seen.add(f.sp); markHunters(700); },
  status(M) { return M.links.size + " / 6 LINKS · " + M.seen.size + " KINDS SEEN · RED BRACKETS ARE HUNTING"; },
  panel(M) { const linked = new Set(); for (const [a, b] of M.links.values()) { linked.add(a); linked.add(b); } const q = [...M.seen].filter((s) => !linked.has(s)).slice(0, 6);
    return [...M.links.values()].map(([a, b]) => `<div class="pr">${nameOf(a)} <b>→</b> ${nameOf(b)}</div>`).join("") + (q.length ? `<div class="pr dim">? ${q.map(nameOf).join(" · ")}</div>` : ""); } },

/* 3 */ { id: "recap", name: "MARK & RECAPTURE", from: "field ecology (Lincoln–Petersen)", kind: "shell", view: 300,
  brief: "How many of one kind live here? Mark a first sample, let them mix, then take a second sample and count how many carry marks. Population ≈ marked × second sample ÷ marked ones found again. Sample in different places the second time: if the marked ones have not mixed, the estimate comes out low. Within 30% wins.",
  setup(M) { const c = countBy(), ks = Object.keys(c).map(Number).filter((k) => c[k] >= 12); M.sp = ks.length ? shuffle(ks)[0] : +Object.keys(c).sort((a, b) => c[b] - c[a])[0]; M.phase = 1; M.marked = new Set(); M.s2 = new Set(); },
  step(M) { const take = () => { const got = live().filter((f) => f.sp === M.sp && dD(f) < 280); let n = 0; for (const f of got) { if (M.phase === 1) { if (!M.marked.has(f)) { M.marked.add(f); n++; } } else if (!M.s2.has(f)) { M.s2.add(f); n++; } } ringAdd(G.drone.x, G.drone.y, 280, "92,200,224", 0.8, 2); say(n ? "SAMPLED " + n : "NONE OF THEM WITHIN REACH"); M.bk = null; };
    for (const f of M.marked) if (!f.dead && dD(f) < 600) markAdd(f, "91,227,154", "", 0.25);
    if (M.phase === 2 && M.t - M.mix > 40) { M.phase = 3; M.bk = null; say("MIXED · TAKE THE SECOND SAMPLE ANYWHERE"); }
    const rec = [...M.s2].filter((f) => M.marked.has(f)).length;
    btns(M.phase + ":" + M.marked.size + ":" + M.s2.size, M.phase === 1 ? [{ label: "MARK SAMPLE", fn: take }].concat(M.marked.size >= 8 ? [{ label: "DONE MARKING", fn: () => { M.phase = 2; M.mix = M.t; M.bk = null; } }] : [])
      : M.phase === 3 ? [{ label: "SAMPLE", fn: take }].concat(M.s2.size >= 8 ? [{ label: "ESTIMATE", fn: () => { const N = live().filter((f) => f.sp === M.sp).length + (G.carry && G.carry.sp === M.sp ? 1 : 0); if (!rec) { say("NO MARKED ONES IN THE SECOND SAMPLE · SAMPLE MORE"); return; } const est = Math.round((M.marked.size + 1) * (M.s2.size + 1) / (rec + 1) - 1), err = Math.abs(est - N) / N; finish(err <= 0.3, "ESTIMATE " + est + " · TRUE " + N + " · OFF BY " + Math.round(err * 100) + "%"); } }] : []) : []); },
  status(M) { const rec = [...M.s2].filter((f) => M.marked.has(f)).length; return M.phase === 1 ? "MARK AT LEAST 8 " + nameOf(M.sp) + " · MARKED " + M.marked.size : M.phase === 2 ? "LETTING THEM MIX · " + mmss(40 - (M.t - M.mix)) : "SECOND SAMPLE " + M.s2.size + " · " + rec + " CARRY MARKS"; },
  panel(M) { return `<div class="pr">${thumbImg(M.sp, 70)} ${nameOf(M.sp)}</div>`; } },

/* 4 */ { id: "triage", name: "TRIAGE", from: "rescue games, Endling", kind: "lancer", view: 340,
  brief: "Hunts break out across the field. Every creature being chased shows red, with an arrow if it is off screen. Get the drone there in time to free it. Save six in 90 seconds.",
  setup(M) { M.s0 = LAB.saved || 0; M.lost = 0; },
  meal(M) { M.lost++; },
  step(M) { const saved = (LAB.saved || 0) - M.s0; if (saved >= 6) finish(true, "SIX SAVED · " + M.lost + " LOST"); else if (M.t > 90) finish(false, saved + " SAVED · " + M.lost + " LOST");
    M.prey = live().filter((f) => f.caught || live().some((h) => h.target === f)).sort((a, b) => dD(a) - dD(b)); for (const f of M.prey) markAdd(f, "255,77,94", f.caught ? "CAUGHT" : "", 0.25); },
  status(M) { return "SAVED " + ((LAB.saved || 0) - M.s0) + " / 6 · LOST " + M.lost + " · " + mmss(90 - M.t); },
  draw(M) { for (const f of (M.prey || []).slice(0, 3)) edge(f.x, f.y, "#FF4D5E", f.caught ? "CAUGHT" : "CHASED"); } },

/* 5 */ { id: "escort", name: "ESCORT", from: "herding games, Flower", kind: "warden", view: 380, guardR: 480,
  brief: "Six small creatures trust the drone and follow it while it is close. Lead them across the field to safe water. Turn too hard or race off and they fall behind; hunters take stragglers. Four must arrive.",
  setup(M) { const ks = smallKinds(6), sp = ks.length ? shuffle(ks)[0] : live()[0].sp, d = G.drone; M.sp = sp; const s = spotAt(500, 900, d);
    M.flock = spawnNear(sp, d.x + 120, d.y, 6, 80); M.dest = spotAt(1300, 2600, d); M.dest.r = 280; },
  step(M, dt) { const d = G.drone; let here = 0, gone = 0;
    for (const f of M.flock) { if (f.dead) { gone++; continue; } if (f.home) { here++; continue; } if (Math.hypot(f.x - M.dest.x, f.y - M.dest.y) < M.dest.r) { f.home = true; ringAdd(f.x, f.y, 60, "91,227,154", 0.8, 1.6); continue; }
      const i = M.flock.indexOf(f), back = 110 + (i % 3) * 45, side = ((i % 3) - 1) * 70 + (i > 2 ? 35 : -35), tx = d.x - Math.cos(d.ang) * back - Math.sin(d.ang) * side, ty = d.y - Math.sin(d.ang) * back + Math.cos(d.ang) * side, m = Math.hypot(d.x - f.x, d.y - f.y);
      if (m < 520) { const k = Math.min(1, dt * 1.6); f.x += (tx - f.x) * k; f.y += (ty - f.y) * k; f.vx = (tx - f.x) * 1.6; f.vy = (ty - f.y) * 1.6; }   // a loose leash: it trails the drone while close
      markAdd(f, m < 520 ? "91,227,154" : "232,176,74", m < 520 ? "" : "LOST · FETCH IT", 0.25); }
    if (here >= 4) finish(true, here + " ARRIVED IN " + mmss(M.t)); else if (6 - gone < 4) finish(false, gone + " WERE TAKEN"); else if (M.t > 180) finish(false, "OUT OF TIME · " + here + " ARRIVED"); M.here = here; M.gone = gone; },
  status(M) { return "ARRIVED " + (M.here || 0) + " / 4 · TAKEN " + (M.gone || 0) + " · " + mmss(180 - M.t); },
  draw(M) { gRing(M.dest.x, M.dest.y, M.dest.r, "rgba(91,227,154,.9)", [4, 4], 1.6, "rgba(91,227,154,.08)"); gText(M.dest.x, M.dest.y, "SAFE WATER", "#5BE39A"); edge(M.dest.x, M.dest.y, "#5BE39A", "SAFE"); } },

/* 6 */ { id: "decline", name: "THE DECLINE", from: "Shadows of Doubt, Her Story", kind: "watcher", noGuard: true, view: 420,
  brief: "One kind is disappearing. Three suspects. Gather evidence: meals you witness, who you catch chasing a victim, and who keeps turning up near them. Then accuse. Two wrong accusations and the case goes cold.",
  setup(M) { for (const sp of shuffle(smallKinds(4))) { const X = eaterOf(sp); if (X == null) continue; const prey = live().find((f) => f.sp === sp); const dec = shuffle([...new Set(live().map((f) => f.sp))].filter((k) => k !== sp && k !== X && !live().filter((f) => f.sp === k).some((a) => eats(a, prey)))).slice(0, 2); if (dec.length < 2) continue;
      M.sp = sp; M.X = X; M.sus = shuffle([X, ...dec]); break; }
    if (M.sp == null) { M.fail = true; return; } const v = live().filter((f) => f.sp === M.sp), c = v[Math.floor(v.length / 2)]; spawnNear(M.X, c.x, c.y, 4, 300); M.ev = {}; M.near = {}; M.chase = {}; M.strikes = 0; M.tick = 0; for (const s of M.sus) { M.ev[s] = 0; M.near[s] = 0; M.chase[s] = 0; } },
  meal(M, a, b) { if (M.fail || b.sp !== M.sp) return; if (dD(b) < 560 && M.ev[a.sp] != null) { M.ev[a.sp]++; ringAdd(b.x, b.y, 120, "255,77,94", 1, 2); say("WITNESSED · " + nameOf(a.sp) + " TOOK A " + nameOf(M.sp)); } },
  step(M, dt) { if (M.fail) return finish(false, "NO CASE IN THIS GARDEN · TRY AGAIN");
    if ((M.tick += dt) > 1) { M.tick = 0; const vs = live().filter((f) => f.sp === M.sp && dD(f) < 460); for (const s of M.sus) { if (live().some((f) => f.sp === s && vs.some((v) => dist(f, v) < 160))) M.near[s]++; for (const h of live()) if (h.sp === s && h.target && h.target.sp === M.sp && dD(h) < 520) { M.chase[s]++; markAdd(h, "255,77,94", "CHASING A " + nameOf(M.sp), 1.2); break; } } }
    if ((M.hunt = (M.hunt || 0) + dt) > 2) { M.hunt = 0; const vs = live().filter((f) => f.sp === M.sp); for (const h of live()) { if (h.sp !== M.X || (h.target && !h.target.dead) || h.holding || h.full > 0) continue; const v = vs.filter((q) => dist(q, h) < 900).sort((a, b) => dist(a, h) - dist(b, h))[0]; if (v) h.target = v; else if (vs.length) { const q = vs[Math.floor(Math.random() * vs.length)]; h.vx += (q.x - h.x) * 0.05; h.vy += (q.y - h.y) * 0.05; } } }   // the culprit really is hunting them
    for (const f of live()) if (f.sp === M.sp && dD(f) < 420) markAdd(f, "232,176,74", "", 0.25);
    btns("acc" + M.strikes, M.sus.map((s) => ({ label: "ACCUSE " + nameOf(s), fn: () => { if (s === M.X) finish(true, nameOf(s) + " WAS TAKING THEM"); else { M.strikes++; say("NOT " + nameOf(s) + " · " + (2 - M.strikes) + " LEFT"); if (M.strikes >= 2) finish(false, "IT WAS " + nameOf(M.X)); M.bk = null; } } }))); },
  status(M) { return M.fail ? "" : "VICTIM " + nameOf(M.sp) + " (AMBER) · ACCUSATIONS LEFT " + (2 - M.strikes); },
  panel(M) { return M.fail ? "" : M.sus.map((s) => `<div class="pr">${nameOf(s)} · <b>${M.ev[s]}</b> EATING · <b>${M.chase[s]}</b> CHASING · NEAR ${M.near[s]}s</div>`).join(""); } },

/* 7 */ { id: "guide", name: "FIELD GUIDE", from: "Pokémon Snap, Alba", kind: "shell", noGuard: true, view: 360,
  brief: "Photograph creatures in front of the drone. Each kind doing each thing (swimming, fleeing, resting, hunting, feeding, catching) fills one cell of the guide. Fill twelve cells in three minutes.",
  setup(M) { M.cells = new Map(); M.last = -9; },
  step(M) { if (M.t > 180) finish(M.cells.size >= 12, M.cells.size + " CELLS"); markHunters(500, "232,176,74");
    btns(M.t - M.last < 1.2 ? "w" : "r", [{ label: "SNAP", off: M.t - M.last < 1.2, fn: () => { M.last = M.t; M.bk = null; const d = G.drone, ux = Math.cos(d.ang), uy = Math.sin(d.ang); let n = 0;
      ringAdd(d.x + ux * 160, d.y + uy * 160, 150, "236,232,222", 0.4, 2);
      for (const f of live()) { const dx = f.x - d.x, dy = f.y - d.y, m = Math.hypot(dx, dy); if (m > 320 || (m > 110 && (dx * ux + dy * uy) / m < 0.3)) continue; const k = f.sp + "|" + behOf(f); if (!M.cells.has(k)) { M.cells.set(k, [f.sp, behOf(f)]); n++; markAdd(f, "92,200,224", nameOf(f.sp) + " · " + behOf(f), 1.6); } }
      say(n ? "NEW IN THE GUIDE · " + n : "NOTHING NEW IN FRAME"); if (M.cells.size >= 12) finish(true, "TWELVE CELLS IN " + mmss(M.t)); } }]); },
  status(M) { return M.cells.size + " / 12 CELLS · " + mmss(180 - M.t) + " · AIM THE DRONE'S NOSE"; },
  panel(M) { const by = {}; for (const [sp, b] of M.cells.values()) (by[sp] = by[sp] || []).push(b); return Object.keys(by).slice(-5).map((sp) => `<div class="pr">${nameOf(+sp)} · ${by[sp].join(" · ")}</div>`).join(""); } },

/* 8 */ { id: "tracks", name: "TRACKS", from: "tracking in Red Dead, The Hunter (without the hunting)", kind: "warden", view: 240,
  brief: "A creature has left a trail of disturbed ground. Fresh marks are bright, old ones fade. Follow the trail the right way and find it. Three in three minutes.",
  setup(M) { M.found = 0; M.next = () => { const c = live().filter((f) => rel(f) > 0.8 && rel(f) < 2 && dD(f) > 900); M.tg = c.length ? c[Math.floor(Math.random() * c.length)] : live()[0]; M.trail = []; for (let i = 0; i < 1; i++) M.trail.push({ x: M.tg.x, y: M.tg.y, t: M.t }); M.drop = 0; M.hint = null; }; M.next(); },
  step(M, dt) { const f = M.tg; if (f.dead) M.next(); if ((M.drop += dt) > 0.7) { M.drop = 0; M.trail.push({ x: f.x, y: f.y, t: M.t }); } M.trail = M.trail.filter((p) => M.t - p.t < 30);
    if (!M.hint || M.t - M.hint.t > 12) { const old = M.trail[0]; M.hint = { x: old.x, y: old.y, t: M.t }; }
    if (dD(f) < 140) { M.found++; ringAdd(f.x, f.y, 120, "91,227,154", 1, 2); markAdd(f, "91,227,154", "FOUND · " + nameOf(f.sp), 2); say("FOUND · " + nameOf(f.sp)); if (M.found >= 3) finish(true, "THREE FOUND IN " + mmss(M.t)); else M.next(); }
    if (M.t > 180) finish(false, M.found + " FOUND"); },
  status(M) { return "FOUND " + M.found + " / 3 · " + mmss(180 - M.t) + " · BRIGHT MARKS ARE FRESH"; },
  draw(M) { for (const p of M.trail) { if (Math.hypot(p.x - G.drone.x, p.y - G.drone.y) > 1000) continue; const a = 1 - (M.t - p.t) / 30; gRing(p.x, p.y, 12 + 8 * a, "rgba(232,176,74," + (0.15 + 0.8 * a) + ")", null, 1.2); }
    if (M.hint) edge(M.hint.x, M.hint.y, "#E8B04A", "TRAIL"); } },

/* 9 */ { id: "tri", name: "TRIANGULATE", from: "Subnautica scanner, real radio tracking", kind: "shell", view: 220,
  brief: "A rare creature is somewhere you cannot see. A beacon only tells you how far away it is: a ring. Drop beacons in different places and fly to where the rings cross. Six beacons at most.",
  hide: (f) => f === M.tg && dD(f) > 110,
  setup(M) { const c = live().filter((f) => dD(f) > 900); M.tg = c[Math.floor(Math.random() * c.length)]; M.beacons = []; M.used = 0; },
  step(M) { if (M.tg.dead) { const c = live().filter((f) => dD(f) > 700); M.tg = c[0]; }
    for (const b of M.beacons) b.r = Math.hypot(M.tg.x - b.x, M.tg.y - b.y) + b.noise; M.beacons = M.beacons.filter((b) => M.t - b.t < 40);
    if (dD(M.tg) < 110) { markAdd(M.tg, "91,227,154", "FOUND · " + nameOf(M.tg.sp), 3); tag(M.tg.sp, M.tg); finish(true, "FOUND WITH " + M.used + " BEACONS"); }
    else if (M.used >= 6 && !M.beacons.length) finish(false, "THE BEACONS RAN OUT");
    btns("b" + M.used, [{ label: "DROP BEACON · " + (6 - M.used) + " LEFT", off: M.used >= 6, fn: () => { M.used++; M.beacons.push({ x: G.drone.x, y: G.drone.y, t: M.t, noise: (Math.random() - 0.5) * 50, r: 0 }); ringAdd(G.drone.x, G.drone.y, 80, "232,176,74", 0.6, 2); M.bk = null; } }]); },
  status(M) { return "BEACONS " + M.used + " / 6 · RINGS UPDATE AS IT SWIMS · FLY TO THE CROSSING"; },
  draw(M) { for (const b of M.beacons) { gRing(b.x, b.y, b.r, "rgba(232,176,74,.75)", [5, 5], 1.4); gRing(b.x, b.y, 14, "#E8B04A", null, 2); } } },

/* 10 */ { id: "nursery", name: "NURSERY", from: "Terra Nil, habitat restoration", kind: "warden", noGuard: true, view: 360,
  brief: "Hunters keep taking the small ones in this nursery. You have three patches of cover: a creature inside cover cannot be targeted. Watch where the hunts happen and drop cover there. Lose no more than two in 75 seconds.",
  setup(M) { const ks = smallKinds(4), sp = ks.length ? shuffle(ks)[0] : live()[0].sp, X = eaterOf(sp) ?? live().find((f) => rel(f) > 1.4)?.sp; const s = spotAt(500, 900, G.drone); M.c = { x: s.x, y: s.y, r: 420 };
    M.kids = spawnNear(sp, s.x, s.y, 10, 260); if (X != null) spawnNear(X, s.x + 300, s.y, 3, 100); M.covers = []; M.lost = 0; M.sp = sp; },
  meal(M, a, b) { if (Math.hypot(b.x - M.c.x, b.y - M.c.y) < M.c.r + 100) { M.lost++; ringAdd(b.x, b.y, 100, "255,77,94", 1, 2); if (M.lost > 2) finish(false, M.lost + " LOST IN THE NURSERY"); } },
  step(M) { for (const h of live()) { const t = h.target; if (t && M.covers.some((c) => Math.hypot(t.x - c.x, t.y - c.y) < c.r)) { h.target = null; markAdd(h, "232,176,74", "LOST SIGHT", 0.6); } if (h.caught) {} }
    for (const f of M.kids) if (!f.dead) markAdd(f, "91,227,154", "", 0.25); markHunters(800);
    if (M.t > 75) finish(true, "THE NURSERY HELD · " + M.lost + " LOST");
    btns("c" + M.covers.length, [{ label: "DROP COVER · " + (3 - M.covers.length) + " LEFT", off: M.covers.length >= 3, fn: () => { M.covers.push({ x: G.drone.x, y: G.drone.y, r: 170 }); M.bk = null; ringAdd(G.drone.x, G.drone.y, 170, "91,227,154", 0.8, 2); } }]); },
  status(M) { return "LOST " + M.lost + " / 2 · " + mmss(75 - M.t) + " · COVER " + (3 - M.covers.length); },
  draw(M) { gRing(M.c.x, M.c.y, M.c.r, "rgba(91,227,154,.5)", [3, 6], 1.2); gText(M.c.x, M.c.y + 30, "NURSERY", "#5BE39A"); for (const c of M.covers) gRing(c.x, c.y, c.r, "rgba(91,227,154,.8)", null, 1.2, "rgba(91,227,154,.16)"); edge(M.c.x, M.c.y, "#5BE39A", "NURSERY"); } },

/* 11 */ { id: "home", name: "HOMING", from: "Viridi, aquarium keeping", kind: "warden", view: 400,
  brief: "Four creatures have been swept far from home (amber). Each kind lives in some habitats and not others. Look at who lives where, then lift each stray and set it down in a habitat where its kind lives.",
  setup(M) { M.strays = []; const regs = shuffle(G.regions.filter((g) => g.biome !== "landing" && g.res.length));
    for (const g of regs) { if (M.strays.length >= 4) break; const sp = g.res[0].sp, f = live().find((q) => q.sp === sp && rel(q) < 5 && !M.strays.some((s) => s.f === q)); if (!f) continue;
      const homes = G.regions.filter((r) => r.res.some((q) => q.sp === sp)), far = G.regions.filter((r) => !r.res.some((q) => q.sp === sp) && homes.every((h) => Math.hypot(r.x - h.x, r.y - h.y) > 1100)); const to = far.length ? far[Math.floor(Math.random() * far.length)] : null; if (!to) continue; place(f, to.x + 60, to.y + 40); M.strays.push({ f, sp, done: false }); }
    if (!M.strays.length) M.fail = true; },
  step(M) { if (M.fail) return finish(false, "NO STRAYS IN THIS GARDEN"); let n = 0;
    for (const s of M.strays) { if (s.done) { n++; continue; } const f = s.f; if (f.dead) { s.done = true; s.lost = true; continue; } if (G.carry && G.carry.f === f) { s.carried = true; continue; }
      const r = regionOf(f.x, f.y); if (s.carried && r && Math.hypot(f.x - r.x, f.y - r.y) < 520 && r.res.some((q) => q.sp === s.sp)) { s.done = true; n++; ringAdd(f.x, f.y, 140, "91,227,154", 1, 2); say("HOME · " + nameOf(s.sp) + " IN " + r.biome.toUpperCase()); } else { markAdd(f, "232,176,74", "STRAY · " + nameOf(s.sp), 0.25); if (!s.at || s.carried && !s.atSet) { s.at = { x: f.x, y: f.y }; s.atSet = s.carried; } const dx = s.at.x - f.x, dy = s.at.y - f.y, m = Math.hypot(dx, dy); if (m > 250) { f.vx += dx / m * 40; f.vy += dy / m * 40; } } }
    M.n = n; if (n >= M.strays.length) finish(M.strays.every((s) => !s.lost), n + " HOME IN " + mmss(M.t)); },
  status(M) { return "HOME " + (M.n || 0) + " / " + (M.strays ? M.strays.length : 0) + " · LIFT A STRAY, CARRY, DROP"; },
  draw(M) { for (const g of G.regions) { if (Math.hypot(g.x - G.drone.x, g.y - G.drone.y) > 1600) continue; gRing(g.x, g.y, 520, "rgba(236,232,222,.18)", [2, 8], 1); gText(g.x, g.y, g.biome.toUpperCase(), "rgba(236,232,222,.6)"); }
    for (const s of (M.strays || [])) if (!s.done && !(G.carry && G.carry.f === s.f)) edge(s.f.x, s.f.y, "#E8B04A", nameOf(s.sp)); } },

/* 12 */ { id: "loop", name: "THE LOOP", from: "Outer Wilds, Twelve Minutes", kind: "warden", view: 360,
  brief: "The same 45 seconds repeat. At 0:28 something ambushes a school somewhere in the field. You start each loop at the outpost. Only what you know carries over: learn where, then be there first to guard them.",
  setup(M) { M.loop = 0; const ks = smallKinds(3); M.sp = ks.length ? shuffle(ks)[0] : live()[0].sp; M.X = eaterOf(M.sp) ?? live().find((f) => rel(f) > 1.4).sp; M.spot = spotAt(1300, 1700, G.home); M.knows = false; M.lt = 0; M.begin = () => { M.loop++; M.lt = 0; M.struck = false; M.lostHere = 0; const d = G.drone; d.x = G.home.x; d.y = G.home.y; d.vx = d.vy = 0; M.school = spawnNear(M.sp, M.spot.x, M.spot.y, 6, 120); say("LOOP " + M.loop); }; M.begin(); },
  meal(M, a, b) { if (Math.hypot(b.x - M.spot.x, b.y - M.spot.y) < 450) M.lostHere++; },
  step(M, dt) { M.lt += dt; for (const f of M.school) if (!f.dead) markAdd(f, "91,227,154", "", 0.25);
    if (M.lt > 28 && !M.struck) { M.struck = true; const hs = spawnNear(M.X, M.spot.x + 180, M.spot.y, 3, 60); for (const h of hs) { h.target = M.school.find((f) => !f.dead) || null; } ringAdd(M.spot.x, M.spot.y, 400, "255,77,94", 1.4, 3); say("AMBUSH · SOMEWHERE " + (M.knows ? "YOU KNEW" : "OUT THERE")); M.knows = true; }
    if (M.lt > 45) { const alive = M.school.filter((f) => !f.dead).length; if (alive >= 5) finish(true, "THE SCHOOL LIVED · LOOP " + M.loop); else if (M.loop >= 5) finish(false, "FIVE LOOPS"); else { say("THE LOOP ENDS · " + (6 - alive) + " TAKEN"); M.begin(); } } },
  status(M) { return "LOOP " + M.loop + " · " + mmss(M.lt) + " / 00:45" + (M.knows ? " · AMBUSH NOTED" : ""); },
  draw(M) { if (M.knows) { gRing(M.spot.x, M.spot.y, 300, "rgba(255,77,94,.8)", [4, 4], 1.6); gText(M.spot.x, M.spot.y, "AMBUSH AT 0:28", "#FF4D5E"); edge(M.spot.x, M.spot.y, "#FF4D5E", "AMBUSH"); } } },

/* 13 */ { id: "shy", name: "THE SHY ONE", from: "stealth, real wildlife filming", kind: "shell", view: 340,
  brief: "A shy creature (amber) bolts if the drone comes in fast or too close. Hold the drone within watching range, slowly, for eight seconds in total. Four startles and it is gone for good.",
  setup(M) { const c = live().filter((f) => rel(f) > 0.8 && dD(f) > 600 && dD(f) < 1100); M.tg = c.length ? c[0] : live()[0]; M.meter = 0; M.startles = 0; M.calm = 0; },
  step(M, dt) { const f = M.tg, d = G.drone, r = dD(f), sp = Math.hypot(d.vx, d.vy); if (f.dead) return finish(false, "IT WAS TAKEN");
    if (M.t - M.calm > 2 && r < 330 && (sp > 120 || r < 110)) { M.startles++; M.calm = M.t; M.meter = Math.max(0, M.meter - 2); const dx = f.x - d.x, dy = f.y - d.y, m = Math.hypot(dx, dy) || 1; f.vx += dx / m * 600; f.vy += dy / m * 600; ringAdd(f.x, f.y, 120, "255,77,94", 0.8, 2); say("STARTLED · " + (4 - M.startles) + " LEFT"); if (M.startles >= 4) finish(false, "IT FLED FOR GOOD"); }
    else if (r < 330 && M.t - M.calm > 2) { M.meter += dt; if (M.meter >= 8) { tag(f.sp, f); finish(true, "EIGHT SECONDS WITH " + nameOf(f.sp)); } }
    markAdd(f, r < 330 ? "91,227,154" : "232,176,74", "SHY · " + M.meter.toFixed(1) + "s", 0.25); },
  status(M) { return "WATCHED " + M.meter.toFixed(1) + " / 8s · STARTLES " + M.startles + " / 4 · SPEED " + Math.round(Math.hypot(G.drone.vx, G.drone.vy)) + " (UNDER 120)"; },
  draw(M) { gRing(M.tg.x, M.tg.y, 330, "rgba(91,227,154,.3)", [2, 6], 1); gRing(M.tg.x, M.tg.y, 110, "rgba(255,77,94,.4)", [2, 4], 1); edge(M.tg.x, M.tg.y, "#E8B04A", "SHY"); } },

/* 14 */ { id: "decoy", name: "DECOY", from: "lure play in Metal Gear, sheepdog games", kind: "servitor", view: 380,
  brief: "A hunter keeps returning to a nest. Its kind is drawn to the drone's warmth. Lead it away and hold it far from the nest: 40 seconds in total, out of 120. If it takes four from the nest, it fails.",
  setup(M) { const ks = smallKinds(3), sp = ks.length ? shuffle(ks)[0] : live()[0].sp; const s = spotAt(500, 800, G.drone); M.n = { x: s.x, y: s.y }; M.kids = spawnNear(sp, s.x, s.y, 8, 200); const X = eaterOf(sp) ?? live().find((f) => rel(f) > 1.4).sp; M.hsp = X; M.h = spawnNear(X, s.x + 750, s.y, 1, 20)[0]; if (M.h) M.h.full = 6; for (const k of M.kids) LAB.safe.set(k, G.t + 6); M.away = 0; M.lost = 0; },
  meal(M, a, b) { if (M.h && a === M.h && Math.hypot(b.x - M.n.x, b.y - M.n.y) < 700) { M.lost++; if (M.lost >= 4) finish(false, "THE NEST LOST FOUR"); } },
  step(M, dt) { if (!M.h || M.h.dead) { M.h = spawnNear(M.hsp, M.n.x + 800, M.n.y, 1, 20)[0]; if (M.h) M.h.full = 4; say("ANOTHER HUNTER COMES TO THE NEST"); if (!M.h) return; } const h = M.h, d = G.drone;
    const rd = dD(h), rn = Math.hypot(h.x - M.n.x, h.y - M.n.y);
    if (rd < 560 && rd > 80) { h.vx += (d.x - h.x) / rd * 300 * dt; h.vy += (d.y - h.y) / rd * 300 * dt; if (h.target && dist(h.target, M.n) < 600) h.target = null; }
    else if (rn > 200) { h.vx += (M.n.x - h.x) / rn * 180 * dt; h.vy += (M.n.y - h.y) / rn * 180 * dt; }
    if (rn > 650) M.away += dt; markAdd(h, "255,77,94", "HUNTER" + (rd < 560 ? " · FOLLOWING" : ""), 0.25);
    if (M.away >= 40) finish(true, "HELD IT AWAY 40s · " + M.lost + " LOST"); else if (M.t > 120) finish(false, "ONLY " + Math.round(M.away) + "s AWAY"); },
  status(M) { return "AWAY " + Math.round(M.away) + " / 40s · LOST " + M.lost + " · " + mmss(120 - M.t); },
  draw(M) { gRing(M.n.x, M.n.y, 650, "rgba(255,77,94,.35)", [3, 6], 1); gRing(M.n.x, M.n.y, 160, "rgba(91,227,154,.8)", null, 1.4); gText(M.n.x, M.n.y, "NEST", "#5BE39A"); if (M.h) edge(M.h.x, M.h.y, "#FF4D5E", "HUNTER"); } },

/* 15 */ { id: "imp", name: "IMPOSTOR", from: "Spot the difference, Among Us, mimics", kind: "shell", view: 460,
  brief: "One member of this school is not what it seems: something wearing its shape. It moves against the others. Watch the school and tap the impostor. Three guesses.",
  setup(M) { const c = countBy(), sp = +Object.keys(c).sort((a, b) => c[b] - c[a])[0], mem = live().filter((f) => f.sp === sp).sort((a, b) => dD(a) - dD(b)).slice(0, 8), d = G.drone;
    mem.forEach((f, i) => place(f, d.x + 260 + Math.cos(i) * 110, d.y + Math.sin(i * 1.7) * 110)); M.mem = mem; M.imp = mem[Math.floor(Math.random() * mem.length)]; M.left = 3; M.sp = sp; },
  tap(M, f) { if (!f || M.done) return false; if (f === M.imp) { markAdd(f, "91,227,154", "IMPOSTOR", 3); finish(true, "FOUND IT WITH " + (4 - M.left) + " GUESS" + (M.left < 3 ? "ES" : "")); } else { M.left--; markAdd(f, "255,77,94", "NOT IT", 1.5); if (M.left <= 0) { markAdd(M.imp, "232,176,74", "IT WAS THIS ONE", 3); finish(false, "OUT OF GUESSES"); } } return true; },
  step(M, dt) { const im = M.imp; if (im.dead) return finish(false, "IT VANISHED"); for (const f of M.mem) if (!f.dead) LAB.safe.set(f, G.t + 1);   /* the school is left alone while you watch */ const nb = M.mem.filter((f) => f !== im && !f.dead && dist(f, im) < 400); if (nb.length) { let mx = 0, my = 0; for (const f of nb) { mx += f.vx; my += f.vy; } mx /= nb.length; my /= nb.length; im.vx += (-mx * 1.3 - im.vx) * Math.min(1, dt * 1.5); im.vy += (-my * 1.3 - im.vy) * Math.min(1, dt * 1.5); const c = nb[0]; if (dist(c, im) > 300) { im.vx += (c.x - im.x) * 0.6 * dt; im.vy += (c.y - im.y) * 0.6 * dt; } } },
  status(M) { return "SCHOOL OF " + nameOf(M.sp) + " · GUESSES " + M.left + " · TAP A CREATURE"; } },

/* 16 */ { id: "ping", name: "PING BUDGET", from: "Minesweeper, sonar in Iron Lung", kind: "shell", view: 160,
  brief: "Find five kinds with only eight pings. A ping shows everything within 520 for a moment and logs any of the five it touches. Choose where to spend them: think about which habitats each kind might live in.",
  setup(M) { const c = countBy(); M.want = shuffle(Object.keys(c).map(Number).filter((k) => c[k] >= 3)).slice(0, 5); M.got = new Set(); M.left = 8; },
  step(M) { btns("p" + M.left, [{ label: "PING · " + M.left + " LEFT", off: M.left <= 0, fn: () => { M.left--; M.bk = null; const d = G.drone; ringAdd(d.x, d.y, 520, "92,200,224", 1.2, 2.4); let n = 0; for (const f of live()) if (dD(f) < 520) { labReveal(f, 1); if (M.want.includes(f.sp) && !M.got.has(f.sp)) { M.got.add(f.sp); tag(f.sp, f); markAdd(f, "91,227,154", nameOf(f.sp), 2.5); n++; } } say(n ? "LOGGED " + n + " NEW" : "NONE OF THE FIVE HERE"); if (M.got.size >= M.want.length) finish(true, "ALL FIVE WITH " + (8 - M.left) + " PINGS"); else if (M.left <= 0) finish(false, M.got.size + " OF 5"); } }]); },
  status(M) { return "FOUND " + M.got.size + " / " + M.want.length + " · PINGS " + M.left; },
  panel(M) { return M.want.map((sp) => `<div class="pr${M.got.has(sp) ? "" : " dim"}">${thumbImg(sp, 46)} ${M.got.has(sp) ? "✓ " : ""}${G.tagged.has(sp) || M.got.has(sp) ? nameOf(sp) : "UNKNOWN KIND"}</div>`).join(""); },
  draw(M) { for (const g of G.regions) if (Math.hypot(g.x - G.drone.x, g.y - G.drone.y) < 1500) gText(g.x, g.y, g.biome.toUpperCase(), "rgba(236,232,222,.5)"); } },

/* 17 */ { id: "predict", name: "PREDICT", from: "nature documentaries, poker reads", kind: "watcher", noGuard: true, view: 460,
  brief: "Find a hunter (red). Three creatures near it are lettered. Call which one it will strike. If you are right, the drone knew in time and the prey is saved. Three right out of five rounds.",
  setup(M) { M.round = 0; M.right = 0; M.r = null; },
  step(M, dt) { if (!M.r) { markHunters(900); const h = live().filter((f) => f.target && !f.target.dead && dD(f) < 520 && rel(f) > 1).sort((a, b) => dD(a) - dD(b))[0];
      if (h) { const others = live().filter((o) => o !== h.target && o !== h && o.sp !== h.sp && dist(o, h) < 450 && eats(h, o)).sort((a, b) => dist(a, h) - dist(b, h)).slice(0, 2); if (others.length === 2) { const c = shuffle([h.target, ...others]); M.r = { h, c, pick: null, t0: M.t }; M.bk = null; } }
      btns("none", []); return; }
    const R = M.r, L = "ABC"; markAdd(R.h, "255,77,94", "HUNTER", 0.25); R.c.forEach((f, i) => markAdd(f, R.pick === f ? "232,176,74" : "236,232,222", L[i], 0.25));
    btns("r" + M.round + (R.pick ? "p" : ""), R.pick ? [] : R.c.map((f, i) => ({ label: L[i] + " · " + nameOf(f.sp), fn: () => { R.pick = f; R.tp = M.t; M.bk = null; } })));
    const struck = R.c.find((f) => f.caught === R.h || (f.dead && R.h.full > 0 && dist(f, R.h) < 200));
    if (R.pick && !struck && M.t - R.tp > 25) { say("IT GAVE UP · THAT ONE DOES NOT COUNT"); M.r = null; return; }
    if (R.pick && struck) { M.round++;
      if (struck === R.pick) { M.right++; if (R.pick.caught) { R.h.holding = null; R.pick.caught = null; R.h.full = 4; } markAdd(R.pick, "91,227,154", "SAVED BY KNOWING", 2); say("RIGHT · SAVED"); }
      else say("IT TOOK " + "ABC"[R.c.indexOf(struck)]); M.r = null;
      if (M.right >= 3) finish(true, M.right + " OF " + M.round + " RIGHT"); else if (M.round >= 5) finish(false, M.right + " OF 5 RIGHT"); }
    else if (!R.pick && (R.h.dead || M.t - R.t0 > 20)) M.r = null; },
  status(M) { return "ROUND " + (M.round + 1) + " / 5 · RIGHT " + M.right + (M.r ? (M.r.pick ? " · WAITING FOR IT TO STRIKE" : " · CALL IT") : " · FIND A HUNTER"); } },

/* 18 */ { id: "lineage", name: "LINEAGE SORT", from: "Return of the Obra Dinn, taxonomy keys", kind: "warden", view: 260,
  brief: "The creature under the lens (nearest the drone) belongs to one of three ancient lineages. Each lineage shows one known member: compare body plans and parts. Sorts are checked three at a time. Six right wins.",
  setup(M) { const by = {}; for (const sp of new Set(live().map((f) => f.sp))) { const o = orderOf(sp); if (o) (by[o] = by[o] || []).push(sp); } M.ords = shuffle(Object.keys(by).filter((o) => by[o].length >= 2)).slice(0, 3); if (M.ords.length < 2) { M.fail = true; return; }
    M.ex = {}; for (const o of M.ords) M.ex[o] = by[o][0]; M.right = new Set(); M.batch = []; },
  step(M) { if (M.fail) return finish(false, "TOO FEW LINEAGES HERE"); const ok = (f) => M.ords.includes(orderOf(f.sp)) && !Object.values(M.ex).includes(f.sp) && !M.right.has(f.sp) && !M.batch.some((b) => b.sp === f.sp);
    M.lens = live().filter((f) => ok(f) && dD(f) < 240).sort((a, b) => dD(a) - dD(b))[0] || null; if (M.lens) markAdd(M.lens, "232,176,74", "UNDER THE LENS · " + nameOf(M.lens.sp), 0.25);
    btns((M.lens ? M.lens.sp : "-") + ":" + M.batch.length, M.lens ? M.ords.map((o) => ({ label: o.toUpperCase(), fn: () => { M.batch.push({ sp: M.lens.sp, o }); M.bk = null;
      if (M.batch.length === 3) { const n = M.batch.filter((b) => orderOf(b.sp) === b.o); n.forEach((b) => M.right.add(b.sp)); say(n.length + " OF 3 RIGHT" + (n.length < 3 ? " · THE WRONG ONES GO BACK" : "")); M.batch = []; if (M.right.size >= 6) finish(true, "SIX SORTED"); } } })) : []); },
  status(M) { return M.fail ? "" : "SORTED " + M.right.size + " / 6 · THIS BATCH " + M.batch.length + " / 3" + (M.lens ? "" : " · FLY TO A CREATURE"); },
  panel(M) { return M.fail ? "" : M.ords.map((o) => `<div class="pr">${thumbImg(M.ex[o], 54)} <b>${o.toUpperCase()}</b> ${[...M.right].filter((s) => orderOf(s) === o).map(nameOf).join(" · ")}</div>`).join(""); } },

/* 19 */ { id: "transect", name: "TRANSECT", from: "field survey methods", kind: "shell", view: 220,
  brief: "Fly the survey line from A to B, staying on it. Everything within 200 of the line is counted. From your sample, judge which kind is most common in the whole garden.",
  setup(M) { const a = Math.random() * 6.283, R = FIELD.R - 350; M.A = { x: cx0() + Math.cos(a) * R, y: cx0() + Math.sin(a) * R }; M.B = { x: cx0() - Math.cos(a) * R, y: cx0() - Math.sin(a) * R }; M.on = false; M.prog = 0; M.seen = new Set(); M.cnt = {}; },
  step(M) { const d = G.drone, ax = M.B.x - M.A.x, ay = M.B.y - M.A.y, L = Math.hypot(ax, ay), t = ((d.x - M.A.x) * ax + (d.y - M.A.y) * ay) / (L * L), off = Math.abs((d.x - M.A.x) * ay - (d.y - M.A.y) * ax) / L;
    if (!M.on && Math.hypot(d.x - M.A.x, d.y - M.A.y) < 140) { M.on = true; say("SURVEY STARTED · STAY ON THE LINE"); }
    if (M.on && !M.end) { if (off < 200) { M.prog = Math.max(M.prog, t); for (const f of live()) if (dD(f) < 200 && !M.seen.has(f)) { M.seen.add(f); M.cnt[f.sp] = (M.cnt[f.sp] || 0) + 1; markAdd(f, "92,200,224", "", 0.8); } } else M.offT = M.t;
      if (M.prog > 0.97) { M.end = true; const top = Object.keys(M.cnt).map(Number).sort((a, b) => M.cnt[b] - M.cnt[a]).slice(0, 3); const c = countBy(); M.truth = +Object.keys(c).sort((a, b) => c[b] - c[a])[0]; M.opts = shuffle([...new Set(top.concat(M.truth))]).slice(0, 4); if (!M.opts.includes(M.truth)) M.opts[0] = M.truth; M.bk = null; } }
    if (M.end) btns("end", M.opts.map((sp) => ({ label: nameOf(sp), fn: () => finish(sp === M.truth, (sp === M.truth ? "RIGHT · " : "IT WAS " + nameOf(M.truth) + " · ") + "YOU COUNTED " + M.seen.size) }))); },
  status(M) { return !M.on ? "FLY TO A" : M.end ? "WHICH KIND IS MOST COMMON IN THE WHOLE GARDEN?" : "ALONG THE LINE " + Math.round(M.prog * 100) + "% · COUNTED " + M.seen.size; },
  draw(M) { gLine(M.A, M.B, "rgba(92,200,224,.7)", [6, 6], 1.4); gText(M.A.x, M.A.y, "A", "#5CC8E0"); gText(M.B.x, M.B.y, "B", "#5CC8E0"); if (!M.on) edge(M.A.x, M.A.y, "#5CC8E0", "A"); else if (!M.end) edge(M.B.x, M.B.y, "#5CC8E0", "B"); },
  panel(M) { return Object.keys(M.cnt).sort((a, b) => M.cnt[b] - M.cnt[a]).slice(0, 5).map((sp) => `<div class="pr">${nameOf(+sp)} · ${M.cnt[sp]}</div>`).join(""); } },

/* 20 */ { id: "calls", name: "CALLS", from: "bird calls, Animal Crossing, experiments", kind: "warden", view: 420,
  brief: "The drone can make three calls. Each kind answers only one of them, and comes to the drone for a while. Experiment to learn which call draws this kind, then gather five of them round the drone at once.",
  setup(M) { const c = countBy(); M.sp = +shuffle(Object.keys(c).filter((k) => c[k] >= 6))[0] || +Object.keys(c)[0]; M.callOf = (sp) => { const f = live().find((q) => q.sp === sp); const r = f ? rel(f) : 1; return r < 0.9 ? "HIGH" : r < 1.4 ? "MID" : "LOW"; }; M.last = -9; M.active = null; M.tried = []; },
  step(M, dt) { const d = G.drone, C = { HIGH: "92,200,224", MID: "232,176,74", LOW: "169,139,255" };
    if (M.active && M.t - M.active.t < 7) for (const f of live()) { if (M.callOf(f.sp) !== M.active.c) continue; const r = dD(f); if (r < 900 && r > 90) { f.vx += (d.x - f.x) / r * 240 * dt; f.vy += (d.y - f.y) / r * 240 * dt; if (Math.random() < dt * 2) markAdd(f, C[M.active.c], "", 0.6); } }
    const near = live().filter((f) => f.sp === M.sp && dD(f) < 220).length; M.near = near; if (near >= 5) finish(true, "FIVE GATHERED · CALLS TRIED " + M.tried.join(" "));
    if (M.t > 150) finish(false, "ONLY " + near + " GATHERED");
    btns(M.t - M.last < 3 ? "w" : "r", ["HIGH", "MID", "LOW"].map((c) => ({ label: c, off: M.t - M.last < 3, fn: () => { M.last = M.t; M.active = { c, t: M.t }; M.tried.push(c[0]); ringAdd(d.x, d.y, 900, C[c], 1.6, 2); ringAdd(d.x, d.y, 450, C[c], 1.0, 1.4); M.bk = null; } }))); },
  status(M) { return "GATHERED " + (M.near || 0) + " / 5 " + nameOf(M.sp) + " · " + mmss(150 - M.t) + (M.active && M.t - M.active.t < 7 ? " · CALLING " + M.active.c : ""); },
  panel(M) { return `<div class="pr">${thumbImg(M.sp, 70)} ${nameOf(M.sp)}</div>`; } },
];

function drawHud(force) {
  const h = $("mhud"); if (!MODE) { h.hidden = true; return; } h.hidden = false;
  $("mname").textContent = String(MODES.indexOf(MODE) + 1).padStart(2, "0") + " · " + MODE.name;
  $("mstat").textContent = M.done ? (M.done.win ? "SOLVED · " : "NOT THIS TIME · ") + M.done.text : MODE.status(M);
  $("mstat").className = M.done ? (M.done.win ? "win" : "lose") : "";
  const p = MODE.panel ? MODE.panel(M) : ""; if (force || p !== M.pk) { M.pk = p; $("mpanel").innerHTML = p; $("mpanel").hidden = !p; }
}
function startMode(id) {
  if (G.carry) dropCarry(); if (AUTO.on) setAuto(false); if (LAB.held) labAct(false);
  MODE = MODES.find((m) => m.id === id) || null; M = { t: 0 }; $("mpick").hidden = true; setBtns([]);
  if (!MODE) { drawHud(); hint(); return; }
  setKind(MODE.kind || "watcher"); T.nearView = MODE.view || KIND().view;
  try { MODE.setup(M); } catch (e) { console.warn("mode setup", e); M.fail = true; finish(false, "COULD NOT SET UP · TRY AGAIN"); }
  $("mbrief").textContent = MODE.brief; $("mbrief").hidden = false; M.briefT = 0; drawHud(true); hint();
}
function stepMode(dt) {
  if (!MODE || !M || !G) return; M.t += dt;
  if (!M.done) { try { MODE.step(M, dt); } catch (e) { console.warn("mode step", MODE.id, e); M.err = (M.err || 0) + 1; if (M.err > 3) finish(false, "A BUG STOPPED THIS MODE"); } }
  if ((M.briefT += dt) > 9) $("mbrief").hidden = true;
  M.hudT = (M.hudT || 0) + dt; if (M.hudT > 0.2) { M.hudT = 0; drawHud(); }
}
function drawMode() { if (MODE && M && MODE.draw) { try { MODE.draw(M); } catch (e) { console.warn("mode draw", MODE.id, e); } } }
function fishAtScreen(sx, sy, r) { let best = null, bd = r; for (const f of live()) { const q = project(f.x, f.y, wz(f)); if (!q) continue; const d = Math.hypot(q[0] - sx, q[1] - sy); if (d < bd) { bd = d; best = f; } } return best; }
function buildPicker() {
  $("mpicklist").innerHTML = `<button class="mcard" data-id=""><b>00 · FREE PLAY</b><span>The plain drone lab, no goal.</span></button>` + MODES.map((m, i) => `<button class="mcard" data-id="${m.id}"><b>${String(i + 1).padStart(2, "0")} · ${m.name}</b><small>${m.from}</small><span>${m.brief}</span></button>`).join("");
  $("mpicklist").querySelectorAll(".mcard").forEach((b) => b.addEventListener("click", () => startMode(b.dataset.id)));
  $("mopen").addEventListener("click", () => { $("mpick").hidden = false; }); $("mclose").addEventListener("click", () => { $("mpick").hidden = true; });
  $("mbrief").addEventListener("click", () => { $("mbrief").hidden = true; });
}
