/* DroneMass: a DroneKit recipe built in 3D, with the tower studio's own builders.
     kit parts      PartSolid (packages/parts/part-solid.js) bakes each part's drawing into a solid; the solid is then laid on the core:
                    shell plates wrapped over the sphere round the lens, fins and spikes stood out from it, the lens bezel pressed onto its front,
                    claws on the arms' tips
     the core       TowerMass.lathe: an orb, a faceted orb (sides 8), or two halves split round a glowing heart
     rings, arches  TowerSweep.sweep of the channelled profile (the oculus ring and the monolith rib), a TowerSweep.collar at every joint
   Every piece is returned on its own, with the node it hangs from and its hinge, so the page can rig and animate it.
     DroneMass.build(recipe, parts) -> { pieces: [{ node, group, mesh, pivot, axis }], R, extent }
   group is a look group: 'body', 'trim', 'fins', 'lamps', 'panes', 'collar' (the tower studio's groups).
   mesh is TowerMass.mesh().done(): { positions, normals, ao, join, blend, indices }, metres, in the node's own frame.
   Needs PartSolid (with Delaunator), TowerMass, TowerSweep, DroneKit. Classic script -> window.DroneMass. */
(function () {
  'use strict';
  const TM = window.TowerMass, SW = window.TowerSweep, PS = window.PartSolid, DK = window.DroneKit;
  const V = SW.v, TAU = Math.PI * 2, Z = [0, 0, 1], UP = [0, 1, 0];
  const sph = (th, al) => [Math.sin(th) * Math.cos(al), Math.sin(th) * Math.sin(al), Math.cos(th)];
  const eTh = (th, al) => [Math.cos(th) * Math.cos(al), Math.cos(th) * Math.sin(al), -Math.sin(th)];
  const eAl = (al) => [-Math.sin(al), Math.cos(al), 0];

  // ---- a kit part baked once per mode ----
  const cache = new Map();
  function bake(p, mode, thick) {
    const key = p.id + mode + thick; if (cache.has(key)) return cache.get(key);
    let out = null;
    try { const rd = PS.read(p.solid || p.svg);   // a line-art part carries a traced, filled outline for its solid
 if (rd.outer && rd.outer.length) { const b = PS.build(rd, { mode, thick, inner: 0.35, crease: 0.55, edge: 0.06, res: 56, grid: 160, holes: p.holes ? true : undefined }); /* a made part's cut-outs go through */ out = { b, box: rd.box }; } } catch (e) { out = null; }
    cache.set(key, out); return out;
  }
  /* lay a baked part into M through fn(u, v, w): u along its long axis from its root (metres), v across it (metres, signed), w off its plane.
     L: the length its long axis is given; W: the width its short side is given (default: kept in proportion). Normals come from the laid surface. */
  function lay(M, p, mode, thick, L, W, fn, o) {
    o = o || {}; const k = bake(p, mode, thick); if (!k) return 0;
    const { b, box } = k, long = box.w >= box.h * 0.85, s = L / (long ? box.w : box.h), sw = W ? W / (long ? box.h : box.w) : o.minW ? Math.max(s, o.minW / (long ? box.h : box.w)) : s, P = b.positions, n = P.length / 3;
    const pos = new Array(n);
    for (let i = 0; i < n; i++) {
      const dx = b.cx + P[i * 3], dy = b.cy - P[i * 3 + 1], z = P[i * 3 + 2];
      let u = long ? (dx - box.x) * s : (dy - box.y) * s, v = long ? (dy - (box.y + box.h / 2)) * sw : (dx - (box.x + box.w / 2)) * sw;
      if (o.flip) v = -v;
      pos[i] = fn(u, v, z * s * (o.wk || 1));
    }
    const N = pos.map(() => [0, 0, 0]), I = b.indices;
    for (let t = 0; t < I.length; t += 3) { const a = pos[I[t]], c = pos[I[t + 1]], d = pos[I[t + 2]], g = V.cross(V.sub(c, a), V.sub(d, a)); for (const j of [I[t], I[t + 1], I[t + 2]]) { N[j][0] += g[0]; N[j][1] += g[1]; N[j][2] += g[2]; } }
    const ids = pos.map((q, i) => M.v(q, V.norm(N[i]), b.ao ? b.ao[i] : 1, o.join ? o.join(q) : 0, o.blend || null));
    for (let t = 0; t < I.length; t += 3) M.t(ids[I[t]], ids[I[t + 1]], ids[I[t + 2]]);
    return 1;
  }
  // a mesh built in its own frame and turned: y up -> z forward (a lathe made round y, set facing the viewer)
  function yToZ(D) { const R = (A) => { for (let i = 0; i < A.length; i += 3) { const y = A[i + 1], z = A[i + 2]; A[i + 1] = -z; A[i + 2] = y; } }; R(D.positions); R(D.normals); R(D.blend); return D; }
  const shift = (D, d) => { for (let i = 0; i < D.positions.length; i += 3) { D.positions[i] += d[0]; D.positions[i + 1] += d[1]; D.positions[i + 2] += d[2]; } return D; };

  function build(R, parts) {
    const pieces = [], c = R.core.r, byId = (id) => parts[id], F = DK.form(R), S = F.S, form = R.core.form;
    const sc = (p) => [p[0] * S[0], p[1] * S[1], p[2] * S[2]];
    const put = (node, group, M, pivot, axis, extra) => { const D = M.done ? M.done() : M; if (D.indices.length) pieces.push(Object.assign({ node, group, mesh: D, pivot: pivot || [0, 0, 0], axis: axis || null }, extra || {})); };
    // a lathe round the vertical from a profile in core radii: [r, y], bottom to top
    const lathe = (prof, o) => { const M = TM.mesh(); TM.lathe(M, prof.map(([r, y]) => [Math.max(0.001, r * c), y * c]), o || {}); return M.done(); };
    const arc = (r, y0, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([Math.cos(a) * r, y0 + Math.sin(a) * r]); } return o; };
    const band = (group, r, y0, axis, w, d, prof) => { const M = TM.mesh(); SW.sweep(M, prof || 'channeledPier', ring(r * c, 72, y0 * c, axis), { closed: true, channel: 0.6, up: axis === 'z' ? Z : axis === 'y' ? UP : [1, 0, 0], widthFn: () => w * c, depthFn: () => d * c }); put('body', group, M); };
    const HP = Math.PI / 2;
    /* ---- the socket grid: the plan says which socket each part takes. A taken socket gets a mount (a collar, on a stalk where the surface stands off
       the core); an open one left empty gets a small port, so the grid shows on the body ---- */
    const rad = R.sym === 'radial', PH = R.sym === 'free' ? 0.4 : HP, xf = (M, f) => { const D = M.done ? M.done() : M; for (const k of ['positions', 'normals', 'blend']) { const A = D[k]; if (A) for (let i = 0; i + 2 < A.length; i += 3) { const q = f(A[i], A[i + 1], A[i + 2]); A[i] = q[0]; A[i + 1] = q[1]; A[i + 2] = q[2]; } } return D; };
    const PL = DK.plan(R), tanOf = (n, to) => { const t = V.sub(to, V.mul(n, V.dot(to, n))); return V.len(t) < 0.08 ? null : V.norm(t); }, backOf = (n) => tanOf(n, [0, 0, -1]) || UP;
    { const Mt = TM.mesh(), Pt = TM.mesh();
      for (const s of PL.sockets) { if (!s.open) continue; const used = PL.take[s.id], up = backOf(s.n);
        if (used) { if (s.stalk) SW.sweep(Mt, 'octagon', SW.line(V.sub(s.base, V.mul(s.n, 0.04 * c)), s.p, 3), { up, widthFn: () => 0.1 * c, depthFn: () => 0.1 * c });
          SW.collar(Mt, s.p, s.n, 0.24 * c, 0.24 * c, 0.07 * c, { up }); }
        else SW.collar(Pt, s.base, s.n, 0.1 * c, 0.1 * c, 0.035 * c, { up }); }
      put('body', 'collar', Mt); put('body', 'trim', Pt); }

    /* ---- the body, by form ---- */
    if (form === 'split') {
      const g = c * 0.17;
      for (const sd of [1, -1]) { const M = TM.mesh(), prof = [];
        for (let i = 0; i <= 16; i++) { const a = i / 16 * HP; prof.push([Math.max(0.001, Math.cos(a) * c), sd * (g + Math.sin(a) * c * 0.98)]); }
        if (sd < 0) prof.reverse();
        TM.lathe(M, prof, { soft: true, segs: 64 });
        TM.lathe(M, sd > 0 ? [[0.001, g], [c * 0.995, g]] : [[c * 0.995, -g], [0.001, -g]], { segs: 64 });
        SW.sweep(M, 'channeledPier', ring(c, 64, sd * g * 1.05, 'y'), { closed: true, channel: 0.5, up: UP, widthFn: () => 0.07 * c, depthFn: () => 0.1 * c });
        put(sd > 0 ? 'half+' : 'half-', 'body', M); }
      put('heart', 'trim', lathe(arc(0.5, 0, -HP, HP, 18), { soft: true, segs: 48 })); put('heart', 'lamps', lathe(arc(0.6, 0, -HP, HP, 18), { soft: true, segs: 48 }));
    } else if (form === 'shelled') {   // a glowing core; the armour shells that stand off it are built with the plates, below
      put('heart', R.core.glass ? 'panes' : 'trim', lathe(arc(0.8, 0, -HP, HP, 20), { soft: true, segs: 56 })); put('heart', 'lamps', lathe(arc(0.84, 0, -HP, HP, 20), { soft: true, segs: 56 }));
      band('collar', 0.86, 0, 'z', 0.05, 0.06);
    } else if (form === 'saucer') {   // a banded disc, a cupola the lens rides, a lit rim
      put('body', 'body', lathe([[0, -0.3], [0.55, -0.27], [1.0, -0.14], [1.3, -0.03], [1.3, 0.04], [0.95, 0.12], [0.6, 0.17], [0.5, 0.2]], { segs: 72 }));
      put('body', 'body', lathe(arc(0.5, 0.14, 0.1, HP, 12), { soft: true, segs: 56 }));
      band('lamps', 1.3, 0.005, 'y', 0.05, 0.06, 'octagon'); band('trim', 0.62, -0.27, 'y', 0.07, 0.07); band('collar', 0.52, 0.2, 'y', 0.06, 0.06);
    } else if (form === 'capsule') {   // long along its heading, the lens on the nose
      put('body', 'body', yToZ(lathe(arc(0.72, -0.58, -HP, 0, 12).concat(arc(0.72, 0.58, 0, HP, 12)), { soft: true, segs: 56 })));
      band('trim', 0.725, 0.45, 'z', 0.07, 0.1); band('trim', 0.725, -0.5, 'z', 0.07, 0.1); band('collar', 0.722, 0, 'z', 0.03, 0.035);
    } else if (form === 'dish') {   // an orb whose face is hollowed: the lens sits deep in the dish
      const prof = arc(1, 0, -HP, 0.3576, 20); prof.push([0.9, 0.39]); for (let k = 0; k <= 8; k++) { const r = 0.86 * (1 - k / 8); prof.push([r, 0.35 - 0.33 * (1 - (r / 0.86) * (r / 0.86))]); }
      put('body', 'body', yToZ(lathe(prof, { soft: true, segs: 72 })));
      band('trim', 0.92, 0.37, 'z', 0.07, 0.09); band('collar', 1.0, -0.2, 'z', 0.05, 0.08);
    } else if (form === 'dome') {   // a deck, an eye-ball on it, a glass dome over both
      put('body', 'body', lathe([[0, -0.35], [0.7, -0.33], [1.12, -0.12], [1.12, 0], [1.0, 0.06], [0, 0.06]], { segs: 72 }));
      put('body', 'trim', lathe(arc(0.5, 0.42, -HP, HP, 18), { soft: true, segs: 48 }));
      put('body', 'panes', lathe(arc(0.98, 0.06, 0, HP, 14), { soft: true, segs: 64 }));
      band('collar', 1.12, -0.06, 'y', 0.06, 0.08); band('lamps', 0.75, -0.335, 'y', 0.04, 0.04, 'octagon');
    } else {
      if (form === 'facet') { const M = TM.mesh(); TM.lathe(M, [[0.001, -c], [c * 0.62, -c * 0.8], [c * 0.97, -c * 0.32], [c * 0.97, c * 0.32], [c * 0.62, c * 0.8], [0.001, c]], { sides: 8 }); put('body', 'body', M); }
      else put('body', 'body', lathe(arc(1, 0, -HP, HP, 28), { soft: true, segs: 72 }));
      band('trim', 1.005, 0, 'z', 0.075, 0.11);   // the face belt
      if (form === 'orb') { band('collar', 1.0, 0, 'y', 0.03, 0.035); band('collar', 1.0, 0, 'x', 0.03, 0.035); }   // the grid's other two middle rings, as seams: sockets sit where seams cross
    }

    /* ---- the lens, in its own frame: the centre of the sphere it rides, looking along +z (the rig turns it to its place) ---- */
    const Lr = F.lensR * c, lr = R.lens.r, zf = form === 'split' ? Lr : Lr > 0 ? Math.sqrt(Math.max(0.01, Lr * Lr - lr * lr)) : 0.04 * c;
    {
      const So = TM.mesh(); TM.lathe(So, [[lr * 1.12, 0], [lr * 1.1, 0.05 * c], [lr * 0.9, 0.06 * c], [lr * 0.86, -0.02], [0.001, -0.02]], { segs: 48 }); put('lens', 'trim', shift(yToZ(So.done()), [0, 0, zf]));
      const lp = byId(R.lens.part);
      if (lp && Lr > 0 && form !== 'split') { const K = TM.mesh(), Rl = Lr + 0.012, s2 = lr * 2.5, k = bake(lp, 'plate', 0.25);
        if (k) { const { box } = k, cx0 = box.x + box.w / 2, cy0 = box.y + box.h / 2, s1 = s2 / Math.max(box.w, box.h), P = k.b.positions, n = P.length / 3, pos = [];
          for (let i = 0; i < n; i++) { const dx = (k.b.cx + P[i * 3] - cx0) * s1, dy = -(k.b.cy - P[i * 3 + 1] - cy0) * s1, rho = Math.hypot(dx, dy), th = rho / Rl, an = Math.atan2(dy, dx), r = Rl + P[i * 3 + 2] * s1 * 0.6; pos.push(V.mul(sph(th, an), r)); }
          const I = k.b.indices, Nn = pos.map(() => [0, 0, 0]);
          for (let t = 0; t < I.length; t += 3) { const a = pos[I[t]], b2 = pos[I[t + 1]], d = pos[I[t + 2]], g = V.cross(V.sub(b2, a), V.sub(d, a)); for (const j of [I[t], I[t + 1], I[t + 2]]) { Nn[j][0] += g[0]; Nn[j][1] += g[1]; Nn[j][2] += g[2]; } }
          const ids = pos.map((q, i) => K.v(q, V.norm(Nn[i]), k.b.ao ? k.b.ao[i] : 1, 0, null)); for (let t = 0; t < I.length; t += 3) K.t(ids[I[t]], ids[I[t + 1]], ids[I[t + 2]]); }
        put('lens', 'fins', K); }
      const G = TM.mesh(), h = lr * 0.42, gp = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * HP; gp.push([Math.max(0.001, Math.sin(a) * lr * 0.88), Math.cos(a) * h]); }
      TM.lathe(G, gp.reverse(), { soft: true, segs: 48 }); put('lens', 'panes', shift(yToZ(G.done()), [0, 0, zf + 0.02]));
      const Ir = TM.mesh();
      if (R.lens.iris === 'slit') SW.sweep(Ir, 'octagon', SW.line([-lr * 0.85, 0, zf + 0.03], [lr * 0.85, 0, zf + 0.03], 6), { up: Z, widthFn: () => lr * 0.28, depthFn: () => 0.05 });
      else if (R.lens.iris === 'turbine') { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; SW.sweep(Ir, 'keel', SW.catmull([[0, 0, zf + 0.03], [Math.cos(a + 0.3) * lr * 0.4, Math.sin(a + 0.3) * lr * 0.4, zf + 0.04], [Math.cos(a + 0.7) * lr * 0.78, Math.sin(a + 0.7) * lr * 0.78, zf + 0.03]], 8), { up: Z, widthFn: (t) => lr * 0.24 * (1 - t * 0.6), depthFn: () => 0.04 }); } }
      else TM.lathe(Ir, [[lr * 0.42, 0], [lr * 0.3, 0.025], [0.001, 0.03]], { soft: true, segs: 40 });
      put('lens', 'lamps', R.lens.iris === 'eye' ? shift(yToZ(Ir.done()), [0, 0, zf + 0.02]) : Ir);
    }

    /* ---- armour shells (after Protoss shells and Arcane's chunky metal): a thick plate with a chamfered rim, a sunk field, a boss with a lit port,
       and a kit part laid in the field as inlaid ornament. Each on a hinge at its root, so a scan opens them off the core ---- */
    if (F.armour) { const A = DK.armour(R), r0 = c * 0.98, NS = 34, sp0 = byId(R.shell.part);
      /* each shell is a bevelled crescent swept along its centre line over the core (TowerSweep: every profile edge keeps its own normal, so the
         edges are crisp): a chamfered slab with a channel down its spine and a lit strip in the channel, rising off the core toward a sharp tail */
      for (let i = 0; i < A.n; i++) { const M = TM.mesh(), Lm = TM.mesh(), Hp = V.mul(A.dir(i, 0, 0), r0), al = A.a0 + i / A.n * TAU, pts = [], ws = [], ds = [];
        for (let k = 0; k <= NS; k++) { const u = k / NS, d = A.dir(i, u, 0), r = r0 * A.flare(u) + c * 0.07; pts.push(V.sub(V.mul(d, r), Hp));
          ws.push(2 * Math.sin(A.hwAt(u)) * r * Math.sin(A.th0 + u * (A.th1 - A.th0)) * 0.98 + c * 0.012); ds.push(c * (0.05 + 0.1 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.5))); }
        const up = V.norm(A.dir(i, 0, 0)), res = SW.sweep(M, 'channeledPier', pts, { up, channel: 0.62, widthFn: (t, k) => ws[k], depthFn: (t, k) => ds[k] });
        // which way is out: the strip sits in the outer channel
        const out = res && V.dot(res.B[Math.floor(NS / 2)], A.dir(i, 0.5, 0)) > 0 ? 1 : -1;
        const sPts = []; for (let k = 3; k <= NS - 4; k++) sPts.push(V.add(pts[k], V.mul(res.B[k], out * ds[k] * 0.36)));
        SW.sweep(Lm, 'octagon', sPts, { up, widthFn: (t, j) => ws[j + 3] * 0.11, depthFn: () => c * 0.018 });
        put('petal', 'body', M, Hp, eAl(al), { index: i }); put('petal', 'lamps', Lm, Hp, eAl(al), { index: i });
        // a lit boss two-fifths along, set in a collar: the gem the eye goes to
        const kB = Math.round(NS * 0.4), pB = V.add(pts[kB], V.mul(res.B[kB], out * ds[kB] * 0.5)), nB = V.mul(res.B[kB], out), G = TM.mesh(), Cb = TM.mesh();
        SW.collar(Cb, pB, nB, ws[kB] * 0.42, ws[kB] * 0.42, c * 0.05, { up: res.T[kB] });
        TM.lathe(G, sphereProf(ws[kB] * 0.15, 8), { soft: true, segs: 16 }); put('petal', 'collar', Cb, Hp, eAl(al), { index: i }); put('petal', 'lamps', shift(G.done(), V.add(pB, V.mul(nB, c * 0.02))), Hp, eAl(al), { index: i });
        // the plate slot's kit drawing, once, toward the tail, as a raised badge in the trim's material
        if (sp0) { const O = TM.mesh(); lay(O, sp0, 'plate', 0.22, 1, 0.5, (u, v, w) => { const uu = 0.6 + 0.24 * u, d = A.dir(i, uu, v * 0.5); return V.sub(V.mul(d, r0 * A.flare(uu) + c * 0.07 + ds[Math.round(uu * NS)] * 0.5 + 0.004 + Math.max(0, w) * c * 0.12), Hp); }, { wk: 1 });
          put('petal', 'collar', O, Hp, eAl(al), { index: i }); } }
      // a hex cage over the glowing heart (the dual of a subdivided icosahedron: 12 pentagons, 30 hexagons), the pattern the glow shows through
      { const Cg = TM.mesh(), rC = c * 0.865; for (const [a, b] of hexCage()) SW.sweep(Cg, 'octagon', [V.mul(a, rC), V.mul(b, rC)], { up: a, widthFn: () => c * 0.022, depthFn: () => c * 0.03, caps: true }); put('heart', 'trim', Cg); }
    }

    /* ---- shell plates wrapped round the nose, each on a hinge at its root ---- */
    const sp = byId(R.shell.part), Rp = c * 1.06;
    for (let i = 0; i < R.shell.n && sp && F.plates && !F.armour; i++) {
      const al = R.shell.a0 + i / R.shell.n * TAU, th0 = R.shell.theta0, Hp = sc(V.mul(sph(th0, al), Rp)), M = TM.mesh();
      const L = R.shell.len, thMid = th0 + L / Rp / 2, Wd = R.shell.width * TAU / R.shell.n * Rp * Math.sin(Math.min(HP, thMid));
      lay(M, sp, 'plate', 0.32, L, Wd, (u, v, w) => { const th = th0 + u / Rp, a = al + v / (Rp * Math.max(0.25, Math.sin(th))), r = Rp + w * 0.7 + u * 0.04; return V.sub(sc(V.mul(sph(th, a), r)), Hp); }, { wk: 0.7 });
      put('petal', 'fins', M, Hp, eAl(al), { index: i });
    }

    /* ---- fins and spikes, each on a hinge at its root ---- */
    const fp = byId(R.fins.part);
    PL.fins.forEach((sl, i) => {
      if (!fp) return;
      const d = sl.n, et = backOf(d), ea = V.norm(V.cross(d, et)), P0 = V.sub(sl.p, V.mul(d, 0.05 * c)), sw = R.fins.at === 'back' ? R.fins.lat * 0.6 : 0;
      const dir = V.norm(V.add(d, V.mul(et, sw))), M = TM.mesh();
      lay(M, fp, 'blade', 0.6, R.fins.len, 0, (u, v, w) => V.add(V.add(V.mul(dir, u), V.mul(et, v)), V.mul(ea, w)), { minW: R.fins.len * 0.3, flip: !rad && d[0] < -0.01, join: (q) => Math.max(0, 1 - V.len(q) / 0.12), blend: d });
      put('fin', 'fins', M, P0, ea, { index: i });
    });

    /* ---- orbit rings: swept, collared at their nodes ---- */
    R.rings.forEach((g, i) => {
      /* a wide flat band (the astrolabe's ring, not a wire): broad in the plane of the ring, thin across it, a channel cut in both faces,
         lit segments set in the channel at a steady beat, ticks across the band, a faceted gem in a collar at each node */
      const M = TM.mesh(), C = TM.mesh(), Lm = TM.mesh(), pts = ring(g.r, 120, 0, 'z'), BW = g.w * 2.4, BD = g.d * 0.6;
      SW.sweep(M, 'channeledPier', pts, { closed: true, channel: 0.7, up: Z, widthFn: () => BW, depthFn: () => BD });
      const NT = R.sym === 'free' ? Math.max(12, Math.round(g.r * 9)) : 8 * Math.max(2, Math.round(g.r * 1.4));
      for (let k = 0; k < NT; k++) { const a0 = (k + 0.18) / NT * TAU, a1 = (k + 0.62) / NT * TAU, seg = [];
        for (let q = 0; q <= 4; q++) { const a = a0 + (a1 - a0) * q / 4; seg.push([Math.cos(a) * g.r, Math.sin(a) * g.r, 0]); }
        for (const zs of [1, -1]) SW.sweep(Lm, 'octagon', seg.map((p) => [p[0], p[1], zs * BD * 0.36]), { up: Z, widthFn: () => BW * 0.2, depthFn: () => BD * 0.16 });
        const a = (k + 0.9) / NT * TAU, p = [Math.cos(a) * g.r, Math.sin(a) * g.r, 0], t = [-Math.sin(a), Math.cos(a), 0];
        SW.collar(C, p, t, BW * 1.08, BD * 1.18, BW * 0.12, { up: Z }); }
      for (let k = 0; k < g.nodes; k++) { const a = k / g.nodes * TAU + (R.sym === 'free' ? 0.4 : HP), p = [Math.cos(a) * g.r, Math.sin(a) * g.r, 0], t = [-Math.sin(a), Math.cos(a), 0];
        SW.collar(C, p, t, BW * 1.5, BD * 1.9, BW * 0.9, { up: Z });
        for (const zs of [1, -1]) { const Gm = TM.mesh(); TM.lathe(Gm, [[0.001, -BW * 0.05], [BW * 0.32, 0], [BW * 0.22, BW * 0.16], [0.001, BW * 0.2]], { sides: 6 });
          const D = Gm.done(); if (zs < 0) for (let q = 0; q < D.positions.length; q += 3) { D.positions[q + 1] *= -1; D.normals[q + 1] *= -1; }
          put('ring', 'lamps', shift(yToZ(D), V.add(p, [0, 0, zs * BD * 0.95])), null, null, { index: i }); } }
      put('ring', 'lamps', Lm, null, null, { index: i });
      put('ring', 'trim', M, null, null, { index: i }); put('ring', 'collar', C, null, null, { index: i });
    });

    /* ---- arches: the yoke that holds the body, or a halo behind it ---- */
    if (R.arch.kind === 'yoke' && PL.yoke.length) {
      const yk = PL.yoke.slice().sort((p, q) => p.p[0] - q.p[0]), a = R.arch.r, e0 = yk[0].p, e1 = yk[1].p, z = e0[2], M = TM.mesh(), C = TM.mesh();
      const path = SW.catmull([e0, [-a * 0.95, a * 0.45, z], [-a * 0.7, a * 1.0, z], [0, a * 1.06, z], [a * 0.7, a * 1.0, z], [a * 0.95, a * 0.45, z], e1], 48);
      SW.sweep(M, 'channeledPier', path, { channel: 0.6, up: Z, startPlane: { point: e0, normal: [1, 0, 0] }, endPlane: { point: e1, normal: [-1, 0, 0] }, seatStart: true, seatEnd: true, widthFn: (t) => R.arch.w * (1.15 - Math.sin(t * Math.PI) * 0.3), depthFn: () => R.arch.w * 1.3 });
      SW.collar(C, [0, a * 1.06, z], [1, 0, 0], R.arch.w * 1.3, R.arch.w * 1.6, 0.16, { up: UP });
      if (fp) { const Fm = TM.mesh(); lay(Fm, fp, 'blade', 0.6, R.fins.len * 0.7, 0, (u, v, w) => [v, a * 1.06 + R.arch.w * 0.5 + u, z + w], { minW: R.fins.len * 0.2 }); put('body', 'fins', Fm); }
      put('body', 'trim', M); put('body', 'collar', C);
    } else if (R.arch.kind === 'halo') {
      const a = R.arch.r, z = -0.35 * c, a0 = -0.2 * Math.PI, a1 = 1.2 * Math.PI, M = TM.mesh(), C = TM.mesh(), pts = [];
      for (let k = 0; k <= 60; k++) { const t = a0 + k / 60 * (a1 - a0); pts.push([Math.cos(t) * a, Math.sin(t) * a, z]); }
      SW.sweep(M, 'channeledPier', pts, { channel: 0.6, up: Z, widthFn: (t) => R.arch.w * (0.7 + Math.sin(t * Math.PI) * 0.5), depthFn: () => R.arch.w * 1.2 });
      for (const t of [a0, a1, HP]) SW.collar(C, [Math.cos(t) * a, Math.sin(t) * a, z], [-Math.sin(t), Math.cos(t), 0], R.arch.w * 1.5, R.arch.w * 1.6, 0.18, { up: Z });
      if (fp) { const Fm = TM.mesh(); lay(Fm, fp, 'blade', 0.6, R.fins.len * 0.8, 0, (u, v, w) => [v, a + R.arch.w * 0.6 + u, z + w], { minW: R.fins.len * 0.22 }); put('halo', 'fins', Fm); }
      put('halo', 'trim', M); put('halo', 'collar', C);
    }

    /* ---- arms: bones built at their true length along +y; the rig poses them by IK ---- */
    const tp = byId(R.arms.tip), bl = R.arms.len / R.arms.segs;
    for (let i = 0; i < PL.arms.length; i++) {
      for (let k = 0; k < R.arms.segs; k++) { const M = TM.mesh(), C = TM.mesh(), w0 = 0.13 * c * (1 - k * 0.18);
        SW.sweep(M, 'channeledPier', SW.line([0, 0, 0], [0, bl, 0], 6), { channel: 0.5, up: Z, widthFn: (t) => w0 * (1 - t * 0.25), depthFn: (t) => w0 * 1.2 * (1 - t * 0.25) });
        SW.collar(C, [0, 0, 0], UP, w0 * 1.5, w0 * 1.6, 0.12, { up: Z });
        put('bone', 'trim', M, null, null, { arm: i, bone: k }); put('bone', 'collar', C, null, null, { arm: i, bone: k }); }
      if (tp) { const T = TM.mesh(); lay(T, tp, 'blade', 0.7, 0.32 * c, 0, (u, v, w) => [v, u, w]); put('tip', 'fins', T, null, null, { arm: i }); }
    }

    /* ---- how it moves: thrusters, the middle tier of detail that says it flies ---- */
    const cowl = (k) => { k *= 0.72; return [lathe([[0.17 * k, 0.02 * k], [0.19 * k, -0.04 * k], [0.19 * k, -0.11 * k], [0.15 * k, -0.13 * k], [0.13 * k, -0.06 * k]], { sides: 12 }), lathe([[0, -0.08 * k], [0.135 * k, -0.08 * k]], { segs: 28 })]; };   // a short faceted ring round a lit disc, set close to the hull
    const mv = R.role.move, bot = F.bottom * c;
    if (rad && mv !== 'pods') for (const s of PL.move) { const [A, B] = cowl((mv === 'jet' && PL.move.length === 1 ? 2 * Math.min(1, S[0] + 0.15) : 1)), p = V.add(s.p, [0, 0, 0.06 * c]); put('body', 'collar', shift(yToZ(A), p)); put('body', 'lamps', shift(yToZ(B), p)); }
    else if (mv === 'lift') for (const s of PL.move) { const p = V.add(s.p, [0, 0.03 * c, 0]), [A, B] = cowl(PL.move.length === 1 ? 1.6 : 1); put('body', 'collar', shift(A, p)); put('body', 'lamps', shift(B, p)); }
    if (mv === 'jet' && !rad) for (const s of PL.move) { const [A, B] = cowl(2 * Math.min(1, S[0] + 0.15)), p = V.add(s.p, [0, 0, 0.06 * c]); put('body', 'collar', shift(yToZ(A), p)); put('body', 'lamps', shift(yToZ(B), p)); }
    if (mv === 'pods') for (const s of PL.move) { const hd = V.norm(s.d), pc = V.add(s.p, V.mul(hd, 0.38 * c)), pod = yToZ(lathe(arc(0.2, -0.22, -HP, 0, 8).concat(arc(0.2, 0.22, 0, HP, 8)), { soft: true, segs: 28 })), glow = yToZ(lathe([[0, -0.44], [0.13, -0.42]], { segs: 20 }));
      put('body', 'trim', shift(pod, pc)); put('body', 'lamps', shift(glow, pc));
      const M = TM.mesh(); SW.sweep(M, 'octagon', SW.line(V.sub(s.p, V.mul(hd, 0.04 * c)), V.sub(pc, V.mul(hd, 0.17 * c)), 4), { up: UP, widthFn: () => 0.1 * c, depthFn: () => 0.07 * c }); put('body', 'collar', M); }

    /* ---- what it senses with: the organ matches the sense ---- */
    const sn = R.role.sense;
    const back180 = (x, y, z) => [-x, y, -z], toBack = (x, y, z) => [x, z, -y];
    if (rad && sn === 'sonar') for (const s of PL.sense) {   // dead centre on the tail: a dish facing aft on a short mast, turning about the lens axis
      const M = TM.mesh(); SW.sweep(M, 'octagon', SW.line([0, 0, 0.05 * c], [0, 0, -0.26 * c], 3), { up: UP, widthFn: () => 0.07 * c, depthFn: () => 0.07 * c });
      const bowl = shift(xf(yToZ(lathe([[0, 0], [0.18, 0.03], [0.3, 0.1], [0.37, 0.2], [0.39, 0.2], [0.31, 0.08], [0.18, 0.0], [0, -0.03]], { segs: 36 })), back180), [0, 0, -0.34 * c]);
      const em = shift(lathe(arc(0.05, 0, -HP, HP, 8), { soft: true, segs: 16 }), [0, 0, -0.5 * c]);
      put('organ', 'collar', M, s.p, Z, { index: 0, spin: 0.9 }); put('organ', 'trim', bowl, s.p, Z, { index: 0, spin: 0.9 }); put('organ', 'lamps', em, s.p, Z, { index: 0, spin: 0.9 });
    } else if (rad && sn === 'lidar') for (const s of PL.sense) {   // a small head on the tail, spinning about the lens axis, its slit sweeping round
      const head = xf(lathe([[0, -0.03], [0.17, -0.03], [0.17, 0.13], [0.11, 0.2], [0, 0.2]], { segs: 28 }), toBack), M = TM.mesh();
      SW.sweep(M, 'octagon', SW.line([0, 0.02 * c, 0.165 * c], [0, 0.12 * c, 0.165 * c], 2), { up: Z, widthFn: () => 0.05 * c, depthFn: () => 0.03 * c });
      put('organ', 'collar', head, s.p, Z, { index: 0, spin: 5 }); put('organ', 'lamps', xf(M, toBack), s.p, Z, { index: 0, spin: 5 });
    } else if (sn === 'sonar') for (const s of PL.sense) {   // a dish on a mast, turning
      const M = TM.mesh(); SW.sweep(M, 'octagon', SW.line([0, -0.05 * c, 0], [0, 0.26 * c, 0], 3), { up: Z, widthFn: () => 0.07 * c, depthFn: () => 0.07 * c });
      const bowl = shift(yToZ(lathe([[0, 0], [0.18, 0.03], [0.3, 0.1], [0.37, 0.2], [0.39, 0.2], [0.31, 0.08], [0.18, 0.0], [0, -0.03]], { segs: 36 })), [0, 0.34 * c, -0.06 * c]);
      const em = shift(lathe(arc(0.05, 0, -HP, HP, 8), { soft: true, segs: 16 }), [0, 0.34 * c, 0.16 * c]);
      put('organ', 'collar', M, s.p, UP, { index: 0, spin: 0.9 }); put('organ', 'trim', bowl, s.p, UP, { index: 0, spin: 0.9 }); put('organ', 'lamps', em, s.p, UP, { index: 0, spin: 0.9 });
    } else if (sn === 'lidar' && !rad) for (const s of PL.sense) {   // a small head that spins fast, a slit of light in it
      const head = lathe([[0, -0.03], [0.17, -0.03], [0.17, 0.13], [0.11, 0.2], [0, 0.2]], { segs: 28 }), M = TM.mesh();
      SW.sweep(M, 'octagon', SW.line([0, 0.02 * c, 0.165 * c], [0, 0.12 * c, 0.165 * c], 2), { up: Z, widthFn: () => 0.05 * c, depthFn: () => 0.03 * c });
      put('organ', 'collar', head, s.p, UP, { index: 0, spin: 5 }); put('organ', 'lamps', M, s.p, UP, { index: 0, spin: 5 });
    } else if (sn === 'beam') {   // a barrel on the lens
      put('lens', 'collar', shift(yToZ(lathe([[lr / c * 0.84, 0], [lr / c * 0.84, 0.26], [lr / c * 0.7, 0.29], [lr / c * 0.7, 0.52], [lr / c * 0.6, 0.55], [lr / c * 0.56, 0.5]], { segs: 36 })), [0, 0, zf + 0.02]));
      put('lens', 'lamps', shift(yToZ(lathe([[0, 0], [lr / c * 0.57, 0]], { segs: 28 })), [0, 0, zf + 0.5 * c]));
    } else if (sn === 'heat') {   // gill slats round each socket, lit between
      const M = TM.mesh(), Gl = TM.mesh(), rad = Math.PI / 180;
      for (const s of PL.sense) { const d = s.d, t1 = tanOf(d, [0, 0, 1]) || [1, 0, 0], t2 = V.norm(V.cross(d, t1)), at = (a, b) => V.norm(V.add(V.add(V.mul(d, Math.cos(a) * Math.cos(b)), V.mul(t1, Math.sin(a) * Math.cos(b))), V.mul(t2, Math.sin(b))));
        for (let k = 0; k < 4; k++) { const a = (k - 1.5) * 13 * rad, pts = [], gp = [];
          for (let j = 0; j <= 10; j++) { const b = (-30 + j * 6) * rad; pts.push(sc(V.mul(at(a, b), c * 1.03))); gp.push(sc(V.mul(at(a + 6.5 * rad, b * 0.85), c * 1.012))); }
          SW.sweep(M, 'keel', pts, { up: t2, widthFn: (t) => 0.06 * c * (0.5 + Math.sin(t * Math.PI) * 0.5), depthFn: () => 0.1 * c });
          if (k < 3) SW.sweep(Gl, 'octagon', gp, { up: t2, widthFn: () => 0.03 * c, depthFn: () => 0.03 * c }); } }
      put('body', 'collar', M); put('body', 'lamps', Gl);
    } else if (sn === 'touch') {   // a whisker from each socket, reaching ahead
      for (const s of PL.sense) { const M = TM.mesh(), sd = s.p[0] >= 0 ? 1 : -1, r0 = s.p, oh = V.norm([s.d[0], s.d[1], 0.0001]);
        const tip = rad ? V.add(r0, [oh[0] * 0.4 * c, oh[1] * 0.4 * c, 0.65 * c]) : [sd * Math.max(Math.abs(r0[0]) * 1.5, c * S[0] * 1.1), r0[1] + 0.45 * c, c * S[2] * 0.9 + 0.5 * c];
        SW.sweep(M, 'octagon', SW.catmull([V.sub(r0, V.mul(s.n, 0.03 * c)), rad ? V.add(r0, [oh[0] * 0.3 * c, oh[1] * 0.3 * c, 0.2 * c]) : V.add(V.add(r0, V.mul(s.n, 0.35 * c)), [0, 0.1 * c, 0.1 * c]), tip], 14), { up: Z, widthFn: (t) => 0.045 * c * (1 - t * 0.6), depthFn: (t) => 0.045 * c * (1 - t * 0.6) });
        put('body', 'collar', M); put('body', 'lamps', shift(lathe(arc(0.045, 0, -HP, HP, 6), { soft: true, segs: 12 }), tip)); }
    }

    let ext = c * Math.max(S[0], S[1], S[2]); for (const g of R.rings) ext = Math.max(ext, g.r); if (R.arch.kind !== 'none') ext = Math.max(ext, R.arch.r * 1.1); ext = Math.max(ext, c + R.fins.len * 0.8, c + R.arms.len * 0.8);
    return { pieces, R: c, extent: ext, lensZ: zf, lensC: [F.lensC[0] * c, F.lensC[1] * c, F.lensC[2] * c], armRoots: PL.arms.map((s) => s.p.slice()), plan: PL };
  }
  // the edges of the dual of a once-subdivided icosahedron, on the unit sphere: 12 pentagons and 30 hexagons
  let HEX = null;
  function hexCage() { if (HEX) return HEX; const t = (1 + Math.sqrt(5)) / 2, nrm = (p) => { const l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l]; };
    let P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nrm);
    let Fc = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mid = {}, mp = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid[k] == null) { P.push(nrm([(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2, (P[a][2] + P[b][2]) / 2])); mid[k] = P.length - 1; } return mid[k]; };
    const F2 = []; for (const [a, b, d] of Fc) { const ab = mp(a, b), bd = mp(b, d), da = mp(d, a); F2.push([a, ab, da], [b, bd, ab], [d, da, bd], [ab, bd, da]); }
    const cen = F2.map((f) => nrm([P[f[0]][0] + P[f[1]][0] + P[f[2]][0], P[f[0]][1] + P[f[1]][1] + P[f[2]][1], P[f[0]][2] + P[f[1]][2] + P[f[2]][2]])), edge = {};
    F2.forEach((f, fi) => { for (let j = 0; j < 3; j++) { const a = f[j], b = f[(j + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; (edge[k] = edge[k] || []).push(fi); } });
    HEX = Object.values(edge).filter((e) => e.length === 2).map(([x, y]) => [cen[x], cen[y]]); return HEX; }
  function sphereProf(r, n) { const o = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI; o.push([Math.max(0.001, Math.cos(a) * r), Math.sin(a) * r]); } return o; }
  // a circle of n points: in the xy plane (round z) or the xz plane (round y, at height y0)
  function ring(r, n, y0, axis) { const o = []; for (let k = 0; k < n; k++) { const a = k / n * TAU; o.push(axis === 'y' ? [Math.cos(a) * r, y0, Math.sin(a) * r] : axis === 'x' ? [y0, Math.cos(a) * r, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, y0]); } return o; }

  window.DroneMass = { build, bake, lay };
})();
