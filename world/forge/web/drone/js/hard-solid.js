/* HardSolid: hard-surface solids from closed drawings. Where PartSolid inflates a drawing softly (creatures), this keeps what machines have:
   a slab per closed shape, its top following a given height, a chamfer ring just inside its edge, a wall down its side.
   Shapes stay separate meshes, as a modeller breaks panels off a form, so every panel edge is a real edge and gaps show the layer below.
   Needs Delaunator and HullGen (offset, inside, distTo). Returns plain arrays: {pos, idx} in drawing units, z toward the viewer. */
(function (root) {
  'use strict';
  const HG = () => root.HullGen;
  const dense = (P, s) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / s)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; };
  // the dome over an outline: height from the distance to the rim, an elliptic shoulder then a flat top
  function dome(outline, T, shoulder) { const { distTo, inside } = HG(); let R = 0; const b = box(outline);
    for (let y = b.y0; y <= b.y1; y += (b.y1 - b.y0) / 40) for (let x = b.x0; x <= b.x1; x += (b.x1 - b.x0) / 40) if (inside(outline, x, y)) R = Math.max(R, distTo(outline, x, y));
    const W = Math.max(1e-6, R * shoulder), f = (x, y) => { if (!inside(outline, x, y)) return 0; const t = Math.min(1, distTo(outline, x, y) / W); return T * R * Math.sqrt(1 - (1 - t) * (1 - t)); }; f.R = R; return f; }
  const box = (P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return { x0, x1, y0, y1 }; };
  /* one closed shape -> a slab. o: top(x, y) height of its face; chamfer (width of the bevel ring, 0 for none); drop (how far the edge sits below the face);
     bottom(x, y) where the wall ends (omit for no wall); s point spacing; extra: more points to honour (straight colour edges) */
  function slab(poly, o) { const { offset, inside, distTo } = HG(), s = o.s || 4, c = o.chamfer || 0, pts = [], kind = [];
    const rim = dense(poly, s * 0.8); for (const q of rim) { pts.push(q); kind.push(0); }
    if (c) for (const q of dense(offset(poly, c), s * 0.8)) if (inside(poly, q[0], q[1])) { pts.push(q); kind.push(1); }
    for (const q of (o.extra || [])) if (inside(poly, q[0], q[1]) && distTo(poly, q[0], q[1]) > c + s * 0.3) { pts.push(q); kind.push(1); }
    const b = box(poly), keepOff = c + s * 0.55; let r = 0;
    for (let y = b.y0; y <= b.y1; y += s * 0.866, r++) for (let x = b.x0 + (r & 1 ? s / 2 : 0); x <= b.x1; x += s) if (inside(poly, x, y) && distTo(poly, x, y) > keepOff && !(o.extra || []).some((e) => Math.hypot(e[0] - x, e[1] - y) < s * 0.45)) { pts.push([x, y]); kind.push(1); }
    const D = new root.Delaunator(Float64Array.from(pts.flat())), T = D.triangles, pos = [], idx = [];
    for (let i = 0; i < pts.length; i++) { const q = pts[i], z = o.top(q[0], q[1]); pos.push(q[0], q[1], kind[i] === 0 && c ? z - (o.drop ?? c * 0.7) : z); }
    for (let i = 0; i < T.length; i += 3) { const a = pts[T[i]], e = pts[T[i + 1]], f = pts[T[i + 2]]; if (kind[T[i]] === 0 && kind[T[i + 1]] === 0 && kind[T[i + 2]] === 0 && c) { /* a sliver along the rim: keep only if inside */ }
      if (inside(poly, (a[0] + e[0] + f[0]) / 3, (a[1] + e[1] + f[1]) / 3)) idx.push(T[i], T[i + 2], T[i + 1]); }
    const wall = { pos: [], idx: [] };
    if (o.bottom) { const n = rim.length; for (let i = 0; i < n; i++) { const q = rim[i], zt = pos[i * 3 + 2], zb = o.bottom(q[0], q[1]); wall.pos.push(q[0], q[1], zt, q[0], q[1], zb); }
      let area = 0; for (let i = 0; i < n; i++) { const a = rim[i], e = rim[(i + 1) % n]; area += a[0] * e[1] - e[0] * a[1]; }
      for (let i = 0; i < n; i++) { const a = i * 2, e = ((i + 1) % n) * 2; if (area > 0) wall.idx.push(a, a + 1, e, e, a + 1, e + 1); else wall.idx.push(a, e, a + 1, e, e + 1, a + 1); } }
    return { pos, idx, wall }; }
  // a thin ribbon along a polyline, lying on a surface: panel lines, vents
  function ribbon(line, w, zAt) { const pos = [], idx = []; for (let i = 0; i < line.length; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l * w / 2, ny = tx / l * w / 2, q = line[i];
      pos.push(q[0] + nx, q[1] + ny, zAt(q[0] + nx, q[1] + ny), q[0] - nx, q[1] - ny, zAt(q[0] - nx, q[1] - ny)); if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    return { pos, idx }; }
  root.HardSolid = { slab, dome, ribbon, dense, box };
})(typeof window !== 'undefined' ? window : globalThis);
