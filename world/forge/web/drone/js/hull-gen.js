/* HullGen: a drone body drawn from curves, by a small shape grammar, as the SVG the kit-to-3D rule (PartSolid) makes solid.
   Read from the references (Warframe ship plans, EYE 89, FR-09, Skyforge companion, the star globe):
     1 planform   one closed curve on a centre line: arcs through stations, with a few hard corners
     2 layers     frame (dark, widest, thin) under hull (mid colour, domed) under shell plates (light, raised steps)
     3 splits     the shell is cut into plates by a spine gap and slanted cross cuts (a split grammar); gaps show the layer below
     4 sweeps     (horns dropped; sweep() kept for fins and claws in the parts)
     5 focal      one lens on the centre line, where the body is widest; the hub the shell splits from (spokes)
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

  /* ---- the planforms: each a station list, jittered by the seed ----
     Bulb is the family your three picks belong to (Gourd and Visor are short bulbs with a neck, Dagger a long one with points):
     a head, a neck, a belly at some height, and a nose and tail that are round or pointed. The others are kept as fixed shapes. */
  function bulbSt(j, p) { const L = p.len, t0 = -L / 2, H = p.head, B = p.belly, at = p.bellyAt, st = [[0, t0, p.tip ? 1 : 0], [H * 0.72 + j(0.02), t0 + 0.07 * L], [H + j(0.02), t0 + 0.18 * L]];
    if (at - 0.2 > 0.26) st.push([H * 1.05 + j(0.02), t0 + (at - 0.2) * L]);
    const lo = p.tail ? [[0.62, 0.55], [0.3, 0.86]] : [[0.84, 0.55], [0.45, 0.9]];
    st.push([B + j(0.03), t0 + at * L]); for (const [w, f] of lo) st.push([B * w + j(0.02), t0 + (at + (1 - at) * f) * L]); st.push([0, L / 2, p.tail ? 1 : 0]); return st; }
  const FORMS = {
    bulb:   { name: 'Bulb',   ref: 'head, neck, belly: the family of your Gourd, Visor and Dagger', st: bulbSt, thick: 0.9 },
    orb:    { name: 'Orb',    ref: 'a ball: EYE 89, FR-09, the companion',          st: (j) => [[0, -1], [0.71 + j(0.03), -0.71], [1, 0], [0.71 + j(0.03), 0.71], [0, 1]], thick: 1.0 },
    pear:   { name: 'Pear',   ref: 'narrow head, heavy belly: the Warframe pods',   st: (j) => [[0, -1.25], [0.3 + j(0.05), -1.0], [0.3 + j(0.04), -0.55], [0.82 + j(0.08), 0.15], [0.62 + j(0.08), 0.8], [0, 1.05]], thick: 0.9 },
    manta:  { name: 'Manta',  ref: 'wide shoulders running to a tail',              st: (j) => [[0, -0.75], [0.5 + j(0.06), -0.8], [1.15 + j(0.1), -0.62, 1], [0.6 + j(0.06), -0.2], [0.28 + j(0.04), 0.35], [0.14, 1.0], [0, 1.3, 1]], thick: 0.75 },
    shield: { name: 'Shield', ref: 'a chamfered plate: hard corners, flat runs',    st: (j) => [[0, -0.95], [0.55 + j(0.06), -0.95, 1], [0.92 + j(0.06), -0.5, 1], [0.86 + j(0.06), 0.25, 1], [0.4 + j(0.08), 0.95, 1], [0, 1.05]], thick: 0.7 },
    skull:  { name: 'Skull',  ref: 'a brow, cheeks and a narrow jaw',               st: (j) => [[0, -0.95], [0.62 + j(0.05), -0.85], [0.95 + j(0.06), -0.3], [0.7 + j(0.05), 0.2, 1], [0.38 + j(0.05), 0.45], [0.3 + j(0.04), 0.95, 1], [0, 1.05]], thick: 0.9 },
    lance:  { name: 'Lance',  ref: 'a long spine, small shoulders',                 st: (j) => [[0, -1.5, 1], [0.2 + j(0.03), -0.9], [0.52 + j(0.06), -0.35], [0.4 + j(0.05), 0.3], [0.2 + j(0.03), 1.0], [0, 1.45, 1]], thick: 0.85 },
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
  /* ---- your picks, read back into recipes: the references "Like picks" breeds from ---- */
  const BASE = { thick: 0.9, shoulder: 0.7, step: 0.08, inset: 6, cuts: 0, slant: 0, spine: 1, gap: 6, rays: 1, rayAng: 40, stripe: 'none', pods: 0, hoop: 0, hudHalo: -1, hudBezel: -1, etch: -1, etchSize: 16, etchFill: 0.75, lens: 0.22, vents: 0, len: 2.35, head: 0.3, belly: 0.86, bellyAt: 0.64, tip: 0, tail: 0 };
  const PICKS = {
    gourd:  { name: 'Gourd',  pal: 'brass',    p: Object.assign({}, BASE, { inset: 6, spine: 1, rays: 1, rayAng: 40, lens: 0.2 }) },
    visor:  { name: 'Visor',  pal: 'warframe', p: Object.assign({}, BASE, { inset: 7, spine: 0, cuts: 1, slant: -0.8, rays: 1, rayAng: 56, lens: 0.26, hoop: 1, vents: 1, len: 2.43, belly: 0.9, bellyAt: 0.62 }) },
    dagger: { name: 'Dagger', pal: 'warframe', p: Object.assign({}, BASE, { inset: 7, spine: 1, cuts: 1, slant: -0.4, rays: 1, rayAng: 66, lens: 0.3, vents: 1, len: 3.05, head: 0.22, belly: 0.6, bellyAt: 0.41, tip: 1, tail: 1, thick: 0.8 }) },
  };

  function roll(seed, form) {
    const r = rng(seed * 2654435761 + 11), pick = (a) => a[Math.floor(r() * a.length)], f = FORMS[form] ? form : (r() < 0.5 ? 'bulb' : FORM_IDS[seed % FORM_IDS.length]);
    const lancey = r() < 0.3;
    return { format: 'hull', seed, form: f, name: FORMS[f].name,
      p: { thick: +(FORMS[f].thick * (0.85 + r() * 0.3)).toFixed(2), shoulder: +(0.45 + r() * 0.5).toFixed(2), step: +(0.05 + r() * 0.06).toFixed(2), inset: Math.round(5 + r() * 8), cuts: pick([0, 0, 1, 1, 2]), slant: pick([0, -0.4, -0.8, 0.4]), spine: r() < 0.65 ? 1 : 0, gap: Math.round(4 + r() * 4),
        rays: pick([1, 1, 1, 2, 0]), rayAng: Math.round(35 + r() * 45), stripe: pick(['none', 'none', 'across']), pods: pick([0, 0, 0, 2]), hoop: pick([0, 0, 1, 2, 2]), hudHalo: r() < 0.75 ? Math.floor(r() * 40) : -1, hudBezel: r() < 0.55 ? Math.floor(r() * 40) : -1, etch: r() < 0.65 ? Math.floor(r() * 2) : -1, etchSize: Math.round(12 + r() * 10), etchFill: +(0.55 + r() * 0.4).toFixed(2), lens: +(0.2 + r() * 0.1).toFixed(2), vents: r() < 0.6 ? 1 : 0,
        len: +(lancey ? 2.7 + r() * 0.5 : 1.9 + r() * 0.6).toFixed(2), head: +(lancey ? 0.18 + r() * 0.1 : 0.25 + r() * 0.35).toFixed(2), belly: +(lancey ? 0.5 + r() * 0.15 : 0.75 + r() * 0.25).toFixed(2), bellyAt: +(lancey ? 0.38 + r() * 0.08 : 0.55 + r() * 0.12).toFixed(2), tip: lancey || r() < 0.2 ? 1 : 0, tail: lancey || r() < 0.25 ? 1 : 0 } };
  }
  // breed near one of your picks: same shape language, nudged numbers, sometimes another colour set
  function likePicks(seed, which) {
    const r = rng(seed * 40503 + 7), ids = Object.keys(PICKS), id = PICKS[which] ? which : ids[seed % ids.length], P = PICKS[id], p = Object.assign({}, P.p), nud = (k, a) => { p[k] = +(p[k] * (1 + (r() - 0.5) * 2 * a)).toFixed(2); };
    nud('len', 0.1); nud('head', 0.2); nud('belly', 0.1); nud('bellyAt', 0.06); nud('lens', 0.12); nud('thick', 0.12); p.rayAng = Math.round(p.rayAng + (r() - 0.5) * 24);
    if (r() < 0.25) p.spine = 1 - p.spine; if (r() < 0.25) p.hoop = [0, 1, 2][Math.floor(r() * 3)]; if (r() < 0.2) p.rays = p.rays === 1 ? 2 : 1; if (r() < 0.5) p.hudBezel = Math.floor(r() * 40); if (r() < 0.7) { p.etch = Math.floor(r() * 2); p.etchSize = Math.round(12 + r() * 10); } if (p.hoop === 2 || r() < 0.3) { p.hoop = 2; p.hudHalo = Math.floor(r() * 40); }
    const pal = r() < 0.35 ? Object.keys(PALETTES)[Math.floor(r() * 7)] : P.pal;
    return { format: 'hull', seed, form: 'bulb', name: P.name + ' kin', from: id, pal, p };
  }
  const SLIDERS = [['Length', 1.6, 3.3, 0.01, 'len'], ['Head', 0.15, 0.8, 0.01, 'head'], ['Belly', 0.45, 1.1, 0.01, 'belly'], ['Belly at', 0.33, 0.72, 0.01, 'bellyAt'], ['Pointed nose', 0, 1, 1, 'tip'], ['Pointed tail', 0, 1, 1, 'tail'],
    ['Thickness', 0.4, 1.6, 0.01, 'thick'], ['Shoulder', 0.2, 1, 0.01, 'shoulder'], ['Plate step', 0.02, 0.16, 0.01, 'step'], ['Shell inset', 4, 24, 1, 'inset'],
    ['Spokes from lens', 0, 2, 1, 'rays'], ['Spoke angle', 20, 115, 1, 'rayAng'], ['Cross cuts', 0, 3, 1, 'cuts'], ['Cut slant', -1, 1, 0.05, 'slant'], ['Spine gap', 0, 1, 1, 'spine'], ['Gap width', 2, 10, 1, 'gap'],
    ['Etch: panel cards (-1 off, 0 or 1 set)', -1, 1, 1, 'etch'], ['Etch card size', 8, 34, 1, 'etchSize'], ['Etch fill', 0.2, 1, 0.01, 'etchFill'], ['Lens size', 0.12, 0.4, 0.01, 'lens'], ['Lens bezel: HUD ring (-1 none)', -1, 39, 1, 'hudBezel'], ['Hoop (0 none, 1 hang, 2 halo)', 0, 2, 1, 'hoop'], ['Halo: HUD ring (-1 plain)', -1, 39, 1, 'hudHalo'], ['Pods', 0, 4, 2, 'pods'], ['Vents', 0, 1, 1, 'vents']];

  /* ---- HUD rings (Zac's hud-rings-40): registered by the page; used as a halo round the body and a bezel round the lens ---- */
  let HUD = [];   // { id, g: '<g ...>' with FILL where the colour goes, R: outer radius, r: inner radius, text: the original svg }
  function setHud(list) { HUD = list || []; root.HullGen && (root.HullGen.HUD = HUD); }
  const hudOf = (i) => (HUD.length && i >= 0 ? HUD[Math.floor(i) % HUD.length] : null);
  function hudG(h, cx, cy, s, fill) { return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${s.toFixed(4)}) translate(-500 -500)">${h.g.split('FILL').join(fill)}</g>`; }

  /* ---- panel cards (Zac's panel-cards sets): etched line motifs tiled across each plate ---- */
  let CARDS = null;   // { aspect, sets: { name: [ { lines, rects, bars } ] } }
  function setCards(c) { CARDS = c; }
  const cardSets = () => (CARDS ? Object.keys(CARDS.sets) : []);
  // a polyline clipped to a polygon: split at every edge crossing, keep the pieces whose middle is inside
  function clipLine(L, P) { const out = []; let cur = [];
    for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], ts = [0, 1];
      for (let k = 0; k < P.length; k++) { const c = P[k], d = P[(k + 1) % P.length], ex = d[0] - c[0], ey = d[1] - c[1], dx = b[0] - a[0], dy = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, s = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den; if (t > 0 && t < 1 && s >= 0 && s <= 1) ts.push(t); }
      ts.sort((x, y) => x - y);
      for (let k = 0; k < ts.length - 1; k++) { const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-6) continue; const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
        if (inside(P, m[0], m[1])) { if (!cur.length) cur.push(p0); cur.push(p1); } else if (cur.length) { out.push(cur); cur = []; } } }
    if (cur.length > 1) out.push(cur); return out; }
  // tile one plate (its right half) with cards; returns { lines, marks } in drawing units
  function etchPlate(P, setName, size, fill, r, avoid) {
    const set = CARDS && CARDS.sets[setName]; if (!set) return { lines: [], marks: [] };
    const A = CARDS.aspect, cw = size, ch = size * A; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const lines = [], marks = [], ok = (q) => !avoid || Math.hypot(q[0] - avoid.x, q[1] - avoid.y) > avoid.r;
    for (let gy = y0 - r() * ch * 0.5; gy < y1; gy += ch) for (let gx = CX; gx < x1; gx += cw) {
      if (r() > fill) continue; const C = set[Math.floor(r() * set.length)], flip = r() < 0.5, T = (p) => [gx + (flip ? 1 - p[0] : p[0]) * cw, gy + p[1] * cw];
      for (const L of C.lines) for (const piece of clipLine(L.map(T), P)) if (piece.every(ok)) lines.push(piece);
      for (const rc of C.rects.concat(C.bars)) { const q = [T([rc[0], rc[1]]), T([rc[0] + rc[2], rc[1]]), T([rc[0] + rc[2], rc[1] + rc[3]]), T([rc[0], rc[1] + rc[3]])]; if (q.every((p) => inside(P, p[0], p[1]) && ok(p))) marks.push(q.concat([q[0]])); } }
    return { lines, marks }; }

  /* ---- clipping: a polygon kept on one side of a line (Sutherland-Hodgman, one plane at a time) ---- */
  function clipHP(P, nx, ny, d) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = nx * a[0] + ny * a[1] - d, fb = nx * b[0] + ny * b[1] - d; if (fa >= 0) o.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; }
  const area = (P) => Math.abs(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  // first crossing of a ray with a closed polygon, past tMin
  function hit(P, ox, oy, dx, dy, tMin = 0) { let best = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((a[0] - ox) * ey - (a[1] - oy) * ex) / den, s = ((a[0] - ox) * dy - (a[1] - oy) * dx) / den; if (t > tMin && s >= 0 && s <= 1 && t < best) best = t; } return best < 1e8 ? best : null; }
  // a right-half plate that meets the centre line, joined to its mirror into one plate
  function joinMirror(P) { const on = (q) => Math.abs(q[0] - CX) < 0.05, n = P.length; let i0 = -1; for (let i = 0; i < n; i++) if (on(P[i]) && !on(P[(i + 1) % n])) { i0 = i; break; } if (i0 < 0) return null;
    const ch = [P[i0]]; for (let k = 1; k < n; k++) { const q = P[(i0 + k) % n]; ch.push(q); if (on(q)) break; } if (!on(ch[ch.length - 1]) || ch.length < 3) return null;
    return ch.concat(ch.slice(1, -1).reverse().map((q) => [2 * CX - q[0], q[1]])); }

  /* ---- the grammar: recipe -> drawing ---- */
  function draw(R) {
    const F = FORMS[R.form] || FORMS.bulb, p = Object.assign({}, BASE, R.p), r = rng(R.seed * 7919 + 5), j = (a) => (r() - 0.5) * 2 * a;
    const H = toKit(half(F.st(j, p))), outline = full(H), y0 = H[0][1], y1 = H[H.length - 1][1], wMax = Math.max(...H.map((q) => q[0] - CX));
    // 2 layers
    const shell = offset(outline, p.inset), frameO = offset(outline, -Math.max(5, p.inset * 0.7));
    // 5 focal, read from your picks: the lens sits where the body is widest (the belly), sized to the width there
    let wl = 0, ly = (y0 + y1) / 2; for (const q of H) { const t = (q[1] - y0) / (y1 - y0); if (t > 0.18 && t < 0.85 && q[0] - CX > wl) { wl = q[0] - CX; ly = q[1]; } }
    const lens = { x: CX, y: ly, r: 0 }; lens.r = Math.min(p.lens * wl, distTo(outline, CX, ly) * 0.72);
    // 3 splits. Bands: slanted cross cuts u = y - k|x| = c, kept clear of the lens. Spokes: rays out of the lens, in the band that holds it (the Gourd, Visor and Dagger rule)
    const k = p.slant, g = p.spine ? p.gap / 2 : 0, gw = p.gap, u = (q) => q[1] - k * Math.abs(q[0] - CX);
    const chain = shell.filter((q) => q[0] >= CX), us = chain.map(u), u0 = Math.min(...us), u1 = Math.max(...us), cuts = [];
    for (let i = 1; i <= p.cuts; i++) { let c = lerp(u0, u1, (i + j(0.12)) / (p.cuts + 1)); const clear = lens.r * 1.25 + gw; if (Math.abs(c - lens.y) < clear) c = c < lens.y ? lens.y - clear : lens.y + clear; cuts.push(c); }
    cuts.sort((a, b) => a - b);
    const segs = []; { const b = [-1e9].concat(cuts, [1e9]); for (let i = 0; i < b.length - 1; i++) segs.push([b[i], b[i + 1], 'shell']); }
    const sW = 8 + r() * 8; if (p.stripe !== 'none') { const sU = lerp(u0, u1, 0.2 + r() * 0.2), i = segs.findIndex(([a, b]) => a < sU - sW && sU + sW < b && (sU + sW / 2 < lens.y - lens.r * 1.3 || sU - sW / 2 > lens.y + lens.r * 1.3)); if (i >= 0) { const [a, b] = segs[i]; segs.splice(i, 1, [a, sU - sW / 2, 'shell'], [sU - sW / 2, sU + sW / 2, 'stripe'], [sU + sW / 2, b, 'shell']); } }
    const angs = []; if (p.rays >= 1) angs.push(p.rayAng * Math.PI / 180); if (p.rays >= 2) angs.push(Math.min(170, p.rayAng + 55) * Math.PI / 180);
    const plates = [], kinds = [], rays = [];
    const push = (P, kind) => { if (P.length < 3 || area(P) < 60) return; if (!g) { const J = joinMirror(P); if (J) { plates.push(J); kinds.push(kind); return; } } plates.push(P, mirror(P)); kinds.push(kind, kind); };
    // pointed ends stay bare hull: plating a thin tip looks wrong (your Dagger leaves both points bare)
    let sh = shell; if (p.tip) sh = clipHP(sh, 0, 1, y0 + 0.17 * (y1 - y0)); if (p.tail) sh = clipHP(sh, 0, -1, -(y1 - 0.12 * (y1 - y0)));
    segs.forEach(([a, b, kind], si) => {
      // right half of the band: x >= CX + g, a + gw/2 <= y - k(x - CX) <= b - gw/2 (each a half-plane: y - kx >= ...)
      let P = clipHP(sh, 1, 0, CX + g);
      if (a > -1e8) P = clipHP(P, -k, 1, a + (si ? (kind === 'stripe' || segs[si - 1][2] === 'stripe' ? 0 : gw / 2) : 0) - k * CX);
      if (b < 1e8) P = clipHP(P, k, -1, -(b - (si < segs.length - 1 ? (kind === 'stripe' || segs[si + 1][2] === 'stripe' ? 0 : gw / 2) : 0)) + k * CX);
      if (P.length < 3) return;
      const holdsLens = lens.y > a && lens.y < b && kind === 'shell' && angs.length;
      if (!holdsLens) { push(P, kind); return; }
      // spokes: sectors between rays from the lens centre; angle 0 points up the centre line, turning out to the right
      const bd = [0].concat(angs, [Math.PI]);
      for (let i = 0; i < bd.length - 1; i++) { let Q = P; const A = bd[i], B = bd[i + 1];
        if (i > 0) Q = clipHP(Q, Math.cos(A), Math.sin(A), Math.cos(A) * lens.x + Math.sin(A) * lens.y + gw / 2);
        if (i < bd.length - 2) Q = clipHP(Q, -Math.cos(B), -Math.sin(B), -(Math.cos(B) * lens.x + Math.sin(B) * lens.y) + gw / 2);
        push(Q, kind); }
      for (const A of angs) { const dx = Math.sin(A), dy = -Math.cos(A), t = hit(shell, lens.x, lens.y, dx, dy, lens.r); if (t) { const e = [lens.x + dx * t, lens.y + dy * t]; if (u(e) > a && u(e) < b) rays.push({ a: A, end: e }); } }
    });
    // 6b etch: panel cards tiled over every shell plate's right half, clipped inside its edge, then mirrored
    const etch = [], etchMarks = [];
    if (p.etch >= 0 && cardSets().length) { const name = cardSets()[Math.floor(p.etch) % cardSets().length], re = rng(R.seed * 104729 + 3), avoid = { x: lens.x, y: lens.y, r: lens.r * 1.75 };
      plates.forEach((Q, i) => { if (kinds[i] !== 'shell') return; const cx = Q.reduce((s0, q) => s0 + q[0], 0) / Q.length; if (cx < CX - 1 && Q.every((q) => q[0] < CX + 0.5)) return;
        let inQ = offset(Q, 2.6); if (inQ.length < 3 || area(inQ) < area(Q) * 0.4) inQ = Q; const inner = clipHP(inQ, 1, 0, CX); if (inner.length < 3 || area(inner) < 200) return;
        const e = etchPlate(inner, name, p.etchSize, p.etchFill, re, avoid); for (const L of e.lines) { etch.push(L, mirror(L).reverse()); } for (const M of e.marks) { etchMarks.push(M, mirror(M).reverse()); } }); }
    // grooves: a panel loop inside the shell edge, broken wherever a cut or the lens is near; vent slashes
    const nearCut = (q, m) => { const x = Math.abs(q[0] - CX); if (cuts.some((c) => Math.abs(u(q) - c) / Math.hypot(1, k) < m)) return true; for (const A of angs) { const dx = Math.sin(A), dy = -Math.cos(A), vx = x, vy = q[1] - lens.y, t = vx * dx + vy * dy; if (t > 0 && Math.abs(vx * dy - vy * dx) < m) return true; } return false; };
    const lines = [], loop = offset(shell, Math.max(4, p.inset * 0.55)).filter((q) => q[0] > CX + g + 6 && Math.hypot(q[0] - lens.x, q[1] - lens.y) > lens.r * 1.6 && !nearCut(q, gw + 4));
    if (loop.length > 6) { const sg = [[]]; for (let i = 0; i < loop.length; i++) { const q = loop[i], pr = loop[i - 1]; if (pr && Math.hypot(q[0] - pr[0], q[1] - pr[1]) > 10) sg.push([]); sg[sg.length - 1].push(q); }
      for (const s of sg) if (s.length > 4) { lines.push(s); lines.push(s.map((q) => [2 * CX - q[0], q[1]])); } }
    lines.push(circle([lens.x, lens.y], lens.r * 1.32, 36, 0.15, TAU - 0.15));
    const vents = [];
    if (p.vents) { const cand = chain.filter((q) => q[0] - CX > wMax * 0.45 && !nearCut(q, 16) && Math.hypot(q[0] - lens.x, q[1] - lens.y) > lens.r * 1.8 && q[1] > lens.y); const at = cand[Math.floor(r() * cand.length)];
      if (at) for (let i = 0; i < 3; i++) { const bx = at[0] - 12, by = at[1] - 7 + i * 7, s = [[bx - 9, by + 4.5], [bx, by - 4.5]]; if (s.every((q) => inside(shell, q[0], q[1]))) { vents.push(s); vents.push(s.map((q) => [2 * CX - q[0], q[1]])); } } }
    // 6 accents: a light where every cut meets the rim
    const lights = [];
    for (const c of cuts) { const q = chain.reduce((m, a) => Math.abs(u(a) - c) < Math.abs(u(m) - c) ? a : m, chain[0]); lights.push([q[0] - 4, q[1]], [2 * CX - q[0] + 4, q[1]]); }
    for (const ry of rays) { const q = [ry.end[0] - Math.sin(ry.a) * 4, ry.end[1] + Math.cos(ry.a) * 4]; lights.push(q, [2 * CX - q[0], q[1]]); }
    // 7 satellites: pods, and a hoop that hangs below (the Visor) or circles the belly as a halo (the rings on the drones you kept)
    const pods = []; if (p.pods) { const st = [[0, -1, 1], [0.34, -0.45], [0.42, 0.25], [0.36, 0.62, 1], [0, 0.7]], hp = half(st, 10).map((q) => [q[0] * S * 0.62, q[1] * S * 0.62]), poly = hp.concat(hp.slice(1, -1).reverse().map((q) => [-q[0], q[1]]));
      const cy = (y0 + y1) / 2, rad = Math.max(wMax, (y1 - y0) / 2) + S * 0.42, pa = p.pods === 2 ? [0] : [-0.75, 0.75];
      for (const a of pa) for (const sg of [1, -1]) pods.push({ poly, at: [CX + sg * Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.9], rot: sg * (Math.PI / 2 + a * 1.0), band: [0.36 * S * 0.62, 0.5 * S * 0.62] }); }
    const hoop = p.hoop === 1 ? { c: [CX, y1 + S * 0.28], r: S * 0.5, w: S * 0.09, kind: 'hang' } : p.hoop === 2 ? { c: [CX, lens.y], r: Math.max(wl, distTo(frameO, CX, lens.y)) + S * 0.3, w: S * 0.07, kind: 'halo' } : null;
    if (hoop && hoop.kind === 'halo') { const h = hudOf(p.hudHalo); if (h) { hoop.hud = p.hudHalo; hoop.s = hoop.r / h.r; hoop.r = h.R * hoop.s; hoop.w = 0; } }   // the ring's opening sits where the plain halo would: round the belly, the body passing through it
    if (hudOf(p.hudBezel)) { const h = hudOf(p.hudBezel); lens.bezel = { hud: p.hudBezel, s: lens.r * 1.22 / h.r }; }
    const box = [outline, frameO].flat(); let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const q of box) { bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); }
    for (const pd of pods) { bx0 = Math.min(bx0, pd.at[0] - S * 0.45); bx1 = Math.max(bx1, pd.at[0] + S * 0.45); by0 = Math.min(by0, pd.at[1] - S * 0.45); by1 = Math.max(by1, pd.at[1] + S * 0.45); }
    if (hoop) { const e = hoop.r + (hoop.w || 0); bx0 = Math.min(bx0, hoop.c[0] - e); bx1 = Math.max(bx1, hoop.c[0] + e); by0 = Math.min(by0, hoop.c[1] - e); by1 = Math.max(by1, hoop.c[1] + e); }
    return { R, outline, shell, plates, kinds, etch, etchMarks, lines: lines.concat(vents), frame: [frameO], horns: [], pods, hoop, lens, lights, cuts, rays, wMax, box: { x0: bx0, x1: bx1, y0: by0, y1: by1 },
      hullD: [dOf(outline)].concat(plates.map((P) => dOf(P)), lines.concat(vents).map((P) => dOf(P, true))), frameD: [dOf(frameO)] };
  }

  /* ---- the drawing as one SVG: what would go into the kit ---- */
  function svg(D, pal, o = {}) {
    const P = PALETTES[pal] || PALETTES.warframe, b = D.box, m = 18, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m, line = o.line || '#0c0d10';
    const pod = (pd) => `<g transform="translate(${pd.at[0].toFixed(1)} ${pd.at[1].toFixed(1)}) rotate(${(pd.rot * 180 / Math.PI).toFixed(1)})"><path d="${dOf(pd.poly)}" fill="${P.shell}" stroke="${line}" stroke-width="1.2"/><path d="M${-pd.poly[20][0].toFixed(1)} ${pd.band[0].toFixed(1)}L${pd.poly[20][0].toFixed(1)} ${pd.band[0].toFixed(1)}" stroke="${P.stripe}" stroke-width="5" opacity=".9"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(b.x0 - m).toFixed(1)} ${(b.y0 - m).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" stroke-linejoin="round">` +
      (D.hoop ? (D.hoop.hud != null && hudOf(D.hoop.hud) ? hudG(hudOf(D.hoop.hud), D.hoop.c[0], D.hoop.c[1], D.hoop.s, P.frame) : `<circle cx="${D.hoop.c[0]}" cy="${D.hoop.c[1].toFixed(1)}" r="${D.hoop.r.toFixed(1)}" fill="none" stroke="${P.frame}" stroke-width="${D.hoop.w.toFixed(1)}"/>`) : '') +
      D.frame.map((F) => `<path d="${dOf(F)}" fill="${P.frame}" stroke="${line}" stroke-width="1.2"/>`).join('') +
      `<path d="${dOf(D.outline)}" fill="${P.hull}" stroke="${line}" stroke-width="1.4"/>` +
      D.plates.map((F, i) => `<path d="${dOf(F)}" fill="${D.kinds[i] === 'stripe' ? P.stripe : P.shell}" stroke="${line}" stroke-width="1.1"/>`).join('') +
      D.lines.map((F) => `<path d="${dOf(F, true)}" fill="none" stroke="${line}" stroke-width="0.9" opacity=".75"/>`).join('') +
      (D.etch || []).map((F) => `<path d="${dOf(F, true)}" fill="none" stroke="${line}" stroke-width="0.6" opacity=".8"/>`).join('') +
      (D.etchMarks || []).map((F) => `<path d="${dOf(F, true)}" fill="none" stroke="${line}" stroke-width="0.5" opacity=".75"/>`).join('') +
      D.pods.map(pod).join('') +
      (D.lens.bezel && hudOf(D.lens.bezel.hud) ? hudG(hudOf(D.lens.bezel.hud), D.lens.x, D.lens.y, D.lens.bezel.s, P.frame) : '') +
      `<circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 1.12).toFixed(1)}" fill="${P.frame}" stroke="${line}" stroke-width="1.2"/><circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 0.8).toFixed(1)}" fill="#0a0f18" stroke="${line}"/><circle cx="${D.lens.x}" cy="${D.lens.y.toFixed(1)}" r="${(D.lens.r * 0.32).toFixed(1)}" fill="${P.glow}"/>` +
      D.lights.map((q) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="${P.glow}"/>`).join('') + '</svg>';
  }
  function fix(R) { R.p = Object.assign({}, BASE, R.p); const p = R.p; for (const [, a, b, st, key] of SLIDERS) p[key] = clamp(+p[key] || 0, a, b); return R; }
  root.HullGen = { HUD, setHud, hudOf, setCards, cardSets, etchPlate, clipLine, FORMS, FORM_IDS, PALETTES, PICKS, SLIDERS, roll, likePicks, draw, clipHP, svg, fix, inside, distTo, offset, sweep, half, circle, dOf, CX, CY, S };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HullGen;
})(typeof window !== 'undefined' ? window : globalThis);
