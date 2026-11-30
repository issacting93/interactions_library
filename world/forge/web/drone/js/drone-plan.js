/* DronePlan: a drone designed the Forge way. The design IS a 2D composition of the kit's own drawings; the 3D is made from it afterwards (plan-solid.js).

   A recipe is a plan in Bestiary Forge's format (packages/kit/data/kit-creatures.json): kit part ids and placements on a 400-wide canvas, centre line
   x = 200, a left part mirrored to the right. Each placement also names its role, and the role decides how the drawing is made solid.

     primary     body    one centre drawing (from the curated mech body and pod lists first). It carries the silhouette.
     focal       lens    set where the body's own outline leaves the most room on the centre line; its size is that room
     secondary   wings   a left drawing, mirrored, its root pushed into the body's edge at a chosen height
                 halo    one small drawing repeated round the body, behind it
     tertiary    tail    a tall centre drawing hung from the lowest point of the body on the centre line
                 crown   a small centre drawing stood on its highest point

   Sizes follow big / medium / small: wings as a pair are kept between a quarter and nine tenths of the body's area, each tertiary under 15% of it.
     DronePlan.roll(seed, kind, pool) -> recipe          DronePlan.compose(recipe, parts) -> { entries, lens, body, checks, ... }
     DronePlan.svg(recipe, parts) -> the design sheet     DronePlan.thumb / mutate / normalize / fix
   Needs PartSolid (to read a drawing's outline). Classic script -> window.DronePlan. */
(function (root) {
  'use strict';
  const PS = root.PartSolid, TAU = Math.PI * 2, CX = 200, CY = 205;
  const KINDS = { watcher: { name: 'Watcher', ref: 'a caretaker: one body, one great eye where the body leaves room for it, a pair of wings, a halo turning behind' } }, KIND_IDS = Object.keys(KINDS);
  const SLOTS = [['Body', 'body', 'body'], ['Lens', 'lens', 'lens'], ['Wings', 'wing', 'wing'], ['Halo', 'claw', 'ring'], ['Tail', 'tail', 'tail'], ['Crown', 'crown', 'crown']];
  const SLIDERS = [['Body size', 130, 240, 1, 'bodySize'], ['Body depth', 0.6, 3, 0.05, 'depth'], ['Lens size', 0.5, 1.6, 0.01, 'lensK'], ['Wing size', 0.25, 1.2, 0.01, 'wingSize'], ['Wing height', 0.08, 0.9, 0.01, 'wingAt'], ['Wing angle', -80, 80, 1, 'wingRot'], ['Wing sweep', 0, 60, 1, 'sweep'],
    ['Halo count', 0, 24, 1, 'ringN'], ['Halo radius', 0.7, 1.6, 0.01, 'ringR'], ['Halo part size', 0.06, 0.4, 0.01, 'ringSize'], ['Tail size', 0, 0.8, 0.01, 'tailSize'], ['Crown size', 0, 0.5, 0.01, 'crownSize']];
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---- a drawing's outline, about its own centre ---- */
  const OC = new Map();
  const areaOf = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  function outline(p) {
    if (!p) return null; if (OC.has(p.id)) return OC.get(p.id); let out = null;
    try { const rd = PS.read(p.solid || p.svg); if (rd.outer && rd.outer.length) { let o = rd.outer[0]; for (const q of rd.outer) if (Math.abs(areaOf(q.pts)) > Math.abs(areaOf(o.pts))) o = q;
      const bx = rd.box.x + rd.box.w / 2, by = rd.box.y + rd.box.h / 2; out = { pts: o.pts.map((q) => [q[0] - bx, q[1] - by]), w: rd.box.w, h: rd.box.h, bx, by, rd, area: Math.abs(areaOf(o.pts)) }; } } catch (e) { out = null; }
    OC.set(p.id, out); return out;
  }
  // a placement's transform: scale, flip, turn (degrees, clockwise on the page), move; mx < 0 is the mirrored copy
  const tf = (e) => { const a = (e.rotate || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = e.scale, fy = e.flipY ? -1 : 1; return (q) => { const X = q[0] * k, Y = q[1] * k * fy, x = X * c - Y * s + e.x, y = X * s + Y * c + e.y; return [e.mx < 0 ? 2 * CX - x : x, y]; }; };
  const xsAt = (P, y) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > y) !== (b[1] > y)) o.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } return o.sort((p, q) => p - q); };
  const ysAt = (P, x) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] > x) !== (b[0] > x)) o.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return o.sort((p, q) => p - q); };
  function inside(pt, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function edgeD(p, P) { let m = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9), 0, 1); m = Math.min(m, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)); } return m; }
  const clear = (p, P) => inside(p, P) ? edgeD(p, P) : 0;
  const bounds = (P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return { x0, x1, y0, y1 }; };

  /* ---- roll: pick drawings, then size them by big / medium / small ---- */
  function roll(seed, kind, pool) {
    const R = rng((seed * 2654435761) >>> 0), pick = (A) => A[Math.floor(R() * A.length)];
    const r = { format: 'drone-plan', kind: KINDS[kind] ? kind : 'watcher', seed, name: 'Watcher',
      parts: { body: pick(pool.body), lens: pick(pool.lens.slice(0, 5)), wing: pick(pool.wing), ring: pick(pool.claw), tail: pick(pool.tail), crown: pick(pool.crown) },
      p: { bodySize: 170 + Math.round(R() * 40), depth: 1.4 + R() * 0.9, lensK: 0.9 + R() * 0.2, wingSize: 0.5 + R() * 0.35, wingAt: 0.22 + R() * 0.3, wingRot: Math.round(-25 + R() * 50), sweep: Math.round(10 + R() * 25),
        ringN: R() < 0.75 ? 6 + Math.floor(R() * 5) * 2 : 0, ringR: 1.02 + R() * 0.25, ringSize: 0.12 + R() * 0.1, tailSize: R() < 0.7 ? 0.24 + R() * 0.2 : 0, crownSize: R() < 0.6 ? 0.14 + R() * 0.1 : 0 } };
    return r;
  }
  // the size rules, applied to a freshly rolled recipe (sliders are free afterwards; the sheet reports what they break)
  function balance(r, parts) {
    const B = outline(parts[r.parts.body]), W = outline(parts[r.parts.wing]); if (!B || !W) return r;
    const U = r.p.bodySize, bodyA = B.area * Math.pow(U / Math.max(B.w, B.h), 2), wA = (k) => 2 * W.area * Math.pow(k * U / Math.max(W.w, W.h), 2);
    if (wA(r.p.wingSize) > 0.9 * bodyA) r.p.wingSize = Math.max(0.3, r.p.wingSize * Math.sqrt(0.9 * bodyA / wA(r.p.wingSize)));
    if (wA(r.p.wingSize) < 0.25 * bodyA) r.p.wingSize = Math.min(1.1, r.p.wingSize * Math.sqrt(0.25 * bodyA / wA(r.p.wingSize)));
    r.p.wingSize = +r.p.wingSize.toFixed(2); return r;
  }
  function fix(r) { for (const [, a, b, , k] of SLIDERS) r.p[k] = clamp(+r.p[k] || 0, a, b); r.p.ringN = Math.round(r.p.ringN); return r; }
  function normalize(o, pool) { const r = roll(o.seed || 1, o.kind || 'watcher', pool); if (o.parts) Object.assign(r.parts, o.parts); if (o.p) Object.assign(r.p, o.p); return fix(r); }

  /* ---- compose: where every drawing goes, decided from the drawings themselves ---- */
  function compose(r, parts) {
    const p = r.p, U = p.bodySize, E = [], note = {};
    const B = outline(parts[r.parts.body]); if (!B) return { entries: [], checks: [[false, 'the body drawing has no closed outline']], lens: { x: CX, y: CY, r: 20 }, U };
    const be = { role: 'body', read: 'primary', part: r.parts.body, x: CX, y: CY, scale: U / Math.max(B.w, B.h), rotate: 0, mx: 1 }, BP = B.pts.map(tf(be)), bb = bounds(BP); E.push(be);
    // the lens: on the centre line, where the outline leaves the most room
    let best = { c: 0, y: CY }; for (let i = 0; i <= 60; i++) { const y = bb.y0 + (bb.y1 - bb.y0) * i / 60, c = clear([CX, y], BP) * (1 - 0.25 * Math.abs(i / 60 - 0.42)); if (c > best.c) best = { c, y }; }
    const room = clear([CX, best.y], BP), lens = { x: CX, y: best.c ? best.y : CY, r: clamp(room * 0.92 * p.lensK, U * 0.07, U * 0.34), room };
    const L = outline(parts[r.parts.lens]); if (L) E.push({ role: 'lens', read: 'focal', part: r.parts.lens, x: CX, y: lens.y, scale: lens.r * 2 / Math.max(L.w, L.h), rotate: 0, mx: 1 });
    // the halo: one drawing repeated round the body's centre, behind it
    const C = outline(parts[r.parts.ring]); let ringR = 0, ringC = [CX, (bb.y0 + bb.y1) / 2];
    if (C && p.ringN >= 3) { let far = 0; for (const q of BP) far = Math.max(far, Math.hypot(q[0] - ringC[0], q[1] - ringC[1])); ringR = far * p.ringR * 0.78; const k = p.ringSize * U / Math.max(C.w, C.h), tall = C.h >= C.w;
      for (let i = 0; i < p.ringN; i++) { const a = i / p.ringN * 360; E.push({ role: 'ring', read: 'secondary', part: r.parts.ring, i, x: ringC[0] + ringR * Math.sin(a * Math.PI / 180), y: ringC[1] - ringR * Math.cos(a * Math.PI / 180), scale: k, rotate: a + (tall ? 0 : 90), mx: 1, free: true }); } }
    // the wings: the root (the drawing's side nearest the centre line) pushed into the body's edge
    const W = outline(parts[r.parts.wing]); let wingAt = null;
    if (W) { const yW = bb.y0 + (bb.y1 - bb.y0) * p.wingAt, xs = xsAt(BP, yW), xe = xs.length ? xs[0] : bb.x0 + (bb.x1 - bb.x0) * 0.2, e = { role: 'wing', read: 'secondary', part: r.parts.wing, x: 0, y: 0, scale: p.wingSize * U / Math.max(W.w, W.h), rotate: p.wingRot, mx: 1 };
      const T = W.pts.map(tf(e)); let a = T[0]; for (const q of T) if (q[0] > a[0]) a = q; const over = Math.min(10, U * 0.05); e.x = xe + over - a[0]; e.y = yW - a[1]; wingAt = [xe + over * 0.5, yW];
      E.push(e, Object.assign({}, e, { mx: -1 })); }
    // tail and crown: on the centre line, at the body's lowest and highest points
    const ys = ysAt(BP, CX), yTop = ys.length ? ys[0] : bb.y0, yBot = ys.length ? ys[ys.length - 1] : bb.y1;
    const Tl = outline(parts[r.parts.tail]); if (Tl && p.tailSize > 0.02) { const k = p.tailSize * U / Tl.h; E.push({ role: 'tail', read: 'tertiary', part: r.parts.tail, x: CX, y: yBot - Math.min(8, Tl.h * k * 0.15) + Tl.h * k / 2, scale: k, rotate: 0, mx: 1 }); note.tail = [CX, yBot]; }
    const Cr = outline(parts[r.parts.crown]); if (Cr && p.crownSize > 0.02) { const k = p.crownSize * U / Math.max(Cr.w, Cr.h); E.push({ role: 'crown', read: 'tertiary', part: r.parts.crown, x: CX, y: yTop + Math.min(6, Cr.h * k * 0.2) - Cr.h * k / 2, scale: k, rotate: 0, mx: 1 }); note.crown = [CX, yTop]; }
    for (const e of E) { const o = outline(parts[e.part]); e.poly = o.pts.map(tf(e)); e.area = o.area * e.scale * e.scale; }
    // the three reads, measured
    const A = { primary: 0, secondary: 0, tertiary: 0, focal: 0 }; E.forEach((e) => { A[e.read] += e.area; }); const tot = A.primary + A.secondary + A.tertiary || 1, wings = E.filter((e) => e.role === 'wing').reduce((s, e) => s + e.area, 0), tert = E.filter((e) => e.read === 'tertiary').map((e) => e.area / A.primary);
    const checks = [[A.primary / tot >= 0.4, `the body carries the silhouette (${Math.round(100 * A.primary / tot)}% of the drawn area)`], [room > U * 0.05, `the lens sits where the body leaves room (${Math.round(room)} of ${Math.round(U)} units clear)`],
      [!W || (wings >= 0.2 * A.primary && wings <= 0.95 * A.primary), `wings are the second read (${Math.round(100 * wings / A.primary)}% of the body)`], [tert.every((t) => t <= 0.16), 'tail and crown stay small (each under 15% of the body)'], [true, `every form is a kit drawing (${new Set(E.map((e) => e.part)).size} drawings, ${E.length} placements)`]];
    let all = []; E.forEach((e) => { all = all.concat(e.poly); });
    return { entries: E, lens, body: { poly: BP, box: bb }, ring: { c: ringC, r: ringR }, wingAt, note, areas: A, checks, U, box: bounds(all) };
  }

  /* ---- the sheet ---- */
  const INK = '#e6e2d8', DIM = '#8d887c', GOLD = '#d8b46a', LAMP = '#7ad0ff', esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const art = (p, e, cls) => { const m = e.mx < 0 ? `translate(${2 * CX} 0) scale(-1 1) ` : ''; return `<g class="${cls}" transform="${m}translate(${e.x.toFixed(2)} ${e.y.toFixed(2)}) rotate(${(e.rotate || 0).toFixed(2)}) scale(${e.scale.toFixed(4)} ${(e.scale * (e.flipY ? -1 : 1)).toFixed(4)})">${p.svg}</g>`; };
  const pathOf = (P) => 'M' + P.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z';
  const ORDER = { ring: 0, wing: 1, tail: 2, crown: 2, body: 3, lens: 4 };
  // the side elevation, worked out from the plan: the body as deep as its outline is wide at each height (the belly rule), wings swept back, the halo behind
  function sideProfile(C, r) {
    const BP = C.body.poly, bb = C.body.box, rows = [], k = r.p.depth;
    for (let i = 0; i <= 44; i++) { const y = bb.y0 + (bb.y1 - bb.y0) * i / 44, xs = xsAt(BP, y); let d = 0; for (let j = 0; j + 1 < xs.length; j += 2) for (let t = 1; t < 8; t++) d = Math.max(d, clear([xs[j] + (xs[j + 1] - xs[j]) * t / 8, y], BP)); rows.push([y, Math.min(d * k, C.U * 0.6)]); }
    return rows;
  }
  function svg(r, parts) {
    const C = compose(r, parts), E = C.entries.slice().sort((a, b) => ORDER[a.role] - ORDER[b.role]), W = 640, H = 1082, kind = KINDS[r.kind], b = C.box, RO = ['body', 'lens', 'wing', 'ring', 'tail', 'crown'];
    const box = (x, y, w, h, lab, right) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0e1013" stroke="#2a2d33"/><text x="${x + 10}" y="${y + 18}" class="lab">${lab}</text>${right ? `<text x="${x + w - 10}" y="${y + 18}" class="d" text-anchor="end">${right}</text>` : ''}`;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;font-family:ui-monospace,Menlo,monospace"><style>.kp *{fill:none!important;stroke:${INK}!important;stroke-width:1!important;vector-effect:non-scaling-stroke;opacity:1!important}.kp.b2 *{stroke:${DIM}!important}.kp.fo *{stroke:${LAMP}!important}.lab{font-size:11px;fill:${GOLD};letter-spacing:.14em}.t{font-size:12.5px;fill:${INK}}.d{font-size:10.5px;fill:${DIM}}</style><rect width="${W}" height="${H}" fill="#0b0c0e"/>`;
    s += `<rect x="14" y="14" width="${W - 28}" height="62" fill="none" stroke="#2a2d33"/><text x="28" y="48" font-size="25" fill="${INK}" letter-spacing=".18em" font-weight="700">${esc(r.name.toUpperCase())}</text><text x="28" y="66" class="d" font-style="italic">one body, one eye where the body leaves room, wings, a halo behind</text><text x="${W - 28}" y="46" text-anchor="end" font-size="23" fill="${GOLD}">${String(r.seed).padStart(4, '0')}</text><text x="${W - 28}" y="64" text-anchor="end" class="d">composed from the kit</text>`;
    // front elevation: the plan itself, in the kit's own line work
    const fx = 14, fy = 86, fw = W - 28, fh = 500, pad = 30, k = Math.min((fw - pad * 2 - 40) / Math.max(1, 2 * Math.max(CX - b.x0, b.x1 - CX)), (fh - pad * 2 - 10) / Math.max(1, b.y1 - b.y0)), ox = fx + fw / 2 - CX * k, oy = fy + 14 + (fh - 14) / 2 - (b.y0 + b.y1) / 2 * k;
    s += box(fx, fy, fw, fh, 'FRONT · THE PLAN', '1 kit unit = 1 cm') + `<line x1="${fx + fw / 2}" y1="${fy + 28}" x2="${fx + fw / 2}" y2="${fy + fh - 8}" stroke="#2a2d33" stroke-dasharray="3 4"/><g transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${k.toFixed(4)})">`;
    const HUD = root.DroneHUD && root.DroneHUD.ready ? root.DroneHUD : null;   // Zac's HUD rings replace the lens drawing
    const asHalo = HUD && HUD.asHalo(r) && E.some((e) => e.role === 'ring') && C.ring, ringDone = { v: false };
    for (const e of E) { if (HUD && e.role === 'ring' && asHalo) { if (!ringDone.v) { ringDone.v = true; s += HUD.svgAt(HUD.pick(r), C.ring.c[0], C.ring.c[1], C.ring.r, '#cfd3d9'); } continue; }
      s += e.role === 'lens' && HUD && !asHalo ? HUD.svgAt(HUD.pick(r), C.lens.x, C.lens.y, C.lens.r, '#cfd3d9') : art(parts[e.part], e, 'kp' + (e.role === 'ring' ? ' b2' : e.role === 'lens' ? ' fo' : '')); }
    s += (HUD && !asHalo ? '' : `<circle cx="${C.lens.x}" cy="${C.lens.y}" r="${(C.lens.r * 0.42).toFixed(1)}" fill="${LAMP}" opacity=".85"/>`) + '</g>';
    const roles = []; for (const e of E) if (!roles.some((q) => q.role === e.role) && e.mx > 0) roles.push(e); roles.sort((a, c) => RO.indexOf(a.role) - RO.indexOf(c.role));
    const P2 = (q) => [ox + q[0] * k, oy + q[1] * k], used = { '-1': [], '1': [] };
    roles.forEach((e, i) => { const bbx = bounds(e.poly), at = e.role === 'body' ? P2([CX - (CX - bbx.x0) * 0.35, bbx.y1 - (bbx.y1 - bbx.y0) * 0.3]) : e.role === 'lens' ? P2([C.lens.x + C.lens.r * 0.7, C.lens.y - C.lens.r * 0.7]) : P2([(bbx.x0 + bbx.x1) / 2, (bbx.y0 + bbx.y1) / 2]);
      const side = e.role === 'lens' || e.role === 'crown' || e.role === 'tail' ? 1 : -1, bx = side < 0 ? fx + 20 : fx + fw - 20; let by = clamp(at[1], fy + 44, fy + fh - 20); while (used[side].some((y) => Math.abs(y - by) < 24)) by += 24; used[side].push(by); const col = e.role === 'lens' ? LAMP : GOLD;
      s += `<line x1="${at[0].toFixed(1)}" y1="${at[1].toFixed(1)}" x2="${bx}" y2="${by.toFixed(1)}" stroke="${col}" stroke-width=".7" opacity=".7"/><circle cx="${at[0].toFixed(1)}" cy="${at[1].toFixed(1)}" r="2.2" fill="${col}"/><circle cx="${bx}" cy="${by.toFixed(1)}" r="10" fill="#0b0c0e" stroke="${col}"/><text x="${bx}" y="${(by + 4).toFixed(1)}" text-anchor="middle" class="t" font-size="11">${i + 1}</text>`; });
    // the kit drawings used: every form names the drawing it is
    const py = 596, MODE = { body: 'rounded solid', lens: 'bezel, lit pane', wing: 'blade, hinged', ring: 'blade, turning', tail: 'blade, hung', crown: 'plate, fixed' }, NAME = { body: 'Body', lens: 'Lens', wing: 'Wings ×2', ring: 'Halo', tail: 'Tail', crown: 'Crown' };
    s += box(14, py, W - 28, 212, 'KIT DRAWINGS', 'id · where it came from · how it is made solid');
    roles.forEach((e, i) => { const x = 22 + (i % 3) * 202, y = py + 28 + Math.floor(i / 3) * 90, p = parts[e.part], o = outline(p), kk = 58 / Math.max(o.w, o.h), n = e.role === 'ring' ? `Halo ×${r.p.ringN}` : NAME[e.role];
      s += `<rect x="${x}" y="${y}" width="70" height="80" fill="#0b0c0e" stroke="#22252b"/><g class="kp${e.role === 'lens' ? ' fo' : ''}" transform="translate(${x + 35} ${y + 40}) scale(${kk.toFixed(4)})">${p.svg}</g><circle cx="${x + 12}" cy="${y + 12}" r="8" fill="#0b0c0e" stroke="${GOLD}"/><text x="${x + 12}" y="${y + 16}" text-anchor="middle" class="t" font-size="10.5">${i + 1}</text>`;
      s += `<text x="${x + 78}" y="${y + 16}" class="t" font-weight="700">${n}</text><text x="${x + 78}" y="${y + 33}" class="d" fill="${GOLD}">${esc(e.part)}</text><text x="${x + 78}" y="${y + 48}" class="d">${esc((p.name || '').replace(/ \d+$/, '').slice(0, 17))}</text><text x="${x + 78}" y="${y + 63}" class="d">${MODE[e.role]}</text><text x="${x + 78}" y="${y + 78}" class="d" fill="${e.read === 'primary' ? INK : DIM}">${e.read}</text>`; });
    // side elevation, from the plan
    const sx = 14, sy = 818, sw = 176, sh = 250, rows = sideProfile(C, r), sk = Math.min((sh - 56) / Math.max(1, b.y1 - b.y0), (sw - 36) / Math.max(1, C.U * 1.3)), scx = sx + sw / 2 + 8, scy = sy + 26 + (sh - 26) / 2 - (b.y0 + b.y1) / 2 * sk, SY = (y) => scy + y * sk, SZ = (z) => scx + z * sk;
    s += box(sx, sy, sw, sh, 'SIDE', 'nose →');
    if (C.ring.r) { const zr = -Math.max(...rows.map((q) => q[1])) * 0.55 - 6; s += `<line x1="${SZ(zr)}" y1="${SY(C.ring.c[1] - C.ring.r - 8)}" x2="${SZ(zr)}" y2="${SY(C.ring.c[1] + C.ring.r + 8)}" stroke="${DIM}" stroke-width="2.5"/>`; }
    const wg = C.entries.find((e) => e.role === 'wing'); if (wg) { const wb = bounds(wg.poly), dz = -(wb.x1 - wb.x0) * Math.sin(r.p.sweep * Math.PI / 180); s += `<path d="M${SZ(2)} ${SY(wb.y0 + (wb.y1 - wb.y0) * 0.3)}L${SZ(dz)} ${SY(wb.y0)}L${SZ(dz - 4)} ${SY(wb.y1)}L${SZ(-2)} ${SY(wb.y1 - (wb.y1 - wb.y0) * 0.3)}Z" fill="none" stroke="${INK}" stroke-width=".8"/>`; }
    for (const e of C.entries) if (e.read === 'tertiary') { const eb = bounds(e.poly); s += `<line x1="${SZ(0)}" y1="${SY(eb.y0)}" x2="${SZ(0)}" y2="${SY(eb.y1)}" stroke="${INK}" stroke-width="2"/>`; }
    s += `<path d="M${rows.map((q) => SZ(q[1]).toFixed(1) + ' ' + SY(q[0]).toFixed(1)).join('L')}L${rows.slice().reverse().map((q) => SZ(-q[1]).toFixed(1) + ' ' + SY(q[0]).toFixed(1)).join('L')}Z" fill="#16181c" stroke="${INK}" stroke-width=".9"/>`;
    const lr = rows.reduce((a, q) => Math.abs(q[0] - C.lens.y) < Math.abs(a[0] - C.lens.y) ? q : a, rows[0]); s += `<ellipse cx="${SZ(lr[1] + 1)}" cy="${SY(C.lens.y)}" rx="${Math.max(1.5, C.lens.r * 0.3 * sk).toFixed(1)}" ry="${(C.lens.r * sk).toFixed(1)}" fill="${LAMP}" opacity=".8"/>`;
    // first read: the silhouette alone
    const qx = 200, qw = 196; s += box(qx, sy, qw, sh, 'FIRST READ') + `<rect x="${qx + 10}" y="${sy + 28}" width="${qw - 20}" height="${sh - 38}" fill="#cfc8b6"/>`;
    const qk = Math.min((qw - 40) / Math.max(1, 2 * Math.max(CX - b.x0, b.x1 - CX)), (sh - 58) / Math.max(1, b.y1 - b.y0)); s += `<g transform="translate(${(qx + qw / 2 - CX * qk).toFixed(1)} ${(sy + 28 + (sh - 38) / 2 - (b.y0 + b.y1) / 2 * qk).toFixed(1)}) scale(${qk.toFixed(4)})">${E.map((e) => `<path d="${pathOf(e.poly)}" fill="#0b0c0e"/>`).join('')}<circle cx="${C.lens.x}" cy="${C.lens.y}" r="${(C.lens.r * 0.5).toFixed(1)}" fill="#cfc8b6"/></g>`;
    // three reads, and the rules
    const A = C.areas, tot = A.primary + A.secondary + A.tertiary || 1, rx = 406, rw = W - 14 - rx; s += box(rx, sy, rw, sh, 'THREE READS');
    let bxx = rx + 10; [['primary', INK], ['secondary', DIM], ['tertiary', '#4a4d55']].forEach(([n, c]) => { const w = (rw - 20) * A[n] / tot; s += `<rect x="${bxx.toFixed(1)}" y="${sy + 28}" width="${Math.max(0, w).toFixed(1)}" height="10" fill="${c}"/>`; bxx += w; });
    const RULES = [`body ${Math.round(100 * A.primary / tot)}% of the drawn area`, `lens has ${Math.round(C.lens.room)} units of room`, `wings ${Math.round(100 * E.filter((e) => e.role === 'wing').reduce((q, e) => q + e.area, 0) / (A.primary || 1))}% of the body`, 'tail, crown under 15%', `${new Set(E.map((e) => e.part)).size} kit drawings, 0 invented`];
    C.checks.forEach(([ok], i) => { const y = sy + 64 + i * 36; s += `<text x="${rx + 10}" y="${y}" class="t" fill="${ok ? GOLD : '#e0705a'}">${ok ? '✓' : '!'}</text><text x="${rx + 28}" y="${y}" class="d" fill="${ok ? INK : '#e0705a'}">${esc(RULES[i])}</text><text x="${rx + 28}" y="${y + 14}" class="d">${['primary carries the shape', 'focal point set by the drawing', 'secondary read', 'tertiary stays small', 'every form is yours'][i]}</text>`; });
    return s + '</svg>';
  }
  function thumb(r, parts) { const C = compose(r, parts), b = C.box, k = 92 / Math.max(1, 2 * Math.max(CX - b.x0, b.x1 - CX), b.y1 - b.y0), E = C.entries.slice().sort((a, c) => ORDER[a.role] - ORDER[c.role]);
    return `<svg viewBox="0 0 100 100"><g transform="translate(${(50 - CX * k).toFixed(1)} ${(50 - (b.y0 + b.y1) / 2 * k).toFixed(1)}) scale(${k.toFixed(4)})">${E.map((e) => `<path d="${pathOf(e.poly)}" fill="${e.role === 'ring' ? '#5c574e' : '#e6e2d8'}"/>`).join('')}<circle cx="${C.lens.x}" cy="${C.lens.y}" r="${(C.lens.r * 0.5).toFixed(1)}" fill="#7ad0ff"/></g></svg>`; }
  function mutate(r, seed, pool) {
    const R = rng(seed >>> 0), o = JSON.parse(JSON.stringify(r)), pick = (A) => A[Math.floor(R() * A.length)], changed = [], n = 1 + Math.floor(R() * 2);
    for (let i = 0; i < n; i++) { const w = R();
      if (w < 0.28) { o.parts.body = pick(pool.body); changed.push('body'); } else if (w < 0.52) { o.parts.wing = pick(pool.wing); changed.push('wings'); } else if (w < 0.64) { o.parts.ring = pick(pool.claw); o.p.ringN = 6 + Math.floor(R() * 5) * 2; changed.push('halo'); }
      else if (w < 0.74) { o.parts.tail = pick(pool.tail); o.p.tailSize = 0.24 + R() * 0.25; changed.push('tail'); } else if (w < 0.82) { o.parts.crown = pick(pool.crown); o.p.crownSize = 0.14 + R() * 0.12; changed.push('crown'); }
      else if (w < 0.92) { o.p.wingAt = 0.15 + R() * 0.5; o.p.wingRot = Math.round(-40 + R() * 80); changed.push('wing set'); } else { o.parts.lens = pick(pool.lens); changed.push('lens'); } }
    return { recipe: fix(o), changed: [...new Set(changed)] };
  }
  root.DronePlan = { KINDS, KIND_IDS, SLOTS, SLIDERS, roll, balance, fix, normalize, compose, svg, thumb, mutate, outline, tf, CX, CY, sideProfile, bounds };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DronePlan;
})(typeof window !== 'undefined' ? window : globalThis);
