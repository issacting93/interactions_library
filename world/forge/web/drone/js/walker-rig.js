/* WalkerRig: a WalkerKit recipe built in 3D and rigged. Every node of the skeleton is a THREE.Group at its joint; each of its shapes becomes
   mesh in the look group it names, built with the tower studio's builders (TowerSweep for blocks, rods and gears, TowerMass lathes for balls,
   domes and lenses) and kit parts made solid by PartSolid (DroneMass.lay).
   It stands, breathes, looks where the pointer is, can walk on the spot, opens its shell (beetle), and assembles from scattered parts.
     WalkerRig.create(recipe, parts, { groups, matFor }) -> rig { root, meshes, tris, extent, hoverY: 0, built, update, assemble, dispose }
   Needs THREE (window.THREE), TowerMass, TowerSweep, DroneMass, DroneRig (geo), WalkerKit. */
(function () {
  'use strict';
  const T3 = () => window.THREE, TM = window.TowerMass, SW = window.TowerSweep, WK = window.WalkerKit, V = SW.v, TAU = Math.PI * 2, DONE = 1.6;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const perp = (n) => norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]));
  // a rounded rectangle, CCW, corner radius cr (0..0.5 of the side)
  const PROF = {};
  function rrect(cr) { const k = Math.round(cr * 20); if (PROF[k]) return PROF[k]; const c = Math.max(0.04, k / 20), o = [], C = [[0.5 - c, 0.5 - c, 0], [-0.5 + c, 0.5 - c, 1], [-0.5 + c, -0.5 + c, 2], [0.5 - c, -0.5 + c, 3]];
    for (const [cx, cy, q] of C) for (let i = 0; i <= 3; i++) { const a = (q + i / 3) * Math.PI / 2; o.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c]); } return (PROF[k] = o); }
  // shift a finished mesh's arrays; turn a y-up mesh so +y points along n
  const shiftD = (D, d) => { for (let i = 0; i < D.positions.length; i += 3) { D.positions[i] += d[0]; D.positions[i + 1] += d[1]; D.positions[i + 2] += d[2]; } return D; };
  function orientD(D, n) { n = norm(n); const x = perp(n), z = cross(x, n), R = (A) => { for (let i = 0; i < A.length; i += 3) { const a = A[i], b = A[i + 1], c = A[i + 2]; A[i] = x[0] * a + n[0] * b + z[0] * c; A[i + 1] = x[1] * a + n[1] * b + z[1] * c; A[i + 2] = x[2] * a + n[2] * b + z[2] * c; } };
    R(D.positions); R(D.normals); if (D.blend) R(D.blend); return D; }
  // append finished mesh data D into mesh builder M
  function append(M, D) { const ids = []; for (let i = 0; i < D.positions.length / 3; i++) ids.push(M.v([D.positions[i * 3], D.positions[i * 3 + 1], D.positions[i * 3 + 2]], [D.normals[i * 3], D.normals[i * 3 + 1], D.normals[i * 3 + 2]], D.ao ? D.ao[i] : 1, 0, null)); for (let t = 0; t < D.indices.length; t += 3) M.t(ids[D.indices[t]], ids[D.indices[t + 1]], ids[D.indices[t + 2]]); }
  const sphereProf = (r, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI; o.push([Math.max(0.001, Math.cos(a) * r), Math.sin(a) * r]); } return o; };

  function shapeMesh(M, s, parts) {
    if (s.t === 'box') { const ax = norm(sub(s.b, s.a)), L = Math.hypot(...sub(s.b, s.a)); if (L < 1e-4) return;
      let sd = s.side || (Math.abs(ax[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0]); sd = norm(sub(sd, mul(ax, dot(sd, ax))));
      const e = Math.min(L * 0.25, Math.min(s.w, s.d) * (0.12 + s.round * 0.2)), bev = 0.9 - s.round * 0.12, tp = s.taper || 1;
      const pts = [s.a, add(s.a, mul(ax, e)), sub(s.b, mul(ax, e)), s.b], sc = [bev, 1, tp, tp * bev];
      SW.sweep(M, rrect(0.08 + s.round * 0.38), pts, { up: cross(sd, ax), widthFn: (t, i) => s.w * sc[i], depthFn: (t, i) => s.d * sc[i] }); return; }
    if (s.t === 'rod') { const ax = norm(sub(s.b, s.a)); SW.sweep(M, 'octagon', [s.a, s.b], { up: perp(ax), widthFn: () => s.r * 2, depthFn: () => s.r * 2 }); return; }
    if (s.t === 'ball') { const B = TM.mesh(); TM.lathe(B, sphereProf(s.r, 10), { soft: true, segs: 20 }); append(M, shiftD(B.done(), s.c)); return; }
    if (s.t === 'dome') { const B = TM.mesh(), p = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; p.push([Math.max(0.001, Math.cos(a) * s.r), Math.sin(a) * s.h]); } if (s.h < 0) p.reverse();
      TM.lathe(B, p, { soft: true, segs: 40 }); TM.lathe(B, s.h > 0 ? [[s.r, 0], [0.001, 0]] : [[0.001, 0], [s.r, 0]], { segs: 40 }); append(M, shiftD(B.done(), s.c)); return; }
    if (s.t === 'lens') { const B = TM.mesh(); TM.lathe(B, [[s.r * 1.25, -0.02], [s.r * 1.25, s.r * 0.18], [s.r * 1.02, s.r * 0.24], [s.r * 0.98, s.r * 0.08], [0.001, s.r * 0.06]], { segs: 32 }); append(M.bezel || M, shiftD(orientD(B.done(), s.n), s.c));
      const G = TM.mesh(), gp = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; gp.push([Math.max(0.001, Math.cos(a) * s.r * 0.95), s.r * 0.08 + Math.sin(a) * s.r * 0.42]); } TM.lathe(G, gp, { soft: true, segs: 32 }); append(M, shiftD(orientD(G.done(), s.n), s.c)); return; }
    if (s.t === 'gear') { const n = norm(s.n), x = perp(n), z = cross(x, n), ring = [], tN = s.teeth * 2;
      for (let i = 0; i < tN * 2; i++) { const a = i / (tN * 2) * TAU, rr = s.r * (Math.floor(i / 2) % 2 ? 0.84 : 1); ring.push(add(s.c, add(mul(x, Math.cos(a) * rr), mul(z, Math.sin(a) * rr)))); }
      SW.sweep(M, rrect(0.1), ring, { closed: true, up: n, widthFn: () => s.r * 0.22, depthFn: () => s.r * 0.35 });
      const H = TM.mesh(); TM.lathe(H, [[s.r * 0.35, -s.r * 0.22], [s.r * 0.35, s.r * 0.22], [0.001, s.r * 0.22]], { sides: 6 }); append(M, shiftD(orientD(H.done(), n), s.c)); return; }
    if (s.t === 'cap') { const NU = 18, NV = 14, sq = s.squash || 1, P = (th, al, r) => add(s.c, [Math.sin(th) * Math.cos(al) * r, Math.cos(th) * r * sq, Math.sin(th) * Math.sin(al) * r]), G = [[], []];
      for (const [k, r] of [[0, s.r], [1, s.r - s.thk]]) for (let a = 0; a <= NU; a++) { G[k].push([]); for (let b = 0; b <= NV; b++) G[k][a].push(P(s.th0 + (s.th1 - s.th0) * a / NU, s.al0 + (s.al1 - s.al0) * b / NV, r)); }
      for (const [k, sg] of [[0, 1], [1, -1]]) { const g = G[k], ids = g.map((row) => row.map((p) => { const nn = norm(sub(p, s.c)); return M.v(p, mul(nn, sg), 1, 0, null); }));
        for (let a = 0; a < NU; a++) for (let b = 0; b < NV; b++) { if (sg > 0) { M.t(ids[a][b], ids[a + 1][b], ids[a + 1][b + 1]); M.t(ids[a][b], ids[a + 1][b + 1], ids[a][b + 1]); } else { M.t(ids[a][b], ids[a + 1][b + 1], ids[a + 1][b]); M.t(ids[a][b], ids[a][b + 1], ids[a + 1][b + 1]); } } }
      const mid = P((s.th0 + s.th1) / 2, (s.al0 + s.al1) / 2, s.r - s.thk * 0.5), wall = (p0, p1, q0, q1) => M.face([{ p: p0, j: 0 }, { p: p1, j: 0 }, { p: q1, j: 0 }, { p: q0, j: 0 }], mid);
      for (let a = 0; a < NU; a++) { wall(G[0][a][0], G[0][a + 1][0], G[1][a][0], G[1][a + 1][0]); wall(G[0][a][NV], G[0][a + 1][NV], G[1][a][NV], G[1][a + 1][NV]); }
      for (let b = 0; b < NV; b++) { wall(G[0][0][b], G[0][0][b + 1], G[1][0][b], G[1][0][b + 1]); wall(G[0][NU][b], G[0][NU][b + 1], G[1][NU][b], G[1][NU][b + 1]); } return; }
    if (s.t === 'kit') { const p = parts[s.part]; if (!p || !window.DroneMass) return; const n = norm(s.n), up = norm(sub(s.up, mul(n, dot(s.up, n)))), sd = cross(n, up), o = sub(s.c, mul(up, s.L * 0.5));
      window.DroneMass.lay(M, p, 'plate', 0.3, s.L, s.W, (u, v, w) => add(add(add(o, mul(up, u)), mul(sd, v)), mul(n, Math.max(0, w) * 0.6 + 0.004)), { wk: 0.6 }); }
  }

  function create(recipe, parts, o) {
    const THREE = T3(), B = WK.build(recipe), groups = o.groups, root = new THREE.Group(), G = {}, meshes = [], pieces = []; let tris = 0, seed = recipe.seed * 31 + 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const n of B.nodes) { const g = new THREE.Group(); g.position.fromArray(n.at); g.rotation.set(n.rot[0], n.rot[1], n.rot[2], 'XYZ'); g.userData = { rot0: n.rot.slice(), node: n }; (n.parent ? G[n.parent] : root).add(g); G[n.id] = g;
      const by = {}; for (const s of n.shapes) { const gid = s.g || 'body'; by[gid] = by[gid] || TM.mesh(); if (s.t === 'lens') { by.collar = by.collar || TM.mesh(); by[gid].bezel = by.collar; } shapeMesh(by[gid], s, parts); }
      for (const [gid, M] of Object.entries(by)) { const D = M.done(); if (!D.indices.length) continue; const gi = groups.indexOf(gid), m = new THREE.Mesh(window.DroneRig.geo(D), o.matFor(gi)); m.frustumCulled = false; tris += D.indices.length / 3;
        if (gid === 'panes') m.renderOrder = 2; if (gid === 'lamps') m.renderOrder = 3;
        const dd = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.1, rnd() - 0.5).normalize().multiplyScalar(B.extent * (1.2 + rnd() * 1.4));
        m.userData = { g: gi, scatter: dd, spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5), delay: Math.min(0.5, B.nodes.indexOf(n) * 0.03) + rnd() * 0.1 };
        g.add(m); meshes.push({ m, g: gi }); pieces.push({ node: n.id, group: gid }); } }
    const rig = { root, meshes, tris, extent: B.extent, height: B.height, hoverY: 0, built: { pieces, extent: B.extent, nodes: B.nodes }, glow: null, asm: { t: DONE, dir: 0 }, G, recipe };
    rig.assemble = (dir) => { rig.asm.dir = dir; rig.asm.t = dir > 0 ? 0 : DONE; };
    const set = (id, dx, dy, dz) => { const g = G[id]; if (!g) return; const r0 = g.userData.rot0; g.rotation.set(r0[0] + (dx || 0), r0[1] + (dy || 0), r0[2] + (dz || 0), 'XYZ'); };
    const base = G[B.nodes[0].id], baseY = base.position.y;
    rig.update = (dt, s) => {
      const a = s.anim === false ? 0 : 1, t = s.t, w = s.walk ? 1 : 0, gx = s.gx || 0, gy = s.gy || 0, ph = t * 3.2;
      if (recipe.kind === 'beetle') {
        const op = recipe.body.open + Math.pow(Math.max(0, Math.sin(t * 0.45)), 4) * 0.9 * a;
        for (const sd of [-1, 1]) { set('wing' + sd, -op * 0.35, 0, -sd * op); set('gear' + sd, t * 0.6 * a + op * 3, 0, 0); }
        set('solar', Math.sin(t * 0.3) * 0.15 * a, gx * 0.4, 0);
        B.nodes.forEach((n) => { if (n.role !== 'leg') return; const i = +n.id.slice(3), p = (i % 2 ? Math.PI : 0) + (n.side > 0 ? 0 : Math.PI); set(n.id, 0, Math.sin(ph + p) * 0.3 * w, 0); set('knee' + i, -Math.max(0, Math.sin(ph + p + 1)) * 0.35 * w + Math.sin(t * 0.9 + i) * 0.03 * a, 0, 0); });
        base.position.y = baseY + Math.sin(t * 1.4) * 0.015 * a + Math.abs(Math.sin(ph)) * 0.03 * w; base.rotation.y = gx * 0.25;
      } else {
        const breath = Math.sin(t * 1.3) * 0.025 * a;
        set('spine', breath, gx * 0.12, Math.sin(ph) * 0.04 * w);
        set('neck', -breath * 0.5, gx * 0.25, 0); set('head', -gy * 0.3, gx * 0.45, 0);
        for (const sd of [-1, 1]) { const p = sd > 0 ? 0 : Math.PI;
          set('shoulder' + sd, Math.sin(t * 0.8 + sd) * 0.05 * a - Math.sin(ph + p) * 0.45 * w, 0, 0); set('elbow' + sd, -Math.max(0, Math.sin(ph + p)) * 0.35 * w + Math.sin(t * 0.7 + sd) * 0.04 * a, 0, 0);
          const hip = Math.sin(ph + p + Math.PI) * 0.5 * w, knee = Math.max(0, Math.sin(ph + p + Math.PI + 1.2)) * 0.9 * w; set('hip' + sd, hip, 0, 0); set('knee' + sd, knee, 0, 0); set('foot' + sd, -(hip + knee) * 0.6, 0, 0); }
        base.position.y = baseY + Math.abs(Math.cos(ph)) * 0.04 * w - 0.04 * w + breath * 0.2;
      }
      // assembly: core first, limbs after, every piece eases in from its scatter point
      const A = rig.asm; if (A.dir !== 0) { A.t = Math.min(DONE, Math.max(0, A.t + A.dir * dt * 0.9)); if ((A.dir > 0 && A.t >= DONE) || (A.dir < 0 && A.t <= 0)) A.dir = 0; }
      for (const { m } of meshes) { const u = m.userData, e0 = Math.min(1, Math.max(0, (A.t - u.delay) / 0.75)), off = Math.pow(1 - e0, 3);
        if (off > 1e-4) { m.position.copy(u.scatter).multiplyScalar(off); m.rotation.set(u.spin.x * off, u.spin.y * off, u.spin.z * off); } else if (m.position.lengthSq() > 0) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); } }
    };
    rig.dispose = () => { root.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); if (root.parent) root.parent.remove(root); };
    return rig;
  }
  window.WalkerRig = { create, shapeMesh };
})();
