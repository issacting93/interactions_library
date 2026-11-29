/* Retired as a tower builder (28 Nov 2026): Tower Forge builds towers from the Spire Forge genome. Still used for its mesh and lathe helpers
   (TowerSweep, StructureMass, TowerAttach) and addFrame (frames round a tower). World Scene's Stone panel may still call build().
 TowerMass: a tower's massing built from a Tower Forge spec ({ seed, base, tiers, crown, halos, aura, look }), dressed with kit parts by rule.
   The spec is Tower Forge's own (its "Code" dialog gives it as JSON), so a tower shaped there can be pasted here.
   Massing first, decoration after: tiers (height, radii, sides, curve, twist, ribs, windows, band, turrets, flying buttresses),
   a foot, a crown, a bridge and satellite pillars are plain geometry. Kit parts (through SpireSolid's sink) go only where the eye
   should rest: the band at a tier's top when it asks for one, the top tier's band, the door, the crown and the halos. Walls stay quiet.
   Not built yet from the spec: Naqsh patterns, glowing glyph textures, spiral stairs, banners, debris, motes, beam, roots, clouds.
   Out: { walls, roofs, panes: {positions, normals, ao, join, blend, indices}, solid: the sink's output, height, lean, stats }, in metres.
   Needs window.SpireSolid, window.CreatureArch (parts by id) and a ForgeKit pool. Draws nothing. Classic script -> window.TowerMass. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, PX = 16, U = 1 / PX;   // the sink works in sheet px; 16 px to a metre
  const TIER_DEF = { h: 6, r0: 3, r1: 2.8, sides: 0, prof: 'straight', amp: 0.3, twist: 0, mat: 'body', ribs: 0, ribD: 0.15, chan: 0, winRows: 0, winPer: 4, winKind: 'arch', winGlow: false, band: 'none', bandSize: 0.5, spN: 0, spH: 0.6, spR: 0.5, stair: 0, banN: 0, banLen: 6, butN: 0, butR: 5 };
  const rng = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  // Tower Forge's own outline: the radius of a tier at height fraction t
  function rAt(T, t) {
    const base = Math.max(T.r0, T.r1); let r = T.r0 + (T.r1 - T.r0) * t;
    switch (T.prof) {
      case 'bulge': r += T.amp * base * Math.sin(Math.PI * t) * 0.6; break;
      case 'onion': r += T.amp * base * Math.sin(Math.PI * Math.pow(t, 0.6)) * 0.7; break;
      case 'flare': r += T.amp * T.r0 * Math.pow(1 - t, 3) * 1.4; break;
      case 'neck': r -= T.amp * base * Math.sin(Math.PI * t) * 0.45; break;
      case 'bell': r += T.amp * T.r0 * Math.pow(1 - t, 1.6) * 0.9; break;
    }
    return Math.max(0.05, r);
  }
  const phi0 = (n) => (n ? Math.PI / n : 0);
  function polyR(r, n, th) { if (!n) return r; const seg = TAU / n, d = ((th - phi0(n)) % seg + seg) % seg - seg / 2; return r * Math.cos(Math.PI / n) / Math.cos(d); }
  const faceA = (n, th) => { if (!n) return th; const seg = TAU / n; return Math.floor((th - phi0(n)) / seg) * seg + phi0(n) + seg / 2; };

  function mesh() {
    const P = [], N = [], AO = [], J = [], B = [], I = [];
    const v = (p, n, ao, j, bl) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); AO.push(ao == null ? 1 : ao); J.push(j || 0); if (bl) B.push(bl[0], bl[1], bl[2]); else { const h = Math.hypot(p[0], p[2]) || 1; B.push(p[0] / h, 0, p[2] / h); } return P.length / 3 - 1; };   // bl: the normal a joined foot blends toward (default: out from the axis, as a wall)
    // a triangle wound to agree with the normals its corners carry
    const t = (a, b, c) => { const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, wx = P[c * 3] - ax, wy = P[c * 3 + 1] - ay, wz = P[c * 3 + 2] - az;
      const gx = uy * wz - uz * wy, gy = uz * wx - ux * wz, gz = ux * wy - uy * wx; if (gx * gx + gy * gy + gz * gz < 1e-14) return;
      if (gx * (N[a * 3] + N[b * 3] + N[c * 3]) + gy * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + gz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) < 0) I.push(a, c, b); else I.push(a, b, c); };
    // a flat face of points {p, j, ao}, facing away from the point inside
    function face(pts, inside) {
      const a = pts[0].p, b = pts[1].p, c = pts[2].p;
      let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
      let cx = 0, cy = 0, cz = 0; for (const q of pts) { cx += q.p[0]; cy += q.p[1]; cz += q.p[2]; } cx /= pts.length; cy /= pts.length; cz /= pts.length;
      if (nx * (cx - inside[0]) + ny * (cy - inside[1]) + nz * (cz - inside[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const ids = pts.map((q) => v(q.p, [nx, ny, nz], q.ao, q.j));
      for (let i = 1; i < ids.length - 1; i++) t(ids[0], ids[i], ids[i + 1]);
    }
    const done = () => ({ positions: new Float32Array(P), normals: new Float32Array(N), ao: new Float32Array(AO), join: new Float32Array(J), blend: new Float32Array(B), indices: new Uint32Array(I) });
    return { v, t, face, done };
  }
  /* A lathed solid: prof is its outline [[r, y], ...] from the bottom up along the outside (the solid lies on the axis side), so
     a segment's normal is its tangent turned outward. o: { cx, cz, sides, segs, soft, twist(i) -> angle, rmod(r, a, y), ao, join(i) } */
  function lathe(M, prof, o) {
    o = o || {}; const n = o.sides || 0, cols = o.segs || (n ? n * 6 : 56), cx = o.cx || 0, cz = o.cz || 0, m = prof.length;
    const segN = []; for (let i = 0; i < m - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
    const ptN = (i) => { const a = segN[Math.max(0, i - 1)], b = segN[Math.min(m - 2, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const ring = (i, nn) => { const ids = [], tw = o.twist ? o.twist(i) : 0;
      for (let j = 0; j <= cols; j++) { const a0 = phi0(n) + j / cols * TAU, a = a0 + tw; let r = polyR(prof[i][0], n, a0); if (o.rmod) r = o.rmod(r, a, prof[i][1]);
        const an = n && !o.soft ? faceA(n, a0 + (j === cols ? -1e-6 : 1e-6)) + tw : a;
        ids.push(M.v([cx + r * Math.sin(a), prof[i][1], cz + r * Math.cos(a)], [nn[0] * Math.sin(an), nn[1], nn[0] * Math.cos(an)], o.ao, o.join ? o.join(i) : 0)); }
      return ids; };
    const strip = (A, Bq) => { for (let j = 0; j < cols; j++) { M.t(A[j], A[j + 1], Bq[j]); M.t(A[j + 1], Bq[j + 1], Bq[j]); } };
    if (o.soft) { let prev = ring(0, ptN(0)); for (let i = 1; i < m; i++) { const cur = ring(i, ptN(i)); strip(prev, cur); prev = cur; } }
    else if (n) { for (let i = 0; i < m - 1; i++) for (let f = 0; f < n; f++) {   // flat faces: every face its own corners
        const k = cols / n, tw0 = o.twist ? o.twist(i) : 0, tw1 = o.twist ? o.twist(i + 1) : 0; let pa = null, pb = null;
        for (let j = f * k; j <= (f + 1) * k; j++) { const a0 = phi0(n) + j / cols * TAU, af = faceA(n, phi0(n) + (f + 0.5) / n * TAU), nn = segN[i];
          const mk = (ii, tw) => { const r = polyR(prof[ii][0], n, a0), a = a0 + tw; return M.v([cx + r * Math.sin(a), prof[ii][1], cz + r * Math.cos(a)], [nn[0] * Math.sin(af + tw), nn[1], nn[0] * Math.cos(af + tw)], o.ao, o.join ? o.join(ii) : 0); };
          const qa = mk(i, tw0), qb = mk(i + 1, tw1); if (pa != null) { M.t(pa, qa, pb); M.t(qa, qb, pb); } pa = qa; pb = qb; } } }
    else for (let i = 0; i < m - 1; i++) strip(ring(i, segN[i]), ring(i + 1, segN[i]));
  }

  function build(spec, kit) {
    kit = kit || {};
    const W = mesh(), R = mesh(), G = mesh(), C = mesh(), S = mesh(), rnd = rng((spec.seed || 7) * 7919 + (kit.seed || 0) * 104729);
    const tiers = (spec.tiers || []).map((t) => Object.assign({}, TIER_DEF, t)); if (!tiers.length) tiers.push(Object.assign({}, TIER_DEF));
    const base = Object.assign({ kind: 'none', h: 2, spread: 1.6, fins: 0, lean: 0 }, spec.base || {}), crown = Object.assign({ kind: 'flat', h: 2, mat: 'body', finial: false }, spec.crown || {});
    const aura = spec.aura || {}, rad = (d) => d * Math.PI / 180, stats = { kit: 0, windows: 0 };
    const pool = kit.pool || {}, byId = (window.CreatureArch && window.CreatureArch.byId) || {};
    const pick = (role, ok) => { const a = (pool[role] || []).map((p) => byId[p.id]).filter((p) => p && p.polys && (!ok || ok(p))); return a.length ? a[Math.floor(rnd() * a.length)] : null; };
    const sink = kit.sink || null, SWp = window.TowerSweep || null, SM = window.StructureMass || null, joints = kit.joints !== false && spec.joints !== false;
    const footH = base.kind === 'none' || base.kind === 'buried' ? 0 : base.h, bodyH = tiers.reduce((a, t) => a + t.h, 0), topY = footH + bodyH, H = topY + crown.h;
    if (sink) sink.begin(U, { top: H * PX });
    // ---- where the wall is: radius at a height and an angle ----
    const yOf = []; { let y = footH; for (const T of tiers) { yOf.push(y); y += T.h; } }
    const tierAt = (y) => { let i = 0; while (i < tiers.length - 1 && y >= yOf[i + 1]) i++; return i; };
    const wallR = (y, a) => { const i = tierAt(y), T = tiers[i], t = Math.min(1, Math.max(0, (y - yOf[i]) / T.h)); return polyR(rAt(T, t), T.sides, a - rad(T.twist) * t); };
    const at = (a, r, y, off) => { const s = Math.sin(a), c = Math.cos(a); return [r * s + (off || 0) * c, y, r * c - (off || 0) * s]; };
    const pt = (a, r, y, off, j, ao) => ({ p: at(a, r, y, off), j: j || 0, ao: ao == null ? 1 : ao });
    // ---- kit parts through the sink: bent onto the wall, stood in a plane through the axis, or crossed on it ----
    const tangent = (p, a, r, y, hm, sec, flipY) => { if (!sink || !p) return; const s = hm * PX / p.h, rp = r * PX; stats.kit++;
      sink.part(p, s, 0, !!flipY, 1, (lx, ly, lz) => { const aa = a + lx / rp, rr = rp + (lz || 0); return [rr * Math.sin(aa), y * PX - ly, rr * Math.cos(aa)]; }, sec); };
    const radial = (p, a, r, y, hm, sec, rot) => { if (!sink || !p) return; const s = hm * PX / Math.max(p.h, 1), sa = Math.sin(a), ca = Math.cos(a); stats.kit++;
      sink.part(p, s, rot || 0, false, 1, (lx, ly, lz) => { const X = r * PX + lx, Z = lz || 0; return [X * sa + Z * ca, y * PX - ly, X * ca - Z * sa]; }, sec); };
    const crossed = (p, y, hm, sec, k, a0) => { for (let q = 0; q < (k || 2); q++) radial(p, (a0 || 0) + q / (k || 2) * Math.PI, 0, y, hm, sec); };
    const wrap = (p, y, hm, sec, out, flipY) => { if (!p) return; const r0 = wallR(y, 0) + (out || 0), n = Math.max(3, Math.min(48, Math.floor(TAU * r0 / Math.max(0.2, p.w / p.h * hm * 1.04)))), T = tiers[tierAt(y)], k = T.sides ? Math.max(1, Math.round(n / T.sides)) * T.sides : n;
      for (let i = 0; i < k; i++) { const a = phi0(T.sides) + (i + 0.5) / k * TAU; tangent(p, a, wallR(y, a) + (out || 0), y, hm, sec, flipY); } };
    // ---- small builders ----
    const prism = (M, a, pts, half) => { const cr = pts.reduce((q, v) => q + v[0], 0) / pts.length, cy = pts.reduce((q, v) => q + v[1], 0) / pts.length, inside = at(a, cr, cy);   // an outline in a plane through the axis, given thickness
      for (const sd of [-1, 1]) M.face(pts.map((v) => pt(a, v[0], v[1], sd * half, v[2], v[2] ? 0.55 : 1)), inside);
      for (let k = 0; k < pts.length; k++) { const v0 = pts[k], v1 = pts[(k + 1) % pts.length]; if (v0[2] && v1[2]) continue;
        M.face([pt(a, v0[0], v0[1], -half, v0[2]), pt(a, v1[0], v1[1], -half, v1[2]), pt(a, v1[0], v1[1], half, v1[2]), pt(a, v0[0], v0[1], half, v0[2])], inside); } };
    const cbox = (M, a, r0, r1, y0, y1, half, footJoin) => prism(M, a, [[r0, y0, footJoin ? 1 : 0], [r1, y0, footJoin ? 1 : 0], [r1, y1, 0], [r0, y1, 0]], half);
    const course = (M, y, out, h, T, plinth) => { const prof = plinth ? [[0, -h / 2], [out, -h / 2], [out, h * 0.15], [0, h / 2]] : [[0, -h / 2], [out * 0.7, -h * 0.38], [out, 0], [out * 0.7, h * 0.38], [0, h / 2]];
      const t = Math.min(1, Math.max(0, (y - yOf[tiers.indexOf(T)]) / T.h)), r = rAt(T, t) - 0.02, tw = rad(T.twist) * t;
      lathe(M, prof.map((q) => [r + q[0], y + q[1]]), { sides: T.sides, soft: !T.sides, twist: () => tw, join: (i) => (i === 0 || i === prof.length - 1 ? 1 : 0) }); };
    // a window in the wall: outline pts [[x along the wall, y]...] from the bottom left, over the top, to the bottom right
    function windowAt(a0, A, o) {
      const m = A.length, yb = A[0][1], yt = Math.max(...A.map((q) => q[1])), aw = o.w || Math.abs(A[m - 1][0] - A[0][0]), D = o.D || Math.min(0.3, Math.max(0.12, aw * 0.16)), fw = o.fw || Math.min(0.26, Math.max(0.09, aw * 0.13)), cy = (yb + yt) / 2;
      const Wp = (x, y, d, j, ao) => { const r0 = wallR(y, a0), a = a0 + x / Math.max(r0, 0.3); return pt(a, wallR(y, a) + d, y, 0, j, ao); };
      const O = A.map((q, i) => { const a = A[(i - 1 + m) % m], b = A[(i + 1) % m]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (nx * q[0] + ny * (q[1] - cy) < 0) { nx = -nx; ny = -ny; }
        if (!o.closed && (i === 0 || i === m - 1)) { ny = 0; nx = Math.sign(q[0]) || 1; } return [q[0] + nx * fw, q[1] + ny * fw]; });
      const deep = Wp(0, cy, -0.5).p, c0 = () => Wp(0, cy, 0.03, 0, 0.05);
      for (let k = 0; k < m; k++) { const q0 = A[k], q1 = A[(k + 1) % m]; W.face([c0(), Wp(q0[0], q0[1], 0.03, 0, 0.05), Wp(q1[0], q1[1], 0.03, 0, 0.05)], deep);
        if (o.lit) G.face([Wp(0, cy, 0.07), Wp(q0[0], q0[1], 0.07), Wp(q1[0], q1[1], 0.07)], deep); }
      const last = o.closed ? m : m - 1;
      for (let k = 0; k < last; k++) { const q0 = A[k], q1 = A[(k + 1) % m], o0 = O[k], o1 = O[(k + 1) % m], ins = Wp((q0[0] + o1[0]) / 2, (q0[1] + o1[1]) / 2, D / 2).p;
        W.face([Wp(q0[0], q0[1], D), Wp(q1[0], q1[1], D), Wp(o1[0], o1[1], D), Wp(o0[0], o0[1], D)], ins);
        W.face([Wp(o0[0], o0[1], D), Wp(o1[0], o1[1], D), Wp(o1[0], o1[1], -0.03, 1, 0.55), Wp(o0[0], o0[1], -0.03, 1, 0.55)], ins);
        W.face([Wp(q0[0], q0[1], D, 0, 0.8), Wp(q1[0], q1[1], D, 0, 0.8), Wp(q1[0], q1[1], 0.03, 0, 0.25), Wp(q0[0], q0[1], 0.03, 0, 0.25)], ins); }
      const box = (x0, x1, y0, y1, d1) => { const ins = Wp((x0 + x1) / 2, (y0 + y1) / 2, d1 / 2).p, c = (x, y, d) => Wp(x, y, d, d < 0 ? 1 : 0, d < 0 ? 0.55 : 1), d0 = -0.03;
        W.face([c(x0, y0, d1), c(x1, y0, d1), c(x1, y1, d1), c(x0, y1, d1)], ins); W.face([c(x0, y1, d0), c(x1, y1, d0), c(x1, y1, d1), c(x0, y1, d1)], ins); W.face([c(x0, y0, d0), c(x1, y0, d0), c(x1, y0, d1), c(x0, y0, d1)], ins);
        W.face([c(x0, y0, d0), c(x0, y1, d0), c(x0, y1, d1), c(x0, y0, d1)], ins); W.face([c(x1, y0, d0), c(x1, y1, d0), c(x1, y1, d1), c(x1, y0, d1)], ins); };
      if (o.sill) box(-aw / 2 - fw - 0.1, aw / 2 + fw + 0.1, yb - 0.2, yb, D + 0.12);
      if (o.bar) box(-0.05, 0.05, yb, yb + (yt - yb) * 0.74, D * 0.75);
      stats.windows++;
    }
    const archPts = (w, h, yb) => { const o = [[-w / 2, yb]], ys = yb + h - w * 0.9, yc = yb + h - w * 0.25, n = 5, q = (p0, c, p1, t) => { const u = 1 - t; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]; };
      for (let i = 0; i <= n; i++) o.push(q([-w / 2, ys], [-w / 2, yc], [0, yb + h], i / n));
      for (let i = 1; i <= n; i++) o.push(q([0, yb + h], [w / 2, yc], [w / 2, ys], i / n));
      o.push([w / 2, yb]); return o; };
    const roundPts = (d, yc) => { const o = []; for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 - i / 12 * TAU; o.push([Math.cos(a) * d / 2, yc + Math.sin(a) * d / 2]); } return o; };

    // ---- foot ----
    const T0 = tiers[0], r00 = rAt(T0, 0), rF = r00 * base.spread;
    // ---- clean joints: swept pieces seated flush, a collar at every junction, a plinth under every foot (TowerSweep) ----
    const P3 = (a, r, y) => [r * Math.sin(a), y, r * Math.cos(a)], UPV = [0, 1, 0];
    function flyingButtress(a, rw, rp, yg, yHead, ySeat) {   // a fluted pier in a plinth, a collar on its head, an arched flyer back to a collar on the wall
      const rad_ = [Math.sin(a), 0, Math.cos(a)], tan_ = [Math.cos(a), 0, -Math.sin(a)], k = Math.min(1.4, Math.max(0.7, (rp - rw) * 0.16 + 0.5)), base = P3(a, rp, yg), head = P3(a, rp, yHead);
      SWp.plinth(C, base, 1.0 * k, 1.35 * k, Math.min(0.6, (yHead - yg) * 0.2), a);
      SWp.sweep(W, 'channeledPier', SWp.line(base, head, 8), { startPlane: { point: base, normal: UPV }, endPlane: { point: head, normal: UPV }, seatStart: true, channel: 0.4, up: rad_, widthFn: (t) => (0.85 - t * 0.2) * k, depthFn: (t) => (1.2 - t * 0.25) * k });
      SWp.collar(C, head, UPV, 1.05 * k, 1.4 * k, 0.3, { up: rad_ });
      const A = P3(a, rp - 0.35 * k, yHead + 0.15), B = P3(a, rw + 0.05, ySeat), mid = P3(a, (rp + rw) / 2, (yHead + ySeat) / 2 + Math.min(1.2, (rp - rw) * 0.18));
      SWp.sweep(W, 'octagon', SWp.catmull([A, mid, B], 10), { endPlane: { point: B, normal: rad_ }, seatEnd: true, up: tan_, widthFn: (t) => (0.5 + 0.12 * Math.sin(t * Math.PI)) * k, depthFn: () => 0.9 * k });
      SWp.collar(C, B, rad_, 1.1 * k, 0.7 * k, 0.3, { up: UPV });
    }
    function jointRing(r, y, T, poly) {   // a stepped collar round a tier boundary
      const k = Math.min(0.45, Math.max(0.14, r * 0.09));
      lathe(C, [[r - 0.02, y - k], [r + 0.9 * k, y - k], [r + 0.9 * k, y - 0.2 * k], [r + 1.25 * k, y + 0.1 * k], [r + 1.25 * k, y + 0.5 * k], [r + 0.35 * k, y + k], [r - 0.02, y + k]], { sides: poly ? T.sides : 0, soft: !poly, segs: poly ? 0 : 56, join: (i) => (i === 0 ? 1 : 0) });
    }
    const noJoint = ['ring', 'corbel', 'crenel', 'balcony'];
    if (base.kind === 'plinth') lathe(W, [[rF * 1.25, 0], [rF * 1.25, footH * 0.7], [r00 * 1.12, footH * 0.7], [r00 * 1.12, footH], [0.01, footH]], { sides: 4 });
    else if (base.kind === 'steps') { const n = 3, prof = []; for (let i = 0; i < n; i++) { const r = rF - (rF - r00 * 1.06) * i / n; prof.push([r, footH * i / n], [r, footH * (i + 1) / n]); } prof.push([0.01, footH]); lathe(W, prof, { sides: T0.sides }); }
    else if (base.kind === 'roots') { const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([r00 * (1 + (base.spread - 1) * Math.pow(1 - t, 2.2)), footH * t]); } prof.push([0.01, footH]); lathe(W, prof, { sides: T0.sides, soft: !T0.sides });
      const bp = pick('buttress'); for (let i = 0; i < base.fins; i++) radial(bp, (i + 0.5) / base.fins * TAU, r00 * 1.05 + (base.spread - 1) * r00 * 0.3, footH * 0.9, Math.max(2, footH * 1.3), 'butt'); }
    else if (base.kind === 'buried') lathe(W, [[rF * 1.7, 0], [rF * 1.1, base.h * 0.18], [r00 * 1.02, base.h * 0.5]], { soft: true, rmod: (r, a) => r * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7)) });
    else if (base.kind === 'crag') { const prof = []; for (let i = 0; i <= 9; i++) { const t = i / 9; prof.push([rF * 1.5 + (r00 * 1.15 - rF * 1.5) * Math.pow(t, 0.75), footH * t]); } prof.push([0.01, footH]);
      lathe(W, prof, { soft: true, segs: 40, rmod: (r, a, y) => r * (1 + 0.16 * Math.sin(a * 3 + y * 0.5) + 0.1 * Math.sin(a * 8 + y * 1.3) + 0.05 * Math.sin(a * 17 - y * 2)) }); }

    // ---- tiers ----
    tiers.forEach((T, ti) => {
      if (joints && ti > 0) { const Tl = tiers[ti - 1], rl = rAt(Tl, 1), ru = rAt(T, 0); if (!noJoint.includes(Tl.band) || Math.abs(rl - ru) > 0.12 * Math.max(rl, ru)) jointRing(Math.max(rl, ru), yOf[ti], T, T.sides && !T.twist && !Tl.twist); }
      const y0 = yOf[ti], y1 = y0 + T.h, rows = Math.max(4, Math.min(48, Math.ceil(T.h / 0.6))), curved = T.prof !== 'straight' || T.twist, m = curved ? rows : 1, prof = [];
      prof.push([Math.min(0.01, rAt(T, 0)), y0]); for (let i = 0; i <= m; i++) prof.push([rAt(T, i / m), y0 + T.h * i / m]); prof.push([0.01, y1]);
      const tw = (i) => rad(T.twist) * Math.min(1, Math.max(0, (i - 1) / m));
      if (T.sides) { lathe(W, prof.slice(0, 2), { sides: T.sides, twist: tw }); lathe(W, prof.slice(1, m + 2), { sides: T.sides, twist: (i) => tw(i + 1) }); lathe(W, prof.slice(m + 1), { sides: T.sides, twist: () => rad(T.twist) }); }
      else { lathe(W, prof.slice(0, 2), {}); lathe(W, prof.slice(1, m + 2), { soft: true, segs: 72 }); lathe(W, prof.slice(m + 1), {}); }
      const circ = TAU * rAt(T, 0.5), aAt = (k, n) => phi0(T.sides) + (k + 0.5) / n * TAU;
      // ribs: on the corners of a polygon, else evenly
      if (T.ribs > 0) { const hw = Math.max(0.1, T.ribD * 0.55), rs = 10; for (let k = 0; k < T.ribs; k++) { const a = T.sides && T.ribs % T.sides === 0 ? phi0(T.sides) + k / T.ribs * TAU : k / T.ribs * TAU;
          for (let i = 0; i < rs; i++) { const ya = y0 + T.h * i / rs, yb = y0 + T.h * (i + 1) / rs, ta = rad(T.twist) * i / rs, tb = rad(T.twist) * (i + 1) / rs, ra = wallR(ya + 1e-3, a + ta) - 0.03, rb = wallR(yb - 1e-3, a + tb) - 0.03, ins = at(a + ta, ra, (ya + yb) / 2);
            const q = (aa, r, y, off, j) => pt(aa, r, y, off, j, j ? 0.55 : 1);
            W.face([q(a + ta, ra + T.ribD, ya, -hw), q(a + ta, ra + T.ribD, ya, hw), q(a + tb, rb + T.ribD, yb, hw), q(a + tb, rb + T.ribD, yb, -hw)], ins);
            for (const sd of [-1, 1]) W.face([q(a + ta, ra, ya, sd * hw, 1), q(a + ta, ra + T.ribD, ya, sd * hw), q(a + tb, rb + T.ribD, yb, sd * hw), q(a + tb, rb, yb, sd * hw, 1)], ins); } } }
      // glowing channels: thin lit strips up the wall
      for (let k = 0; k < T.chan * 2; k++) { const a = (k + 0.25) / (T.chan * 2) * TAU + (T.sides ? phi0(T.sides) + Math.PI / T.sides : 0), rs = 8;
        for (let i = 0; i < rs; i++) { const ya = y0 + T.h * (0.08 + 0.84 * i / rs), yb = y0 + T.h * (0.08 + 0.84 * (i + 1) / rs), ins = at(a, 0, ya);
          G.face([pt(a, wallR(ya, a) + 0.05, ya, -0.11), pt(a, wallR(ya, a) + 0.05, ya, 0.11), pt(a, wallR(yb, a) + 0.05, yb, 0.11), pt(a, wallR(yb, a) + 0.05, yb, -0.11)], ins); } }
      // windows
      for (let r = 0; r < T.winRows; r++) { const rh = T.h / T.winRows, yb = y0 + rh * (r + 0.22), bay = circ / T.winPer, k = T.sides && T.winPer % T.sides === 0 ? T.winPer : T.winPer;
        for (let i = 0; i < k; i++) { const a = aAt(i, k) + rad(T.twist) * (r + 0.5) / T.winRows;
          if (ti === 0 && r === 0 && Math.abs(((a + Math.PI) % TAU + TAU) % TAU - Math.PI) < 0.5) continue;   // the door's bay
          if (T.winKind === 'slit') { const h = Math.min(rh * 0.6, 2.6); windowAt(a, [[-0.14, yb], [-0.14, yb + h], [0.14, yb + h], [0.14, yb]], { lit: T.winGlow, fw: 0.1, D: 0.12, w: 0.28 }); }
          else if (T.winKind === 'round') { const d = Math.min(rh * 0.5, bay * 0.5, 1.8); windowAt(a, roundPts(d, yb + rh * 0.28), { lit: T.winGlow, closed: true, w: d }); }
          else { const h = Math.min(rh * 0.62, 3.2), w = Math.min(bay * 0.5, h * 0.48); windowAt(a, archPts(w, h, yb), { lit: T.winGlow, sill: true, bar: w > 0.8 }); } } }
      // the band at the top
      const bs = T.bandSize, rt = rAt(T, 1), top = ti === tiers.length - 1;
      if (T.band === 'ring') course(W, y1 - bs * 0.5, bs * 0.5, bs, T);
      else if (T.band === 'corbel') for (let i = 0; i < 3; i++) course(W, y1 - bs * (0.85 - i * 0.3), bs * (0.25 + i * 0.25), bs * 0.3, T, true);
      else if (T.band === 'crenel') { course(W, y1 - bs * 0.2, bs * 0.35, bs * 0.4, T, true); const n = Math.max(6, Math.round(TAU * rt / (bs * 1.7))); for (let i = 0; i < n; i++) { const a = aAt(i, n) + rad(T.twist), r = wallR(y1 - 1e-3, a); cbox(W, a, r - bs * 0.25, r + bs * 0.3, y1 - 0.02, y1 + bs * 1.1, bs * 0.42, true); } }
      else if (T.band === 'balcony') { const tw = rad(T.twist), r = rt - 0.02, o = bs * 1.5;   // a corbelled deck with a solid parapet
        lathe(W, [[r, y1 - bs * 1.1], [r + o, y1 - 0.3], [r + o, y1 + 0.9], [r + o - 0.2, y1 + 0.9], [r + o - 0.2, y1 + 0.02], [r, y1 + 0.02]], { sides: T.sides, twist: () => tw, join: (i) => (i === 0 ? 1 : 0) }); wrap(pick('bead'), y1 - bs * 1.1 - 0.55, 0.9, 'drop', 0.05, true); }
      else if (T.band === 'beads') { course(W, y1 - bs * 0.2, bs * 0.3, bs * 0.4, T); wrap(pick('bead'), y1 - bs * 1.1, Math.max(0.5, bs * 1.3), 'drop'); }
      else if (T.band === 'drops') { course(W, y1 - bs * 0.15, bs * 0.4, bs * 0.3, T); wrap(pick('bead'), y1 - bs * 0.9, Math.max(0.6, bs * 1.2), 'drop', 0, true); }
      else if (T.band === 'glyphs') { course(W, y1 - 0.12, 0.14, 0.2, T); course(W, y1 - bs - 0.35, 0.14, 0.2, T); wrap(pick('frieze'), y1 - bs * 0.5 - 0.22, Math.max(0.5, bs), 'frieze'); }
      // the top tier always carries a kit frieze under its band: the crown is where the detail goes
      if (top && T.band !== 'glyphs' && T.h > 1.6) { const fh = Math.min(2, Math.max(0.9, T.h * 0.3)); wrap(pick('frieze'), y1 - Math.max(bs, 0.3) - 0.25 - fh / 2, fh, 'frieze'); }
      // turrets round the foot of the tier
      for (let i = 0; i < T.spN; i++) { const a = aAt(i, T.spN), r = wallR(y0 + 0.1, a) + T.spR * 0.45, c = at(a, r, 0), h = T.h * T.spH;
        lathe(W, [[T.spR, y0 - (ti ? T.spR * 1.4 : 0)], [T.spR, y0 + h], [T.spR * 1.2, y0 + h + 0.15], [T.spR * 1.2, y0 + h + 0.35]], { cx: c[0], cz: c[2], segs: 14, soft: false });
        lathe(R, [[T.spR * 1.3, y0 + h + 0.35], [0.02, y0 + h + 0.35 + T.spR * 3]], { cx: c[0], cz: c[2], segs: 14 }); }
      // flying buttresses: a pier off the wall and a flyer back to it
      for (let i = 0; i < T.butN; i++) { const a = aAt(i, T.butN) + (T.sides ? Math.PI / T.sides : 0), rw = wallR(y0 + T.h * 0.7, a) - 0.05, rp = rw + T.butR, yg = ti === 0 ? 0 : y0;
        if (SWp) flyingButtress(a, rw, rp, yg, y0 + T.h * 0.66, y0 + T.h * 0.8);
        else { cbox(W, a, rp - 0.45, rp + 0.45, yg, y0 + T.h * 0.66, 0.4, false);
          prism(W, a, [[rw, y0 + T.h * 0.8, 1], [rw, y0 + T.h * 0.8 - 0.8, 1], [rp - 0.45, y0 + T.h * 0.5, 0], [rp - 0.45, y0 + T.h * 0.66, 0]], 0.28); }
        const c = at(a, rp, 0); lathe(R, [[0.62, y0 + T.h * 0.66], [0.02, y0 + T.h * 0.66 + 2.6]], { cx: c[0], cz: c[2], sides: 4 }); }
    });

    // ---- the door: the tower's front, on the first tier at angle 0 ----
    { const T = T0, y0 = yOf[0], h = Math.min(T.h * 0.6, 3.4), w = Math.min(h * 0.52, TAU * rAt(T, 0.1) / 5);
      if (h > 1.4) { windowAt(0, archPts(w, h, y0 + 0.02), { fw: 0.22, D: 0.3, lit: false });
        tangent(pick('lamp', (p) => p.side === 'center'), 0, wallR(y0 + h + 0.7, 0) + 0.05, y0 + h + 0.95, Math.min(1.9, T.h * 0.3), 'bay');
        const rb = pick('rib') || pick('segment'); for (const sd of [-1, 1]) { const a = sd * (w / 2 + 0.55) / wallR(y0 + h / 2, 0); tangent(rb, a, wallR(y0 + h / 2, a) + 0.02, y0 + h * 0.5, h * 0.95, 'pilaster'); } } }

    // ---- crown ----
    { const Tt = tiers[tiers.length - 1], n = Tt.sides, rT = rAt(Tt, 1), y = topY, h = crown.h, tw = rad(Tt.twist), o = { sides: n, twist: () => tw }, oS = { sides: n, soft: !n, twist: () => tw }, K = crown.kind;
      const cone = (cx, cz, r, yb, hh, sides) => lathe(R, [[r, yb], [0.02, yb + hh]], { cx, cz, sides: sides || 0, segs: sides ? 0 : 14 });
      const ringOf = (cnt, f) => { for (let i = 0; i < cnt; i++) { const a = phi0(n) + (n ? i / cnt * TAU : (i + 0.5) / cnt * TAU) + tw; f(a, i); } };
      let apex = y + h;
      if (K === 'dome') { const p = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; p.push([Math.max(0.02, rT * Math.cos(a)), y + h * Math.sin(a)]); } lathe(R, p, oS); }
      else if (K === 'onion') lathe(R, [[0.85, 0], [1.1, 0.14], [1.2, 0.3], [1.06, 0.5], [0.62, 0.7], [0.24, 0.85], [0.08, 0.95], [0.01, 1]].map((q) => [rT * q[0], y + h * q[1]]), { soft: true });
      else if (K === 'cone') lathe(R, [[rT * 1.12, y - 0.05], [rT * 1.12, y + 0.1], [0.02, y + h]], o);
      else if (K === 'spire') lathe(R, [[rT * 1.05, y], [rT * 0.55, y + h * 0.12], [rT * 0.3, y + h * 0.32], [0.02, y + h]], oS);
      else if (K === 'spikes') { lathe(R, [[rT, y], [0.02, y + h * 0.35]], o); ringOf(n || 8, (a) => { const c = at(a, polyR(rT, n, a - tw) * 0.86, 0); cone(c[0], c[2], rT * 0.16, y, h, 4); }); }
      else if (K === 'crenel') { const cn = Math.max(6, Math.round(TAU * rT / 1.3)); for (let i = 0; i < cn; i++) { const a = (i + 0.5) / cn * TAU, r = polyR(rT, n, a - tw); cbox(W, a, r - 0.4, r + 0.08, y - 0.02, y + Math.min(h, 1.3), 0.32, true); } apex = y + Math.min(h, 1.3); }
      else if (K === 'lantern' || K === 'belfry') { const ch = h * (K === 'belfry' ? 0.55 : 0.42), cn = n || 6;
        ringOf(cn, (a) => { const c = at(a, polyR(rT, n, a - tw) * 0.84, 0); lathe(W, [[rT * 0.1, y], [rT * 0.1, y + ch]], { cx: c[0], cz: c[2], segs: 10, soft: true }); });
        lathe(W, [[rT * 1.04, y + ch], [rT * 1.04, y + ch + 0.3], [0.02, y + ch + 0.3]], o); lathe(R, [[rT * 1.12, y + ch + 0.3], [0.02, y + h]], o);
        crossed(pick('lamp', (p) => p.side === 'center'), y + ch * 0.55, ch * 0.8, 'lamp', 2, tw); }
      else if (K === 'gothic') { lathe(R, [[rT * 0.62, y], [rT * 0.5, y + h * 0.1], [0.02, y + h]], o); ringOf(n || 6, (a) => { const c = at(a, polyR(rT, n, a - tw) * 0.84, 0); lathe(W, [[rT * 0.13, y], [rT * 0.13, y + h * 0.18]], { cx: c[0], cz: c[2], sides: 4 }); cone(c[0], c[2], rT * 0.17, y + h * 0.18, h * 0.3, 4); }); }
      else if (K === 'crescent') { lathe(R, [[rT, y], [rT * 0.3, y + h * 0.2], [0.02, y + h * 0.3]], oS); const bl = pick('blade'); for (const a of [tw + Math.PI / 2, tw - Math.PI / 2]) radial(bl, a, rT * 0.9, y + h * 0.5, h * 0.9, 'fan'); apex = y + h * 0.3; }
      else if (K === 'broken') { const cn = Math.max(7, Math.round(TAU * rT / 1.1)); for (let i = 0; i < cn; i++) { const a = (i + 0.5) / cn * TAU, r = polyR(rT, n, a - tw), hh = h * (0.15 + 0.85 * Math.pow(rnd(), 1.6)); cbox(W, a, r - 0.45, r, y - 0.02, y + hh, TAU * rT / cn * 0.5, true); } apex = y + 0.2; }
      else { lathe(W, [[rT * 1.05, y], [rT * 1.05, y + Math.min(h, 0.5)], [0.02, y + Math.min(h, 0.5)]], o); apex = y + Math.min(h, 0.5); }
      // kit on the crown: blades round its foot, a finial on its tip
      if (['dome', 'onion', 'flat', 'cone'].includes(K) && rT > 1.2) { const bl = pick('blade'), cnt = n || 6; if (bl) ringOf(cnt, (a) => radial(bl, a, polyR(rT, n, a - tw) + Math.min(3.4, Math.max(1.4, rT * 0.85)) * 0.3, y + Math.min(1.6, h * 0.4), Math.min(3.4, Math.max(1.4, rT * 0.85)), 'fan')); }
      if (crown.finial || K === 'spire' || K === 'gothic') { const sp = pick('spire'); const fh = Math.max(1.2, Math.min(4, h * 0.4)); crossed(sp, apex + fh * 0.42, fh, 'spire', 2, tw); }
      // halos: kit halo parts crossed on the axis (an orb is a kit lamp)
      for (const hl of spec.halos || []) { const yy = topY + (hl.y || 0), fa = rad(hl.face || 0), p = hl.kind === 'orb' ? pick('lamp', (q) => q.side === 'center') : pick('halo'); if (!p || !sink) continue;
        const s = hl.r * 2 * PX / Math.max(p.w, p.h), off = (hl.off || 0) * PX; stats.kit++;
        for (let q = 0; q < 2; q++) { const a = fa + q * Math.PI / 2, sa = Math.sin(a), ca = Math.cos(a), ox = Math.sin(fa) * off, oz = Math.cos(fa) * off;
          sink.part(p, s, 0, false, 1, (lx, ly, lz) => { const Z = lz || 0; return [ox + lx * sa + Z * ca, yy * PX - ly, oz + lx * ca - Z * sa]; }, hl.kind === 'orb' ? 'lamp' : 'halo'); } }
    }

    // ---- one odd side: a bridge ----
    if (aura.bridge) { const a = rad(aura.bridgeFace || 0), yd = Math.max(1.5, H * (aura.bridgeAt || 0.35)), r0 = wallR(Math.min(yd, topY - 0.1), a) - 0.1, len = Math.min(70, aura.bridgeLen || 50) * (aura.bridgeBroken ? 0.55 : 1), r1 = r0 + len;
      cbox(W, a, r0, r1, yd - 0.7, yd, 1.3, false); for (const sd of [-1, 1]) { const s = Math.sin(a), c = Math.cos(a), ox = sd * 1.2 * c, oz = -sd * 1.2 * s; const q = (r, y, off) => ({ p: [r * s + (off) * c + 0, y, r * c - (off) * s], j: 0, ao: 1 });
        const ins = [((r0 + r1) / 2) * s + ox, yd + 0.4, ((r0 + r1) / 2) * c + oz]; const o0 = sd * 1.1, o1 = sd * 1.3;
        W.face([q(r0, yd, o0), q(r1, yd, o0), q(r1, yd + 0.8, o0), q(r0, yd + 0.8, o0)], ins); W.face([q(r0, yd, o1), q(r1, yd, o1), q(r1, yd + 0.8, o1), q(r0, yd + 0.8, o1)], ins); W.face([q(r0, yd + 0.8, o0), q(r1, yd + 0.8, o0), q(r1, yd + 0.8, o1), q(r0, yd + 0.8, o1)], ins); }
      const np = Math.max(1, Math.floor(len / 9)), prs = []; for (let i = 1; i <= np; i++) prs.push(r0 + len * i / (np + (aura.bridgeBroken ? 0.3 : 1)));
      if (SWp) { let prev = r0 + 0.3; prs.forEach((r, i) => {   // fluted piers in plinths with collars, and an arch under the deck between each pair
          const base = P3(a, r, 0), top = P3(a, r, yd - 0.7), rd = [Math.sin(a), 0, Math.cos(a)];
          SWp.plinth(C, base, 2.4, 1.7, 0.55, a);
          SWp.sweep(W, 'channeledPier', SWp.line(base, top, 10), { startPlane: { point: base, normal: UPV }, endPlane: { point: top, normal: UPV }, seatStart: true, channel: 0.45, up: rd, widthFn: (t) => 2.0 - t * 0.2, depthFn: (t) => 1.4 - t * 0.15 });
          SWp.collar(C, top, UPV, 2.3, 1.6, 0.3, { up: rd });
          const span = (r - 0.7) - prev, hh = Math.min(2.6, span * 0.22 + 0.6);
          if (span > 1.2) SWp.sweep(W, 'octagon', SWp.catmull([P3(a, prev, yd - 0.7 - hh), P3(a, (prev + r - 0.7) / 2, yd - 0.72), P3(a, r - 0.7, yd - 0.7 - hh)], 12), { up: UPV, widthFn: () => 2.0, depthFn: (t) => 0.5 + 0.2 * Math.sin(t * Math.PI) });
          prev = r + 0.7; }); }
      else for (const r of prs) cbox(W, a, r - 0.7, r + 0.7, 0, yd - 0.7, 1.1, false);
      if (aura.bridgeBroken) for (let i = 0; i < 3; i++) cbox(W, a, r1 + i * 0.5, r1 + 0.5 + i * 0.5, yd - 0.7, yd - 0.1 - rnd() * 0.5, 1.3 - i * 0.4 - rnd() * 0.2, false); }
    // ---- satellite pillars ----
    for (let i = 0; i < (aura.satN || 0); i++) { const a = (i + 0.5) / aura.satN * TAU + 0.4, c = at(a, aura.satR || 10, 0), hh = H * (aura.satScale || 0.5) * (0.75 + 0.5 * rnd()), r = Math.max(0.5, r00 * 0.3);
      let tip = hh;
      if (SWp) { const base = [c[0], 0, c[2]], top = [c[0], hh, c[2]]; SWp.plinth(C, base, r * 2.5, r * 2.5, 0.5, 0);
        SWp.sweep(W, 'channeledPier', SWp.line(base, top, 10), { startPlane: { point: base, normal: UPV }, endPlane: { point: top, normal: UPV }, seatStart: true, channel: 0.4, up: [0, 0, 1], widthFn: (t) => (1.9 - t * 0.55) * r, depthFn: (t) => (1.9 - t * 0.55) * r });
        SWp.collar(C, top, UPV, r * 2.1, r * 2.1, 0.3, { up: [0, 0, 1] }); tip = hh + 0.15 + r * 2.2; lathe(R, [[r * 1.0, hh + 0.15], [0.02, tip]], { cx: c[0], cz: c[2], sides: 4 }); }
      else lathe(W, [[r * 1.3, 0], [r * 1.3, 0.5], [r, 0.5], [r * 0.8, hh], [0.02, hh]], { cx: c[0], cz: c[2], sides: 4 });
      if (aura.satGlow) lathe(G, [[r * 0.5, tip + 0.05], [r * 0.5, tip + 0.5], [0.02, tip + 0.9]], { cx: c[0], cz: c[2], sides: 4 }); }

    // ---- a collar under the crown ----
    { const Tt = tiers[tiers.length - 1]; if (joints && !noJoint.includes(Tt.band) && !['crenel', 'broken', 'flat'].includes(crown.kind) && crown.h > 1) jointRing(rAt(Tt, 1) * 1.03, topY, Tt, Tt.sides && !Tt.twist); }

    // ---- a frame: a structure round the tower (a halo ring behind it, a gate before its door, a colonnade round its foot), sized from the tower ----
    if (spec.frame && SM && spec.frame.kind && spec.frame.kind !== 'none') {
      const maxR = Math.max(...tiers.map((T) => Math.max(T.r0, T.r1) * (1 + (T.prof === 'bulge' || T.prof === 'onion' || T.prof === 'flare' || T.prof === 'bell' ? Math.abs(T.amp) * 0.5 : 0)))),
        footR = Math.max(maxR * 1.05, base.kind === 'none' ? 0 : rF * ({ crag: 1.5, plinth: 1.25 }[base.kind] || 1));
      addFrame(spec.frame, { meshes: { W, S, C, G, R }, sink, pool, seed: (spec.seed || 7) + (kit.seed || 0), stats, H, footR, lowH: footH + T0.h * 0.8 });
    }

    return { walls: W.done(), roofs: R.done(), panes: G.done(), collars: C.done(), trim: S.done(), solid: sink ? sink.finish() : null, height: H, lean: base.lean || 0, stats };
  }

  // a seed's variation of a spec: numbers nudged, tiers kept continuous. seed 1 is the spec as written.
  function vary(spec, seed) {
    const o = JSON.parse(JSON.stringify(spec)); if (!(seed > 1)) return o; const r = rng(seed * 2654435761), j = (v, k) => +(v * (1 + (r() * 2 - 1) * k)).toFixed(2);
    o.tiers.forEach((t, i) => { t.h = j(t.h, 0.3); t.r0 = j(t.r0, 0.18); t.r1 = Math.min(t.r0 * 1.5, j(t.r1, 0.18)); if (i && r() < 0.7) t.r0 = +(o.tiers[i - 1].r1 * (0.82 + r() * 0.26)).toFixed(2);
      if (t.winRows) t.winRows = Math.max(1, Math.round(t.winRows + (r() * 2 - 1))); if (r() < 0.25) t.sides = [0, 4, 6, 8][Math.floor(r() * 4)]; if (r() < 0.2) t.prof = ['straight', 'flare', 'bulge', 'neck', 'bell'][Math.floor(r() * 5)]; });
    o.crown.h = j(o.crown.h, 0.35); if (r() < 0.3) o.crown.kind = ['dome', 'onion', 'cone', 'spire', 'spikes', 'crenel', 'lantern', 'gothic', 'belfry', 'broken'][Math.floor(r() * 10)];
    if (o.base && r() < 0.25) o.base.kind = ['plinth', 'steps', 'roots', 'crag'][Math.floor(r() * 4)];
    o.seed = seed; return o;
  }

  /* A structure as a frame round any tower: F = { kind: 'ring'|'gate'|'cloister', face (deg), fracture, size };
     o = { meshes:{W,S,C,G,R}, sink, pool, seed, stats, H (tower height), footR (widest radius at the foot), lowH (height of the lowest storey) }. */
  function addFrame(F, o) {
    const SM = window.StructureMass; if (!SM || !F || !F.kind || F.kind === 'none') return;
    const f = (F.face || 0) * Math.PI / 180, dir = [Math.sin(f), 0, Math.cos(f)], H = o.H, footR = o.footR, fr = F.fracture == null ? 0 : F.fracture;
    const host = { meshes: o.meshes, sink: o.sink, pool: o.pool, seed: o.seed, stats: o.stats, xf: null };
    if (F.kind === 'ring') { const tgt = Math.min(H * 0.95, F.size || 30) * (F.scale || 1), hs = Math.max(0.5, (tgt - 2.2) / 14.5), sc = Math.max(0.9, hs * 0.8), dist = footR + 2.2 * sc + 1.2;
      host.xf = { rot: f, off: [-dir[0] * dist, 0, -dir[2] * dist] }; SM.attach('oculus', { heightScale: hs, spanScale: sc, channelDepth: 0.45, fracture: fr, full: true }, host); }
    else if (F.kind === 'gate') { const tgt = Math.min(H * 0.6, F.size || 20), hs = Math.max(0.4, (tgt - 1.8) / 18), sc = Math.min(2.4, Math.max(0.8, (footR + 1.5) / 4.2)), dist = footR + 1.5 * sc + 1.5;
      host.xf = { rot: f, off: [dir[0] * dist, 0, dir[2] * dist] }; SM.attach('monolith', { heightScale: hs, spanScale: sc, channelDepth: 0.45, fracture: fr }, host); }
    else if (F.kind === 'cloister') { const hc = Math.min(Math.max(o.lowH || 5, 5), Math.max(5, H * 0.5)) * (F.scale || 1), hs = hc / (15.5 * 1.12), sc = Math.min(1.7, Math.max(0.7, hc / 10)), R0 = footR * 1.12 + 1.6 * sc, piers = Math.max(6, Math.min(14, Math.round(2 * Math.PI * R0 / (4.6 * sc))));
      host.xf = { rot: f, off: [0, 0, 0] }; SM.attach('rotunda', { heightScale: hs, spanScale: sc, channelDepth: 0.5, fracture: fr, radius: R0, piers, arcs: true, innerR: (footR * 1.02 + R0) / 2 }, host); }
  }
  window.TowerMass = { build, vary, rAt, TIER_DEF, mesh, lathe, rng, addFrame };
})();
