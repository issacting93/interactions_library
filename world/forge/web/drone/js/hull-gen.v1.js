/* HullGen: a drone body drawn from curves, by a small shape grammar, as the SVG the kit-to-3D rule (PartSolid) makes solid.
   Read from the references (Warframe ship plans, EYE 89, FR-09, Skyforge companion, the star globe):
     1 planform   one closed curve on a centre line: arcs through stations, with a few hard corners
     2 layers     frame (dark, widest, thin) under hull (mid colour, domed) under shell plates (light, raised steps)
     3 splits     the shell is cut into plates by a spine gap and slanted cross cuts (a split grammar); gaps show the layer below
     4 sweeps     horns, tusks and ribs: a tapering width swept along a curved spine, in mirrored pairs, on the frame layer
     5 focal      one lens socket on the centre line; a groove ring round it
     6 accents    a stripe band that runs across plates; small lights where cuts meet; vent slashes as tertiary detail
     7 satellites detached pods (ogives) floating off the hull; a hoop
   Units: the kit's (centre line x = 200). Everything returned is plain polygons and path strings. */
(function (root) {
  'use strict';
  const CX = 200, CY = 200, S = 105, TAU = Math.PI * 2;
  const rng = (s) => { let a = (s >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---- curves ---- */
  // right half of a planform through stations [x, y, corner?] (unit space, nose first, x >= 0; first and last on the centre line)
  function half(st, per = 14) {
    const P = st.map((q) => ({ x: q[0], y: q[1], c: !!q[2] })), n = P.length, out = [];
    const get = (i, seg) => { if (i < 0) return { x: -P[1].x, y: P[1].y }; if (i >= n) return { x: -P[n - 2].x, y: P[n - 2].y }; return P[i]; };
    for (let i = 0; i < n - 1; i++) { const p1 = P[i], p2 = P[i + 1]; let p0 = get(i - 1), p3 = get(i + 2);
      if (p1.c) p0 = { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y }; if (p2.c) p3 = { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
      for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([Math.max(0, f(p0.x, p1.x, p2.x, p3.x)), f(p0.y, p1.y, p2.y, p3.y)]); } }
    out.push([0, P[n - 1].y]); return out;
  }
  const toKit = (h) => h.map((q) => [CX + q[0] * S, CY + q[1] * S]);
  const full = (h) => { const L = h.slice(1, -1).reverse().map((q) => [2 * CX - q[0], q[1]]); return h.concat(L); };   // right chain then the mirrored left
  function distTo(P, x, y) { let m = 1e18; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1e-9), 0, 1), ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, q = ex * ex + ey * ey; if (q < m) m = q; } return Math.sqrt(m); }
  function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  // offset a closed polygon by d (d > 0 inward), keeping only the points that end up truly d away: the trimmed offset
  function offset(P, d) { const n = P.length, out = [], ar = P.reduce((s, a, i) => { const b = P[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), sg = ar > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, x = P[i][0] - ty / l * d * sg, y = P[i][1] + tx / l * d * sg;
      if (inside(P, x, y) === (d > 0) && distTo(P, x, y) >= Math.abs(d) * 0.93) out.push([x, y]); }
    return out; }
  // a tapering width swept along a curved spine: horns, tusks, ribs. from p, heading a (radians, 0 = down the page), length L, curl, root width w
  function sweep(p, a, L, curl, w, tipW = 0, n = 18) { const Lp = [], Rp = []; let x = p[0], y = p[1], h = a;
    for (let i = 0; i <= n; i++) { const t = i / n, ww = lerp(w, tipW, Math.pow(t, 0.8)) * (1 + 0.25 * Math.sin(t * Math.PI)), nx = Math.cos(h), ny = -Math.sin(h);
      Lp.push([x + nx * ww / 2, y + ny * ww / 2]); Rp.push([x - nx * ww / 2, y - ny * ww / 2]); x += Math.sin(h) * L / n; y += Math.cos(h) * L / n; h += curl / n; }
    return Lp.concat(Rp.reverse()); }
  const mirror = (P) => P.map((q) => [2 * CX - q[0], q[1]]).reverse();
  const dOf = (P, open) => 'M' + P.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + (open ? '' : 'Z');
  const circle = (c, r, n = 40, a0 = 0, a1 = TAU) => { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return o; };

  /* ---- the planforms: each a station list, jittered by the seed ---- */
  const FORMS = {
    orb:    { name: 'Orb',    ref: 'a ball: EYE 89, FR-09, the companion',          st: (j) => [[0, -1], [0.71 + j(0.03), -0.71], [1, 0], [0.71 + j(0.03), 0.71], [0, 1]], lens: -0.12, thick: 1.0 },
    pear:   { name: 'Pear',   ref: 'narrow head, heavy belly: the Warframe pods',   st: (j) => [[0, -1.25], [0.3 + j(0.05), -1.0], [0.3 + j(0.04), -0.55], [0.82 + j(0.08), 0.15], [0.62 + j(0.08), 0.8], [0, 1.05]], lens: 0.2, thick: 0.9 },
    manta:  { name: 'Manta',  ref: 'wide shoulders running to a tail',              st: (j) => [[0, -0.75], [0.5 + j(0.06), -0.8], [1.15 + j(0.1), -0.62, 1], [0.6 + j(0.06), -0.2], [0.28 + j(0.04), 0.35], [0.14, 1.0], [0, 1.3, 1]], lens: -0.42, thick: 0.75 },
    shield: { name: 'Shield', ref: 'a chamfered plate: hard corners, flat runs',    st: (j) => [[0, -0.95], [0.55 + j(0.06), -0.95, 1], [0.92 + j(0.06), -0.5, 1], [0.86 + j(0.06), 0.25, 1], [0.4 + j(0.08), 0.95, 1], [0, 1.05]], lens: -0.25, thick: 0.7 },
    skull:  { name: 'Skull',  ref: 'a brow, cheeks and a narrow jaw',               st: (j) => [[0, -0.95], [0.62 + j(0.05), -0.85], [0.95 + j(0.06), -0.3], [0.7 + j(0.05), 0.2, 1], [0.38 + j(0.05), 0.45], [0.3 + j(0.04), 0.95, 1], [0, 1.05]], lens: -0.3, thick: 0.9 },
    lance:  { name: 'Lance',  ref: 'a long spine, small shoulders',                 st: (j) => [[0, -1.5, 1], [0.2 + j(0.03), -0.9], [0.52 + j(0.06), -0.35], [0.4 + j(0.05), 0.3], [0.2 + j(0.03), 1.0], [0, 1.45, 1]], lens: -0.3, thick: 0.85 },
  };
  const FORM_IDS = Object.keys(FORMS);
  const PALETTES = {
    warframe: { name: 'White over slate (Warframe)', shell: '#e9e7e2', hull: '#6f8ba6', frame: '#2a2d33', stripe: '#3a4350', glow: '#58c8ff', metal: 0.25, rough: 0.38 },
    eye:      { name: 'Ivory, yellow stripe (EYE 89)', shell: '#ebe6da', hull: '#d9d3c5', frame: '#8a8578', stripe: '#f2c230', glow: '#4fb8ff', metal: 0.05, rough: 0.3 },
    skyforge: { name: 'White, blue, gold (Skyforge)', shell: '#f1eee8', hull: '#3f6fc0', frame: '#c98f3a', stripe: '#d8a040', glow: '#ffd070', metal: 0.45, rough: 0.3 },
    fr09:     { name: 'Grey armour, violet light (FR-09)', shell: '#b9bcc0', hull: '#5a6470', frame: '#23262b', stripe: '#3a4048', glow: '#8a7cff', metal: 0.5, rough: 0.42 },
    rust:     { name: 'Patina and rust (the winged walker)', shell: '#5f8f88', hull: '#8a4a2a', frame: '#3a2a22', stripe: '#b8642a', glow: '#ffa040', metal: 0.6, rough: 0.6 },
    brass:    { name: 'Brass instrument (the star globe)', shell: '#c9a25a', hull: '#2a3a8a', frame: '#6a5a40', stripe: '#e8d8a0', glow: '#9ad0ff', metal: 0.85, rough: 0.32 },
    obsidian: { name: 'Obsidian and ember', shell: '#1c1c20', hull: '#0e0e10', frame: '#b8643a', stripe: '#b8643a', glow: '#ff6a2a', metal: 0.6, rough: 0.22 },
  };

  function roll(seed, form) {
    const r = rng(seed * 2654435761 + 11), f = FORMS[form] ? form : FORM_IDS[seed % FORM_IDS.length], pick = (a) => a[Math.floor(r() * a.length)];
    return { format: 'hull', seed, form: f, name: FORMS[f].name,
      p: { thick: +(FORMS[f].thick * (0.85 + r() * 0.3)).toFixed(2), shoulder: +(0.45 + r() * 0.5).toFixed(2), step: +(0.05 + r() * 0.06).toFixed(2), inset: Math.round(9 + r() * 9), cuts: 1 + Math.floor(r() * 3), slant: pick([0, 0.35, 0.6, -0.4, 1]), spine: r() < 0.6 ? 1 : 0, gap: Math.round(4 + r() * 4),
        stripe: pick(['none', 'across', 'across']), horns: 0, hornCurl: +(-1.6 + r() * 3.2).toFixed(2), hornLen: +(0.7 + r() * 0.8).toFixed(2), pods: pick([0, 0, 2, 4]), hoop: r() < 0.3 ? 1 : 0, lens: +(0.2 + r() * 0.12).toFixed(2), vents: r() < 0.7 ? 1 : 0 } };
  }
  const SLIDERS = [['Thickness', 0.4, 1.6, 0.01, 'thick'], ['Shoulder', 0.2, 1, 0.01, 'shoulder'], ['Plate step', 0.02, 0.16, 0.01, 'step'], ['Shell inset', 5, 24, 1, 'inset'], ['Cross cuts', 0, 4, 1, 'cuts'], ['Cut slant', -1, 1, 0.05, 'slant'], ['Spine gap', 0, 1, 1, 'spine'], ['Gap width', 2, 10, 1, 'gap'],
    ['Pods', 0, 4, 2, 'pods'], ['Hoop', 0, 1, 1, 'hoop'], ['Lens size', 0.12, 0.4, 0.01, 'lens'], ['Vents', 0, 1, 1, 'vents']];

  /* ---- the grammar: recipe -> drawing ---- */
  function draw(R) {
    const F = FORMS[R.form], p = R.p, r = rng(R.seed * 7919 + 5), j = (a) => (r() - 0.5) * 2 * a;
    const H = toKit(half(F.st(j))), outline = full(H), y0 = H[0][1], y1 = H[H.length - 1][1], wMax = Math.max(...H.map((q) => q[0] - CX));
    // 2 layers
    const shell = offset(outline, p.inset), frameO = offset(outline, -Math.max(5, p.inset * 0.55));
    // 3 splits: u = y - k|x - CX| is the cut coordinate; cuts at u = c_i; plates between them
    const k = p.slant, u = (q) => q[1] - k * Math.abs(q[0] - CX), g = p.spine ? p.gap / 2 : 0, gw = p.gap;
    let chain = shell.filter((q) => q[0] >= CX + (g || -1e-6)); { let m = 0; chain.forEach((q, i) => { if (q[1] < chain[m][1]) m = i; }); chain = chain.slice(m).concat(chain.slice(0, m)); }   // right side, in the curve's own order, nose first
    const us = chain.map(u), u0 = Math.min(...us), u1 = Math.max(...us), cuts = [];
    for (let i = 1; i <= p.cuts; i++) cuts.push(lerp(u0, u1, (i + j(0.18)) / (p.cuts + 1)));
    const bounds = [-1e9].concat(cuts, [1e9]), plates = [], kinds = [], segs0 = [];
    for (let i = 0; i < bounds.length - 1; i++) segs0.push([bounds[i] + (i ? gw / 2 : 0), bounds[i + 1] - (i < bounds.length - 2 ? gw / 2 : 0), 'shell']);
    // 6 accent: the stripe is a band between two more cuts with no gap, so it runs across the plates as plates of its own
    const sW = 8 + r() * 8, sU = lerp(u0, u1, 0.25 + r() * 0.5);
    if (p.stripe !== 'none') { const i = segs0.findIndex(([a, b]) => Math.max(a, u0) + 6 < sU - sW / 2 && sU + sW / 2 < Math.min(b, u1) - 6); if (i >= 0) { const [a, b] = segs0[i]; segs0.splice(i, 1, [a, sU - sW / 2, 'shell'], [sU - sW / 2, sU + sW / 2, 'stripe'], [sU + sW / 2, b, 'shell']); } }
    for (const [a, b, kind] of segs0) { const runs = [[]]; for (const q of chain) { if (u(q) > a && u(q) < b) runs[runs.length - 1].push(q); else if (runs[runs.length - 1].length) runs.push([]); } const ch = runs.reduce((m, x) => x.length > m.length ? x : m, []); if (ch.length < 3) continue;   // the longest unbroken run of the rim between the two cuts
      const first = ch[0], last = ch[ch.length - 1];
      // along a cut the edge runs from the rim in to the spine: y = u + k|x|
      const cutPts = (uu, from) => { const o = [], x1 = from[0] - CX, n = 6; for (let t = 1; t <= n; t++) { const x = lerp(x1, g, t / n); o.push([CX + x, uu + k * x]); } return o; };
      const hiEdge = b < 1e8 ? cutPts(b, last) : [[CX + g, last[1]]], loEdge = a > -1e8 ? cutPts(a, first).reverse() : [[CX + g, first[1]]];
      const right = ch.concat(hiEdge, loEdge);
      if (g) { plates.push(right); plates.push(mirror(right)); kinds.push(kind, kind); } else { kinds.push(kind); const L = ch.slice().reverse().map((q) => [2 * CX - q[0], q[1]]); plates.push(ch.concat(hiEdge.slice(0, -1), [[CX, b < 1e8 ? b : last[1]]], hiEdge.slice(0, -1).reverse().map((q) => [2 * CX - q[0], q[1]]), L, loEdge.slice(1).reverse().map((q) => [2 * CX - q[0], q[1]]), [[CX, a > -1e8 ? a : first[1]]], loEdge.slice(1))); } }
    // 5 focal: the lens on the centre line, where the form asks for it
    const lens = { x: CX, y: lerp(CY, F.lens < 0 ? y0 : y1, Math.abs(F.lens) * 1.0) , r: p.lens * wMax };
    lens.y = CY + F.lens * S * 1.0; lens.r = Math.min(lens.r, distTo(outline, lens.x, lens.y) * 0.72);
    // the plates give way round the lens: nothing here; the bezel sits over them
    // grooves (lines): a panel loop inside the shell edge, a ring round the lens, vent slashes
    const lines = [], loop = offset(shell, Math.max(4, p.inset * 0.5)).filter((q) => q[0] > CX + g + 6 && Math.hypot(q[0] - lens.x, q[1] - lens.y) > lens.r * 1.5);
    if (loop.length > 6) { const segs = [[]]; for (let i = 0; i < loop.length; i++) { const q = loop[i], pr = loop[i - 1]; if (pr && (Math.hypot(q[0] - pr[0], q[1] - pr[1]) > 14 || cuts.some((c) => (u(q) - c) * (u(pr) - c) <= 0 || Math.abs(u(q) - c) < gw))) segs.push([]); segs[segs.length - 1].push(q); }
      for (const s of segs) if (s.length > 4) { lines.push(s); lines.push(s.map((q) => [2 * CX - q[0], q[1]])); } }
    lines.push(circle([lens.x, lens.y], lens.r * 1.32, 36, 0.15, TAU - 0.15));
    const vents = [];
    if (p.vents) { const cand = chain.filter((q) => q[0] - CX > wMax * 0.45 && cuts.every((c) => Math.abs(u(q) - c) > 16) && Math.hypot(q[0] - lens.x, q[1] - lens.y) > lens.r * 1.7); const at = cand[Math.floor(r() * cand.length)];
      if (at) for (let i = 0; i < 3; i++) { const bx = at[0] - 12 - i * 0.5, by = at[1] - 7 + i * 7, s = [[bx - 9, by + 4.5], [bx, by - 4.5]]; if (s.every((q) => inside(shell, q[0], q[1]))) { vents.push(s); vents.push(s.map((q) => [2 * CX - q[0], q[1]])); } } }
    // 6 accents
    const lights = []; for (const c of cuts) { const q = chain.reduce((m, a) => Math.abs(u(a) - c) < Math.abs(u(m) - c) ? a : m, chain[0]); lights.push([q[0] - 4, q[1]], [2 * CX - q[0] + 4, q[1]]); }
    // 4 sweeps: horn pairs on the frame layer, rooted on the outline
    const horns = []; for (let i = 0; i < p.horns; i++) { const t = (i + 0.5 + j(0.25)) / Math.max(1, p.horns), q = H[Math.floor(lerp(0.2, 0.8, t) * (H.length - 1))], down = i % 2 === 0;
      const base = [q[0] - 6, q[1]], a = down ? 0.5 + j(0.2) : Math.PI - 0.7 + j(0.2), P = sweep(base, a, S * p.hornLen * (i ? 0.75 : 1), p.hornCurl * (down ? -1 : 1) * 0.8, S * (0.16 + r() * 0.08), 1.5);
      horns.push(P, mirror(P)); }
    // 7 satellites
    const pods = []; if (p.pods) { const st = [[0, -1, 1], [0.34, -0.45], [0.42, 0.25], [0.36, 0.62, 1], [0, 0.7]], hp = half(st, 10).map((q) => [q[0] * S * 0.62, q[1] * S * 0.62]), poly = hp.concat(hp.slice(1, -1).reverse().map((q) => [-q[0], q[1]]));
      const cy = (y0 + y1) / 2, rad = Math.max(wMax, (y1 - y0) / 2) + S * 0.42, angs = p.pods === 2 ? [0] : [-0.75, 0.75];
      for (const a of angs) for (const sg of [1, -1]) pods.push({ poly, at: [CX + sg * Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.9], rot: sg * (Math.PI / 2 + a * 1.0), band: [0.36 * S * 0.62, 0.5 * S * 0.62] }); }
    const hoop = p.hoop ? { c: [CX, y1 + S * 0.28], r: S * 0.5, w: S * 0.09 } : null;
    const box = [outline, frameO].concat(horns).flat(); let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const q of box) { bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); }
    for (const pd of pods) { bx0 = Math.min(bx0, pd.at[0] - S * 0.45); bx1 = Math.max(bx1, pd.at[0] + S * 0.45); by0 = Math.min(by0, pd.at[1] - S * 0.45); by1 = Math.max(by1, pd.at[1] + S * 0.45); }
    if (hoop) by1 = Math.max(by1, hoop.c[1] + hoop.r + hoop.w);
    return { R, outline, shell, plates, kinds, lines: lines.concat(vents), frame: [frameO].concat(horns), horns, pods, hoop, lens, lights, cuts, wMax, box: { x0: bx0, x1: bx1, y0: by0, y1: by1 },
      hullD: [dOf(outline)].concat(plates.map((P) => dOf(P)), lines.concat(vents).map((P) => dOf(P, true))), frameD: [frameO].concat(horns).map((P) => dOf(P)) };
  }

  /* ---- the drawing as one SVG: what would go into the kit ---- */
  function svg(D, pal, o = {}) {
    const P = PALETTES[pal] || PALETTES.warframe, b = D.box, m = 18, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m, line = o.line || '#0c0d10';
    const pod = (pd) => `<g transform="translate(${pd.at[0].toFixed(1)} ${pd.at[1].toFixed(1)}) rotate(${(pd.rot * 180 / Math.PI).toFixed(1)})"><path d="${dOf(pd.poly)}" fill="${P.shell}" stroke="${line}" stroke-width="1.2"/><path d="M${-pd.poly[20][0].toFixed(1)} ${pd.band[0].toFixed(1)}L${pd.poly[20][0].toFixed(1)} ${pd.band[0].toFixed(1)}" stroke="${P.stripe}" stroke-width="5" opacity=".9"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(b.x0 - m).toFixed(1)} ${(b.y0 - m).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" stroke-linejoin="round">` +
      (D.hoop ? `<circle cx="${D.hoop.c[0]}" cy="${D.hoop.c[1].toFixed(1)}" r="${D.hoop.r.toFixed(1)}" fill="none" stroke="${P.frame}" stroke-width="${D.hoop.w.toFixed(1)}"/>` : '') +
      D.frame.map((F) => `<path d="${dOf(F)}" fill="${P.frame}" stroke="${line}" stroke-width="1.2"/>`).join('') +
      `<path d="${dOf(D.outline)}" fill="${P.hull}" stroke="${line}" stroke-width="1.4"/>` +
      D.plates.map((F, i) => `<path d="${dOf(F)}" fill="${D.kinds[i] === 'stripe' ? P.stripe : P.shell}" stroke="${line}" stroke-width="1.1"/>`).join('') +
      D.lines.map((F) => `<path d="${dOf(F, true)}" fill="none" stroke="${line}" stroke-width="0.9" opacity=".75"/>`).join('') +
      D.pods.map(pod).join('') +
      `<circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 1.12).toFixed(1)}" fill="${P.frame}" stroke="${line}" stroke-width="1.2"/><circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 0.8).toFixed(1)}" fill="#0a0f18" stroke="${line}"/><circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 0.32).toFixed(1)}" fill="${P.glow}"/>` +
      D.lights.map((q) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="${P.glow}"/>`).join('') + '</svg>';
  }
  function fix(R) { const p = R.p; for (const [, a, b, st, key] of SLIDERS) p[key] = clamp(+p[key] || 0, a, b); return R; }
  root.HullGen = { FORMS, FORM_IDS, PALETTES, SLIDERS, roll, draw, svg, fix, inside, distTo, offset, sweep, half, circle, dOf, CX, CY, S };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HullGen;
})(typeof window !== 'undefined' ? window : globalThis);
