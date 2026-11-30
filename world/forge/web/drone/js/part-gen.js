/* PartGen: fins, plates and claws made by rule, drawn, or drawn with Claude, all in one shape format the kit understands.
   A shape: { kind: 'fin' | 'plate' | 'claw', outer: [[x, y], ...], holes: [[[x, y], ...], ...], lines: [[[x, y], ...], ...] }
     units: the part's long axis runs along +x from its root at x = 0 to about 100; y is across it (plates are symmetric about y = 0).
     holes are cut through (PartSolid holes); lines are open strokes pressed in as panel creases.
   PartGen.fin(seed, p), PartGen.plate(seed, p), PartGen.claw(seed, p) -> shape;  PartGen.part(shape, id, name) -> a kit part
   { id, side, w, h, svg, defs, species, holes } that DroneMass.bake and the 2D sheets read like any drawn part.
   The grammar (after the HUD kit's brackets and the catalogue's hard-surface plates): a base silhouette, a tip, chamfered or notched corners,
   serrations, a step near the root, slots or a keyhole cut through, bolt holes, an inset panel line. Classic script -> window.PartGen. */
(function (root) {
  'use strict';
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (r, a, b) => a + (b - a) * r(), pick = (r, a) => a[Math.floor(r() * a.length)], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const qb = (a, c, b, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return o; };
  const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const dedupe = (P) => P.filter((p, i) => { const q = P[(i + P.length - 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.4; });
  // cut each convex corner sharper than maxDeg back by c along both edges (a chamfer); round: several small cuts
  function chamfer(P, c, maxDeg, round) {
    if (!c) return P; const out = [], n = P.length, ccw = area(P) > 0;
    for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], d = P[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [d[0] - b[0], d[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      const ang = Math.acos(clamp((u[0] * v[0] + u[1] * v[1]) / (lu * lv || 1), -1, 1)) * 180 / Math.PI, cr = u[0] * v[1] - u[1] * v[0], convex = ccw ? cr < 0 : cr > 0;
      if (!convex || ang > maxDeg || lu < c * 2.2 || lv < c * 2.2) { out.push(b); continue; }
      const p0 = [b[0] + u[0] / lu * c, b[1] + u[1] / lu * c], p1 = [b[0] + v[0] / lv * c, b[1] + v[1] / lv * c];
      if (round) out.push(...qb(p0, b, p1, 4)); else out.push(p0, p1); }
    return out; }
  const slot = (cx, cy, len, w, ang) => { const o = [], ca = Math.cos(ang || 0), sa = Math.sin(ang || 0), r = w / 2, h = Math.max(0, len / 2 - r);
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI; o.push([h + Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 + i / 6 * Math.PI; o.push([-h + Math.cos(a) * r, Math.sin(a) * r]); }
    return o.map(([x, y]) => [cx + x * ca - y * sa, cy + x * sa + y * ca]); };
  const circle = (cx, cy, r, n) => { const o = []; for (let i = 0; i < (n || 10); i++) { const a = i / (n || 10) * Math.PI * 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const fits = (P, Q, m) => Q.every(([x, y]) => inside(P, x, y) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => inside(P, x + dx, y + dy)));
  // width of the outline across y at a given x (for placing holes)
  function span(P, x) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) { const y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); lo = Math.min(lo, y); hi = Math.max(hi, y); } } return lo < hi ? [lo, hi] : null; }

  const FIN_TIPS = ['point', 'blunt', 'split', 'hook', 'round'], PLATE_BASES = ['lozenge', 'hex', 'shield', 'capsule', 'kite', 'trapezoid', 'crescent', 'tablet'];
  /* fin: a blade from a root (x = 0) to a tip (x = 100): the leading edge above, the trailing edge below, swept by `sweep` */
  function fin(seed, p) {
    const r = rng(seed * 131 + 7); p = Object.assign({ root: rr(r, 0.16, 0.36), sweep: rr(r, -0.15, 0.45), bulge: rr(r, -0.2, 0.35), tip: pick(r, FIN_TIPS), serr: pick(r, [0, 0, 0, 3, 5, 7]), serrD: rr(r, 3, 7),
      step: r() < 0.45, chamfer: rr(r, 0, 6), slots: pick(r, [0, 0, 1, 2, 3]), bolts: r() < 0.5, panel: r() < 0.6, asym: rr(r, 0.4, 1) }, p || {});
    const L = 100, rw = L * p.root, ty = L * p.sweep, top0 = [0, rw], bot0 = [0, -rw * p.asym], tip = [L, ty];
    const lead = qb(top0, [L * 0.45, lerp(rw, ty, 0.5) + L * p.bulge * 0.4], tip, 14), trail = qb(tip, [L * 0.62, lerp(-rw * p.asym, ty, 0.6) - L * p.bulge * 0.15], bot0, 14);
    let tipPts = [];
    if (p.tip === 'blunt') { lead.pop(); trail.shift(); tipPts = [[L - 4, ty + 3], [L, ty - 1], [L - 3, ty - 4]]; }
    if (p.tip === 'split') { lead.splice(-2); trail.splice(0, 2); const u = lead[lead.length - 1], d = trail[0]; tipPts = [[(u[0] + d[0]) / 2 - 10, (u[1] + d[1]) / 2]]; }   // a V cut into the tip: the edges' ends are the prongs
    if (p.tip === 'hook') { lead.pop(); tipPts = [[L + 2, ty + 8], [L - 4, ty + 10]]; }
    if (p.tip === 'round') { lead.pop(); trail.shift(); const c = [L - 5, ty]; for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 - i / 6 * Math.PI; tipPts.push([c[0] + Math.cos(a) * 5, c[1] + Math.sin(a) * 5]); } }
    let tr = trail; if (p.serr) { const o = [], i0 = 3, i1 = tr.length - 4; for (let i = 0; i < tr.length; i++) { o.push(tr[i]); if (i >= i0 && i < i1 && (i - i0) % Math.max(1, Math.floor((i1 - i0) / p.serr)) === 0) { const a = tr[i], b = tr[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny) || 1; o.push([m[0] - nx / l * p.serrD, m[1] - ny / l * p.serrD]); } } tr = o; }
    let ld = lead; if (p.step) { const k = 3, a = ld[k]; ld = ld.slice(0, k).concat([[a[0], a[1] + 5], [a[0] + 8, a[1] + 5]], ld.slice(k + 1)); }
    let outer = dedupe([...bot0 ? [[0, -rw * p.asym]] : [], [0, rw], ...ld.slice(1), ...tipPts, ...tr.slice(0, -1)]);
    if (area(outer) < 0) outer.reverse(); outer = chamfer(outer, p.chamfer, 125, false);
    const holes = [], lines = [];
    { let x = 16; for (let i = 0; i < p.slots && x < 75; i++) { const s = span(outer, x); if (!s) break; const w = Math.min(9, (s[1] - s[0]) * 0.3), len = Math.min(20, w * 2.4), H = slot(x + len / 2, (s[0] + s[1]) / 2, len, w, Math.atan2(ty, L) * 0.6); if (w > 2.4 && fits(outer, H, 1.8)) holes.push(H); x += len + Math.max(5, w * 0.8); } }   // in a row down the spine, never touching
    if (p.bolts) { const s = span(outer, 6); if (s && s[1] - s[0] > 14) for (const y of [s[0] + 4, s[1] - 4]) { const C = circle(6, y, 1.6, 8); if (fits(outer, C, 0.8)) holes.push(C); } }
    if (p.panel) { const ln = []; for (let x = 10; x <= 70; x += 6) { const s = span(outer, x); if (s) ln.push([x, lerp(s[0], s[1], 0.62)]); } if (ln.length > 3) lines.push(ln); }
    return { kind: 'fin', outer, holes, lines, params: p, seed };
  }
  /* plate: a symmetric panel about y = 0, from x = 0 to 100: a base silhouette, corners, an inset panel line, a cut-out and bolts */
  function plate(seed, p) {
    const r = rng(seed * 977 + 11); p = Object.assign({ base: pick(r, PLATE_BASES), aspect: rr(r, 0.32, 0.7), corner: pick(r, ['chamfer', 'chamfer', 'round', 'sharp', 'notch']), cut: pick(r, ['none', 'slots', 'keyhole', 'vents', 'none']),
      inset: r() < 0.75, bolts: pick(r, [0, 2, 4]), bend: rr(r, 0, 0.25) }, p || {});
    const L = 100, W = L * p.aspect * 0.5, N = 20, half = [];
    const w = (t) => { switch (p.base) {
      case 'lozenge': return W * Math.pow(Math.sin(Math.PI * t), 0.75);
      case 'hex': return W * Math.min(1, t / 0.25, (1 - t) / 0.25);
      case 'shield': return W * Math.min(1, (1 - t) / 0.55) * (t < 0.08 ? 0.85 + t * 2 : 1);
      case 'capsule': return W * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(t - 0.5) - 0.3) / 0.2, 2)));
      case 'kite': return W * (t < 0.3 ? t / 0.3 : (1 - t) / 0.7);
      case 'trapezoid': return W * lerp(1, 0.55, t);
      case 'crescent': return W * 0.55 * Math.pow(Math.sin(Math.PI * t), 0.6);
      default: return W; } };
    for (let i = 0; i <= N; i++) { const t = i / N; half.push([t * L, Math.max(0.6, w(t))]); }
    const off = (t) => p.base === 'crescent' || p.bend ? Math.sin(Math.PI * t) * L * (p.base === 'crescent' ? 0.3 : p.bend * 0.4) : 0;
    let outer = half.map(([x, y]) => [x, y + off(x / L)]).concat(half.slice().reverse().map(([x, y]) => [x, -y + off(x / L)]));
    outer = dedupe(outer); if (area(outer) < 0) outer.reverse();
    if (p.corner === 'chamfer') outer = chamfer(outer, 5, 140, false); else if (p.corner === 'round') outer = chamfer(outer, 6, 140, true);
    else if (p.corner === 'notch') { const o = []; outer.forEach((q, i) => { o.push(q); if (i === Math.floor(outer.length * 0.25) || i === Math.floor(outer.length * 0.75)) o.push([q[0] - 4, q[1] * 0.82], [q[0] - 8, q[1]]); }); outer = o; }
    const holes = [], lines = [];
    if (p.inset) { const ln = []; for (let i = 2; i <= N - 2; i++) { const t = i / N, s = span(outer, t * L); if (s) ln.push([t * L, lerp(s[0], s[1], 0.82)]); } for (let i = N - 2; i >= 2; i--) { const t = i / N, s = span(outer, t * L); if (s) ln.push([t * L, lerp(s[0], s[1], 0.18)]); } if (ln.length > 6) lines.push(ln.slice(0, -1)); }
    const mid = (x) => { const s = span(outer, x); return s ? [(s[0] + s[1]) / 2, s[1] - s[0]] : null; };
    if (p.cut === 'slots') for (const x of [32, 50, 68]) { const m = mid(x); if (m) { const H = slot(x, m[0], m[1] * 0.4, Math.min(7, m[1] * 0.16), Math.PI / 2); if (fits(outer, H, 2)) holes.push(H); } }
    if (p.cut === 'keyhole') { const m = mid(46); if (m) { const C = circle(42, m[0], Math.min(7, m[1] * 0.17), 12), S = slot(54, m[0], Math.min(22, L * 0.2), Math.min(5, m[1] * 0.1), 0); if (fits(outer, C, 2)) holes.push(C); if (fits(outer, S, 2)) holes.push(S); } }
    if (p.cut === 'vents') for (let x = 40; x <= 64; x += 6) { const m = mid(x); if (m) { const H = slot(x, m[0], m[1] * 0.46, 2.6, Math.PI / 2); if (fits(outer, H, 1.5)) holes.push(H); } }
    if (p.bolts) for (const x of p.bolts === 4 ? [14, 86] : [12]) { const m = mid(x); if (m && m[1] > 14) for (const sd of p.bolts === 4 || p.bolts === 2 ? [-1, 1] : [0]) { const C = circle(x, m[0] + sd * m[1] * 0.28, 1.8, 8); if (fits(outer, C, 1)) holes.push(C); } }
    return { kind: 'plate', outer, holes, lines, params: p, seed };
  }
  /* claw: a hooked talon from a knuckle root */
  function claw(seed, p) {
    const r = rng(seed * 313 + 5); p = Object.assign({ hook: rr(r, 0.2, 0.6), root: rr(r, 0.18, 0.3), barb: r() < 0.4, chamfer: rr(r, 0, 4) }, p || {});
    const L = 100, rw = L * p.root, tip = [L, L * p.hook];
    const top = qb([0, rw], [L * 0.6, rw + L * p.hook * 0.9], tip, 12), bot = qb(tip, [L * 0.7, L * p.hook * 0.2], [0, -rw], 12);
    if (p.barb) { const b = bot[5]; bot.splice(6, 0, [b[0] - 9, b[1] - 9]); }
    let outer = dedupe([...top, ...bot.slice(1)]); if (area(outer) < 0) outer.reverse(); outer = chamfer(outer, p.chamfer, 120, false);
    return { kind: 'claw', outer, holes: [circle(9, 0, Math.min(4, rw * 0.3), 10)], lines: [], params: p, seed };
  }

  /* to a kit part: an SVG drawing centred on its own box, the outline filled, holes and lines as their own paths */
  function bounds(P) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1 }; }
  function part(shape, id, name) {
    const b = bounds(shape.outer), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, f = (v) => (+v).toFixed(2);
    const d = (P, close) => P.map(([x, y], i) => (i ? 'L' : 'M') + f(x - cx) + ',' + f(-(y - cy))).join(' ') + (close ? ' Z' : '');
    const svg = `<g><path d="${d(shape.outer, true)}" fill="#1b1e23"/>${shape.holes.map((H) => `<path d="${d(H, true)}" fill="#0b0c0e"/>`).join('')}${shape.lines.map((Ln) => `<path d="${d(Ln, false)}" fill="none"/>`).join('')}</g>`;
    return { id, side: 'center', w: +(b.x1 - b.x0).toFixed(1), h: +(b.y1 - b.y0).toFixed(1), svg, defs: '', species: 'custom ' + (name || shape.kind), holes: shape.holes.length > 0, shape };
  }
  // check a shape: a simple closed outline with enough area; holes inside it
  function valid(shape) { if (!shape || !Array.isArray(shape.outer) || shape.outer.length < 3) return false; if (Math.abs(area(shape.outer)) < 40) return false; return shape.outer.every((q) => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])); }
  // mirror a half drawn above the axis (y >= 0) into a whole symmetric outline
  function mirrorHalf(P) { const top = P.map(([x, y]) => [x, Math.max(0, y)]); return dedupe(top.concat(top.slice().reverse().map(([x, y]) => [x, -y]))); }
  root.PartGen = { fin, plate, claw, part, valid, mirrorHalf, chamfer, bounds, area, FIN_TIPS, PLATE_BASES, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PartGen;
})(typeof window !== 'undefined' ? window : globalThis);
