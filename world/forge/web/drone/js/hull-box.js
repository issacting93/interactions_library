/* HullBox: a drone hull built from primitives, the way the Mech Leg Generator builds legs.
   A core block, a head above it, a keel below, mirrored side plates and fins, an armour band over the core.
   Each primitive is a box carved with straight cuts: chamfers, tapered ends, skewed ends, notches.
   Parts stack in painter's order; one of Zac's HUD rings is either the lens or the halo, never both;
   Zac's panel cards etch the plates. Units: drawing units, centre line x = 200. */
(function (root) {
  'use strict';
  const CX = 200, CY = 200, TAU = Math.PI * 2;
  const rng = (s) => { let a = (s >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const PALETTES = {
    warframe: { name: 'White over slate', shell: '#e9e7e2', hull: '#6f8ba6', frame: '#2a2d33', accent: '#3a4350', glow: '#58c8ff', metal: 0.25, rough: 0.38 },
    eye:      { name: 'Ivory and yellow', shell: '#ebe6da', hull: '#c9c2b2', frame: '#5a564e', accent: '#f2c230', glow: '#4fb8ff', metal: 0.05, rough: 0.3 },
    skyforge: { name: 'White, blue, gold', shell: '#f1eee8', hull: '#3f6fc0', frame: '#8a6a3a', accent: '#d8a040', glow: '#ffd070', metal: 0.45, rough: 0.3 },
    fr09:     { name: 'Grey armour, violet light', shell: '#b9bcc0', hull: '#5a6470', frame: '#23262b', accent: '#3a4048', glow: '#8a7cff', metal: 0.5, rough: 0.42 },
    rust:     { name: 'Patina and rust', shell: '#5f8f88', hull: '#8a4a2a', frame: '#3a2a22', accent: '#b8642a', glow: '#ffa040', metal: 0.6, rough: 0.6 },
    brass:    { name: 'Brass and navy', shell: '#c9a25a', hull: '#2a3a8a', frame: '#4a3e2c', accent: '#e8d8a0', glow: '#9ad0ff', metal: 0.85, rough: 0.32 },
    obsidian: { name: 'Obsidian and ember', shell: '#2a2a30', hull: '#16161a', frame: '#0b0b0d', accent: '#b8643a', glow: '#ff6a2a', metal: 0.6, rough: 0.22 },
  };

  /* ---- polygon helpers ---- */
  const area = (P) => Math.abs(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function clipHP(P, nx, ny, d) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = nx * a[0] + ny * a[1] - d, fb = nx * b[0] + ny * b[1] - d; if (fa >= 0) o.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; }
  const mirrorP = (P) => P.map((q) => [2 * CX - q[0], q[1]]).reverse();
  const dOf = (P, open) => 'M' + P.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + (open ? '' : 'Z');
  // shrink a convex-ish polygon toward its centroid by d (for etch margins and seams)
  function shrink(P, d) { const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cy = P.reduce((s, q) => s + q[1], 0) / P.length;
    return P.map((q) => { const dx = q[0] - cx, dy = q[1] - cy, L = Math.hypot(dx, dy) || 1, k = Math.max(0, L - d) / L; return [cx + dx * k, cy + dy * k]; }); }

  /* ---- the primitive: a box w x h, centred at 0,0 in its own frame, carved by straight cuts ----
     o.ch: corner chamfers [tl, tr, br, bl] (lengths); o.taper: [top, bottom] width factors; o.skew: shift of the top edge;
     o.notch: { edge: 'top'|'bottom'|'left'|'right', at (0..1), w, d } a rectangular bite out of one edge */
  function box(w, h, o = {}) {
    const tt = (o.taper ? o.taper[0] : 1), tb = (o.taper ? o.taper[1] : 1), sk = o.skew || 0, hw = w / 2, hh = h / 2;
    const TL = [-hw * tt + sk, -hh], TR = [hw * tt + sk, -hh], BR = [hw * tb, hh], BL = [-hw * tb, hh], C = [TL, TR, BR, BL], ch = o.ch || [0, 0, 0, 0], out = [];
    for (let i = 0; i < 4; i++) { const p = C[i], a = C[(i + 3) % 4], b = C[(i + 1) % 4], c = Math.min(ch[i], 0.45 * Math.hypot(p[0] - a[0], p[1] - a[1]), 0.45 * Math.hypot(p[0] - b[0], p[1] - b[1]));
      if (c > 0.3) { const ua = [a[0] - p[0], a[1] - p[1]], ub = [b[0] - p[0], b[1] - p[1]], la = Math.hypot(...ua), lb = Math.hypot(...ub); out.push([p[0] + ua[0] / la * c, p[1] + ua[1] / la * c], [p[0] + ub[0] / lb * c, p[1] + ub[1] / lb * c]); }
      else out.push(p);
      if (o.notch) { const N = o.notch, e = ['top', 'right', 'bottom', 'left'][i]; if (N.edge === e) { const q = C[(i + 1) % 4], ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey), ux = ex / L, uy = ey / L, nx = uy, ny = -ux, s0 = clamp(N.at * L - N.w / 2, ch[i] + 2, L - N.w - ch[(i + 1) % 4] - 2);
        if (s0 > 0 && N.w < L * 0.7) { const P0 = [p[0] + ux * s0, p[1] + uy * s0], P1 = [P0[0] + ux * N.w, P0[1] + uy * N.w]; out.push(P0, [P0[0] - nx * N.d, P0[1] - ny * N.d], [P1[0] - nx * N.d, P1[1] - ny * N.d], P1); } } }
    }
    return out;
  }
  const place = (P, x, y, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); return P.map((q) => [x + q[0] * c - q[1] * s, y + q[0] * s + q[1] * c]); };
  const regular = (n, r, rot = 0) => { const o = []; for (let i = 0; i < n; i++) { const a = rot + i / n * TAU; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; };

  /* ---- recipe ---- */
  const BASE = { core: 0, coreW: 92, coreH: 96, coreCh: 0.3, head: 1, headW: 0.62, headH: 54, headTaper: 0.7, keel: 1, keelW: 0.46, keelH: 70, keelTaper: 0.35, sides: 2, sideL: 62, sideW: 26, sideAng: 20, sideSpread: 0.6, fins: 0, finL: 56, finAng: 8, band: 1, chamfer: 9, notch: 1,
    lens: 0.24, hudAs: 0, hudRing: 21, etch: 0, etchSize: 15, etchFill: 0.8, depth: 1 };
  const SLIDERS = [['Core: 0 octagon, 1 box, 2 dodecagon', 0, 2, 1, 'core'], ['Core width', 50, 140, 1, 'coreW'], ['Core height', 50, 150, 1, 'coreH'], ['Core chamfer', 0, 0.45, 0.01, 'coreCh'],
    ['Head', 0, 1, 1, 'head'], ['Head width', 0.3, 1, 0.01, 'headW'], ['Head height', 20, 90, 1, 'headH'], ['Head taper', 0.3, 1.2, 0.01, 'headTaper'],
    ['Keel', 0, 1, 1, 'keel'], ['Keel width', 0.2, 0.9, 0.01, 'keelW'], ['Keel length', 20, 130, 1, 'keelH'], ['Keel taper (0 = point)', 0, 1.2, 0.01, 'keelTaper'],
    ['Side plates (pairs)', 0, 3, 1, 'sides'], ['Side length', 24, 110, 1, 'sideL'], ['Side width', 10, 44, 1, 'sideW'], ['Side angle', -60, 60, 1, 'sideAng'], ['Side spread', 0.2, 1, 0.01, 'sideSpread'],
    ['Fins', 0, 1, 1, 'fins'], ['Fin length', 20, 100, 1, 'finL'], ['Fin angle', -30, 40, 1, 'finAng'], ['Armour band', 0, 1, 1, 'band'], ['Chamfer', 0, 20, 1, 'chamfer'], ['Notches', 0, 1, 1, 'notch'],
    ['Lens size', 0.12, 0.5, 0.01, 'lens'], ['HUD ring as: 0 lens, 1 halo', 0, 1, 1, 'hudAs'], ['HUD ring', 0, 39, 1, 'hudRing'],
    ['Etch: panel cards (-1 off)', -1, 1, 1, 'etch'], ['Etch card size', 8, 34, 1, 'etchSize'], ['Etch fill', 0.2, 1, 0.01, 'etchFill'], ['Depth', 0.5, 1.6, 0.01, 'depth']];
  function roll(seed) {
    const r = rng(seed * 2654435761 + 17), pick = (a) => a[Math.floor(r() * a.length)], R = (a, b) => +(a + r() * (b - a)).toFixed(2), I = (a, b) => Math.round(a + r() * (b - a));
    return { format: 'hullbox', seed, p: { core: pick([0, 0, 1, 2]), coreW: I(70, 120), coreH: I(70, 125), coreCh: R(0.12, 0.38), head: r() < 0.8 ? 1 : 0, headW: R(0.4, 0.85), headH: I(30, 70), headTaper: R(0.45, 1),
      keel: r() < 0.75 ? 1 : 0, keelW: R(0.3, 0.7), keelH: I(35, 100), keelTaper: pick([0, 0.25, 0.5, 0.8]), sides: pick([1, 2, 2, 3, 0]), sideL: I(36, 90), sideW: I(14, 34), sideAng: I(-40, 45), sideSpread: R(0.35, 0.9),
      fins: r() < 0.2 ? 1 : 0, finL: I(30, 70), finAng: I(-10, 18), band: r() < 0.7 ? 1 : 0, chamfer: I(4, 14), notch: r() < 0.6 ? 1 : 0,
      lens: R(0.2, 0.36), hudAs: r() < 0.5 ? 0 : 1, hudRing: I(0, 39), etch: r() < 0.7 ? I(0, 1) : -1, etchSize: I(10, 20), etchFill: R(0.6, 1), depth: R(0.8, 1.25) } };
  }
  function fix(R) { R.p = Object.assign({}, BASE, R.p); for (const [, a, b, , k] of SLIDERS) R.p[k] = clamp(+R.p[k], a, b); return R; }

  /* ---- registries: Zac's HUD rings and panel cards ---- */
  let HUD = [], CARDS = null;
  const setHud = (L) => { HUD = L || []; }, setCards = (c) => { CARDS = c; };
  const hudOf = (i) => (HUD.length && i >= 0 ? HUD[Math.floor(i) % HUD.length] : null);
  const hudG = (h, cx, cy, s, fill) => `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${s.toFixed(4)}) translate(-500 -500)">${h.g.split('FILL').join(fill)}</g>`;
  function clipLine(L, P) { const out = []; let cur = [];
    for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], ts = [0, 1];
      for (let k = 0; k < P.length; k++) { const c = P[k], d = P[(k + 1) % P.length], ex = d[0] - c[0], ey = d[1] - c[1], dx = b[0] - a[0], dy = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, s = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den; if (t > 0 && t < 1 && s >= 0 && s <= 1) ts.push(t); }
      ts.sort((x, y) => x - y);
      for (let k = 0; k < ts.length - 1; k++) { const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-6) continue; const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
        if (inside(P, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) { if (!cur.length) cur.push(p0); cur.push(p1); } else if (cur.length) { out.push(cur); cur = []; } } }
    if (cur.length > 1) out.push(cur); return out; }

  /* ---- the build: recipe -> parts in painter's order ---- */
  function draw(R) {
    const p = Object.assign({}, BASE, R.p), r = rng(R.seed * 7919 + 5), ch = p.chamfer, parts = [];
    // part: { poly, kind, z (stack order), depth (relative), frame: { x, y, rot } for etch, side: true if it has a mirrored twin, id }
    const add = (poly, kind, z, depth, frame, side) => { parts.push({ poly, kind, z, depth, frame, side: !!side }); if (side) parts.push({ poly: mirrorP(poly), kind, z, depth, frame: { x: 2 * CX - frame.x, y: frame.y, rot: Math.PI - frame.rot, flip: true }, side: true, twin: true }); };
    const cw = p.coreW, chh = p.coreH, top = CY - chh / 2, bot = CY + chh / 2;
    // 1 core
    let core;
    if (p.core === 2) core = place(regular(12, Math.max(cw, chh) / 2 * 0.98, Math.PI / 12), CX, CY).map((q) => [CX + (q[0] - CX) * cw / Math.max(cw, chh), CY + (q[1] - CY) * chh / Math.max(cw, chh)]);
    else { const c = Math.min(cw, chh) * (p.core === 0 ? Math.max(0.22, p.coreCh) : p.coreCh * 0.45); core = place(box(cw, chh, { ch: [c, c, c, c] }), CX, CY); }
    // 2 head: above the core, overlapping it, its top corners cut hard
    if (p.head) { const hw = cw * p.headW, hh = p.headH, y = top - hh / 2 + Math.min(hh, chh) * 0.32;
      add(place(box(hw, hh, { taper: [p.headTaper, 1], ch: [ch * 1.6, ch * 1.6, ch * 0.5, ch * 0.5], notch: p.notch && r() < 0.6 ? { edge: 'top', at: 0.5, w: hw * p.headTaper * 0.3, d: Math.min(8, hh * 0.18) } : null }), CX, y), 'shell', 2, 0.9, { x: CX, y, rot: 0 }); }
    // 3 keel: below the core, tapering to a point or a blunt end
    if (p.keel) { const kw = cw * p.keelW, kh = p.keelH, y = bot + kh / 2 - Math.min(kh, chh) * 0.3;
      add(place(box(kw, kh, { taper: [1, p.keelTaper], ch: [ch * 0.5, ch * 0.5, p.keelTaper > 0.15 ? ch : 0, p.keelTaper > 0.15 ? ch : 0] }), CX, y), 'hull', 1, 0.8, { x: CX, y, rot: 0 }); }
    // 4 side plates: mirrored pairs fanned down the core's flank, under the core
    for (let i = 0; i < p.sides; i++) { const t = p.sides === 1 ? 0.5 : i / (p.sides - 1), ay = lerp(top + chh * (1 - p.sideSpread) / 2, bot - chh * (1 - p.sideSpread) / 2, t), L = p.sideL * (1 - 0.18 * i), W = p.sideW * (1 - 0.12 * i);
      const ang = (p.sideAng + (i - (p.sides - 1) / 2) * 22) * Math.PI / 180, x = CX + cw / 2 - 6 + Math.cos(ang) * L / 2, y = ay + Math.sin(ang) * L / 2;
      const P = place(box(L, W, { taper: [1, 1], skew: 0, ch: [ch * 0.4, ch * 1.4, ch * 1.4, ch * 0.4], notch: p.notch && r() < 0.5 ? { edge: r() < 0.5 ? 'top' : 'bottom', at: 0.62, w: L * 0.22, d: W * 0.28 } : null }), x, y, ang);
      add(P, i % 2 ? 'hull' : 'shell', 0, 0.55, { x, y, rot: ang }, true); }
    // 5 fins: thin blades off the head's shoulders
    if (p.fins) { const ang = -(p.finAng) * Math.PI / 180, bx = CX + (p.head ? cw * p.headW * 0.42 : cw * 0.4), by = p.head ? top - p.headH * 0.2 : top + 8, L = p.finL, x = bx + Math.cos(ang) * L / 2, y = by + Math.sin(ang) * L / 2;
      add(place(box(L, 9, { taper: [1, 0.5], ch: [0, ch, ch, 0] }), x, y, ang), 'frame', 0.5, 0.35, { x, y, rot: ang }, true); }
    add(core, 'shell', 3, 1, { x: CX, y: CY, rot: 0 });
    // 6 armour band: a chevron or a bar across the core, above the lens
    const lensY = CY + chh * 0.06, lensR = Math.min(cw, chh) * p.lens;
    if (p.band) { const bw = cw * 0.86, bh = Math.max(10, chh * 0.14), y = lensY - lensR - bh * 0.9; if (y - bh / 2 > top + 4) add(place(box(bw, bh, { taper: [1, 0.78], ch: [ch * 0.6, ch * 0.6, ch * 0.3, ch * 0.3] }), CX, y), 'hull', 4, 0.4, { x: CX, y, rot: 0 }); }
    parts.sort((a, b) => a.z - b.z);
    const lens = { x: CX, y: lensY, r: lensR };
    // one HUD ring per hull: either it is the lens (outer edge at the lens radius) or it is the halo round the core; never both
    const ring = hudOf(p.hudRing);
    if (ring && !p.hudAs) { lens.hud = p.hudRing; lens.s = lensR / ring.R; }
    // 7 halo: one of Zac's HUD rings round the core
    let halo = null; if (ring && p.hudAs) { const rr = Math.hypot(cw, chh) / 2 + 14; halo = { c: [CX, CY], hud: p.hudRing, s: rr / ring.r, R: rr / ring.r * ring.R }; }
    // 8 etch: panel cards tiled in each part's own frame, clipped inside it; twins mirror their part's lines
    const etch = [];
    if (CARDS && p.etch >= 0) { const names = Object.keys(CARDS.sets), set = CARDS.sets[names[Math.floor(p.etch) % names.length]], A = CARDS.aspect, re = rng(R.seed * 104729 + 3), S = p.etchSize;
      for (const part of parts) { if (part.twin || part.kind === 'frame') continue; const inner = shrink(part.poly, 3.2), F = part.frame, c = Math.cos(F.rot), s = Math.sin(F.rot), centred = !part.side;
        const clipP = centred ? clipHP(inner, 1, 0, CX) : inner; if (clipP.length < 3 || area(clipP) < 150) continue;
        const loc = clipP.map((q) => [(q[0] - F.x) * c + (q[1] - F.y) * s, -(q[0] - F.x) * s + (q[1] - F.y) * c]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of loc) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
        const toW = (q) => [F.x + q[0] * c - q[1] * s, F.y + q[0] * s + q[1] * c], mine = [];
        for (let gy = y0 - re() * S * A * 0.5; gy < y1; gy += S * A) for (let gx = centred ? 0 : x0; gx < x1; gx += S) { if (re() > p.etchFill) continue; const C = set[Math.floor(re() * set.length)], flip = re() < 0.5, T = (q) => toW([gx + (flip ? 1 - q[0] : q[0]) * S, gy + q[1] * S]);
          for (const L of C.lines) for (const piece of clipLine(L.map(T), clipP)) if (piece.every((q) => Math.hypot(q[0] - lens.x, q[1] - lens.y) > lensR * (lens.hud != null ? 1.08 : 1.5))) mine.push(piece);
          for (const rc of C.rects.concat(C.bars)) { const q = [T([rc[0], rc[1]]), T([rc[0] + rc[2], rc[1]]), T([rc[0] + rc[2], rc[1] + rc[3]]), T([rc[0], rc[1] + rc[3]])]; if (q.every((v) => inside(clipP, v[0], v[1]) && Math.hypot(v[0] - lens.x, v[1] - lens.y) > lensR * (lens.hud != null ? 1.08 : 1.5))) mine.push(q.concat([q[0]])); } }
        part.etch = mine; etch.push(...mine); for (const L of mine) etch.push(L.map((q) => [2 * CX - q[0], q[1]]));
        const tw = parts.find((o) => o.twin && o.frame.x === 2 * CX - F.x && o.frame.y === F.y); if (tw) tw.etch = mine.map((L) => L.map((q) => [2 * CX - q[0], q[1]]));
        if (centred) part.etch = mine.concat(mine.map((L) => L.map((q) => [2 * CX - q[0], q[1]]))); } }
    // lights: where side plates meet the core
    const lights = parts.filter((o) => o.side && !o.twin && o.kind !== 'frame').map((o) => [o.frame.x - Math.cos(o.frame.rot) * 4, o.frame.y - Math.sin(o.frame.rot) * 4]).filter((q) => !inside(core, q[0], q[1])).slice(0, 3);
    let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const o of parts) for (const q of o.poly) { bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); }
    if (halo) { bx0 = Math.min(bx0, CX - halo.R); bx1 = Math.max(bx1, CX + halo.R); by0 = Math.min(by0, CY - halo.R); by1 = Math.max(by1, CY + halo.R); }
    return { R, p, parts, core, lens, halo, etch, lights: lights.concat(lights.map((q) => [2 * CX - q[0], q[1]])), box: { x0: bx0, x1: bx1, y0: by0, y1: by1 } };
  }

  /* ---- the drawing ---- */
  function svg(D, pal, o = {}) {
    const P = PALETTES[pal] || PALETTES.warframe, b = D.box, m = 16, line = o.line || '#0c0d10', fillOf = (k) => (k === 'shell' ? P.shell : k === 'hull' ? P.hull : k === 'frame' ? P.frame : P.accent);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(b.x0 - m).toFixed(1)} ${(b.y0 - m).toFixed(1)} ${(b.x1 - b.x0 + 2 * m).toFixed(1)} ${(b.y1 - b.y0 + 2 * m).toFixed(1)}" stroke-linejoin="round">`;
    if (D.halo) s += D.halo.hud != null && hudOf(D.halo.hud) ? hudG(hudOf(D.halo.hud), D.halo.c[0], D.halo.c[1], D.halo.s, P.frame) : `<circle cx="${CX}" cy="${CY}" r="${D.halo.R.toFixed(1)}" fill="none" stroke="${P.frame}" stroke-width="${D.halo.w}"/>`;
    for (const part of D.parts) { s += `<path d="${dOf(part.poly)}" fill="${fillOf(part.kind)}" stroke="${line}" stroke-width="1.2"/>`; if (part.etch) for (const L of part.etch) s += `<path d="${dOf(L, true)}" fill="none" stroke="${line}" stroke-width="0.55" opacity=".75"/>`; }
    const L = D.lens;
    if (L.hud != null && hudOf(L.hud)) s += hudG(hudOf(L.hud), L.x, L.y, L.s, P.frame);
    else s += `<circle cx="${L.x}" cy="${L.y.toFixed(1)}" r="${(L.r * 1.12).toFixed(1)}" fill="${P.frame}" stroke="${line}" stroke-width="1.2"/><circle cx="${L.x}" cy="${L.y.toFixed(1)}" r="${(L.r * 0.8).toFixed(1)}" fill="#0a0f18"/><circle cx="${L.x}" cy="${L.y.toFixed(1)}" r="${(L.r * 0.32).toFixed(1)}" fill="${P.glow}"/>`;   // a plain eye when the ring is the halo
    for (const q of D.lights) s += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.4" fill="${P.glow}"/>`;
    return s + '</svg>';
  }
  root.HullBox = { CX, CY, PALETTES, SLIDERS, BASE, roll, fix, draw, svg, box, place, setHud, setCards, hudOf, get HUD() { return HUD; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HullBox;
})(typeof window !== 'undefined' ? window : globalThis);
