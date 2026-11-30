/* DroneSheet: the design sheet for a DroneKit recipe, the way a concept artist lays out a callout sheet.
     title block   the drone's name, number, symmetry, body, role, and the kind's brief
     front view    the kit drawing (DroneKit.svg), every part group labelled with a leader to its socket, the span and height dimensioned
     side, top     orthographic views from the same recipe: body outline, rings, arches, every part at its socket
     socket map    the 26 sockets as three 3x3 layers (front, middle, back): taken (by what), open, or shut (and why)
     three reads   the front and side as solid silhouettes, the first read
     parts tray    the kit parts in use, drawn large with their ids, counts and sockets; < > swap the part (data-s / data-d, handled by the page)
   DroneSheet.render(recipe, parts) -> svg text. Needs DroneKit. Classic script -> window.DroneSheet. */
(function () {
  'use strict';
  const DK = window.DroneKit, TAU = Math.PI * 2, HP = Math.PI / 2, f1 = (v) => (+v).toFixed(1);
  const W = 1000, H = 1660, INK = '#e6e2d8', INK2 = '#a49d8f', INK3 = '#5c574e', LINE = '#2a2d33', ACC = '#d8b46a', GLOW = '#7ad0ff';
  const COL = { move: '#e0904f', sense: GLOW, fin: INK, arm: '#d98aa6', yoke: ACC };
  const kindOf = (t) => t === 'fin' ? 'fin' : t === 'arm' ? 'arm' : t === 'yoke' ? 'yoke' : DK.SENSES[t] ? 'sense' : 'move';
  const NAME = { fin: 'Fins', arm: 'Arms', yoke: 'Yoke', lift: 'Lift cowls', jet: 'Rear jet', pods: 'Side pods', sonar: 'Sonar dish', beam: 'Beam barrel', heat: 'Heat gills', lidar: 'Lidar head', touch: 'Whiskers' };
  const esc = (s) => String(s).replace(/[<>&"]/g, (m) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m]));
  const V = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
  const rot = (v, tx, ty) => { const ax = tx * Math.PI / 180, ay = ty * Math.PI / 180; let [x, y, z] = v; const y1 = y * Math.cos(ax) - z * Math.sin(ax), z1 = y * Math.sin(ax) + z * Math.cos(ax); y = y1; z = z1; return [x * Math.cos(ay) + z * Math.sin(ay), y, -x * Math.sin(ay) + z * Math.cos(ay)]; };
  // a view: 3D (x right, y up, z toward the front viewer) to screen [x, y down] and the depth toward that view's viewer
  const VIEW = { front: (p) => [p[0], -p[1], p[2]], side: (p) => [p[2], -p[1], p[0]], top: (p) => [p[0], p[2], p[1]] };
  const VDIR = { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0] };

  /* ---- the recipe as points in 3D: what each view draws ---- */
  function geom(R) {
    const c = R.core.r, F = DK.form(R), PL = DK.plan(R), G = { R, c, F, PL, rings: [], arch: null, parts: [] };
    for (const g of R.rings) { const pts = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU; pts.push(rot([Math.cos(a) * g.r, Math.sin(a) * g.r, 0], g.tx, g.ty)); }
      const nodes = []; for (let k = 0; k < g.nodes; k++) { const a = k / g.nodes * TAU + (R.sym === 'free' ? 0.4 : HP); nodes.push(rot([Math.cos(a) * g.r, Math.sin(a) * g.r, 0], g.tx, g.ty)); } G.rings.push({ g, pts, nodes }); }
    if (R.arch.kind === 'yoke' && PL.yoke.length === 2) { const yk = PL.yoke.slice().sort((p, q) => p.p[0] - q.p[0]), a = R.arch.r, e0 = yk[0].p, e1 = yk[1].p, z = e0[2];
      G.arch = [e0, [-a * 0.95, a * 0.45, z], [-a * 0.7, a, z], [0, a * 1.06, z], [a * 0.7, a, z], [a * 0.95, a * 0.45, z], e1]; }
    if (R.arch.kind === 'halo') { const a = R.arch.r, z = -0.35 * c, pts = []; for (let k = 0; k <= 40; k++) { const t = -0.2 * Math.PI + k / 40 * 1.4 * Math.PI; pts.push([Math.cos(t) * a, Math.sin(t) * a, z]); } G.arch = pts; }
    // each taken socket: its part, as a stem out along the socket's normal (and, for fins, the swept direction and length)
    for (const s of PL.sockets) { const t = PL.take[s.id]; if (!t) continue; const k = kindOf(t); let dir = s.n, len = 0.3 * c;
      if (k === 'fin') { const back = V.norm(V.add(V.mul([0, 0, -1], 1), V.mul(s.n, -V.dot([0, 0, -1], s.n)))); dir = V.norm(V.add(s.n, V.mul(back, R.fins.at === 'back' ? R.fins.lat * 0.6 : 0))); len = R.fins.len; }
      if (t === 'pods') len = 0.38 * c; if (t === 'sonar') len = 0.42 * c; if (t === 'touch') { dir = V.norm(V.add(s.n, [0, 0.25, 1.2])); len = 0.75 * c; }
      if (k === 'arm') { dir = V.norm([Math.sign(s.p[0]) * 0.25, -1, 0.1]); len = R.arms.len; }
      G.parts.push({ s, t, k, dir, len, tip: V.add(s.p, V.mul(dir, len)) }); }
    const az = (R.lens.az || 0) * Math.PI / 180, el = (R.lens.el || 0) * Math.PI / 180;
    G.lens = { p: DK.lensAt(R), d: V.norm([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]), r: R.lens.r };
    // the bounds: body, rings, arch, part tips
    const B = [[c * F.S[0], 0, 0], [-c * F.S[0], 0, 0], [0, c * F.top, 0], [0, c * F.bottom, 0], [0, 0, c * F.S[2]], [0, 0, -c * F.S[2]]];
    G.rings.forEach((r) => B.push(...r.pts)); if (G.arch) B.push(...G.arch); G.parts.forEach((p) => B.push(p.tip, p.s.p)); B.push(V.add(G.lens.p, V.mul(G.lens.d, R.role.sense === 'beam' ? 0.55 * c : 0.1)));
    G.pts = B; return G;
  }
  function bounds(G, view) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of G.pts) { const q = VIEW[view](p); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return { x0, x1, y0, y1 }; }

  /* ---- an orthographic view, fitted into a box ---- */
  function ortho(G, view, box, parts) {
    const R = G.R, c = G.c, P = VIEW[view], vd = VDIR[view], b = bounds(G, view), k = Math.min(box.w / (b.x1 - b.x0 || 1), box.h / (b.y1 - b.y0 || 1)) * 0.86;
    const ox = box.x + box.w / 2 - (b.x0 + b.x1) / 2 * k, oy = box.y + box.h / 2 - (b.y0 + b.y1) / 2 * k, S = (p) => { const q = P(p); return [ox + q[0] * k, oy + q[1] * k, q[2]]; };
    let back = '', body = '', front = '';
    const pl = (pts) => pts.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ',' + f1(q[1])).join('');
    // the body: a solid of revolution seen down its axis (a disc, with its profile's steps as circles) or across it (its profile, mirrored)
    const O = DK.OUT[R.core.form] || DK.OUT.orb, A = O.ax === 'y' ? [0, 1, 0] : [0, 0, 1], [cx, cy] = S([0, 0, 0]);
    if (Math.abs(V.dot(A, vd)) > 0.5) { const rs = [...new Set(O.pts.map((p) => +p[0].toFixed(2)))].sort((a, b2) => b2 - a); body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(rs[0] * c * k)}" class="sb"/>`; rs.slice(1, 4).forEach((r) => { if (r > 0.08) body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * c * k)}" class="sl"/>`; }); }
    else { const rv = V.norm(V.cross(A, vd)), half = O.pts.map(([r, hh]) => S(V.add(V.mul(A, hh * c), V.mul(rv, r * c)))), other = O.pts.map(([r, hh]) => S(V.add(V.mul(A, hh * c), V.mul(rv, -r * c)))).reverse();
      body += `<path d="${pl(half.concat(other))}Z" class="sb"/>`; const a0 = S(V.mul(A, -1.25 * c)), a1 = S(V.mul(A, 1.25 * c)); body += `<line x1="${f1(a0[0])}" y1="${f1(a0[1])}" x2="${f1(a1[0])}" y2="${f1(a1[1])}" class="cl"/>`; }
    if (G.F.armour) body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(c * 1.03 * k)}" class="sa"/>`;
    // rings and arches: the far half behind the body
    for (const r of G.rings) { let bk = '', fr = ''; for (let i = 1; i < r.pts.length; i++) { const a = S(r.pts[i - 1]), q = S(r.pts[i]), seg = `M${f1(a[0])},${f1(a[1])}L${f1(q[0])},${f1(q[1])}`; if (q[2] < 0) bk += seg; else fr += seg; }
      back += `<path d="${bk}" class="sr" opacity=".45"/>`; front += `<path d="${fr}" class="sr"/>`; for (const n of r.nodes) { const q = S(n); (q[2] < 0 ? (s) => { back += s; } : (s) => { front += s; })(`<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="4.5" class="sn"/>`); } }
    if (G.arch) back += `<path d="${pl(G.arch.map(S))}" class="sr" stroke-width="3.5"/>`;
    // the parts at their sockets
    for (const p of G.parts) { const a = S(p.s.p), t = S(p.tip), col = COL[p.k], dz = a[2] < -0.02 * c, put = (s) => { if (dz) back += s; else front += s; };
      const dx = t[0] - a[0], dy = t[1] - a[1], L = Math.hypot(dx, dy);
      if (p.k === 'fin' && parts[R.fins.part] && L > 10) put(DK.partG(parts[R.fins.part], a[0], a[1], Math.atan2(dy, dx) * 180 / Math.PI, L, dx < 0, 'kit'));
      else if (p.k === 'arm') { const n = R.arms.segs; let s = ''; for (let j = 0; j <= n; j++) { const q = S(V.add(p.s.p, V.mul(p.dir, p.len * j / n))); s += `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="4" class="sn"/>`; } put(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(t[0])}" y2="${f1(t[1])}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>${s}`); }
      else { put(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(t[0])}" y2="${f1(t[1])}" stroke="${col}" stroke-width="2"/>`);
        const r = p.t === 'jet' ? 0.28 * c * k : p.t === 'sonar' ? 0.36 * c * k : p.t === 'pods' ? 0.2 * c * k : 0.12 * c * k;
        put(p.t === 'lidar' ? `<rect x="${f1(t[0] - r)}" y="${f1(t[1] - r)}" width="${f1(r * 2)}" height="${f1(r * 2)}" fill="#15171b" stroke="${col}" stroke-width="1.6"/>` : `<circle cx="${f1(t[0])}" cy="${f1(t[1])}" r="${f1(r)}" fill="#15171b" stroke="${col}" stroke-width="1.6"/><circle cx="${f1(t[0])}" cy="${f1(t[1])}" r="${f1(Math.max(2, r * 0.32))}" fill="${col}"/>`); } }
    // the lens: an ellipse seen at its angle, lit where it faces this viewer
    { const L = G.lens, q = S(L.p), d2 = P(L.d), fz = V.dot(L.d, vd), r = L.r * k, ang = Math.atan2(d2[1], d2[0]) * 180 / Math.PI, rx = Math.max(2, r * Math.abs(fz)), s = `<ellipse cx="0" cy="0" rx="${f1(rx)}" ry="${f1(r)}" transform="translate(${f1(q[0])} ${f1(q[1])}) rotate(${f1(ang)})" fill="${fz > 0.2 ? GLOW : '#0b0c0e'}" fill-opacity="${fz > 0.2 ? 0.85 : 1}" stroke="${ACC}" stroke-width="1.6"/>`;
      if (R.role.sense === 'beam') { const e = S(V.add(L.p, V.mul(L.d, 0.55 * c))); front += `<line x1="${f1(q[0])}" y1="${f1(q[1])}" x2="${f1(e[0])}" y2="${f1(e[1])}" stroke="${GLOW}" stroke-width="${f1(r * 1.1)}" stroke-opacity=".35"/>`; }
      const HUD = window.DroneHUD && window.DroneHUD.ready ? window.DroneHUD : null;   // Zac's HUD rings replace the lens: the ring, squashed to the angle it is seen at
      const sx = HUD && !(HUD.asHalo(R) && R.arch && R.arch.kind !== 'none') ? HUD.svgAt(HUD.pick(R), q[0], q[1], r, fz > 0.2 ? ACC : '#5a5e66', `rotate(${f1(ang)}) scale(${(rx / r).toFixed(3)} 1)`) : s;
      if (fz < -0.2) back += sx; else front += sx; }
    // open sockets: a small diamond where nothing sits yet
    let marks = ''; for (const s of G.PL.sockets) if (s.open && !G.PL.take[s.id]) { const q = S(s.p); if (q[2] >= -0.02 * c) marks += `<path d="M${f1(q[0])},${f1(q[1] - 3.5)}L${f1(q[0] + 3.5)},${f1(q[1])}L${f1(q[0])},${f1(q[1] + 3.5)}L${f1(q[0] - 3.5)},${f1(q[1])}Z" class="so"/>`; }
    return { svg: back + body + marks + front, k, S, b };
  }

  /* ---- the sheet ---- */
  function render(R, parts, o) {
    o = o || {}; const G = geom(R), PL = G.PL, c = G.c, F = G.F;
    let out = '';
    const txt = (x, y, s, cls, anchor) => `<text x="${f1(x)}" y="${f1(y)}" class="${cls || 't'}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;
    const panel = (x, y, w, h, title, sub) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="pn"/>` + txt(x + 14, y + 26, title, 'h') + (sub ? txt(x + w - 14, y + 26, sub, 'm', 'end') : '');
    // title block
    const no = String(R.seed).padStart(4, '0'), symN = { bilateral: 'Mirror', radial: 'Radial', free: 'Free' }[R.sym] || 'Mirror';
    out += `<rect x="20" y="20" width="960" height="104" class="pn"/><line x1="720" y1="20" x2="720" y2="124" class="hl"/>`;
    out += txt(40, 74, R.name.toUpperCase(), 'big') + txt(40, 108, (DK.KINDS[R.kind] || {}).ref || '', 'it');
    out += txt(740, 50, 'No.', 'm') + txt(960, 64, no, 'no', 'end');
    out += txt(740, 92, `${symN} · ${F.name}`, 'm') + txt(740, 112, `${DK.SENSES[R.role.sense]} · ${DK.MOVES[R.role.move]}`, 'm');

    // the front view: the kit drawing centred on its own axis in a square field, numbered balloons on a ring round it, the parts list beside
    const FV = bounds(G, 'front'), ccx = 340, ccy = 488, RING = 250;
    let Rb = 0; for (const p of G.pts) { const q = VIEW.front(p); Rb = Math.max(Rb, Math.hypot(q[0], q[1])); }
    const k = (RING - 34) / (Rb || 1), fx = ccx, fy = ccy, FS = (p) => [fx + p[0] * k, fy - p[1] * k];
    out += `<rect x="20" y="140" width="960" height="680" class="pn"/>` + txt(34, 166, 'FRONT', 'h') + txt(650, 166, `span ${(FV.x1 - FV.x0).toFixed(2)} m · height ${(FV.y1 - FV.y0).toFixed(2)} m`, 'm', 'end');
    out += `<line x1="664" y1="150" x2="664" y2="810" class="hl"/>`;
    { let g = '', st = k * 0.5; const n = Math.floor(300 / st); for (let i = -n; i <= n; i++) { g += `M${f1(ccx + i * st)},${f1(ccy - 300)}V${f1(ccy + 300)}M${f1(ccx - 300)},${f1(ccy + i * st)}H${f1(ccx + 300)}`; } out += `<path d="${g}" class="gr"/>`; }
    out += `<circle cx="${ccx}" cy="${ccy}" r="${RING}" class="rg"/>`;
    if (R.sym !== 'free') out += `<line x1="${ccx}" y1="${ccy - 302}" x2="${ccx}" y2="${ccy + 302}" class="ax"/>`;
    if (R.sym === 'radial') out += `<line x1="${ccx - 302}" y1="${ccy}" x2="${ccx + 302}" y2="${ccy}" class="ax"/>`;
    const fig = DK.svg(R, parts, {}), css = (fig.match(/<style>[\s\S]*?<\/style>/) || [''])[0], inner = fig.slice(fig.indexOf('<g class="fig-g">') + 17, fig.lastIndexOf('</g></svg>'));
    out += `<g transform="translate(${f1(fx)} ${f1(fy)}) scale(${(k / 100).toFixed(4)})">${inner}</g>`;
    // one call per part group
    const calls = [], groups = {};
    for (const p of G.parts) (groups[p.t] = groups[p.t] || []).push(p);
    calls.push({ col: INK2, a: [FS([c * F.S[0] * 0.72, c * F.top * 0.72, 0]), FS([-c * F.S[0] * 0.72, c * F.top * 0.72, 0])], l1: 'Core', l2: `${F.name} · r ${c.toFixed(2)} m` });
    calls.push({ col: GLOW, a: [FS(G.lens.p)], l1: 'Lens', l2: `${R.lens.part} · r ${R.lens.r.toFixed(2)} · ${R.lens.iris}` });
    if (R.shell.n) { const A = F.armour ? DK.armour(R) : null, pts = []; for (let i = 0; i < R.shell.n; i++) { const d = A ? A.dir(i, 0.35, 0) : (() => { const al = R.shell.a0 + i / R.shell.n * TAU, th = R.shell.theta0 + 0.3; return [Math.sin(th) * Math.cos(al), Math.sin(th) * Math.sin(al), Math.cos(th)]; })(); pts.push(FS(V.mul(d, c * 1.02))); }
      calls.push({ col: ACC, a: pts, l1: `${F.armour ? 'Armour' : 'Plates'} ×${R.shell.n}`, l2: `${R.shell.part} · ${F.armour ? 'inlaid' : 'len ' + R.shell.len.toFixed(2)}` }); }
    if (G.rings.length) calls.push({ col: ACC, a: G.rings.map((r) => FS(r.pts.reduce((m, q) => (q[2] >= 0 && Math.hypot(q[0], q[1]) > Math.hypot(m[0], m[1])) ? q : m, r.pts[0]))), l1: `Rings ×${G.rings.length}`, l2: 'r ' + R.rings.map((g) => g.r.toFixed(2)).join(' · ') });
    if (G.arch) calls.push({ col: ACC, a: [FS(R.arch.kind === 'halo' ? [0, R.arch.r, -0.35 * c] : [0, R.arch.r * 1.06, 0])], l1: R.arch.kind === 'halo' ? 'Halo arch' : 'Yoke arch', l2: R.arch.kind === 'halo' ? `r ${R.arch.r.toFixed(2)}` : PL.yoke.map((s) => s.id).join(' ') });
    for (const [t, ps] of Object.entries(groups)) { if (t === 'yoke') continue; const k2 = kindOf(t), ids = ps.map((p) => p.s.id).join(' '), extra = k2 === 'fin' ? R.fins.part + ' · ' : k2 === 'arm' ? `${R.arms.tip} · ` : '';
      calls.push({ col: COL[k2], a: ps.map((p) => FS(k2 === 'arm' || k2 === 'fin' ? V.add(p.s.p, V.mul(p.dir, p.len * 0.6)) : p.s.p)), l1: `${NAME[t] || t} ×${ps.length}`, l2: extra + ids }); }
    // each call's anchor: its outermost point (on the right when a pair ties); its balloon on the ring, out along the anchor's bearing, spread so none touch
    // each call's anchor: its outermost point. A group with points on both sides (a mirrored pair) takes the side with fewer balloons so far, so the two sides balance
    const side = (q) => q[0] > ccx + 4 ? 1 : q[0] < ccx - 4 ? -1 : 0, cnt = { '-1': 0, '1': 0 }, outer = (pts) => pts.reduce((m, q) => Math.hypot(q[0] - ccx, q[1] - ccy) > Math.hypot(m[0] - ccx, m[1] - ccy) + 2 ? q : m);
    const fixed = calls.filter((cl) => { const s = new Set(cl.a.map(side)); return !(s.has(1) && s.has(-1)) && !(cl.a.length === 1 && side(cl.a[0]) === 0 && Math.hypot(cl.a[0][0] - ccx, cl.a[0][1] - ccy) < 12); });
    for (const cl of fixed) { cl.at = outer(cl.a); const s = side(cl.at); if (s) cnt[s]++; }
    for (const cl of calls) { if (fixed.includes(cl)) continue; const sd = cnt[1] <= cnt[-1] ? 1 : -1; cnt[sd]++; const pts = cl.a.filter((q) => side(q) === sd);
      cl.at = outer(pts.length ? pts : cl.a); cl.want = sd; }
    for (const cl of calls) { const dx = cl.at[0] - ccx, dy = cl.at[1] - ccy; cl.th = Math.hypot(dx, dy) > 12 ? Math.atan2(dy, dx) : (cl.want || 1) > 0 ? -Math.PI / 4 : -3 * Math.PI / 4; }
    const GAP = 0.25, list = calls.slice().sort((a, b) => a.th - b.th);
    for (let it = 0; it < 80; it++) for (let i = 0; i < list.length; i++) { const a = list[i], b = list[(i + 1) % list.length]; let d = b.th - a.th; if (i === list.length - 1) d += TAU; if (list.length > 1 && d < GAP) { const push = (GAP - d) / 2; a.th -= push; b.th += push; } }
    // number them clockwise from twelve o'clock, so the balloons read round the drawing in order
    const clock = (th) => ((th + Math.PI / 2) % TAU + TAU) % TAU; calls.sort((a, b) => clock(a.th) - clock(b.th)); calls.forEach((cl, i) => { cl.no = i + 1; });
    for (const cl of calls) { const bx = ccx + Math.cos(cl.th) * RING, by = ccy + Math.sin(cl.th) * RING, dx = cl.at[0] - bx, dy = cl.at[1] - by, d = Math.hypot(dx, dy) || 1, ex = bx + dx / d * 15, ey = by + dy / d * 15;
      out += `<line x1="${f1(cl.at[0])}" y1="${f1(cl.at[1])}" x2="${f1(ex)}" y2="${f1(ey)}" class="ld" stroke="${cl.col}"/><circle cx="${f1(cl.at[0])}" cy="${f1(cl.at[1])}" r="3.2" fill="${cl.col}"/>`;
      out += `<circle cx="${f1(bx)}" cy="${f1(by)}" r="15" class="bl" stroke="${cl.col}"/><text x="${f1(bx)}" y="${f1(by + 5.5)}" class="bn" text-anchor="middle">${cl.no}</text>`; }
    // the parts list
    out += txt(682, 166, 'PARTS', 'h');
    const rowH = Math.min(62, 610 / Math.max(1, calls.length));
    calls.forEach((cl, i) => { const y = 200 + i * rowH;
      out += `<circle cx="697" cy="${f1(y + 8)}" r="13" class="bl" stroke="${cl.col}"/><text x="697" y="${f1(y + 13)}" class="bn" text-anchor="middle">${cl.no}</text>`;
      out += txt(722, y + 7, cl.l1, 'cb') + txt(722, y + 31, cl.l2, 'm');
      if (i < calls.length - 1) out += `<line x1="682" y1="${f1(y + rowH - 12)}" x2="966" y2="${f1(y + rowH - 12)}" class="hl"/>`; });
    out += txt(966, 806, `1 square = 0.5 m · ${{ bilateral: 'mirror line', radial: 'axes of turn', free: 'no symmetry' }[R.sym] || ''}`, 'm', 'end');
    // side and top views
    const sv = ortho(G, 'side', { x: 30, y: 870, w: 450, h: 320 }, parts), tv = ortho(G, 'top', { x: 520, y: 870, w: 450, h: 320 }, parts);
    out += panel(20, 836, 470, 364, 'SIDE', 'nose → right') + sv.svg + panel(510, 836, 470, 364, 'TOP', 'nose ↓') + tv.svg;

    // socket map: three 3x3 layers, front, middle, back; each cell a socket, coloured by what takes it
    out += panel(20, 1216, 560, 236, 'SOCKETS', `${PL.used} taken · ${PL.open} open · ${26 - PL.open} shut`);
    const by = {}; PL.sockets.forEach((s) => { by[s.g.join(',')] = s; }); const cs = 44;
    [['FRONT', 1], ['MIDDLE', 0], ['BACK', -1]].forEach(([lab, z], li) => { const x0 = 40 + li * 180, y0 = 1262;
      out += txt(x0, y0 - 2, lab, 'm');
      for (let gy = 1; gy >= -1; gy--) for (let gx = -1; gx <= 1; gx++) { const x = x0 + (gx + 1) * cs, y = y0 + 6 + (1 - gy) * cs, s = by[[gx, gy, z].join(',')];
        if (!s) { out += `<rect x="${x}" y="${y}" width="${cs - 4}" height="${cs - 4}" class="cc"/><circle cx="${x + cs / 2 - 2}" cy="${y + cs / 2 - 2}" r="11" fill="${GLOW}" fill-opacity=".3" stroke="${GLOW}"/>`; continue; }
        const t = PL.take[s.id], fill = t ? COL[kindOf(t)] : s.open ? '#15171b' : 'url(#hatch)';
        out += `<rect x="${x}" y="${y}" width="${cs - 4}" height="${cs - 4}" fill="${fill}" stroke="${t ? '#0b0c0e' : s.open ? INK3 : LINE}"><title>${s.id}: ${t ? (NAME[t] || t) : s.open ? 'open' : 'shut, ' + s.why}</title></rect>`;
        out += `<text x="${x + cs / 2 - 2}" y="${y + cs / 2 + 3}" class="ci" text-anchor="middle" fill="${t ? '#0b0c0e' : s.open ? INK2 : INK3}">${s.id}</text>`; } });
    { let lx = 40; for (const [k2, n] of [['move', 'thrust'], ['sense', 'sense'], ['fin', 'fin'], ['arm', 'arm'], ['yoke', 'yoke']]) { out += `<rect x="${lx}" y="1424" width="12" height="12" fill="${COL[k2]}"/>` + txt(lx + 18, 1435, n, 'm'); lx += 88; } out += `<rect x="${lx}" y="1424" width="12" height="12" fill="url(#hatch)" stroke="${INK3}"/>` + txt(lx + 18, 1435, 'shut', 'm'); }

    // three reads: the silhouettes
    out += panel(596, 1216, 384, 236, 'FIRST READ', 'silhouette');
    out += `<rect x="608" y="1246" width="360" height="194" fill="#cfc8b8"/>`;
    { const sF = ortho(G, 'front', { x: 612, y: 1250, w: 176, h: 186 }, parts), sS = ortho(G, 'side', { x: 790, y: 1250, w: 176, h: 186 }, parts);
      out += `<g class="sil">${sF.svg}</g><g class="sil">${sS.svg}</g>`; }

    // parts tray
    out += panel(20, 1468, 960, 172, 'KIT PARTS', 'tap < > to swap');
    const used = (n) => n > 0, tray = [['Lens', 0, R.lens.part, 1, true], [F.armour ? 'Armour inlay' : 'Plates', 1, R.shell.part, R.shell.n, used(R.shell.n)], ['Fins', 2, R.fins.part, PL.fins.length, used(PL.fins.length)], ['Claws', 3, R.arms.tip, PL.arms.length, used(PL.arms.length)]];
    tray.forEach(([lab, si, id, n, on], i) => { const x = 34 + i * 238, y = 1500, p = parts[id];
      out += `<g opacity="${on ? 1 : 0.35}"><rect x="${x}" y="${y}" width="226" height="128" class="cd"/>`;
      if (p) { if (si === 0) { const s = 84 / Math.max(p.w, p.h); out += `<g class="kit" transform="translate(${x + 72} ${y + 64}) scale(${s.toFixed(4)})" stroke-width="${(1.1 / s).toFixed(3)}">${p.svg}</g>`; }
        else { const L = 120, long = p.w >= p.h * 0.85, hh = L * (long ? p.h / p.w : p.w / p.h); out += DK.partG(p, x + 12, y + 64 + (si === 3 ? 0 : 0), 0, Math.min(L, L * 92 / Math.max(hh, 1)), false, 'kit'); } }
      out += txt(x + 218, y + 24, lab, 'h', 'end') + txt(x + 218, y + 46, id, 'c', 'end') + txt(x + 218, y + 66, on ? `×${n}` : 'not used', 'm', 'end');
      out += `<g class="cyc" data-s="${si}" data-d="-1"><rect x="${x + 150}" y="${y + 86}" width="32" height="32" class="bt"/><text x="${x + 166}" y="${y + 108}" class="c" text-anchor="middle">‹</text></g>`;
      out += `<g class="cyc" data-s="${si}" data-d="1"><rect x="${x + 186}" y="${y + 86}" width="32" height="32" class="bt"/><text x="${x + 202}" y="${y + 108}" class="c" text-anchor="middle">›</text></g></g>`; });

    const st = `<style>.t{font:15px ui-monospace,Menlo,monospace;fill:${INK}}.big{font:600 44px ui-monospace,Menlo,monospace;letter-spacing:.12em;fill:${INK}}.no{font:300 40px ui-monospace,Menlo,monospace;fill:${ACC}}
      .it{font:italic 18px Georgia,serif;fill:${INK2}}.h{font:600 17px ui-monospace,Menlo,monospace;letter-spacing:.16em;fill:${ACC}}.m{font:15px ui-monospace,Menlo,monospace;fill:${INK2};letter-spacing:.02em}.cb{font:600 19px ui-monospace,Menlo,monospace;fill:${INK}}.c{font:17px ui-monospace,Menlo,monospace;fill:${INK}}.ci{font:11px ui-monospace,Menlo,monospace}
      .pn{fill:#101216;stroke:${LINE}}.hl{stroke:${LINE}}.gr{stroke:#1a1d22;stroke-width:1;fill:none}.ax{stroke:${ACC};stroke-opacity:.35;stroke-dasharray:10 6 2 6}.dm{stroke:${INK3};fill:none;stroke-width:1.2}
      .ld{fill:none;stroke-width:1.1;stroke-opacity:.8}.cd{fill:#0c0d10;stroke:${LINE}}.bt{fill:#15171b;stroke:${INK3}}.cyc{cursor:pointer}.bl{fill:#101216;stroke-width:1.6}.bn{font:600 15px ui-monospace,Menlo,monospace;fill:${INK}}.rg{fill:none;stroke:#1f2227;stroke-dasharray:2 6}.cyc:hover .bt{stroke:${ACC}}.cc{fill:#0c0d10;stroke:${LINE}}
      .sb{fill:#14161a;stroke:${INK};stroke-width:1.5}.sl{fill:none;stroke:${INK3}}.sa{fill:none;stroke:${ACC};stroke-dasharray:6 5}.cl{stroke:${INK3};stroke-dasharray:8 5}.sr{fill:none;stroke:${ACC};stroke-width:2.2}.sn{fill:#0f1013;stroke:${ACC};stroke-width:1.4}.so{fill:#0b0c0e;stroke:${INK3}}
      .sil *{fill:#111!important;stroke:#111!important}.sil .cl,.sil .so{display:none}</style>`;
    const defs = `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#0c0d10"/><line x1="0" y1="0" x2="0" y2="6" stroke="${LINE}" stroke-width="2"/></pattern></defs>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin meet">${css}${st}${defs}${out}</svg>`;
  }
  window.DroneSheet = { render, geom };
})();
