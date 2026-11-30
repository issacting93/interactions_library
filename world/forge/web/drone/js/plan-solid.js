/* PlanRig: a DronePlan composition made solid and rigged. Nothing here invents a form: every solid is one of the plan's kit drawings, put through
   PartSolid (the kit-to-3D rule: the outline is the rim, kept exactly) in the way its role names, and set where the plan put it.

     body    belly   rounded as deep as the outline is wide at each place, times the recipe's depth
     wings   blade   a ridge along the middle; swept back about the point where the wing meets the body, hinged there
     halo    blade   each copy where the plan put it, on a plane behind the body, turning about the body's centre
     tail    blade   hung from its top           crown   plate   fixed to the body
     lens    plate   the lens drawing as a bezel on the body's front, a lit pane and a glass cap over it

   Added geometry (not from a drawing): a ball at each wing hinge, the halo's hoop, the lens pane and glass. The drawing's own inner lines come back
   from PartSolid as 3D segments lying on the surface and are drawn on the solid.
     PlanRig.create(recipe, parts, { groups, matFor }) -> rig { root, meshes, tris, extent, height, built, update, assemble, dispose }
   1 kit unit = 1 cm. Needs THREE, PartSolid, TowerMass, DroneRig (geo), DronePlan. */
(function () {
  'use strict';
  const TM = window.TowerMass, PS = window.PartSolid, DP = window.DronePlan, U = 0.01, DONE = 1.6, TAU = Math.PI * 2;
  const cache = new Map();
  function bake(p, o, mode, thick, res) { const key = [p.id, mode, thick, res].join('|'); if (cache.has(key)) return cache.get(key); let b = null;
    try { b = PS.build(o.rd, { mode, thick, inner: 0.35, crease: 0.55, edge: 0.05, res, grid: Math.round(res * 2.6), holes: p.holes ? true : undefined }); } catch (e) { b = null; }
    if (cache.size > 80) cache.clear(); cache.set(key, b); return b; }

  /* as-is parts: a drawing made from an outside model (mech-mesh.json) can bring that model's own mesh, in the drawing's frame, instead of being
     made solid from its outline. Faces come in three classes from the model's own textures: 0 main, 1 dark (to trim), 2 glow (to lamps). */
  const MESH = {}; let ASIS = true;
  const dec = (b, T) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); };
  function meshOf(id) { const m = window.MechMesh && window.MechMesh[id]; if (!m) return null; if (MESH[id]) return MESH[id];
    const P = dec(m.p, Int16Array), Nn = dec(m.n, Int8Array), I = dec(m.i, m.i32 ? Uint32Array : Uint16Array), c = dec(m.c, Uint8Array), a = dec(m.a, Uint8Array);
    return (MESH[id] = { P, Nn, I, c, a, nv: m.nv }); }
  function asis(e, parts, cyRef, post) {
    const g = ASIS && meshOf(e.part); if (!g) return null; const p = parts[e.part], o = DP.outline(p); if (!o) return null;
    const T = DP.tf(e), zs = e.scale * U, mirror = (e.mx < 0) !== !!e.flipY;
    const map = (x, y, z) => { const q = T([x - o.bx, y - o.by]); const w = [(q[0] - DP.CX) * U, (cyRef - q[1]) * U, z * zs]; return post ? post(w) : w; };
    const pos = new Array(g.nv); for (let i = 0; i < g.nv; i++) pos[i] = map(g.P[i * 3] / 10, g.P[i * 3 + 1] / 10, g.P[i * 3 + 2] / 10);
    // the model's normals carried through the placement (no post), to orient the computed ones
    const ref = (i) => { const x = g.P[i * 3] / 10, y = g.P[i * 3 + 1] / 10, n = [g.Nn[i * 3] / 127, g.Nn[i * 3 + 1] / 127, g.Nn[i * 3 + 2] / 127], a0 = T([x - o.bx, y - o.by]), a1 = T([x - o.bx + n[0], y - o.by + n[1]]); return [a1[0] - a0[0], -(a1[1] - a0[1]), n[2] * e.scale]; };
    const out = [0, 1, 2].map(() => ({ pos: [], N: [], I: [], ao: [], lines: [], map: new Map() }));
    for (let t = 0; t < g.I.length; t += 3) { const S = out[g.c[t / 3]] || out[0]; const ids = [g.I[t], g.I[t + 1], g.I[t + 2]].map((j) => { let k = S.map.get(j); if (k == null) { k = S.pos.length; S.map.set(j, k); S.pos.push(pos[j]); S.N.push([0, 0, 0]); S.ao.push(0.35 + 0.65 * g.a[j] / 255); S.src = S.src || []; S.src.push(j); } return k; }); if (mirror) ids.reverse(); S.I.push(...ids); }
    for (const S of out) { const I = S.I; for (let t = 0; t < I.length; t += 3) { const a = S.pos[I[t]], c = S.pos[I[t + 1]], d = S.pos[I[t + 2]], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], nn = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        for (const j of [I[t], I[t + 1], I[t + 2]]) { S.N[j][0] += nn[0]; S.N[j][1] += nn[1]; S.N[j][2] += nn[2]; } }
      let agree = 0; S.N.forEach((v, j) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; const r = ref(S.src[j]); agree += v[0] * r[0] + v[1] * r[1] + v[2] * r[2] > 0 ? 1 : -1; });
      if (agree < 0) for (const v of S.N) { v[0] = -v[0]; v[1] = -v[1]; v[2] = -v[2]; } delete S.map; }
    const S = out[0]; S.extra = { trim: out[1], lamps: out[2] }; S.asis = true; return S;
  }
  let PEND = [];
  // one placed drawing -> world points (metres, about the body's centre), triangles, its own lines
  function solid(e, parts, cyRef, mode, thick, res, post) {
    const A = asis(e, parts, cyRef, post); if (A) return A;
    const p = parts[e.part], o = DP.outline(p), b = o && bake(p, o, mode, thick, res); if (!b) return null;
    const T = DP.tf(e), P = b.positions, n = P.length / 3, zs = e.scale * U, flip = (e.flipY ? 1 : 0) ^ (e.mx < 0 ? 1 : 0);
    const map = (x, y, z) => { const q = T([b.cx + x - o.bx, b.cy - y - o.by]); let w = [(q[0] - DP.CX) * U, (cyRef - q[1]) * U, z * zs]; return post ? post(w) : w; };
    const pos = new Array(n); for (let i = 0; i < n; i++) pos[i] = map(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const N = pos.map(() => [0, 0, 0]), I = b.indices;
    for (let t = 0; t < I.length; t += 3) { const a = pos[I[t]], c = pos[I[t + 1]], d = pos[I[t + 2]], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], g = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const j of [I[t], I[t + 1], I[t + 2]]) { N[j][0] += g[0]; N[j][1] += g[1]; N[j][2] += g[2]; } }
    const sg = flip ? -1 : 1; for (const v of N) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] *= sg / l; v[1] *= sg / l; v[2] *= sg / l; }
    const L = b.lines, lines = []; if (L) for (let i = 0; i < L.length; i += 3) { const w = map(L[i], L[i + 1], L[i + 2] * 1.02 + (L[i + 2] >= 0 ? 0.25 : -0.25)); lines.push(w[0], w[1], w[2]); }
    return { pos, N, I, ao: b.ao, lines };
  }
  const put = (M, S, piv) => { if (S.extra) PEND.push([S.extra, piv]); const ids = S.pos.map((q, i) => M.v([q[0] - piv[0], q[1] - piv[1], q[2] - piv[2]], S.N[i], S.ao ? S.ao[i] : 1, 0, S.N[i])); for (let t = 0; t < S.I.length; t += 3) M.t(ids[S.I[t]], ids[S.I[t + 1]], ids[S.I[t + 2]]); };
  function ball(M, c, r, sq) { const NU = 10, NV = 14, id = []; for (let a = 0; a <= NU; a++) { id.push([]); for (let b = 0; b <= NV; b++) { const th = Math.PI * a / NU, al = TAU * b / NV, n = [Math.sin(th) * Math.cos(al), Math.cos(th), Math.sin(th) * Math.sin(al)]; id[a].push(M.v([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r * (sq || 1)], n, 1, 0, n)); } }
    for (let a = 0; a < NU; a++) for (let b = 0; b < NV; b++) { M.t(id[a][b], id[a + 1][b], id[a + 1][b + 1]); M.t(id[a][b], id[a + 1][b + 1], id[a][b + 1]); } }
  function hoop(M, R, r, z) { const NU = 96, NV = 8, id = []; for (let a = 0; a <= NU; a++) { id.push([]); const al = TAU * a / NU, cx = Math.cos(al), cy = Math.sin(al); for (let b = 0; b <= NV; b++) { const th = TAU * b / NV, n = [cx * Math.cos(th), cy * Math.cos(th), Math.sin(th)]; id[a].push(M.v([cx * R + n[0] * r, cy * R + n[1] * r, z + n[2] * r], n, 1, 0, n)); } }
    for (let a = 0; a < NU; a++) for (let b = 0; b < NV; b++) { M.t(id[a][b], id[a + 1][b], id[a + 1][b + 1]); M.t(id[a][b], id[a + 1][b + 1], id[a][b + 1]); } }
  // a cap of a sphere facing +z: radius of its rim a, how far it stands h
  function cap(M, a, h, z0) { const R = (a * a + h * h) / (2 * h), th1 = Math.asin(Math.min(1, a / R)), NU = 10, NV = 28, id = []; for (let i = 0; i <= NU; i++) { id.push([]); const th = th1 * i / NU; for (let j = 0; j <= NV; j++) { const al = TAU * j / NV, n = [Math.sin(th) * Math.cos(al), Math.sin(th) * Math.sin(al), Math.cos(th)]; id[i].push(M.v([n[0] * R, n[1] * R, z0 + n[2] * R - (R - h)], n, 1, 0, n)); } }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { M.t(id[i][j], id[i + 1][j], id[i + 1][j + 1]); M.t(id[i][j], id[i + 1][j + 1], id[i][j + 1]); } }

  function create(recipe, parts, o) {
    const THREE = window.THREE, C = DP.compose(recipe, parts), p = recipe.p, groups = o.groups, root = new THREE.Group(), G = {}, meshes = [], pieces = [], bb = C.body.box, cyRef = (bb.y0 + bb.y1) / 2;
    let tris = 0, seed = recipe.seed * 31 + 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const W = (q) => [(q[0] - DP.CX) * U, (cyRef - q[1]) * U];
    const allB = C.box, top = (cyRef - allB.y0) * U, bot = (allB.y1 - cyRef) * U, hover = bot + 0.55, half = Math.max(DP.CX - allB.x0, allB.x1 - DP.CX) * U, extent = Math.max(half, top, bot);
    const node = (id, parent, at, delay) => { const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); g.userData = { at, delay }; (parent ? G[parent] : root).add(g); G[id] = g; return g; };
    const lineMat = new THREE.LineBasicMaterial({ color: 0x08090b, transparent: true, opacity: 0.55 });
    const add = (id, by, lines) => { const g = G[id];
      for (const [X, piv] of PEND) for (const [gid, S2] of Object.entries(X)) if (S2.I.length) { by[gid] = by[gid] || TM.mesh(); const M2 = by[gid], ids = S2.pos.map((q, i) => M2.v([q[0] - piv[0], q[1] - piv[1], q[2] - piv[2]], S2.N[i], S2.ao[i], 0, S2.N[i])); for (let t = 0; t < S2.I.length; t += 3) M2.t(ids[S2.I[t]], ids[S2.I[t + 1]], ids[S2.I[t + 2]]); }
      PEND = []; for (const [gid, M] of Object.entries(by)) { const D = M.done(); if (!D.indices.length) continue; const gi = groups.indexOf(gid), m = new THREE.Mesh(window.DroneRig.geo(D), o.matFor(gi)); m.frustumCulled = false; tris += D.indices.length / 3;
        if (gid === 'panes') m.renderOrder = 2; if (gid === 'lamps') m.renderOrder = 3;
        const dd = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.1, rnd() - 0.5).normalize().multiplyScalar(extent * (1.2 + rnd() * 1.4));
        m.userData = { g: gi, scatter: dd, spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5), delay: g.userData.delay + rnd() * 0.1 };
        if (lines && lines.length && gid !== 'lamps' && gid !== 'panes' && gid !== 'collar') { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines), 3)); const ls = new THREE.LineSegments(lg, lineMat); ls.frustumCulled = false; ls.userData = { g: -1 }; m.add(ls); lines = null; }
        g.add(m); meshes.push({ m, g: gi }); pieces.push({ node: id, group: gid }); } };
    const rel = (L, piv) => { const out = L.slice(); for (let i = 0; i < out.length; i += 3) { out[i] -= piv[0]; out[i + 1] -= piv[1]; out[i + 2] -= piv[2]; } return out; };

    // ---- body (and crown, fixed to it)
    node('body', null, [0, hover, 0], 0);
    const be = C.entries.find((e) => e.role === 'body'), BS = be && solid(be, parts, cyRef, 'belly', p.depth, 72); let depth = 0.1;
    if (BS) { const M = TM.mesh(); put(M, BS, [0, 0, 0]); for (const q of BS.pos) depth = Math.max(depth, q[2]); const by = { body: M }; let L = BS.lines;
      const ce = C.entries.find((e) => e.role === 'crown'); if (ce) { const S = solid(ce, parts, cyRef, 'plate', 0.5, 40); if (S) { by.trim = TM.mesh(); put(by.trim, S, [0, 0, 0]); L = L.concat(S.lines); } }
      add('body', by, L); }
    // ---- lens: where the plan put it, on the body's front
    const lc = W([C.lens.x, C.lens.y]), lr = C.lens.r * U; let zf = 0; if (BS) for (const q of BS.pos) if (Math.hypot(q[0] - lc[0], q[1] - lc[1]) < lr * 0.6) zf = Math.max(zf, q[2]);
    node('lens', 'body', [lc[0], lc[1], zf], 0.15);
    { const le = C.entries.find((e) => e.role === 'lens'), by = {}; let L = [];
      if (le) { const S = solid(le, parts, cyRef, 'plate', 0.22, 48, (w) => [w[0], w[1], w[2] * 0.6 + zf - lr * 0.02]); if (S) { by.trim = TM.mesh(); put(by.trim, S, [lc[0], lc[1], zf]); L = rel(S.lines, [lc[0], lc[1], zf]); } }
      const pane = TM.mesh(), a = lr * 0.52, zp = lr * 0.16, id0 = pane.v([0, 0, zp], [0, 0, 1], 1, 0, [0, 0, 1]), ring = []; for (let j = 0; j < 32; j++) ring.push(pane.v([Math.cos(j / 32 * TAU) * a, Math.sin(j / 32 * TAU) * a, zp], [0, 0, 1], 1, 0, [0, 0, 1])); for (let j = 0; j < 32; j++) pane.t(id0, ring[j], ring[(j + 1) % 32]); by.lamps = pane;
      by.panes = TM.mesh(); cap(by.panes, lr * 0.58, lr * 0.3, zp); add('lens', by, L); }
    // ---- wings: swept back about the hinge, hinged there
    if (C.wingAt) { const hw = W(C.wingAt), sw = p.sweep * Math.PI / 180, cs = Math.cos(sw), sn = Math.sin(sw);
      for (const e of C.entries.filter((q) => q.role === 'wing')) { const sg = e.mx < 0 ? -1 : 1, piv = [hw[0] * sg, hw[1], 0], id = 'wing' + sg; node(id, 'body', piv, 0.3);
        const S = solid(e, parts, cyRef, 'blade', 0.55, 48, (w) => { const dx = w[0] * sg - hw[0], z = w[2]; return [(hw[0] + dx * cs - z * sn) * sg, w[1], dx * sn + z * cs]; });
        if (S) { const M = TM.mesh(), J = TM.mesh(); put(M, S, piv); ball(J, [0, 0, 0], Math.max(0.018, C.U * U * 0.016)); add(id, { fins: M, collar: J }, rel(S.lines, piv)); } } }
    // ---- halo: the plan's ring of copies, on a plane behind the body, with its hoop
    const re = C.entries.filter((q) => q.role === 'ring');
    if (re.length) { const rc = W(C.ring.c), zr = -depth * 0.55 - 0.06, piv = [rc[0], rc[1], zr]; node('ring', 'body', piv, 0.45); const M = TM.mesh(), H = TM.mesh(); let L = [];
      for (const e of re) { const S = solid(e, parts, cyRef, 'blade', 0.6, 28, (w) => [w[0], w[1], w[2] + zr]); if (S) { put(M, S, piv); L = L.concat(rel(S.lines, piv)); } }
      hoop(H, C.ring.r * U, Math.max(0.008, C.U * U * 0.008), 0); add('ring', { trim: M, collar: H }, L); }
    // ---- tail: hung from the body's lowest point
    const te = C.entries.find((q) => q.role === 'tail'); if (te) { const tw = W(C.note.tail), piv = [tw[0], tw[1], 0]; node('tail', 'body', piv, 0.4); const S = solid(te, parts, cyRef, 'blade', 0.8, 44); if (S) { const M = TM.mesh(); put(M, S, piv); add('tail', { fins: M }, rel(S.lines, piv)); } }

    const rig = { root, meshes, tris, extent, height: (hover + top), hoverY: 0, built: { pieces, extent, nodes: Object.keys(G), checks: C.checks }, asm: { t: DONE, dir: 0 }, G, recipe, centre: hover };
    rig.assemble = (dir) => { rig.asm.dir = dir; rig.asm.t = dir > 0 ? 0 : DONE; };
    rig.update = (dt, s) => {
      const a = s.anim === false ? 0 : 1, t = s.t, gx = s.gx || 0, gy = s.gy || 0, b = G.body;
      b.position.y = hover + Math.sin(t * 1.1) * 0.035 * a; b.rotation.set(-gy * 0.18 + Math.sin(t * 0.7) * 0.02 * a, gx * 0.35, Math.sin(t * 0.5) * 0.015 * a);
      for (const sg of [-1, 1]) { const w = G['wing' + sg]; if (w) w.rotation.set(0, sg * (Math.sin(t * 0.9) * 0.1 + 0.05) * a, sg * Math.sin(t * 1.1 + 0.6) * 0.09 * a); }
      if (G.ring) G.ring.rotation.z = t * 0.25 * a; if (G.tail) G.tail.rotation.set(Math.sin(t * 1.3) * 0.1 * a - gy * 0.1, 0, Math.sin(t * 0.9) * 0.08 * a - gx * 0.15);
      const A = rig.asm; if (A.dir !== 0) { A.t = Math.min(DONE, Math.max(0, A.t + A.dir * dt * 0.9)); if ((A.dir > 0 && A.t >= DONE) || (A.dir < 0 && A.t <= 0)) A.dir = 0; }
      for (const { m } of meshes) { const u = m.userData, e0 = Math.min(1, Math.max(0, (A.t - u.delay) / 0.75)), off = Math.pow(1 - e0, 3);
        if (off > 1e-4) { m.position.copy(u.scatter).multiplyScalar(off); m.rotation.set(u.spin.x * off, u.spin.y * off, u.spin.z * off); } else if (m.position.lengthSq() > 0) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); } }
    };
    rig.dispose = () => { root.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); if (root.parent) root.parent.remove(root); };
    return rig;
  }
  window.PlanRig = { create, set asis(v) { ASIS = !!v; }, get asis() { return ASIS; }, has: (id) => !!(window.MechMesh && window.MechMesh[id]) };
})();
