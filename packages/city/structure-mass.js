/* StructureMass: three clean-joint structures (Oculus ring sanctuary, Parabolic monolith, Fracture-span rotunda) built from swept profiles,
   with kit parts set on them by rule, in the same shape TowerMass returns, so the tower studio's groups, looks, shape dials and joins all apply.
   Spec: { structure: 'oculus' | 'monolith' | 'rotunda', seed, params: { heightScale, spanScale, channelDepth, fracture } }.
   Structure is plain stone: a stylobate, piers, ribs and arches swept from a fluted profile, a collar at every joint, a plinth under every foot.
   Ornament is spent at the nodes the eye lands on (keystones, apexes, pier heads, the spine of a fin) and nowhere else; the stone between stays quiet.
   Fracture splits chosen spans from their seats and leaves them a little off, with the collars staying behind.
   Which mesh each piece goes to (the studio's part groups): stone -> walls, secondary stone (inner rings, lintels, ties, arms) -> trim, collars and plinths
   -> collars, the glowing core -> panes. Kit parts reach their groups through the sink's sections.
   Out: { walls, trim, collars, panes, roofs, solid, height, lean, stats }, metres. Needs TowerMass and TowerSweep. Classic script -> window.StructureMass. */
(function () {
  'use strict';
  const TM = window.TowerMass, SW = window.TowerSweep; if (!TM || !SW) throw new Error('structure-mass.js needs tower-mass.js and tower-sweep.js first');
  const V = SW.v, TAU = Math.PI * 2, PX = 16, U = 1 / PX, UP = [0, 1, 0], Z = [0, 0, 1];
  const DEF = { heightScale: 1, spanScale: 1, channelDepth: 0.55, fracture: 0.2 };
  const KINDS = { oculus: 'Oculus ring sanctuary', monolith: 'Parabolic monolith', rotunda: 'Fracture-span rotunda' };
  const neg = (a) => V.mul(a, -1), pol = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

  // a mesh that places what is built into it: turned about the vertical, then moved (so a structure can stand beside, behind or round a tower)
  function placed(M, xf) {
    if (!xf) return M; const c = Math.cos(xf.rot), s = Math.sin(xf.rot), rot = (v) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c], o = xf.off;
    return { v: (p, n, ao, j, bl) => { const q = rot(p); return M.v([q[0] + o[0], q[1] + o[1], q[2] + o[2]], rot(n), ao, j, bl ? rot(bl) : null); }, t: M.t, face: M.face, done: M.done };
  }
  /* the working context a builder draws with. meshes: { W, S, C, G, R }; xf: { rot, off } to place it; bare: no platform, no inner works (a frame
     round a tower, not a monument of its own) */
  function context(P, kit, meshes, xf, bare, seed) {
    const rnd = TM.rng((seed * 7919 + 13) >>> 0), stats = kit.stats || { kit: 0, collars: 0 };
    const W = placed(meshes.W, xf), S = placed(meshes.S, xf), C = placed(meshes.C, xf), G = placed(meshes.G, xf), R = placed(meshes.R, xf);
    const pool = kit.pool || {}, byId = (window.CreatureArch && window.CreatureArch.byId) || {}, sink = kit.sink || null;
    const solidity = (p) => { if (p._sol == null) { let A = 0; for (const poly of p.polys) { let a = 0; for (let i = 0; i < poly.length; i++) { const q = poly[(i + 1) % poly.length]; a += poly[i][0] * q[1] - q[0] * poly[i][1]; } A += Math.abs(a) / 2; } p._sol = A / Math.max(1, p.w * p.h); } return p._sol; };
    const clean = (p) => solidity(p) > 0.42 && p.h / p.w >= 1.1;   // a fin that stands as a clean silhouette, not a tendril
    const pick = (role, ok) => { const a = (pool[role] || []).map((p) => byId[p.id]).filter((p) => p && p.polys && (!ok || ok(p))); return a.length ? a[Math.floor(rnd() * a.length)] : null; };
    const rc = xf ? Math.cos(xf.rot) : 1, rs = xf ? Math.sin(xf.rot) : 0, xv = (v) => [v[0] * rc + v[2] * rs, v[1], -v[0] * rs + v[2] * rc], xp = (p) => { const q = xv(p); return xf ? [q[0] + xf.off[0], q[1] + xf.off[1], q[2] + xf.off[2]] : q; };
    // a kit part stood on a base point: its foot on base, its top toward `up`, its width along `right`, its relief out of that plane (a part's origin is its centre, ly runs down)
    const stand = (p, base0, up0, right0, hm, sec) => { if (!sink || !p) return; const base = xp(base0), up = xv(up0), right = xv(right0), s = hm * PX / Math.max(p.h, 1), D = V.cross(right, up); stats.kit++;
      sink.part(p, s, 0, false, 1, (lx, ly, lz) => { const u = hm * PX / 2 - ly, d = lz || 0; return [base[0] * PX + right[0] * lx + up[0] * u + D[0] * d, base[1] * PX + right[1] * lx + up[1] * u + D[1] * d, base[2] * PX + right[2] * lx + up[2] * u + D[2] * d]; }, sec); };
    // a kit halo standing on the axis in two crossed planes, centred on (cx, cy, cz)
    const halo = (p, cx, cy, cz, r, a0) => { if (!sink || !p) return; const s = r * 2 * PX / Math.max(p.w, p.h); stats.kit++; const o = xp([cx, cy, cz]);
      for (let q = 0; q < 2; q++) { const a = a0 + q * Math.PI / 2 + (xf ? xf.rot : 0), sa = Math.sin(a), ca = Math.cos(a);
        sink.part(p, s, 0, false, 1, (lx, ly, lz) => { const d = lz || 0; return [o[0] * PX + lx * sa + d * ca, o[1] * PX - ly, o[2] * PX + lx * ca - d * sa]; }, 'halo'); } };
    return { P, W, S, C, G, R, rnd, pick, clean, stand, halo, seed, stats, sink, bare: !!bare,
      begin: (h) => { if (sink && !bare) sink.begin(U, { top: h * PX }); },
      collar: (pos, dir, w, d, h, up, drift) => { const f = (M) => SW.collar(M, pos, dir, w, d, h, { up }); drift ? SW.drifted(C, f, drift.off, drift.rot) : f(C); stats.collars++; },
      plinth: (base, w, d, h, yaw) => { SW.plinth(C, base, w, d, h, yaw); stats.collars++; },
      piece: (M, drift, f) => (drift ? SW.drifted(M, f, drift.off, drift.rot) : f(M)) };
  }

  function build(spec, kit) {
    kit = kit || {}; const P = Object.assign({}, DEF, spec.params || {}), kind = KINDS[spec.structure] ? spec.structure : 'oculus', seed = (spec.seed || 1042) + (kit.seed || 0) * 131;
    const M = { W: TM.mesh(), S: TM.mesh(), C: TM.mesh(), G: TM.mesh(), R: TM.mesh() }, c = context(P, kit, M, null, false, seed);
    const out = { oculus, monolith, rotunda }[kind](c);
    return { walls: M.W.done(), trim: M.S.done(), collars: M.C.done(), panes: M.G.done(), roofs: M.R.done(), solid: kit.sink ? kit.sink.finish() : null, height: out.height, lean: 0, stats: c.stats, kind };
  }
  /* a structure built into a host's meshes, bare, placed by xf. host: { meshes: { W, S, C, G, R }, sink, pool, seed, stats, xf: { rot, off } }.
     kind: 'oculus' (a halo ring), 'monolith' (a gate of two ribs), 'rotunda' (a colonnade). params as in a spec, plus radius and piers for the colonnade. */
  function attach(kind, params, host) {
    const P = Object.assign({}, DEF, params || {}, { noDeck: true }), c = context(P, host, host.meshes, host.xf, !P.full, host.seed || 1042);
    return { oculus, monolith, rotunda }[KINDS[kind] ? kind : 'oculus'](c);
  }

  // ---------- 1. Oculus ring sanctuary ----------
  function oculus(c) {
    const { P, W, S, C, G, rnd, pick, clean, stand, halo } = c, Sc = P.spanScale, H = 14.5 * P.heightScale, ch = P.channelDepth, frac = P.fracture;
    const deckY = c.bare || P.noDeck ? 0 : SW.stylobate(W, 11.4 * Sc, 3, 0.52), deckPlane = { point: [0, deckY, 0], normal: UP };
    const cy = deckY + H * 0.56, outerR = H * 0.44, innerR = H * 0.2, height = cy + outerR + 2.2; c.begin(height);
    // twin central piers, seated in plinths, rising to the inner ring
    const pierX = 1.55 * Sc, pierTop = cy - Math.sqrt(Math.max(0.5, innerR * innerR - pierX * pierX)) + 0.25;
    for (const sd of c.bare ? [] : [-1, 1]) { const base = [sd * pierX, deckY, 0], top = [sd * pierX, pierTop, 0];
      c.plinth(base, 1.15 * Sc, 1.85 * Sc, 0.55, 0);
      SW.sweep(W, 'channeledPier', SW.line(base, top, 12), { startPlane: deckPlane, endPlane: { point: top, normal: UP }, seatStart: true, channel: ch, up: Z, widthFn: (t) => (1.02 - t * 0.14) * Sc, depthFn: (t) => (1.68 - t * 0.18) * Sc });
      c.collar(top, UP, 1.18 * Sc, 1.88 * Sc, 0.48, Z); }
    // the outer halo: six swept arcs from foot to foot, a collar at every joint, a kit fin standing out of each
    const a0 = -Math.PI * 0.34, a1 = Math.PI - a0, nSeg = 6, footY = cy + Math.sin(a0) * outerR, footPlane = { point: [0, footY, 0], normal: UP };
    for (const sd of [-1, 1]) c.plinth([sd * Math.cos(a0) * outerR, deckY, 0], 1.65 * Sc, 1.95 * Sc, Math.max(0.55, footY - deckY + 0.18), 0);
    const segW = (u) => (1.22 + Math.sin(u * Math.PI) * 0.22) * Sc, fin = [];
    for (let seg = 0; seg < nSeg; seg++) {
      const sa = a0 + seg / nSeg * (a1 - a0), ea = a0 + (seg + 1) / nSeg * (a1 - a0), mid = (sa + ea) / 2;
      if (seg > 0) { const pos = [Math.cos(sa) * outerR, cy + Math.sin(sa) * outerR, 0], tan = [-Math.sin(sa), Math.cos(sa), 0], uG = seg / nSeg, w = segW(uG) * 1.1;
        c.collar(pos, tan, w, 1.52 * Sc * 1.12, 0.4, Z); fin.push([pos, [Math.cos(sa), Math.sin(sa), 0], tan, w, uG]); }
      const cracked = (seg === 2 || seg === 3) && frac > 0.22, pts = []; for (let k = 0; k <= 14; k++) { const a = sa + k / 14 * (ea - sa); pts.push([Math.cos(a) * outerR, cy + Math.sin(a) * outerR, 0]); }
      const drift = cracked ? { off: [Math.cos(mid) * 0.9 * frac, Math.sin(mid) * 1.1 * frac + 0.3 * frac, (rnd() - 0.5) * 0.35 * frac], rot: (mid > Math.PI / 2 ? 1 : -1) * 0.08 * frac } : null;
      c.piece(W, drift, (M) => SW.sweep(M, 'channeledPier', pts, { startPlane: seg === 0 ? footPlane : null, endPlane: seg === nSeg - 1 ? footPlane : null, seatStart: seg === 0, seatEnd: seg === nSeg - 1, channel: ch, up: Z, widthFn: (t) => segW((seg + t) / nSeg), depthFn: () => 1.52 * Sc }));
    }
    for (const [pos, rad, tan, w, uG] of fin) stand(pick('blade', clean), V.add(pos, V.mul(rad, w * 0.42)), rad, tan, (1.3 + 2.1 * Math.sin(uG * Math.PI)) * Sc, 'fan');
    stand(pick('spire'), [0, cy + outerR + 0.45 * Sc, 0], UP, [1, 0, 0], 3 * Sc, 'spire');   // a finial at the crown of the halo
    // inner oculus ring, and the ties that lock it to the halo at the equator
    const ip = []; for (let k = 0; k < 44; k++) { const a = k / 44 * TAU; ip.push([Math.cos(a) * innerR, cy + Math.sin(a) * innerR, 0]); }
    if (!c.bare) SW.sweep(S, 'channeledPier', ip, { closed: true, channel: ch, up: Z, widthFn: () => 0.85 * Sc, depthFn: () => 1.15 * Sc });
    for (const sd of c.bare ? [] : [-1, 1]) { const pi = [sd * innerR, cy, 0], po = [sd * outerR, cy, 0];
      SW.sweep(S, 'octagon', SW.line(pi, po, 4), { startPlane: { point: pi, normal: [sd, 0, 0] }, endPlane: { point: po, normal: [sd, 0, 0] }, up: Z, widthFn: () => 0.68 * Sc, depthFn: () => 0.96 * Sc });
      c.collar(pi, [sd, 0, 0], 0.84 * Sc, 1.12 * Sc, 0.34, Z); c.collar(po, [sd, 0, 0], 0.88 * Sc, 1.18 * Sc, 0.36, Z); }
    // one asymmetric swept fin off the upper halo, spined with kit blades
    const ws = (Math.round(c.seed) % 2 === 0) ? 1 : -1, wa = ws > 0 ? Math.PI * 0.24 : Math.PI * 0.76, root = [Math.cos(wa) * outerR, cy + Math.sin(wa) * outerR, 0], rdir = [Math.cos(wa), Math.sin(wa), 0];
    c.collar(root, rdir, 1.35 * Sc, 1.65 * Sc, 0.52, Z);
    const wing = SW.catmull([root, [ws * outerR * 1.12, cy + outerR * 0.85, 0], [ws * outerR * 1.24, cy + outerR * 1.32, 0], [ws * outerR * 1.15, cy + outerR * 1.68, 0]], 24);
    const ww = (t) => 1.12 * (1 - t * 0.78) * Sc, sw = SW.sweep(W, 'channeledPier', wing, { startPlane: { point: root, normal: rdir }, seatStart: true, channel: ch, up: Z, widthFn: ww, depthFn: (t) => 1.35 * (1 - t * 0.65) * Sc });
    for (const t of [0.22, 0.4, 0.58, 0.76]) { const k = Math.round(t * 24), tg = sw.T[k]; let pp = [-tg[1], tg[0], 0]; if (V.dot(pp, V.sub(wing[k], [0, cy, 0])) < 0) pp = neg(pp);
      stand(pick('blade', clean), V.add(wing[k], V.mul(pp, ww(t) * 0.4)), pp, tg, (2.4 - 1.3 * t) * Sc, 'fan'); }
    // flanking arms, each tied to the halo's leg by a lintel
    for (const sd of c.bare ? [] : [-1, 1]) { const ax = sd * 7.8 * Sc, ah = H * 0.34, base = [ax, deckY, -0.8 * Sc], top = [ax, deckY + ah, -0.8 * Sc];
      c.plinth(base, 1.1 * Sc, 1.25 * Sc, 0.45, 0);
      SW.sweep(S, 'channeledPier', SW.line(base, top, 8), { startPlane: deckPlane, endPlane: { point: top, normal: UP }, seatStart: true, channel: ch, up: Z, widthFn: (t) => (0.95 - t * 0.15) * Sc, depthFn: (t) => (1.1 - t * 0.15) * Sc });
      c.collar(top, UP, 1.12 * Sc, 1.28 * Sc, 0.38, Z);
      const yb = deckY + ah * 0.78, ab = Math.asin(Math.max(-1, Math.min(1, (yb - cy) / outerR))), bs = [ax, yb, -0.8 * Sc], be = [sd * Math.cos(ab) * outerR, yb, -0.4 * Sc];
      SW.sweep(S, 'octagon', SW.line(bs, be, 6), { startPlane: { point: bs, normal: [-sd, 0, 0] }, endPlane: { point: be, normal: [-sd, 0, 0] }, up: UP, widthFn: () => 0.56 * Sc, depthFn: () => 0.76 * Sc });
      c.collar(bs, [-sd, 0, 0], 0.72 * Sc, 0.92 * Sc, 0.32, UP); c.collar(be, [-sd, 0, 0], 0.76 * Sc, 0.98 * Sc, 0.34, UP); }
    // the luminous core, with a kit halo turning round it
    const cr = innerR * 0.42, cp = []; for (let i = 0; i <= 14; i++) { const f = i / 14 * Math.PI; cp.push([Math.max(0.01, cr * Math.sin(f)), cy - cr * Math.cos(f)]); }
    if (!c.bare) { TM.lathe(G, cp, { soft: true, segs: 28 }); halo(pick('halo'), 0, cy, 0, innerR * 0.7, 0); }
    return { height };
  }

  // ---------- 2. Parabolic monolith ----------
  function monolith(c) {
    const { P, W, S, C, pick, clean, stand } = c, Sc = P.spanScale, H = 18 * P.heightScale, ch = P.channelDepth, frac = P.fracture;
    const deckY = c.bare || P.noDeck ? 0 : SW.stylobate(W, 8.6 * Sc, 3, 0.46), deckPlane = { point: [0, deckY, 0], normal: UP };
    const apex = [0.85 * Sc, deckY + H, 0], lf = [-4.2 * Sc, deckY, -0.7 * Sc], rf = [3.8 * Sc, deckY, 0.7 * Sc], height = apex[1] + 1.8; c.begin(height);
    c.plinth(lf, 1.65 * Sc, 2.05 * Sc, 0.65, 0.15); c.plinth(rf, 1.65 * Sc, 2.05 * Sc, 0.65, -0.15);
    const lc = [lf, [-4 * Sc, deckY + H * 0.42, -0.55 * Sc], [-2.1 * Sc, deckY + H * 0.8, -0.25 * Sc], apex], rc = [rf, [3.6 * Sc, deckY + H * 0.4, 0.55 * Sc], [2.4 * Sc, deckY + H * 0.78, 0.25 * Sc], apex];
    const lp = SW.catmull(lc, 32), rp = SW.catmull(rc, 32), tl = V.norm(V.sub(lp[32], lp[31])), tr = V.norm(V.sub(rp[32], rp[31]));
    let bis = V.sub(tl, tr); bis = V.len(bis) < 1e-3 ? [1, 0, 0] : V.norm(bis);   // the two ribs meet on the bisector plane, flush
    const rightDrift = frac > 0.22 ? { off: [0.45 * frac, 0.42 * frac, 0.22 * frac], rot: -0.035 * frac } : null;
    const rib = (pts, plane, wA, dA) => (M) => SW.sweep(M, 'channeledPier', pts, { startPlane: deckPlane, endPlane: plane, seatStart: true, channel: ch, up: Z, widthFn: (t) => (wA - t * 0.52) * Sc, depthFn: (t) => (dA - t * 0.45) * Sc });
    rib(lp, { point: apex, normal: bis }, 1.45, 1.85)(W);
    c.piece(W, rightDrift, rib(rp, { point: apex, normal: neg(bis) }, 1.42, 1.82));
    c.collar(V.add(apex, [0, 0.2, 0]), UP, 1.3 * Sc, 1.7 * Sc, 1.1, Z, rightDrift);   // a keystone block clamping both rib tips
    stand(pick('spire'), V.add(apex, [0, 0.75 * Sc, 0]), UP, [1, 0, 0], 3.4 * Sc, 'spire');
    // blades down the outer edge of each rib: a spine
    for (const [pts, sd] of [[lp, -1], [rp, 1]]) for (const t of [0.2, 0.38, 0.56, 0.74]) { const k = Math.round(t * 32), tg = V.norm(V.sub(pts[Math.min(32, k + 1)], pts[k - 1])); let pp = [-tg[1], tg[0], 0]; if (pp[0] * sd < 0) pp = neg(pp);
      stand(pick('blade', clean), V.add(pts[k], V.mul(pp, (1.45 - t * 0.52) * Sc * 0.4)), pp, tg, (2.3 - 1.2 * t) * Sc, 'fan'); }
    // the nested inner arch, set into collars on the main ribs
    const mL = SW.catmullAt(lc, 0.46), mR = SW.catmullAt(rc, 0.44), span = V.norm(V.sub(mR, mL));
    c.collar(mL, span, 1.28 * Sc, 1.62 * Sc, 0.46, Z); c.collar(mR, neg(span), 1.28 * Sc, 1.62 * Sc, 0.46, Z);
    const ic = [mL, [-1.4 * Sc, deckY + H * 0.62, -0.15 * Sc], [0.2 * Sc, deckY + H * 0.68, 0], [1.8 * Sc, deckY + H * 0.6, 0.15 * Sc], mR], ip = SW.catmull(ic, 28);
    SW.sweep(S, 'channeledPier', ip, { startPlane: { point: mL, normal: span }, endPlane: { point: mR, normal: neg(span) }, channel: ch, up: Z, widthFn: (t) => (0.78 - Math.sin(t * Math.PI) * 0.16) * Sc, depthFn: () => 1.05 * Sc });
    stand(pick('lamp', (p) => p.side === 'center'), [ip[14][0], ip[14][1] - 0.5 * Sc - 1.9 * Sc, ip[14][2]], UP, [1, 0, 0], 1.9 * Sc, 'lamp');   // a lamp hung from its crown
    // low flanking pylons on the platform
    for (const sd of [-1, 1]) { const b = [sd * 6.4 * Sc, deckY, 0], t = [sd * 6.4 * Sc, deckY + H * 0.24, 0];
      c.plinth(b, 1.05 * Sc, 1.15 * Sc, 0.45, 0);
      SW.sweep(S, 'channeledPier', SW.line(b, t, 8), { startPlane: deckPlane, endPlane: { point: t, normal: UP }, seatStart: true, channel: ch, up: Z, widthFn: (u) => (0.88 - u * 0.18) * Sc, depthFn: (u) => (0.98 - u * 0.18) * Sc });
      c.collar(t, UP, 0.96 * Sc, 1.08 * Sc, 0.34, Z); }
    return { height };
  }

  // ---------- 3. Fracture-span rotunda ----------
  function rotunda(c) {
    const { P, W, S, C, rnd, pick, clean, stand } = c, Sc = P.spanScale, H = 15.5 * P.heightScale, ch = P.channelDepth, frac = P.fracture, R0 = P.radius || 7.6 * Sc;
    const deckY = c.bare || P.noDeck ? 0 : SW.stylobate(W, R0 * 1.24, 3, 0.46), deckPlane = { point: [0, deckY, 0], normal: UP }, height = deckY + H * 1.15; c.begin(height);
    const n = P.piers || 8, piers = [];
    for (let i = 0; i < n; i++) {
      const th = i / n * TAU + Math.PI / n, ct = Math.cos(th), st = Math.sin(th), pH = H * (1 + Math.cos(th * 2) * 0.12), cut = i > 1 && rnd() < frac * 0.38, aH = cut ? pH * (0.52 + rnd() * 0.22) : pH;
      const base = [ct * R0, deckY, st * R0], top = [ct * R0 * 0.96, deckY + aH, st * R0 * 0.96], tang = [-st, 0, ct];
      c.plinth(base, 1.32 * Sc, 1.52 * Sc, 0.55, th);
      SW.sweep(W, 'channeledPier', SW.line(base, top, 12), { startPlane: deckPlane, endPlane: { point: top, normal: UP }, seatStart: true, channel: ch, up: tang, widthFn: (t) => (1.08 - t * 0.22) * Sc, depthFn: (t) => (1.28 - t * 0.24) * Sc });
      if (!cut) { c.collar(top, UP, 1.15 * Sc, 1.36 * Sc, 0.44, tang); stand(pick('spire'), V.add(top, [0, 0.2, 0]), UP, tang, 2.3 * Sc, 'spire'); }
      piers.push({ th, top, cut });
    }
    // lintels between the pier heads, each with a keystone collar and a lamp; fractured ones drift off
    for (let i = 0; i < n; i++) {
      const nx = (i + 1) % n, A = piers[i], B = piers[nx]; if (A.cut || B.cut) continue;
      const a0 = A.th, a1 = B.th + (nx === 0 ? TAU : 0), mid = (a0 + a1) / 2, y = Math.min(A.top[1], B.top[1]) - 0.12, rs = R0 * 0.96, ps = pol(rs, a0, y), pe = pol(rs, a1, y);
      const cracked = i > 0 && rnd() < frac * 0.55, drift = cracked ? { off: [Math.cos(mid) * 0.55 * frac, (0.65 + rnd() * 0.55) * frac, Math.sin(mid) * 0.55 * frac], rot: 0.03 * frac } : null;
      const pts = []; for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(pol(rs, a0 + u * (a1 - a0), y + Math.sin(u * Math.PI) * 1.15 * Sc)); }
      c.piece(S, drift, (M) => SW.sweep(M, 'channeledPier', pts, { startPlane: { point: ps, normal: [-Math.sin(a0), 0, Math.cos(a0)] }, endPlane: { point: pe, normal: [-Math.sin(a1), 0, Math.cos(a1)] }, channel: ch, up: UP, widthFn: () => 0.76 * Sc, depthFn: (u) => (0.94 - Math.sin(u * Math.PI) * 0.16) * Sc }));
      const crown = pol(rs, mid, y + 1.15 * Sc), ctan = [-Math.sin(mid), 0, Math.cos(mid)];
      c.collar(crown, ctan, 0.88 * Sc, 1.08 * Sc, 0.34, UP, drift);
      stand(pick('lamp', (p) => p.side === 'center'), V.add(V.add(crown, [0, 0.3, 0]), drift ? drift.off : [0, 0, 0]), UP, ctan, 1.5 * Sc, 'lamp');
    }
    // suspended inner arcs, always a little adrift, each with a collar at both ends and a blade crest
    const ir = P.innerR || R0 * 0.48, iy = deckY + H * 0.54;
    for (let s = 0; s < (c.bare && !P.arcs ? 0 : 4); s++) {
      const a0 = s / 4 * TAU + 0.18, a1 = (s + 0.72) / 4 * TAU + 0.18, mid = (a0 + a1) / 2, pts = []; for (let k = 0; k <= 14; k++) pts.push(pol(ir, a0 + k / 14 * (a1 - a0), iy));
      const drift = { off: [Math.cos(mid) * 0.45 * frac, (s % 2 === 0 ? 0.65 : -0.35) * frac, Math.sin(mid) * 0.45 * frac], rot: 0.025 * frac };
      c.piece(S, drift, (M) => SW.sweep(M, 'octagon', pts, { up: UP, widthFn: () => 0.64 * Sc, depthFn: () => 0.82 * Sc }));
      c.collar(pts[0], [-Math.sin(a0), 0, Math.cos(a0)], 0.76 * Sc, 0.94 * Sc, 0.28, UP, drift); c.collar(pts[14], [-Math.sin(a1), 0, Math.cos(a1)], 0.76 * Sc, 0.94 * Sc, 0.28, UP, drift);
      const mp = pol(ir, mid, iy), rad = [Math.cos(mid), 0, Math.sin(mid)];
      stand(pick('blade', clean), V.add(V.add(mp, V.mul(rad, 0.42 * Sc)), drift.off), rad, [-Math.sin(mid), 0, Math.cos(mid)], 1.5 * Sc, 'fan');
    }
    return { height };
  }

  // a seed's variation: proportions nudged a little, never the structure. seed 1 is the spec as written.
  function vary(spec, seed) {
    const o = JSON.parse(JSON.stringify(spec)); o.params = Object.assign({}, DEF, o.params || {}); if (!(seed > 1)) return o;
    const r = TM.rng(seed * 2654435761), j = (v, k, lo, hi) => Math.min(hi, Math.max(lo, +(v * (1 + (r() * 2 - 1) * k)).toFixed(3)));
    o.params.heightScale = j(o.params.heightScale, 0.08, 0.7, 1.5); o.params.spanScale = j(o.params.spanScale, 0.08, 0.75, 1.4);
    o.params.channelDepth = Math.min(0.9, Math.max(0, +(o.params.channelDepth + (r() * 2 - 1) * 0.1).toFixed(3)));
    o.seed = (o.seed || 1042) + seed; return o;
  }
  window.StructureMass = { build, attach, vary, KINDS, DEF };
})();
