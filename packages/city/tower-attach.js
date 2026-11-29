/* TowerAttach: the genome's attachment genes, taken from the reference boards (power core, ring gate, armillary, floating ruins).
   g.att = { cuts, gap, drift,                         detach: the tower split into floating sections with clean plates on each cut
             core, cradle, coreAt, coreSize, face,     a core: orb / eye / crystal, held by a ring, two pylons or a cup;
                                                       it sits in a gap when the tower is detached, otherwise stands proud of the front
             rings, ringOn, ringR, ringTilt, ringSpread, ringPartial, ringGlow }   rings round the tower or the core: offset, partial,
                                                       broken into segments with lit gaps
   detach(t, att): splits every mesh of a built tower t ({ S, list, min, max }) by height, before the form gene runs.
   dress(t, att, add): adds the plates, core, cradle and rings; add(group, meshData) puts a mesh into a part group
   (1 trim, 3 lamps, 4 panes, 6 collars). Needs TowerMass (mesh, lathe) and TowerSweep. Classic script -> window.TowerAttach. */
(function () {
  'use strict';
  const DEF = { cuts: 0, gap: 0.08, drift: 0, core: 'none', cradle: 'ring', coreAt: 0.55, coreSize: 1, face: 0, rings: 0, ringOn: 'tower', ringR: 1.5, ringTilt: 15, ringSpread: 25, ringPartial: 0, ringGlow: true,
    arms: 0, armAt: 0.6, armLen: 1, armRise: 0.6, armBranch: true, armEnd: 'ring', armSym: true, beam: 'none', frame: 'none', frameFace: 0, frameFracture: 0, frameSize: 1, holes: 0, holeAt: 0.5, holeSize: 1, holeAxis: 'front', holeGlow: false };
  const TAU = Math.PI * 2, hash = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const cutsOf = (A, y0, H) => { const n = Math.max(0, Math.min(3, Math.round(A.cuts || 0))), o = []; for (let i = 0; i < n; i++) o.push(y0 + H * (0.24 + 0.54 * (i + 1) / (n + 1))); return o; };

  /* split a mesh so no triangle spans two bands, then lift each band. A: arrays by name with item sizes. */
  function splitLift(m, keys, sizes, I, bandOf, lift) {
    const P = m[keys[0]], nv = P.length / 3, vb = new Int16Array(nv); for (let i = 0; i < nv; i++) vb[i] = bandOf(P[i * 3 + 1]);
    const extra = keys.map(() => []), dup = new Map(); let next = nv;
    for (let f = 0; f < I.length; f += 3) {
      const a = I[f], b = I[f + 1], c = I[f + 2], fb = bandOf((P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3);
      for (let k = 0; k < 3; k++) { const v = I[f + k]; if (vb[v] === fb) continue; const key = v * 8 + fb; let nvx = dup.get(key);
        if (nvx == null) { nvx = next++; dup.set(key, nvx); keys.forEach((nm, j) => { const A = m[nm]; if (!A) return; const s = sizes[j]; for (let q = 0; q < s; q++) extra[j].push(A[v * s + q]); }); dupBand.push(fb); }
        I[f + k] = nvx; }
    }
    const out = {}; keys.forEach((nm, j) => { const A = m[nm]; if (!A) return; const s = sizes[j], N = new A.constructor(A.length + extra[j].length); N.set(A); N.set(extra[j], A.length); out[nm] = N; });
    const bands = new Int16Array(next); bands.set(vb); for (let i = nv; i < next; i++) bands[i] = dupBand[i - nv];
    dupBand.length = 0;
    const Q = out[keys[0]], Nn = keys[1] && out[keys[1]];
    for (let i = 0; i < next; i++) lift(Q, Nn, i, bands[i]);
    return out;
  }
  const dupBand = [];

  function detach(t, att, y0, H) {
    const A = Object.assign({}, DEF, att), cuts = cutsOf(A, y0, H); if (!cuts.length) return null;
    const gap = Math.max(0, A.gap) * H, drift = A.drift || 0, bandOf = (y) => { let b = 0; for (const c of cuts) if (y > c) b++; return b; };
    const lift = (P, N, i, b) => { if (!b) return; const yaw = (hash(b, 3) - 0.5) * drift * 0.9, c = Math.cos(yaw), s = Math.sin(yaw), x = P[i * 3], z = P[i * 3 + 2];
      P[i * 3] = x * c - z * s + (hash(b, 1) - 0.5) * drift * H * 0.12; P[i * 3 + 2] = x * s + z * c + (hash(b, 2) - 0.5) * drift * H * 0.12; P[i * 3 + 1] += b * gap;
      if (N) { const nx = N[i * 3], nz = N[i * 3 + 2]; N[i * 3] = nx * c - nz * s; N[i * 3 + 2] = nx * s + nz * c; } };
    const S = t.S, sk = ['positions', 'normals', 'ao', 'join', 'blend', 'sec', 'thin'], ss = [3, 3, 1, 1, 3, 1, 1];
    Object.assign(S, splitLift(S, sk, ss, S.indices, bandOf, lift));
    for (const e of t.list) { const m = { P: e.P, N: e.N, AO: e.AO, J: e.J, B: e.B }; const o = splitLift(m, ['P', 'N', 'AO', 'J', 'B'], [3, 3, 1, 1, 3], e.I, bandOf, lift); Object.assign(e, o); }
    // where each cut ended up: below face and the lifted face above
    const dxy = (b) => b ? [(hash(b, 1) - 0.5) * drift * H * 0.12, (hash(b, 2) - 0.5) * drift * H * 0.12] : [0, 0];
    return cuts.map((c, i) => ({ lo: c + i * gap, hi: c + (i + 1) * gap, band: i + 1, lo2: dxy(i), dx: dxy(i + 1)[0], dz: dxy(i + 1)[1] }));
  }

  /* radius of the tower at a height: the 90th percentile of vertex radii in a thin slab */
  function radiusAt(arrs, y, slab, cx, cz, pct) {
    const rs = []; for (const P of arrs) for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < slab) rs.push(Math.hypot(P[i] - (cx || 0), P[i + 2] - (cz || 0)));
    if (!rs.length) return 0; rs.sort((a, b) => a - b); return rs[Math.floor(rs.length * (pct || 0.9))];
  }

  function dress(t, att, add, cutInfo, y0, H0, what) {
    const A = Object.assign({}, DEF, att), TM = window.TowerMass, SW = window.TowerSweep; if (!TM || !SW) return;
    const V = SW.v, arrs = [t.S.positions].concat(t.list.filter((e) => e.g === 0).map((e) => e.P));
    // plates on both faces of every cut (copper, so the cut reads as a joint)
    if (what !== 'core' && cutInfo && cutInfo.length) { const M = TM.mesh();
      for (const c of cutInfo) { const r0 = radiusAt(arrs, c.lo - H0 * 0.008, H0 * 0.008, c.lo2[0], c.lo2[1], 0.6), r1 = radiusAt(arrs, c.hi + H0 * 0.008, H0 * 0.008, c.dx, c.dz, 0.6), th = Math.max(0.12, H0 * 0.004);
        if (r0 > 0.2) TM.lathe(M, [[0, c.lo - th * 0.4], [r0, c.lo - th * 0.4], [r0, c.lo + th * 0.6], [0, c.lo + th * 0.6]], { segs: 48, cx: c.lo2[0], cz: c.lo2[1] });
        if (r1 > 0.2) TM.lathe(M, [[0, c.hi - th * 0.6], [r1, c.hi - th * 0.6], [r1, c.hi + th * 0.4], [0, c.hi + th * 0.4]], { segs: 48, cx: c.dx, cz: c.dz }); }
      add(6, M.done()); }
    // the core: in the gap nearest coreAt if there is one, otherwise standing proud of the front
    if (what === 'plates') return;
    let core = null;
    if (A.core && A.core !== 'none') {
      const want = y0 + H0 * A.coreAt, f = (A.face || 0) * Math.PI / 180, dir = [Math.sin(f), 0, Math.cos(f)];
      let C, R;
      if (cutInfo && cutInfo.length) { const c = cutInfo.reduce((a, b) => (Math.abs((b.lo + b.hi) / 2 - want) < Math.abs((a.lo + a.hi) / 2 - want) ? b : a));
        const gapH = c.hi - c.lo, rr = radiusAt(arrs, c.lo - H0 * 0.01, H0 * 0.012); R = Math.max(0.4, Math.min(gapH * 0.4, rr * 0.9) * A.coreSize); C = [c.dx * 0.5, (c.lo + c.hi) / 2, c.dz * 0.5]; }
      else { const rr = radiusAt(arrs, want, H0 * 0.02); R = Math.max(0.5, Math.min(H0 * 0.07, Math.max(1, rr * 0.55)) * A.coreSize); C = V.add([0, want, 0], V.mul(dir, rr + R * 0.75)); }
      core = { C, R, dir };
      const G = TM.mesh(), L = TM.mesh(), T = TM.mesh(), sph = (M, c, r, sq) => { const p = []; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12; p.push([Math.cos(a) * r, c[1] + Math.sin(a) * r * (sq || 1)]); } TM.lathe(M, p, { soft: true, segs: 40, cx: c[0], cz: c[2] }); };
      if (A.core === 'crystal') TM.lathe(G, [[0, C[1] - R * 1.5], [R * 0.7, C[1] - R * 0.2], [R * 0.62, C[1] + R * 0.25], [0, C[1] + R * 1.7]], { sides: 6, cx: C[0], cz: C[2] });
      else sph(G, C, R);
      if (A.core === 'eye') { // an iris and pupil on the face: a flattened lens pushed forward along the face direction
        const P2 = V.add(C, V.mul(dir, R * 0.78)), ax = dir; SW.sweep(L, 'octagon', [V.sub(P2, V.mul(ax, R * 0.08)), V.add(P2, V.mul(ax, R * 0.08))], { widthFn: () => R * 0.9, depthFn: () => R * 0.9 });
        SW.sweep(T, 'octagon', [V.sub(P2, V.mul(ax, R * 0.02)), V.add(P2, V.mul(ax, R * 0.16))], { widthFn: () => R * 0.34, depthFn: () => R * 0.34 }); }
      add(4, G.done()); add(3, L.done());
      // the cradle
      const K = TM.mesh(), side = [dir[2], 0, -dir[0]];
      if (A.cradle === 'ring') { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; pts.push(V.add(C, V.add(V.mul(side, Math.cos(a) * R * 1.4), [0, Math.sin(a) * R * 1.4, 0]))); }
        SW.sweep(K, 'octagon', pts, { closed: true, up: dir, widthFn: () => R * 0.22, depthFn: () => R * 0.32 }); }
      else if (A.cradle === 'pylons') for (const sd of [-1, 1]) { const ctrl = [V.add(C, [side[0] * sd * R * 0.9, -R * 2.6, side[2] * sd * R * 0.9]), V.add(C, [side[0] * sd * R * 1.9, -R * 0.8, side[2] * sd * R * 1.9]), V.add(C, [side[0] * sd * R * 1.85, R * 0.9, side[2] * sd * R * 1.85]), V.add(C, [side[0] * sd * R * 1.15, R * 2.8, side[2] * sd * R * 1.15])];
        SW.sweep(K, 'keel', SW.catmull(ctrl, 20), { up: dir, widthFn: (tt) => R * (0.9 - 0.55 * tt), depthFn: (tt) => R * (0.55 - 0.3 * tt) }); }
      else if (A.cradle === 'cup') TM.lathe(K, [[R * 0.25, C[1] - R * 1.45], [R * 0.9, C[1] - R * 1.2], [R * 1.25, C[1] - R * 0.55], [R * 1.05, C[1] - R * 0.45], [R * 0.7, C[1] - R * 0.95], [R * 0.2, C[1] - R * 1.1]], { segs: 48, cx: C[0], cz: C[2] });
      add(1, K.done()); add(1, T.done());
    }
    const coreOut = core;
    // rings: offset, partial, broken into segments with lit gaps
    const n = Math.max(0, Math.min(5, Math.round(A.rings || 0)));
    if (n) {
      const onCore = A.ringOn === 'core' && core, ctr = onCore ? core.C : [0, y0 + H0 * A.coreAt, 0], base = onCore ? core.R * 1.9 : Math.max(1, radiusAt(arrs, ctr[1], H0 * 0.02)) * 1.25;
      const S = TM.mesh(), Gl = TM.mesh();
      for (let k = 0; k < n; k++) {
        const R = base * A.ringR * (1 + k * 0.22), tilt = (A.ringTilt + k * A.ringSpread) * Math.PI / 180, yaw = k * Math.PI / n + (onCore ? Math.atan2(core.dir[0], core.dir[2]) : 0);
        const arc = TAU * (1 - Math.max(0, Math.min(0.85, A.ringPartial))), a0 = hash(k, 7) * TAU, segs = A.ringGlow ? 6 : 1, gapA = A.ringGlow ? 0.07 : 0;
        const P = (a) => { const x = Math.cos(a) * R, y0r = Math.sin(a) * R; let p = onCore ? [x, y0r, 0] : [x, 0, y0r];
          // tilt about x, then turn about y
          const ct = Math.cos(tilt), st = Math.sin(tilt); p = [p[0], p[1] * ct - p[2] * st, p[1] * st + p[2] * ct]; const cy = Math.cos(yaw), sy = Math.sin(yaw); p = [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy]; return V.add(ctr, p); };
        const closed = A.ringPartial <= 0.001 && !A.ringGlow, w = Math.max(0.15, R * 0.06), d = Math.max(0.25, R * 0.12);
        for (let s = 0; s < segs; s++) { const sa = a0 + arc * s / segs + (s ? gapA / 2 : 0), sb = a0 + arc * (s + 1) / segs - (s < segs - 1 || A.ringPartial < 0.001 ? gapA / 2 : 0), m = closed ? 64 : Math.max(4, Math.round(40 * (sb - sa) / TAU) + 3), pts = [];
          for (let i = 0; i < (closed ? m : m + 1); i++) pts.push(P(closed ? i / m * TAU : sa + (sb - sa) * i / m));
          SW.sweep(S, 'octagon', pts, { closed, up: [0, 1, 0], widthFn: () => w, depthFn: () => d });
          if (gapA && (s < segs - 1 || A.ringPartial < 0.001)) { const ga = sb, gb = sb + gapA, gp = []; for (let i = 0; i <= 3; i++) gp.push(P(ga + (gb - ga) * i / 3)); SW.sweep(Gl, 'octagon', gp, { up: [0, 1, 0], widthFn: () => w * 0.7, depthFn: () => d * 0.7 }); } }
      }
      add(1, S.done()); add(4, Gl.done());
    }
    return coreOut;
  }
  /* arms (the white totems): stone branches that leave the wall, rise and hook over, ending in a ring, an orb or a bare hook;
     beam (the power core): a shaft of light from the core down to the ground and/or up into the sky;
     frame: one of the swept structures round the tower (oculus ring behind, monolith gate in front, colonnade round the foot) */
  function extras(t, att, add, y0, H0, core) {
    const A = Object.assign({}, DEF, att), TM = window.TowerMass, SW = window.TowerSweep, V = SW.v, arrs = [t.S.positions].concat(t.list.filter((e) => e.g === 0).map((e) => e.P));
    const n = Math.max(0, Math.min(6, Math.round(A.arms || 0)));
    if (n) { const St = TM.mesh(), Gl = TM.mesh(), Tr = TM.mesh();
      for (let k = 0; k < n; k++) {
        const sym = A.armSym, side = sym ? (k % 2 ? -1 : 1) : 1, pair = sym ? Math.floor(k / 2) : k, f0 = (A.face || 0) * Math.PI / 180;
        const yaw = sym ? f0 + Math.PI / 2 * side + pair * 0.5 * side : f0 + k / n * Math.PI * 2 + hash(k, 5) * 0.6;
        const y = y0 + H0 * Math.min(0.92, A.armAt + (sym ? pair : k % 3) * 0.09 - (sym ? 0 : 0.09)), r0 = Math.max(0.6, radiusAt(arrs, y, H0 * 0.015, 0, 0, 0.6)), L = H0 * 0.16 * A.armLen * (1 - pair * 0.18), d = [Math.sin(yaw), 0, Math.cos(yaw)];
        const P = (u, up) => V.add([0, y, 0], V.add(V.mul(d, r0 * 0.8 + u * L), [0, up * L, 0]));
        const ctrl = [P(0, 0), P(0.45, 0.02), P(0.85, A.armRise * 0.45), P(0.95, A.armRise * 0.95), P(0.78, A.armRise * 1.18)], th = Math.max(0.25, L * 0.09);
        SW.sweep(St, 'octagon', SW.catmull(ctrl, 22), { up: [0, 1, 0], widthFn: (tt) => th * (1.35 - 0.6 * tt), depthFn: (tt) => th * (1.1 - 0.4 * tt) });
        if (A.armBranch) { const b0 = SW.catmullAt(ctrl, 0.38), bc = [b0, V.add(b0, V.add(V.mul(d, L * 0.18), [0, L * 0.25, 0])), V.add(b0, V.add(V.mul(d, L * 0.12), [0, L * 0.55, 0]))];
          SW.sweep(St, 'octagon', SW.catmull(bc, 12), { up: [0, 1, 0], widthFn: (tt) => th * (0.85 - 0.35 * tt), depthFn: (tt) => th * (0.8 - 0.3 * tt) });
          const e = bc[2]; TM.lathe(Gl, (() => { const p = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + Math.PI * i / 8; p.push([Math.cos(a) * th * 0.7, e[1] + th * 0.6 + Math.sin(a) * th * 0.7]); } return p; })(), { soft: true, segs: 20, cx: e[0], cz: e[2] }); }
        const end = ctrl[4], er = th * 1.6;
        if (A.armEnd === 'ring') { const pts = [], sd = [d[2], 0, -d[0]]; for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; pts.push(V.add(end, V.add(V.mul(d, Math.cos(a) * er), [0, er + Math.sin(a) * er, 0]))); }
          SW.sweep(Tr, 'octagon', pts, { closed: true, up: sd, widthFn: () => th * 0.42, depthFn: () => th * 0.6 }); }
        else if (A.armEnd === 'orb') TM.lathe(Gl, (() => { const p = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 10; p.push([Math.cos(a) * er, end[1] + er * 0.9 + Math.sin(a) * er]); } return p; })(), { soft: true, segs: 28, cx: end[0], cz: end[2] });
      }
      add(0, St.done()); add(4, Gl.done()); add(1, Tr.done()); }
    if (A.beam && A.beam !== 'none' && core) { const B = TM.mesh(), r = core.R * 0.22, top = y0 + H0 * 1.12, C = core.C;
      if (A.beam === 'down' || A.beam === 'both') TM.lathe(B, [[r * 0.7, y0], [r, C[1]]], { segs: 24, cx: C[0], cz: C[2] });
      if (A.beam === 'up' || A.beam === 'both') TM.lathe(B, [[r, C[1]], [r * 0.25, top]], { segs: 24, cx: C[0], cz: C[2] });
      add(3, B.done()); }
    if (A.frame && A.frame !== 'none' && TM.addFrame) { const M = { W: TM.mesh(), S: TM.mesh(), C: TM.mesh(), G: TM.mesh(), R: TM.mesh() };
      const footR = Math.max(1, radiusAt(arrs, y0 + H0 * 0.03, H0 * 0.03, 0, 0, 0.95)), maxR = Math.max(footR, radiusAt(arrs, y0 + H0 * 0.35, H0 * 0.2, 0, 0, 0.9));
      TM.addFrame({ kind: A.frame, face: A.frameFace || 0, fracture: A.frameFracture || 0, scale: A.frameSize || 1 }, { meshes: M, sink: null, pool: {}, seed: 7, stats: { kit: 0, collars: 0 }, H: H0, footR: Math.max(footR, maxR), lowH: H0 * 0.2 });
      for (const [g, m] of [[0, M.W], [1, M.S], [6, M.C], [4, M.G], [5, M.R]]) { const D = m.done(); for (let i = 1; i < D.positions.length; i += 3) D.positions[i] += y0; add(g, D); } }
  }
  /* holes (the portal monolith, the ring totem, the twisters): a round hole bored straight through the body.
     Every triangle whose centre falls inside the bore is dropped, a lining tube (inward normals) closes the cut,
     and a rim stands on each mouth. Runs before the form gene, so a slab squeezes the bore with the body. */
  function holes(t, att, add, y0, H0) {
    const A = Object.assign({}, DEF, att), n = Math.max(0, Math.min(3, Math.round(A.holes || 0))); if (!n) return;
    const TM = window.TowerMass, SW = window.TowerSweep, V = SW.v, arrs = [t.S.positions].concat(t.list.filter((e) => e.g === 0).map((e) => e.P)), f0 = (A.face || 0) * Math.PI / 180;
    const bores = [];
    for (let i = 0; i < n; i++) { const y = y0 + H0 * Math.min(0.9, Math.max(0.1, A.holeAt + (i - (n - 1) / 2) * 0.16)), rr = Math.max(0.8, radiusAt(arrs, y, H0 * 0.02, 0, 0, 0.6));
      const R = Math.min(rr * 0.62, H0 * 0.07) * A.holeSize, ax = A.holeAxis === 'side' || (A.holeAxis === 'both' && i % 2) ? f0 + Math.PI / 2 : f0;
      bores.push({ y, R, L: rr * 1.25, d: [Math.sin(ax), 0, Math.cos(ax)] }); }
    const inside = (x, y, z) => { for (const b of bores) { const along = x * b.d[0] + z * b.d[2]; if (Math.abs(along) > b.L) continue; const px = x - b.d[0] * along, pz = z - b.d[2] * along, dy = y - b.y; if (px * px + pz * pz + dy * dy < b.R * b.R) return true; } return false; };
    const cull = (P, I) => { const o = []; for (let f = 0; f < I.length; f += 3) { const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3; if (!inside((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3)) o.push(I[f], I[f + 1], I[f + 2]); } return new Uint32Array(o); };
    t.S.indices = cull(t.S.positions, t.S.indices); for (const e of t.list) e.I = cull(e.P, e.I);
    const Ln = TM.mesh(), Rm = TM.mesh();
    for (const b of bores) { const side = [b.d[2], 0, -b.d[0]], K = 36, S = 6, rows = [];
      for (let s = 0; s <= S; s++) { const along = -b.L + 2 * b.L * s / S, row = [];
        for (let k = 0; k <= K; k++) { const a = k / K * TAU, rad = V.add(V.mul(side, Math.cos(a)), [0, Math.sin(a), 0]), p = V.add(V.add([0, b.y, 0], V.mul(b.d, along)), V.mul(rad, b.R));
          row.push(Ln.v(p, V.mul(rad, -1), 0.55 + 0.45 * Math.min(1, Math.abs(along) / b.L), 0, null)); }
        rows.push(row); }
      for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) { Ln.t(rows[s][k], rows[s][k + 1], rows[s + 1][k]); Ln.t(rows[s][k + 1], rows[s + 1][k + 1], rows[s + 1][k]); }
      for (const sd of [-1, 1]) { const c = V.add([0, b.y, 0], V.mul(b.d, sd * b.L)), pts = []; for (let k = 0; k < 40; k++) { const a = k / 40 * TAU; pts.push(V.add(c, V.mul(V.add(V.mul(side, Math.cos(a)), [0, Math.sin(a), 0]), b.R * 1.08))); }
        SW.sweep(Rm, 'octagon', pts, { closed: true, up: b.d, widthFn: () => Math.max(0.12, b.R * 0.16), depthFn: () => Math.max(0.2, b.R * 0.3) }); } }
    add(A.holeGlow ? 4 : 0, Ln.done()); add(6, Rm.done());
  }
  window.TowerAttach = { DEF, detach, dress, extras, holes, radiusAt };
})();
