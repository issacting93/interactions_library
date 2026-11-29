/* TowerSweep: a cross-section swept along a 3D path, with clean joints.
   Ported in idea from the "Clean-Joint Skeleton & Swept-Profile Studio" (Forge look-dev), rebuilt to write into TowerMass's meshes
   (so normals, AO, join weight and blend direction reach the studio's per-part materials) instead of raw triangles.
     sweep(M, profile, pts, o)   a closed 2D profile lofted along pts with parallel-transported frames (no twist flips); width, depth
                                 and twist can change along the path; a profile's flutes fade out near the open ends so they die into
                                 solid stone before a collar; the end rings can be projected onto a contact plane so they seat flush.
     collar(M, pos, dir, w, d, h)  a stepped, chamfered impost / joint collar round an axis
     plinth(M, base, w, d, h, yaw) a stepped shoe a pier stands in
     stylobate(M, R, tiers, stepH) stepped round platform (a lathe)
     line(a, b, n), catmull(ctrl, n), catmullAt(ctrl, t)   paths
   Points and vectors are plain [x, y, z] arrays, in metres. M is a TowerMass.mesh(). Draws nothing. Classic script -> window.TowerSweep. */
(function () {
  'use strict';
  const TM = window.TowerMass; if (!TM || !TM.mesh) throw new Error('tower-sweep.js needs tower-mass.js first');
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a); return l < 1e-12 ? [0, 1, 0] : [a[0] / l, a[1] / l, a[2] / l]; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rotAbout = (v, k, ang) => { const c = Math.cos(ang), s = Math.sin(ang), kv = cross(k, v), kd = dot(k, v) * (1 - c); return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd]; };

  // ---- profiles: closed outlines in [-0.5, 0.5]^2, counter-clockwise (u across, v deep) ----
  function profile(type, depth) {
    const c = 0.085, ch = clamp(depth * 0.34, 0, 0.32), cw = 0.22; let p;
    if (type === 'channeledPier') p = [[-0.5 + c, -0.5], [-cw - 0.04, -0.5], [-cw, -0.5 + ch], [cw, -0.5 + ch], [cw + 0.04, -0.5], [0.5 - c, -0.5], [0.5, -0.5 + c], [0.5, 0.5 - c], [0.5 - c, 0.5], [cw + 0.04, 0.5], [cw, 0.5 - ch], [-cw, 0.5 - ch], [-cw - 0.04, 0.5], [-0.5 + c, 0.5], [-0.5, 0.5 - c], [-0.5, -0.5 + c]];
    else if (type === 'keel') p = [[-0.5, 0], [-0.22, -0.34], [0.22, -0.34], [0.5, 0], [0.22, 0.34], [-0.22, 0.34]];   // a lens: for fins and blades
    else p = [[-0.5 + c, -0.5], [0.5 - c, -0.5], [0.5, -0.5 + c], [0.5, 0.5 - c], [0.5 - c, 0.5], [-0.5 + c, 0.5], [-0.5, 0.5 - c], [-0.5, -0.5 + c]];
    let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    return a < 0 ? p.reverse() : p;
  }
  // ---- paths ----
  const line = (a, b, n) => { const o = []; n = n || 8; for (let i = 0; i <= n; i++) o.push(add(a, mul(sub(b, a), i / n))); return o; };
  function catmullAt(ctrl, t) {   // uniform Catmull-Rom through ctrl, t in [0,1] over the control points
    const m = ctrl.length - 1, p = clamp(t, 0, 1) * m, i = Math.min(m - 1, Math.floor(p)), w = p - i, w2 = w * w, w3 = w2 * w;
    const P0 = ctrl[Math.max(0, i - 1)], P1 = ctrl[i], P2 = ctrl[i + 1], P3 = ctrl[Math.min(m, i + 2)], o = [0, 0, 0];
    for (let k = 0; k < 3; k++) o[k] = 0.5 * ((2 * P1[k]) + (-P0[k] + P2[k]) * w + (2 * P0[k] - 5 * P1[k] + 4 * P2[k] - P3[k]) * w2 + (-P0[k] + 3 * P1[k] - 3 * P2[k] + P3[k]) * w3);
    return o;
  }
  const catmull = (ctrl, n) => { const o = []; for (let i = 0; i <= n; i++) o.push(catmullAt(ctrl, i / n)); return o; };

  const toPlane = (pt, dir, plane) => { const dn = dot(dir, plane.normal); if (Math.abs(dn) < 1e-5) return pt; const t = clamp(dot(sub(plane.point, pt), plane.normal) / dn, -3.5, 3.5); return add(pt, mul(dir, t)); };

  /* sweep(M, prof, pts, o): prof is 'octagon' | 'channeledPier' | 'keel', or an array of [u, v] (CCW), or fn(t, i) -> array.
     o: { closed, up:[x,y,z] (frame hint: width runs along path x up, depth along the third axis), widthFn(t, i), depthFn(t, i), twistFn(t, i),
          channel (flute depth 0-1; fades near open ends), startPlane/endPlane {point, normal}, seatStart/seatEnd (a foot: join weight 1, AO shade,
          blend toward the plane's normal), flat (flat shading along the path: for stepped collars), caps (default true for open paths), ao }
     returns { rings, T, N, B, pts } */
  function sweep(M, prof, pts, o) {
    o = o || {}; const n = pts.length; if (n < 2) return null;
    const closed = !!o.closed, up = o.up || [0, 0, 1], wf = o.widthFn || (() => 1), df = o.depthFn || (() => 1), tf = o.twistFn || (() => 0), ch0 = o.channel == null ? 0.55 : o.channel;
    const T = pts.map((p, i) => { const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)], b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)]; return norm(sub(b, a)); });
    const Nn = [], Bb = []; let n0 = cross(T[0], up); if (dot(n0, n0) < 1e-8) n0 = cross(T[0], [1, 0, 0]); n0 = norm(n0); Nn[0] = n0; Bb[0] = norm(cross(T[0], n0));
    for (let i = 1; i < n; i++) { let nn = Nn[i - 1]; const d = clamp(dot(T[i - 1], T[i]), -1, 1);
      if (d < 0.999999) { const ax = cross(T[i - 1], T[i]); if (dot(ax, ax) > 1e-10) nn = rotAbout(nn, norm(ax), Math.acos(d)); }
      nn = norm(sub(nn, mul(T[i], dot(nn, T[i])))); Nn[i] = nn; Bb[i] = norm(cross(T[i], nn)); }
    const rings = [], info = [];
    for (let i = 0; i < n; i++) {
      const t = closed ? i / n : i / (n - 1); let pr;
      if (typeof prof === 'function') pr = prof(t, i);
      else if (typeof prof === 'string') { let eff = ch0; if (!closed && prof === 'channeledPier') eff = ch0 * clamp(Math.min(t / 0.12, (1 - t) / 0.12), 0, 1); pr = profile(prof, eff); }
      else pr = prof;
      const w = wf(t, i), d = df(t, i), tw = tf(t, i), ct = Math.cos(tw), st = Math.sin(tw);
      rings.push(pr.map(([u, v]) => { const pu = u * w, pv = v * d, ru = pu * ct - pv * st, rv = pu * st + pv * ct;
        let q = [pts[i][0] + Nn[i][0] * ru + Bb[i][0] * rv, pts[i][1] + Nn[i][1] * ru + Bb[i][1] * rv, pts[i][2] + Nn[i][2] * ru + Bb[i][2] * rv];
        if (!closed && i === 0 && o.startPlane) q = toPlane(q, T[0], o.startPlane); else if (!closed && i === n - 1 && o.endPlane) q = toPlane(q, T[n - 1], o.endPlane);
        return q; }));
      info.push({ pr, w: w || 1e-6, d: d || 1e-6, ct, st });
    }
    const m = rings[0].length;
    // the outward normal of profile edge j at ring i, from the surface itself (so a taper tilts it), signed by the profile's own outward side
    const edgeN = (i, j, i0, i1) => {
      const a = rings[i][j], b = rings[i][(j + 1) % m], E = sub(b, a), I = info[i], P0 = I.pr[j], P1 = I.pr[(j + 1) % m];
      const nu = (P1[1] - P0[1]) / I.w, nv = -(P1[0] - P0[0]) / I.d, ru = nu * I.ct - nv * I.st, rv = nu * I.st + nv * I.ct, nw = add(mul(Nn[i], ru), mul(Bb[i], rv));
      const A0 = rings[i0][j], B0 = rings[i0][(j + 1) % m], A1 = rings[i1][j], B1 = rings[i1][(j + 1) % m], D = sub(mul(add(A1, B1), 0.5), mul(add(A0, B0), 0.5));
      let nr = cross(E, D); if (len(E) < 1e-7 || len(nr) < 1e-9) return len(nw) < 1e-9 ? T[i] : norm(nw);
      nr = norm(nr); return dot(nr, nw) < 0 ? mul(nr, -1) : nr;
    };
    const ao0 = o.ao == null ? 1 : o.ao, seatN = (end) => { const pl = end ? o.endPlane : o.startPlane; return pl ? norm(pl.normal) : [0, 1, 0]; };
    const att = (i) => { const s0 = !closed && i === 0 && o.seatStart, s1 = !closed && i === n - 1 && o.seatEnd; return s0 || s1 ? { ao: 0.6, j: 1, bl: seatN(s1) } : { ao: ao0, j: 0, bl: null }; };
    const segs = closed ? n : n - 1;
    if (o.flat) {
      for (let i = 0; i < segs; i++) { const i2 = (i + 1) % n, A = att(i), Bt = att(i2);
        for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, nr = edgeN(i, j, i, i2);
          const a0 = M.v(rings[i][j], nr, A.ao, A.j, A.bl), b0 = M.v(rings[i][j2], nr, A.ao, A.j, A.bl), a1 = M.v(rings[i2][j], nr, Bt.ao, Bt.j, Bt.bl), b1 = M.v(rings[i2][j2], nr, Bt.ao, Bt.j, Bt.bl);
          M.t(a0, b0, b1); M.t(a0, b1, a1); } }
    } else {
      const ids = rings.map((ring, i) => { const A = att(i), i0 = closed ? (i - 1 + n) % n : Math.max(0, i - 1), i1 = closed ? (i + 1) % n : Math.min(n - 1, i + 1), out = [];
        for (let j = 0; j < m; j++) { const nr = edgeN(i, j, i0, i1); out.push([M.v(ring[j], nr, A.ao, A.j, A.bl), M.v(ring[(j + 1) % m], nr, A.ao, A.j, A.bl)]); } return out; });
      for (let i = 0; i < segs; i++) { const i2 = (i + 1) % n; for (let j = 0; j < m; j++) { const [a0, b0] = ids[i][j], [a1, b1] = ids[i2][j]; M.t(a0, b0, b1); M.t(a0, b1, a1); } }
    }
    if (!closed && o.caps !== false) for (const end of [0, n - 1]) {
      const ring = rings[end], A = att(end); let c = [0, 0, 0]; for (const q of ring) c = add(c, q); c = mul(c, 1 / m);
      const nr = end === 0 ? mul(T[0], -1) : T[n - 1], cid = M.v(c, nr, A.ao, A.j, A.bl), ids = ring.map((q) => M.v(q, nr, A.ao, A.j, A.bl));
      for (let j = 0; j < m; j++) M.t(cid, ids[j], ids[(j + 1) % m]);
    }
    return { rings, T, N: Nn, B: Bb, pts };
  }

  // a stepped, chamfered collar: straight, chamfer, bulge, chamfer, straight. up: where its width runs (see sweep)
  function collar(M, pos, dir, w, d, h, o) {
    o = o || {}; const dn = norm(dir), K = [1, 1, 1.16, 1.16, 1, 1], pts = K.map((_, i) => add(pos, mul(dn, h * (i / 5 - 0.5))));
    return sweep(M, 'octagon', pts, { flat: true, up: o.up || (Math.abs(dn[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), widthFn: (t, i) => w * K[i], depthFn: (t, i) => d * K[i] });
  }
  // a stepped shoe a pier stands in: foot, bevel, top. yaw turns its depth about the vertical.
  function plinth(M, base, w, d, h, yaw) {
    const K = [1.28, 1.28, 1.1, 1.1], pts = K.map((_, i) => add(base, [0, h * i / 3, 0]));
    return sweep(M, 'octagon', pts, { flat: true, seatStart: true, up: [Math.sin(yaw || 0), 0, Math.cos(yaw || 0)], widthFn: (t, i) => w * K[i], depthFn: (t, i) => d * K[i] });
  }
  // stepped round platform, each tier a little narrower, with a chamfered lip; the deck is at tiers * stepH
  function stylobate(M, R, tiers, stepH) {
    const prof = []; for (let i = 0; i < tiers; i++) { const r = R * (1 - i / tiers * 0.16), y0 = i * stepH, y1 = y0 + stepH; prof.push([r, y0], [r, y1 - stepH * 0.22], [r - stepH * 0.2, y1]); }
    prof.push([0.01, tiers * stepH]); TM.lathe(M, prof, { segs: 72, join: (i) => (i === 0 ? 1 : 0) }); return tiers * stepH;
  }
  // build a part into a scratch mesh, then pour it into M moved and tilted about its own centre (a fractured piece drifting off its seat)
  function drifted(M, fn, off, rotZ) {
    const T = TM.mesh(); fn(T); const D = T.done(), n = D.positions.length / 3; if (!n) return;
    let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += D.positions[i * 3]; cy += D.positions[i * 3 + 1]; cz += D.positions[i * 3 + 2]; } cx /= n; cy /= n; cz /= n;
    const c = Math.cos(rotZ), s = Math.sin(rotZ), rot = (x, y) => [x * c - y * s, x * s + y * c], ids = [];
    for (let i = 0; i < n; i++) { const P = D.positions, N = D.normals, B = D.blend, r = rot(P[i * 3] - cx, P[i * 3 + 1] - cy), rn = rot(N[i * 3], N[i * 3 + 1]), rb = rot(B[i * 3], B[i * 3 + 1]);
      ids.push(M.v([r[0] + cx + off[0], r[1] + cy + off[1], P[i * 3 + 2] - cz + cz + off[2]], [rn[0], rn[1], N[i * 3 + 2]], D.ao[i], D.join[i], [rb[0], rb[1], B[i * 3 + 2]])); }
    for (let k = 0; k < D.indices.length; k += 3) M.t(ids[D.indices[k]], ids[D.indices[k + 1]], ids[D.indices[k + 2]]);
  }

  window.TowerSweep = { sweep, collar, plinth, stylobate, drifted, profile, line, catmull, catmullAt, v: { sub, add, mul, dot, cross, len, norm } };
})();
