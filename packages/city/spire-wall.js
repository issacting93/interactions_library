/* SpireWall: the wall features of a tower, built solid.
   CreatureSpire.layout records them as it lays a tower out (out.feats, out.wall, out.unit from buildSpireGL2):
     course   a moulding round the tower (plinth, string course, cornice, terrace and balcony rims)
     butt     a stepped buttress: its outline in elevation, stood round the wall as fins with thickness
     pinn     a pinnacle: a square shaft and a pyramid, on the wall's shoulder
     win      a lancet or arcade window: a frame standing off the wall, a dark reveal, a pane, a sill and a mullion
     merlon   battlements round the wall's top
   Out: { wall: {positions, normals, ao, join, blend, indices}, pane: {same} }, in the same space as the tower's solid parts.
   join is 1 where a feature meets the wall and blend is the wall's normal there, as SpireSolid writes them for ornament.
   Draws nothing. Classic script -> window.SpireWall. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  function mesh() {
    const P = [], N = [], AO = [], J = [], B = [], I = [];
    // a flat face: points {p:[x,y,z], j, ao}; inside: a point the face must face away from
    function face(pts, inside) {
      const a = pts[0].p, b = pts[1].p, c = pts[2].p;
      let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
      let cx = 0, cy = 0, cz = 0; for (const q of pts) { cx += q.p[0]; cy += q.p[1]; cz += q.p[2]; } cx /= pts.length; cy /= pts.length; cz /= pts.length;
      const flip = nx * (cx - inside[0]) + ny * (cy - inside[1]) + nz * (cz - inside[2]) < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      const base = P.length / 3;
      for (const q of pts) { P.push(q.p[0], q.p[1], q.p[2]); N.push(nx, ny, nz); AO.push(q.ao == null ? 1 : q.ao); J.push(q.j || 0); const h = Math.hypot(q.p[0], q.p[2]) || 1; B.push(q.p[0] / h, 0, q.p[2] / h); }
      for (let i = 1; i < pts.length - 1; i++) flip ? I.push(base, base + i + 1, base + i) : I.push(base, base + i, base + i + 1);
    }
    const done = () => ({ positions: new Float32Array(P), normals: new Float32Array(N), ao: new Float32Array(AO), join: new Float32Array(J), blend: new Float32Array(B), indices: new Uint32Array(I) });
    return { face, done };
  }
  function build(feats, wall, u, opts) {
    opts = opts || {};
    const M = mesh(), G = mesh();
    const rAt = (y) => (wall ? wall.r0 + (wall.r1 - wall.r0) * Math.min(1, Math.max(0, (y - wall.y0) / Math.max(wall.y1 - wall.y0, 1))) : 0);
    // a point given by angle round the axis, distance from it, height and a sideways (tangential) offset, all in sheet px
    const pt = (a, r, y, off, j, ao) => { const s = Math.sin(a), c = Math.cos(a); return { p: [(r * s + (off || 0) * c) * u, y * u, (r * c - (off || 0) * s) * u], j: j || 0, ao: ao == null ? 1 : ao }; };
    const wins = feats.filter((f) => f.t === 'win'), nB = Math.max(4, Math.min(12, wins.length ? wins[0].n : 6)), aB = wins.length ? Math.PI / nB : 0;   // buttresses stand between the lowest row's windows

    for (const f of feats) {
      if (f.t === 'course') {
        const r = f.r != null ? f.r : rAt(f.y), n = 72, h = f.h / 2, o = f.out;
        const prof = f.plinth ? [[0, -h, 1], [o, -h, 0], [o, h * 0.3, 0], [0, h, 1]] : [[0, -h, 1], [o * 0.7, -h * 0.75, 0], [o, 0, 0], [o * 0.7, h * 0.75, 0], [0, h, 1]];
        for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2, inside = pt(am, r - 2, f.y).p;
          for (let k = 0; k < prof.length - 1; k++) { const p0 = prof[k], p1 = prof[k + 1];
            M.face([pt(a0, r + p0[0], f.y + p0[1], 0, p0[2], p0[2] ? 0.6 : 1), pt(a1, r + p0[0], f.y + p0[1], 0, p0[2], p0[2] ? 0.6 : 1), pt(a1, r + p1[0], f.y + p1[1], 0, p1[2], p1[2] ? 0.6 : 1), pt(a0, r + p1[0], f.y + p1[1], 0, p1[2], p1[2] ? 0.6 : 1)], inside); } }
      } else if (f.t === 'butt') {
        const t = opts.buttHalf || 5.5, pts = f.pts, cr = pts.reduce((q, v) => q + v[0], 0) / pts.length, cy = pts.reduce((q, v) => q + v[1], 0) / pts.length;
        for (let i = 0; i < nB; i++) { const a = aB + i / nB * TAU, inside = pt(a, cr, cy).p, on = (k) => (k === 0 || k === pts.length - 1 ? 1 : 0);
          for (const sd of [-1, 1]) M.face(pts.map((v, k) => pt(a, v[0], v[1], sd * t, on(k), on(k) ? 0.55 : 1)), inside);
          for (let k = 0; k < pts.length - 1; k++) { const v0 = pts[k], v1 = pts[k + 1];
            M.face([pt(a, v0[0], v0[1], -t, on(k)), pt(a, v1[0], v1[1], -t, on(k + 1)), pt(a, v1[0], v1[1], t, on(k + 1)), pt(a, v0[0], v0[1], t, on(k))], inside); } }
      } else if (f.t === 'pinn') {
        const w = f.w, y0 = f.y - 2, y1 = f.y + f.h * 0.4, y2 = f.y + f.h;
        for (let i = 0; i < nB; i++) { const a = aB + i / nB * TAU, inside = pt(a, f.r, (y0 + y1) / 2).p, tip = pt(a, f.r, y2);
          const c = (dr, off, y, j) => pt(a, f.r + dr, y, off, j, j ? 0.6 : 1), sq = [[-w, -w], [w, -w], [w, w], [-w, w]], cap = 1.25;
          for (let k = 0; k < 4; k++) { const p0 = sq[k], p1 = sq[(k + 1) % 4];
            M.face([c(p0[0], p0[1], y0, 1), c(p1[0], p1[1], y0, 1), c(p1[0], p1[1], y1, 0), c(p0[0], p0[1], y1, 0)], inside);
            M.face([c(p0[0] * cap, p0[1] * cap, y1, 0), c(p1[0] * cap, p1[1] * cap, y1, 0), tip], [inside[0], (y1 + 2) * u, inside[2]]); }
          M.face(sq.map((q) => c(q[0] * cap, q[1] * cap, y1, 0)), [inside[0], (y1 + 2) * u, inside[2]]); }
      } else if (f.t === 'merlon') {
        const n = Math.max(6, Math.round(TAU * f.r / (f.w * 2))), r0 = f.r - f.d, r1 = f.r;
        for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, hw = f.w / 2, y0 = f.y - 1, y1 = f.y + f.h, inside = pt(a, (r0 + r1) / 2, (y0 + y1) / 2).p;
          const c = (r, off, y) => pt(a, r, y, off, y === y0 ? 1 : 0, y === y0 ? 0.6 : 1);
          M.face([c(r1, -hw, y0), c(r1, hw, y0), c(r1, hw, y1), c(r1, -hw, y1)], inside); M.face([c(r0, -hw, y0), c(r0, hw, y0), c(r0, hw, y1), c(r0, -hw, y1)], inside);
          M.face([c(r0, -hw, y0), c(r1, -hw, y0), c(r1, -hw, y1), c(r0, -hw, y1)], inside); M.face([c(r0, hw, y0), c(r1, hw, y0), c(r1, hw, y1), c(r0, hw, y1)], inside);
          M.face([c(r0, -hw, y1), c(r1, -hw, y1), c(r1, hw, y1), c(r0, hw, y1)], inside); }
      } else if (f.t === 'win' && wall) {
        const A = f.pts, m = A.length, yb = A[0][1], yt = Math.max(...A.map((q) => q[1])), aw = A[m - 1][0] - A[0][0], D = Math.min(4.5, Math.max(2.2, aw * 0.16)), fw = Math.min(4, Math.max(1.6, aw * 0.13));
        const cx = 0, cy = (yb + yt) / 2;
        // the frame's outer line: each point pushed out along its normal
        const O = A.map((q, i) => { const a = A[Math.max(0, i - 1)], b = A[Math.min(m - 1, i + 1)]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
          if (nx * (q[0] - cx) + ny * (q[1] - cy) < 0) { nx = -nx; ny = -ny; } if (i === 0 || i === m - 1) { ny = 0; nx = Math.sign(q[0]) || 1; } return [q[0] + nx * fw, q[1] + ny * fw]; });
        for (let i = 0; i < f.n; i++) { const a0 = (i + 0.5) / f.n * TAU;
          // window space: x along the wall, y up, d out from the wall
          const W = (x, y, d, j, ao) => { const r = rAt(y); return pt(a0 + x / Math.max(r, 1), r + d, y, 0, j, ao); };
          const back = A.map((q) => W(q[0], q[1], 0.5, 0, 0.05)), deep = W(0, cy, -6).p;
          M.face([W(0, cy, 0.5, 0, 0.05), back[0], back[1]], deep); for (let k = 1; k < m - 1; k++) M.face([W(0, cy, 0.5, 0, 0.05), back[k], back[k + 1]], deep); M.face([W(0, cy, 0.5, 0, 0.05), back[m - 1], back[0]], deep);
          for (let k = 0; k < m; k++) { const q0 = A[k], q1 = A[(k + 1) % m]; G.face([W(0, cy, 1.1), W(q0[0], q0[1], 1.1), W(q1[0], q1[1], 1.1)], deep); }
          for (let k = 0; k < m - 1; k++) { const q0 = A[k], q1 = A[k + 1], o0 = O[k], o1 = O[k + 1], ins = W((q0[0] + o1[0]) / 2, (q0[1] + o1[1]) / 2, D / 2).p;
            M.face([W(q0[0], q0[1], D), W(q1[0], q1[1], D), W(o1[0], o1[1], D), W(o0[0], o0[1], D)], ins);                       // the frame's face
            M.face([W(o0[0], o0[1], D), W(o1[0], o1[1], D), W(o1[0], o1[1], -0.5, 1, 0.55), W(o0[0], o0[1], -0.5, 1, 0.55)], ins);   // its outer side, down to the wall
            M.face([W(q0[0], q0[1], D, 0, 0.8), W(q1[0], q1[1], D, 0, 0.8), W(q1[0], q1[1], 0.5, 0, 0.25), W(q0[0], q0[1], 0.5, 0, 0.25)], ins); }   // the reveal
          const box = (x0, x1, y0, y1, d1) => { const ins = W((x0 + x1) / 2, (y0 + y1) / 2, d1 / 2).p, c = (x, y, d) => W(x, y, d, d < 0 ? 1 : 0, d < 0 ? 0.55 : 1), d0 = -0.5;
            M.face([c(x0, y0, d1), c(x1, y0, d1), c(x1, y1, d1), c(x0, y1, d1)], ins); M.face([c(x0, y1, d0), c(x1, y1, d0), c(x1, y1, d1), c(x0, y1, d1)], ins); M.face([c(x0, y0, d0), c(x1, y0, d0), c(x1, y0, d1), c(x0, y0, d1)], ins);
            M.face([c(x0, y0, d0), c(x0, y1, d0), c(x0, y1, d1), c(x0, y0, d1)], ins); M.face([c(x1, y0, d0), c(x1, y1, d0), c(x1, y1, d1), c(x1, y0, d1)], ins); };
          box(-aw / 2 - fw - 1.5, aw / 2 + fw + 1.5, yb - 3, yb, D + 1.8);                 // the sill
          if (f.bar && aw > 9) box(-0.8, 0.8, yb, yb + (yt - yb) * 0.74, D * 0.75);       // the mullion
        }
      }
    }
    return { wall: M.done(), pane: G.done() };
  }
  window.SpireWall = { build };
})();
