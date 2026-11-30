/* DroneKit: a drone as a recipe of kit parts and structures, designed in 2D first (the Bestiary Forge way), then built in 3D by DroneMass.

   The grammar, read from reference drones (Halo's Monitors and Sentinels, Destiny's Ghosts and Servitors; referenced, not copied):
     1  one core dominates: an orb, faceted or split, the largest mass by far
     2  one lens leads, on the front of the core; anything else that sees is small
     3  plates hug the core in a radial set (3 to 6), rooted just outside the lens, and can open like petals
     4  fins and spikes stand out from the core in pairs or radial sets, never one alone
     5  orbit rings and arches sit clear of everything inside them, and every joint is collared
     6  arms hang under the core and reach (two-bone or longer chains)
   Structures borrowed from the tower generators: orbit rings (the oculus ring, the armillary halo) and arches (the monolith rib, the yoke frame),
   swept from the channelled profile with collars at their joints.

   recipe = { seed, kind, name, core: { r, form }, lens: { part, r, iris }, shell: { part, n, theta0, len, width, open, a0 },
              fins: { part, n, len, at, lat }, rings: [{ r, tx, ty, w, d, spin, nodes }], arch: { kind, r, w }, arms: { n, segs, len, tip } }
   DroneKit.roll(seed, kind, pool) -> recipe          DroneKit.fix(recipe) -> recipe (the grammar's clearances enforced)
   DroneKit.svg(recipe, parts, opts) -> the 2D sheet: a front elevation drawn from the kit parts' own line work
   Plain-script IIFE -> window.DroneKit. Draws nothing in 3D. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (r, a, b) => a + (b - a) * r(), pick = (r, a) => a[Math.floor(r() * a.length)];

  const KINDS = {
    watcher:  { name: 'Watcher',  ref: 'a caretaker orb: one great lens, a belt, rings that orbit it' },
    shell:    { name: 'Shell',    ref: 'a small core in a husk of plates that open round the eye' },
    servitor: { name: 'Servitor', ref: 'a heavy core with a wide lens and a crown of spikes' },
    warden:   { name: 'Warden',   ref: 'a split core held in a yoke, swept fins and two arms' },
    lancer:   { name: 'Lancer',   ref: 'a faceted core in an armillary of rings, long fins behind' }
  };
  const KIND_IDS = Object.keys(KINDS);
  /* body forms, in units of the core radius. S: the ellipsoid that fins, plates and arms ride; lensC, lensR: the sphere the lens rides (lensR 0: set flat
     in a dish); plates: whether shell plates fit; minTheta: how far from the nose plates must start; top, bottom: where a mast or a thruster stands */
  const FORMS = {
    orb:     { name: 'Orb',     S: [1, 1, 1],          lensC: [0, 0, 0],    lensR: 1,    plates: true,  top: 1,    bottom: -1 },
    facet:   { name: 'Faceted', S: [1, 1, 1],          lensC: [0, 0, 0],    lensR: 1,    plates: true,  top: 1,    bottom: -1 },
    split:   { name: 'Split',   S: [1, 1, 1],          lensC: [0, 0, 0],    lensR: 0.6,  plates: false, top: 1,    bottom: -1, lensFixed: true },
    saucer:  { name: 'Saucer',  S: [1.3, 0.42, 1.3],   lensC: [0, 0.14, 0], lensR: 0.5,  plates: false, top: 0.64, bottom: -0.3 },
    capsule: { name: 'Capsule', S: [0.72, 0.72, 1.3],  lensC: [0, 0, 0.58], lensR: 0.72, plates: true,  top: 0.72, bottom: -0.72 },
    dish:    { name: 'Dish',    S: [1, 1, 1],          lensC: [0, 0, 0],    lensR: 0,    plates: true,  top: 1,    bottom: -1, minTheta: 1.3, lensFixed: true },
    shelled: { name: 'Shelled', S: [1, 1, 1],          lensC: [0, 0, 0],    lensR: 0.86, plates: true,  top: 1,    bottom: -1, armour: true, lensFixed: true },
    dome:    { name: 'Dome',    S: [1.12, 0.3, 1.12],  lensC: [0, 0.42, 0], lensR: 0.5,  plates: false, top: 1.04, bottom: -0.35 }
  };
  const form = (R) => FORMS[R.core.form] || FORMS.orb;
  /* armour shells: thick plates that stand off a glowing core and swirl round the lens like a pinwheel, pointed at both ends, gaps between them.
     dir(i, u, v): the direction on the sphere of plate i at u (0 at its root by the lens, 1 at its tail) and v (-1..1 across it) */
  function armour(R) {
    const c = R.core.r, n = Math.max(3, R.shell.n), th0 = Math.max(0.5, Math.asin(Math.min(0.95, R.lens.r / (0.86 * c))) + 0.16), th1 = 2.7, skew = R.sym === 'bilateral' ? 0 : 0.95, cover = 0.82;
    // the plates are set so a gap between two of them stands over the crown socket where they cross the body's middle ring (so with four plates: crown, keel and both sides)
    const a0 = Math.PI / 2 - Math.PI / n - skew * (Math.PI / 2 - th0) / (th1 - th0), hwAt = (u) => Math.PI / n * cover * (0.12 + 0.88 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.8)), 0.6));   // a crescent: full near the front, a sharp tip at the tail
    const flare = (u) => 1 + 0.32 * Math.pow(clamp(u, 0, 1), 1.7);   // the blade lifts off the core toward its tail, so the tips break the silhouette
    return { n, th0, th1, a0, hwAt, flare, dir(i, u, v) { const th = th0 + u * (th1 - th0), al = a0 + i / n * TAU + skew * u + v * hwAt(u); return [Math.sin(th) * Math.cos(al), Math.sin(th) * Math.sin(al), Math.cos(th)]; },
      under(d, m) { const th = Math.acos(clamp(d[2], -1, 1)); if (th < th0 - 0.06 || th > th1 + 0.06) return false; const u = clamp((th - th0) / (th1 - th0), 0, 1), al = Math.atan2(d[1], d[0]);
        for (let i = 0; i < n; i++) { let da = al - (a0 + i / n * TAU + skew * u); da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < hwAt(u) + (m || 0.1)) return true; } return false; } };
  }
  /* ---------- the socket grid ----------
     Every body carries the same 26 sockets: the directions of a cube's 6 faces, 12 edges and 8 corners, named by the sides they face
     (R L right left, U D up down, F B front back: 'U' the crown, 'D' the keel, 'B' the tail, 'RDF' the right lower front corner).
     A socket's place is where that direction meets the body's own surface, so the grid squashes and stretches with the form.
     Nothing is placed anywhere else: every thruster, sense organ, fin, arm and yoke end claims a free socket (mirrored ones together), in a fixed order,
     from a short list of the sockets that suit it. A socket is shut when the lens, a glass dome or an armour plate covers it. */
  const HP = Math.PI / 2, arcP = (r, y0, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([Math.max(0, Math.cos(a) * r), y0 + Math.sin(a) * r]); } return o; };
  // each form's outline in core radii, as [radius, height along its axis], the axis it is turned about, bottom to top
  const OUT = {
    orb:     { ax: 'y', pts: arcP(1, 0, -HP, HP, 24) },
    facet:   { ax: 'y', pts: [[0, -1], [0.6, -0.8], [0.93, -0.32], [0.93, 0.32], [0.6, 0.8], [0, 1]] },
    split:   { ax: 'y', pts: arcP(1, 0, -HP, -0.2, 12).map(([r, y]) => [r, y - 0.02]).concat(arcP(0.6, 0, -0.28, 0.28, 6), arcP(1, 0, 0.2, HP, 12).map(([r, y]) => [r, y + 0.02])) },
    saucer:  { ax: 'y', pts: [[0, -0.3], [0.55, -0.27], [1.0, -0.14], [1.3, -0.03], [1.3, 0.04], [0.95, 0.12], [0.6, 0.17], [0.5, 0.2]].concat(arcP(0.5, 0.14, 0.12, HP, 10)) },
    capsule: { ax: 'z', pts: arcP(0.72, -0.58, -HP, 0, 10).concat(arcP(0.72, 0.58, 0, HP, 10)) },
    dish:    { ax: 'z', pts: arcP(1, 0, -HP, 0.3576, 20).concat([[0.9, 0.39], [0.86, 0.35], [0.43, 0.1], [0, 0.02]]) },
    shelled: { ax: 'z', pts: arcP(0.84, 0, -HP, HP, 24) },
    dome:    { ax: 'y', pts: [[0, -0.35], [0.7, -0.33], [1.12, -0.12], [1.12, 0], [1.0, 0.06]].concat(arcP(0.98, 0.06, 0.02, HP, 12)) }
  };
  // where a ray from the centre along (rho, h) leaves the outline: the farthest crossing and the outline's normal there
  function hit(pts, rho, h) { let best = null;
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], det = -rho * ey + h * ex; if (Math.abs(det) < 1e-9) continue;
      const t = (-a[0] * ey + ex * a[1]) / det, s = (rho * a[1] - h * a[0]) / det; if (t > 1e-6 && s > -1e-4 && s < 1.0001 && (!best || t > best.t)) { let nx = ey, ny = -ex; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (nx * rho + ny * h < 0) { nx = -nx; ny = -ny; } best = { t, nx, ny }; } }
    return best || { t: 1, nx: rho, ny: h }; }
  const SIDES = [['L', '', 'R'], ['D', '', 'U'], ['B', '', 'F']], GRID = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); GRID.push({ id: SIDES[0][x + 1] + SIDES[1][y + 1] + SIDES[2][z + 1], g: [x, y, z], d: [x / l, y / l, z / l] }); }
  const mirror = (id) => id[0] === 'R' ? 'L' + id.slice(1) : id[0] === 'L' ? 'R' + id.slice(1) : id;
  function lensAt(R) { const F = form(R), c = R.core.r, az = (R.lens.az || 0) * Math.PI / 180, el = (R.lens.el || 0) * Math.PI / 180, Lr = F.lensR || 0.04;
    return [(F.lensC[0] + Math.sin(az) * Math.cos(el) * Lr) * c, (F.lensC[1] + Math.sin(el) * Lr) * c, (F.lensC[2] + Math.cos(az) * Math.cos(el) * Lr) * c]; }
  function sockets(R) {
    const F = form(R), S = F.S, c = R.core.r, O = OUT[R.core.form] || OUT.orb, A = F.armour ? armour(R) : null, Lp = lensAt(R), lr = R.lens.r * 1.3 + 0.14 * c;
    return GRID.map((G) => { const d = G.d; let e = [d[0] * S[0], d[1] * S[1], d[2] * S[2]]; const el = Math.hypot(e[0], e[1], e[2]); e = e.map((v) => v / el);
      const yAx = O.ax === 'y', h = yAx ? e[1] : e[2], rx = yAx ? e[0] : e[0], rz = yAx ? e[2] : e[1], rho = Math.hypot(rx, rz), H = hit(O.pts, rho, h);
      const base = e.map((v) => v * H.t * c), ux = rho > 1e-6 ? rx / rho : 0, uz = rho > 1e-6 ? rz / rho : 0, n = yAx ? [ux * H.nx, H.ny, uz * H.nx] : [ux * H.nx, uz * H.nx, H.ny];
      if (rho < 1e-6) { n[0] = 0; n[1] = yAx ? Math.sign(h) : 0; n[2] = yAx ? 0 : Math.sign(h); }
      let p = base, stalk = false, open = true, why = '';
      if (A) { p = base.map((v, i) => v + n[i] * 0.25 * c); stalk = true; if (A.under(d)) { open = false; why = 'under a plate'; } }                // armour stands off the core: a mount comes up through a gap
      if (R.core.form === 'split' && G.g[1] === 0) { p = e.map((v) => v * c); stalk = true; }                                                    // the gap between the halves: a stalk from the heart
      if (R.core.form === 'dome' && base[1] > 0.12 * c && G.id !== 'U') { open = false; why = 'glass'; }
      if (Math.hypot(p[0] - Lp[0], p[1] - Lp[1], p[2] - Lp[2]) < lr || Math.hypot(base[0] - Lp[0], base[1] - Lp[1], base[2] - Lp[2]) < lr) { open = false; why = 'the lens'; }
      return { id: G.id, g: G.g, d, base, p, n, stalk, open, why }; });
  }
  // what suits each kind of part, best first; each entry is a set claimed whole
  const WANT = {
    yoke: [['R', 'L'], ['RU', 'LU']],
    lift: [['RDF', 'LDF', 'RDB', 'LDB'], ['RD', 'LD', 'DF', 'DB'], ['RD', 'LD'], ['D']], jet: [['B'], ['DB'], ['UB']], pods: [['R', 'L'], ['RB', 'LB'], ['RD', 'LD'], ['RU', 'LU']],
    sonar: [['U'], ['UB'], ['B']], lidar: [['U'], ['UB'], ['B']], touch: [['RUF', 'LUF'], ['RU', 'LU'], ['RF', 'LF'], ['RUB', 'LUB']], heat: [['R', 'L'], ['RB', 'LB'], ['RU', 'LU'], ['RD', 'LD']], beam: [],
    arms: [[], [['D'], ['DF'], ['DB']], [['RD', 'LD'], ['RDF', 'LDF'], ['RDB', 'LDB'], ['R', 'L']], [['RD', 'LD', 'DF'], ['RD', 'LD', 'D'], ['RDF', 'LDF', 'DB']], [['RDF', 'LDF', 'RDB', 'LDB'], ['RD', 'LD', 'DF', 'DB']]],
    side: [['R', 'L'], ['RU', 'LU'], ['RB', 'LB'], ['RD', 'LD'], ['RF', 'LF']], back: [['RUB', 'LUB'], ['RDB', 'LDB'], ['RB', 'LB'], ['RU', 'LU'], ['RD', 'LD'], ['UB', 'DB']],
    crownMid: ['U', 'RU', 'R', 'RD', 'D', 'LD', 'L', 'LU'], crownFront: ['UF', 'RUF', 'RF', 'RDF', 'DF', 'LDF', 'LF', 'LUF'], crownBack: ['UB', 'RUB', 'RB', 'RDB', 'DB', 'LDB', 'LB', 'LUB']
  };
  /* ---------- symmetry ----------
     R.sym 'bilateral' (default): a mirror down the middle (left and right the same), so every part is a left/right pair or sits on the centre line,
        the lens looks straight ahead, the plates, ring nodes and ticks fall symmetrically.
     R.sym 'radial': the same shape turned about the lens axis (the line from tail to lens) in quarter turns: parts come in fours or eights,
        rings are concentric round the lens, thrusters ring the tail, and a lone organ sits dead centre on the tail. Only bodies that are round about
        that axis can do it (orb, capsule, dish, shelled); the rest become an orb.
     R.sym 'free': the earlier behaviour, no rule. */
  const SYMS = ['bilateral', 'radial', 'free'], RADIAL_FORMS = ['orb', 'capsule', 'dish', 'shelled'];
  const RING = { axisM: ['U', 'R', 'D', 'L'], diagM: ['RU', 'RD', 'LD', 'LU'], axisB: ['UB', 'RB', 'DB', 'LB'], diagB: ['RUB', 'RDB', 'LDB', 'LUB'], axisF: ['UF', 'RF', 'DF', 'LF'], diagF: ['RUF', 'RDF', 'LDF', 'LUF'] };
  const RAD = { lift: [RING.diagB, RING.axisB], jet: [['B'], RING.diagB, RING.axisB], pods: [RING.axisM, RING.diagM], sonar: [['B']], lidar: [['B']], touch: [RING.diagF, RING.axisF, RING.diagM], heat: [RING.axisM, RING.diagM], beam: [] };
  const GID = {}; GRID.forEach((s) => { GID[s.g.join(',')] = s.id; });
  const rot90 = (id) => { const g = GRID.find((s) => s.id === id).g; return GID[[-g[1], g[0], g[2]].join(',')]; };
  /* is the plan really symmetric? bilateral: every taken socket's mirror is taken by the same part; radial: so is each quarter turn of it */
  function symmetric(R) {
    if (R.sym === 'free') return true; const P = plan(R), t = P.take;
    if (R.sym === 'bilateral') return Object.keys(t).every((id) => t[mirror(id)] === t[id]) && R.rings.every((g) => g.ty === 90 ? g.tx === 0 : g.ty === 0) && !R.lens.az;
    return Object.keys(t).every((id) => t[rot90(id)] === t[id]) && R.rings.every((g) => !g.tx && !g.ty) && !R.lens.az && !R.lens.el;
  }
  /* the plan: which socket each part of the recipe takes. Order: yoke, thrusters, sense organ, arms, fins. A part that finds no free socket is left off. */
  function plan(R) {
    const list = sockets(R), by = {}, take = {}; list.forEach((s) => { by[s.id] = s; });
    const free = (id) => by[id].open && !take[id], claim = (what, sets) => { for (const set of sets || []) if (set.every(free)) { set.forEach((id) => { take[id] = what; }); return set.map((id) => by[id]); } return []; };
    const P = { sockets: list, take, by }, rad = R.sym === 'radial', closed = (set) => set.every((id) => set.includes(mirror(id)));
    const sets = (w) => R.sym === 'bilateral' ? w.filter(closed) : w;
    P.yoke = R.arch.kind === 'yoke' && !rad ? claim('yoke', sets(WANT.yoke)) : [];
    P.move = claim(R.role.move, rad ? RAD[R.role.move] : sets(WANT[R.role.move])); P.sense = claim(R.role.sense, rad ? RAD[R.role.sense] : sets(WANT[R.role.sense]));
    P.arms = rad ? [] : claim('arm', sets(WANT.arms[clamp(R.arms.n, 0, 4)])); if (!rad && R.arms.n > 1 && !P.arms.length) P.arms = claim('arm', sets(WANT.arms[2]));
    P.fins = [];
    if (rad && R.fins.n > 0) {
      const lists = R.fins.at === 'crown' ? (R.fins.n > 4 ? [WANT.crownMid] : [RING.axisM, RING.diagM]) : (R.fins.n > 4 ? [RING.diagB.concat(RING.axisB), RING.diagM.concat(RING.axisM), RING.diagF.concat(RING.axisF)] : [RING.diagB, RING.axisB, RING.diagM, RING.axisM, RING.diagF, RING.axisF]);
      const set = lists.find((s) => s.every(free)); if (set) set.forEach((id) => { take[id] = 'fin'; P.fins.push(by[id]); });
    } else if (R.fins.n > 0 && R.fins.at === 'crown') { const ring = R.fins.lat > 0.12 ? WANT.crownFront : WANT.crownMid, ok = (id) => free(id) && free(mirror(id));
      let ids = R.fins.n >= 6 ? ring.filter(ok) : [0, 2, 4, 6].map((i) => ring[i]).every(ok) ? [0, 2, 4, 6].map((i) => ring[i]) : [1, 3, 5, 7].map((i) => ring[i]).filter(ok);
      if (ids.length < 3) ids = ring.filter(ok); if (ids.length < 3) ids = WANT.crownBack.filter(ok); ids.forEach((id) => { take[id] = 'fin'; P.fins.push(by[id]); });
    } else if (R.fins.n > 0) { const ws = sets(WANT[R.fins.at === 'side' ? 'side' : 'back']); for (const set of ws) { if (P.fins.length >= R.fins.n) break; if (set.every(free)) set.forEach((id) => { take[id] = 'fin'; P.fins.push(by[id]); }); } }
    P.used = Object.keys(take).length; P.open = list.filter((s) => s.open).length;
    return P;
  }

  const SENSES = { sonar: 'Sonar dish', beam: 'Beam barrel', heat: 'Heat vents', lidar: 'Lidar head', touch: 'Whiskers' };
  const MOVES = { lift: 'Lift cowls', jet: 'Rear jet', pods: 'Side pods' };
  const KIND_ROLE = { watcher: ['sonar', 'lift', ['shelled', 'dish', 'orb']], shell: ['lidar', 'lift', ['shelled', 'capsule']], servitor: ['heat', 'lift', ['shelled', 'saucer', 'orb']], warden: ['touch', 'pods', ['split', 'dome']], lancer: ['beam', 'jet', ['facet', 'capsule']] };

  function roll(seed, kind, pool) {
    const k0 = KINDS[kind] ? kind : KIND_IDS[seed % KIND_IDS.length], r = rng(seed * 9973 + 17 + KIND_IDS.indexOf(k0) * 7919), k = k0, P = pool;
    const R = { seed, kind: k, sym: 'bilateral', name: KINDS[k].name, core: { r: 1, form: 'orb' }, lens: { part: pick(r, P.lens), r: 0.36, iris: 'eye' },
      shell: { part: pick(r, P.shell), n: 0, theta0: 0.62, len: 1.5, width: 0.62, open: 0.15, a0: 0 },
      fins: { part: pick(r, P.fin), n: 0, len: 0.9, at: 'back', lat: 0.45 },
      rings: [], arch: { kind: 'none', r: 1.6, w: 0.14 }, arms: { n: 0, segs: 3, len: 1.5, tip: pick(r, P.tip) } };
    if (k === 'watcher') {
      R.core.r = rr(r, 0.95, 1.1); R.lens.r = rr(r, 0.4, 0.48);
      R.rings.push({ r: 1.55, tx: rr(r, 60, 80), ty: rr(r, -20, 20), w: 0.1, d: 0.16, spin: rr(r, 0.3, 0.6), nodes: 3 });
      if (r() < 0.6) R.rings.push({ r: 1.85, tx: rr(r, 10, 35), ty: rr(r, 40, 70), w: 0.08, d: 0.12, spin: -rr(r, 0.2, 0.45), nodes: 2 });
      R.fins = Object.assign(R.fins, { n: 2, len: rr(r, 0.5, 0.75), at: 'side', lat: 0 });
    } else if (k === 'shell') {
      R.core.r = rr(r, 0.7, 0.8); R.lens.r = rr(r, 0.3, 0.36);
      R.shell = Object.assign(R.shell, { n: pick(r, [4, 4, 4, 6]), theta0: rr(r, 0.55, 0.7), len: rr(r, 1.5, 2.1), width: rr(r, 0.55, 0.8), open: rr(r, 0.05, 0.25), a0: rr(r, 0, TAU) });
      if (r() < 0.5) R.fins = Object.assign(R.fins, { n: 2, len: rr(r, 0.45, 0.7), at: 'back', lat: 0.5 });
    } else if (k === 'servitor') {
      R.core.r = rr(r, 1.15, 1.3); R.lens.r = rr(r, 0.5, 0.6); R.lens.iris = pick(r, ['eye', 'turbine']);
      R.fins = Object.assign(R.fins, { n: pick(r, [4, 8, 8]), len: rr(r, 0.5, 0.8), at: 'crown', lat: rr(r, -0.1, 0.25) });
      R.rings.push({ r: 1.9, tx: 90, ty: 0, w: 0.12, d: 0.2, spin: rr(r, 0.15, 0.3), nodes: 4 });
    } else if (k === 'warden') {
      R.core.r = rr(r, 0.9, 1.0); R.core.form = 'split'; R.lens.iris = 'slit'; R.lens.r = 0.3;
      R.arch = { kind: 'yoke', r: 1.55, w: 0.16 };
      R.fins = Object.assign(R.fins, { n: 2, len: rr(r, 1.1, 1.5), at: 'back', lat: rr(r, 0.3, 0.6) });
      R.arms = Object.assign(R.arms, { n: 2, segs: pick(r, [2, 3]), len: rr(r, 1.4, 1.9) });
    } else if (k === 'lancer') {
      R.core.r = rr(r, 0.85, 0.95); R.core.form = 'facet'; R.lens.r = rr(r, 0.3, 0.36);
      R.rings.push({ r: 1.45, tx: 90, ty: 0, w: 0.08, d: 0.13, spin: 0.7, nodes: 2 }, { r: 1.7, tx: 0, ty: 90, w: 0.08, d: 0.13, spin: -0.5, nodes: 2 });
      if (r() < 0.5) R.rings.push({ r: 1.95, tx: 45, ty: 45, w: 0.07, d: 0.1, spin: 0.35, nodes: 0 });
      R.arch = { kind: r() < 0.5 ? 'halo' : 'none', r: 2.25, w: 0.14 };
      R.fins = Object.assign(R.fins, { n: pick(r, [2, 4]), len: rr(r, 1.2, 1.7), at: 'back', lat: rr(r, 0.5, 0.8) });
    }
    // the role: what it senses with and how it moves; the body form; the lens set off the centre line, so it has a facing
    const KR = KIND_ROLE[k]; R.role = { sense: KR[0], move: KR[1] }; R.core.form = pick(r, KR[2]);
    const sd = r() < 0.5 ? -1 : 1; R.lens.az = sd * rr(r, 12, 34); R.lens.el = rr(r, -4, 12);
    if (R.core.form === 'saucer') { R.lens.az = rr(r, -12, 12); R.lens.el = rr(r, 18, 30); R.lens.iris = 'slit'; }
    if (R.core.form === 'dome') { R.lens.az = rr(r, -22, 22); R.lens.el = rr(r, -2, 12); R.lens.r = rr(r, 0.3, 0.38); }
    if (R.core.form === 'dish') { R.lens.r = rr(r, 0.45, 0.6); R.lens.iris = 'turbine'; }
    if (R.core.form === 'split') R.lens.iris = 'slit';
    return fix(R);
  }
  // rule 5: rings and arches clear the core, its plates and the fins' roots; rings nest without touching
  function fix(R) {
    R.role = Object.assign({ sense: 'sonar', move: 'lift' }, R.role || {}); if (!FORMS[R.core.form]) R.core.form = 'orb';
    if (!SYMS.includes(R.sym)) R.sym = 'bilateral'; const sym = R.sym, rad = sym === 'radial';
    if (rad && !RADIAL_FORMS.includes(R.core.form)) { R.core.form = 'orb'; if (R.lens.iris === 'slit') R.lens.iris = 'eye'; }
    const F = form(R); const q = (v) => Math.round(v / 22.5) * 22.5; R.lens.az = F.lensFixed ? 0 : clamp(q(R.lens.az || 0), -67.5, 67.5); R.lens.el = F.lensFixed ? 0 : clamp(q(R.lens.el || 0), -22.5, 45);   // the lens sits on the grid too, at a half step
    R.rings.forEach((g) => { g.tx = q(g.tx); g.ty = q(g.ty); });
    if (!F.plates) R.shell.n = 0; if (F.armour) { const n = Math.round(R.shell.n) || 4; R.shell.n = n <= 5 ? 4 : 6; } if (F.minTheta) R.shell.theta0 = Math.max(R.shell.theta0, F.minTheta);
    const c = R.core.r, reach = c * Math.max(F.S[0], F.S[1], F.S[2]) + (R.shell.n ? 0.12 : 0) + 0.18;
    let prev = reach;
    R.rings.sort((a, b) => a.r - b.r).forEach(g => { g.r = Math.max(g.r, prev + g.d * 1.2 + 0.08); prev = g.r + g.d; });
    if (R.arch.kind !== 'none') R.arch.r = Math.max(R.arch.r, (R.arch.kind === 'halo' ? prev : reach) + 0.25);
    if (sym !== 'free') {   // the lens looks dead ahead (radial: and level), rings, plates, nodes and fins all fall symmetrically
      R.lens.az = 0; if (rad) R.lens.el = 0;
      R.rings.forEach((g) => { if (rad) { g.tx = 0; g.ty = 0; g.nodes = g.nodes <= 0 ? 0 : g.nodes <= 6 ? 4 : 8; } else { g.ty = Math.abs(g.ty) < 45 ? 0 : 90; if (g.ty === 90) g.tx = 0; if (g.nodes % 2) g.nodes += 1; } });
      if (rad) { R.arch.kind = 'none'; R.arms.n = 0; }
      R.shell.a0 = HP; if (R.shell.n) R.shell.n = rad ? (F.armour || R.shell.n <= 5 ? 4 : 8) : (R.shell.n % 2 && !F.armour ? R.shell.n + 1 : R.shell.n);
      if (rad) R.fins.n = R.fins.n <= 0 ? 0 : R.fins.n <= 5 ? 4 : 8;
    }
    R.lens.r = clamp(R.lens.r, 0.15, c * (F.lensR ? F.lensR * 0.8 : 0.7));
    R.shell.n = clamp(Math.round(R.shell.n), 0, 8); R.fins.n = clamp(Math.round(R.fins.n), 0, 12); R.arms.n = clamp(Math.round(R.arms.n), 0, 4);
    if (R.fins.n % 2 && R.fins.at !== 'crown') R.fins.n += 1;   // rule 4: never one alone
    return R;
  }

  /* ---------- the 2D sheet: a front elevation drawn with the kit's own line work ---------- */
  // where fins root: the sockets the plan gave them (shared with DroneMass, so 2D and 3D agree)
  function finSlots(R) { return plan(R).fins; }
  const f1 = v => (+v).toFixed(1);
  // a kit part as an svg group: its long axis along +x from its root, scaled to length L (sheet units), turned by deg about the root at (x, y)
  function partG(p, x, y, deg, L, flip, cls) {
    if (!p) return '';
    const long = p.w >= p.h * 0.85, s = L / (long ? p.w : p.h);
    // the part's own drawing is centred on 0,0 in the parts file; the root is its left end (long) or its top (tall)
    const inner = long ? `<g transform="translate(${f1(p.w / 2)} 0)">${p.svg}</g>` : `<g transform="rotate(-90) translate(0 ${f1(p.h / 2)})">${p.svg}</g>`;
    return `<g class="${cls || ''}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(deg)}) scale(${(s).toFixed(4)} ${(flip ? -s : s).toFixed(4)})" stroke-width="${(1.1 / s).toFixed(3)}">${inner}</g>`;
  }
  function svg(R, parts, o) {
    o = o || {}; const S = 100, cx = 0, cy = 0, c = R.core.r * S, by = id => parts[id], F = form(R), FS = F.S;
    let back = '', mid = '', front = '';
    // ortho front view of a 3D point (x right, y up, z toward the viewer)
    const P2 = (v) => [cx + v[0] * S, cy - v[1] * S];
    const rot = (v, tx, ty) => { const ax = tx * Math.PI / 180, ay = ty * Math.PI / 180; let [x, y, z] = v; let y1 = y * Math.cos(ax) - z * Math.sin(ax), z1 = y * Math.sin(ax) + z * Math.cos(ax); y = y1; z = z1; const x2 = x * Math.cos(ay) + z * Math.sin(ay), z2 = -x * Math.sin(ay) + z * Math.cos(ay); return [x2, y, z2]; };
    // rings: the back half behind the core, the front half over it
    for (const g of R.rings) {
      let bk = '', fr = '', last = null;
      for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU, v = rot([Math.cos(a) * g.r, Math.sin(a) * g.r, 0], g.tx, g.ty), q = P2(v); if (last) { const seg = `M${f1(last[0])},${f1(last[1])}L${f1(q[0])},${f1(q[1])}`; if (v[2] < 0) bk += seg; else fr += seg; } last = q; }
      const sw = Math.max(1.5, g.w * S * 0.9);
      back += `<path d="${bk}" class="ring" stroke-width="${f1(sw)}"/><path d="${bk}" class="ringl"/>`;
      front += `<path d="${fr}" class="ring" stroke-width="${f1(sw)}"/><path d="${fr}" class="ringl"/>`;
      for (let k = 0; k < g.nodes; k++) { const a = k / g.nodes * TAU + (R.sym === 'free' ? 0.4 : HP), v = rot([Math.cos(a) * g.r, Math.sin(a) * g.r, 0], g.tx, g.ty), q = P2(v), nd = `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(sw * 1.1)}" class="node"/>`; if (v[2] < 0) back += nd; else front += nd; }
    }
    // arch
    if (R.arch.kind === 'yoke' && plan(R).yoke.length) { const a = R.arch.r * S; back += `<path d="M${f1(-c * 0.96)},0 C${f1(-a * 0.95)},${f1(-a * 0.4)} ${f1(-a * 0.7)},${f1(-a * 1.05)} 0,${f1(-a * 1.05)} S${f1(a * 0.95)},${f1(-a * 0.4)} ${f1(c * 0.96)},0" class="arch" stroke-width="${f1(R.arch.w * S)}"/><circle cx="${f1(-c * 0.96)}" cy="0" r="${f1(R.arch.w * S * 0.8)}" class="node"/><circle cx="${f1(c * 0.96)}" cy="0" r="${f1(R.arch.w * S * 0.8)}" class="node"/>`; }
    if (R.arch.kind === 'halo') { const a = R.arch.r * S, a0 = -0.2 * Math.PI, a1 = 1.2 * Math.PI; back += `<path d="M${f1(Math.cos(a0) * a)},${f1(-Math.sin(a0) * a)} A${f1(a)} ${f1(a)} 0 1 0 ${f1(Math.cos(a1) * a)},${f1(-Math.sin(a1) * a)}" class="arch" stroke-width="${f1(R.arch.w * S)}"/>`; }
    // fins: each stands out of its socket (behind the core when the socket is on the back half)
    const PL = plan(R), q2 = (s) => P2(s.p), tail = R.fins.at === 'back' ? R.fins.lat : 0;
    PL.fins.forEach((sl) => {
      const d = sl.n, q = P2(sl.p.map((v, j) => v - d[j] * 0.05 * R.core.r));
      const ang = Math.atan2(-d[1], d[0]) * 180 / Math.PI, flat = Math.hypot(d[0], d[1]) || 0.01, L = R.fins.len * S * Math.max(0.35, flat);
      const g = partG(by(R.fins.part), q[0], q[1], ang + (tail ? (d[0] >= 0 ? 1 : -1) * tail * 25 : 0), L, d[0] < -0.01 && R.fins.at !== 'crown' && R.sym !== 'radial', 'kit');
      if (sl.d[2] < 0) back += g; else front += g;
    });
    // arms, each hung from its socket
    PL.arms.forEach((sl) => { const q0 = q2(sl), x = q0[0], L = R.arms.len * S / R.arms.segs; let px = x, py = q0[1], a = Math.PI / 2 + (x > 1 ? -0.25 : x < -1 ? 0.25 : 0);
      for (let k = 0; k < R.arms.segs; k++) { const nx = px + Math.cos(a) * L, ny = py + Math.sin(a) * L; back += `<line x1="${f1(px)}" y1="${f1(py)}" x2="${f1(nx)}" y2="${f1(ny)}" class="arm"/><circle cx="${f1(px)}" cy="${f1(py)}" r="5" class="node"/>`; px = nx; py = ny; a += (x >= 0 ? 0.35 : -0.35); }
      back += partG(by(R.arms.tip), px, py, a * 180 / Math.PI, 26, x < 0, 'kit'); });
    // core
    if (R.core.form === 'split') {
      const g = c * 0.18; mid += `<path d="M${-c},${f1(-g)} A${c} ${c} 0 0 1 ${c},${f1(-g)} Z" class="core"/><path d="M${-c},${f1(g)} A${c} ${c} 0 0 0 ${c},${f1(g)} Z" class="core"/><circle r="${f1(c * 0.62)}" class="glow"/>`;
    } else if (R.core.form === 'facet') {
      let d = ''; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; d += (i ? 'L' : 'M') + f1(Math.cos(a) * c) + ',' + f1(Math.sin(a) * c); } mid += `<path d="${d}Z" class="core"/>`;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; mid += `<line x1="0" y1="0" x2="${f1(Math.cos(a) * c)}" y2="${f1(Math.sin(a) * c)}" class="seam"/>`; }
    } else if (R.core.form === 'shelled') {
      mid += `<circle r="${f1(c * 0.84)}" class="glow"/><circle r="${f1(c * 0.84)}" class="seam"/>`;
      const A = armour(R); for (let i = 0; i < A.n; i++) { let d = '', um = (1.75 - A.th0) / (A.th1 - A.th0); const P = [];
        for (let j = 0; j <= 16; j++) P.push(A.dir(i, um * j / 16, 1)); for (let j = 16; j >= 0; j--) P.push(A.dir(i, um * j / 16, -1));
        P.forEach((q, j) => { d += (j ? 'L' : 'M') + f1(q[0] * c) + ',' + f1(-q[1] * c); }); const m = A.dir(i, um * 0.55, 0);
        mid += `<path d="${d}Z" class="core"/><circle cx="${f1(m[0] * c)}" cy="${f1(-m[1] * c)}" r="${f1(c * 0.06)}" class="iris"/>`; }
    } else if (R.core.form === 'saucer') {
      mid += `<ellipse rx="${f1(c * 1.3)}" ry="${f1(c * 0.3)}" cy="${f1(c * 0.02)}" class="core"/><path d="M${f1(-c * 0.5)},${f1(-c * 0.17)} A${f1(c * 0.5)} ${f1(c * 0.5)} 0 0 1 ${f1(c * 0.5)},${f1(-c * 0.17)} Z" class="core"/><ellipse rx="${f1(c * 1.3)}" ry="${f1(c * 0.1)}" class="ringl"/>`;
    } else if (R.core.form === 'capsule') {
      mid += `<circle r="${f1(c * 0.72)}" class="core"/><circle r="${f1(c * 0.52)}" class="seam"/>`;
    } else if (R.core.form === 'dish') {
      mid += `<circle r="${f1(c)}" class="core"/><circle r="${f1(c * 0.9)}" class="seam"/><circle r="${f1(c * 0.72)}" class="seam"/>`;
    } else if (R.core.form === 'dome') {
      mid += `<ellipse rx="${f1(c * 1.12)}" ry="${f1(c * 0.2)}" cy="${f1(c * 0.14)}" class="core"/><circle r="${f1(c * 0.5)}" cy="${f1(-c * 0.42)}" class="core"/><path d="M${f1(-c * 0.98)},${f1(-c * 0.06)} A${f1(c * 0.98)} ${f1(c * 0.98)} 0 0 1 ${f1(c * 0.98)},${f1(-c * 0.06)}" class="glassl"/>`;
    } else mid += `<circle r="${f1(c)}" class="core"/><ellipse rx="${f1(c)}" ry="${f1(c * 0.22)}" class="seam"/>`;
    // the grid: the body's two middle lines, and a mark at every open socket that faces the viewer (filled when a part sits in it)
    mid += `<line x1="${f1(-FS[0] * c)}" y1="0" x2="${f1(FS[0] * c)}" y2="0" class="grid"/><line x1="0" y1="${f1(F.bottom * -c)}" x2="0" y2="${f1(F.top * -c)}" class="grid"/>`;
    let marks = ''; for (const s of PL.sockets) if (s.open && s.g[2] >= 0) { const q = q2(s), k = PL.take[s.id] ? 5 : 3.2; marks += `<path d="M${f1(q[0])},${f1(q[1] - k)}L${f1(q[0] + k)},${f1(q[1])}L${f1(q[0])},${f1(q[1] + k)}L${f1(q[0] - k)},${f1(q[1])}Z" class="${PL.take[s.id] ? 'sockT' : 'sock'}"><title>${s.id}${PL.take[s.id] ? ': ' + PL.take[s.id] : ''}</title></path>`; }
    // the role's parts, each at its socket: thrusters, the sense organ
    { const mv = R.role.move, sn = R.role.sense, add = (s, g) => { if (s.d[2] < -0.01) back += g; else mid += g; };
      if (R.sym === 'radial' && mv !== 'pods') for (const s of PL.move) { const [x, y] = q2(s); back += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * (mv === 'jet' && PL.move.length === 1 ? 0.3 : 0.14))}" class="mod"/>`; }
      else if (mv === 'lift') for (const s of PL.move) { const [x, y] = q2(s); add(s, `<path d="M${f1(x - c * 0.1)},${f1(y)} L${f1(x + c * 0.1)},${f1(y)} L${f1(x + c * 0.17)},${f1(y + c * 0.24)} L${f1(x - c * 0.17)},${f1(y + c * 0.24)} Z" class="mod"/>`); }
      if (mv === 'jet' && R.sym !== 'radial' && PL.move.length) { const [x, y] = q2(PL.move[0]); mid += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * 0.3 * Math.min(1, FS[0]))}" class="seam" stroke-dasharray="4 4"/>`; }
      if (mv === 'pods') for (const s of PL.move) { const [x0, y0] = P2(s.base), [x, y] = P2(s.p.map((v, j) => v + s.d[j] * 0.38 * R.core.r)); back += `<line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x)}" y2="${f1(y)}" class="arm"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * 0.2)}" class="mod"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * 0.09)}" class="iris"/>`; }
      if (R.sym === 'radial' && (sn === 'sonar' || sn === 'lidar')) for (const s of PL.sense) { const [x, y] = q2(s); back += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * 0.34)}" class="mod"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c * 0.06)}" class="iris"/>`; }
      else if (sn === 'sonar') for (const s of PL.sense) { const [x, y] = q2(s); front += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(y - c * 0.25)}" class="arm"/><path d="M${f1(x - c * 0.34)},${f1(y - c * 0.5)} Q${f1(x)},${f1(y - c * 0.1)} ${f1(x + c * 0.34)},${f1(y - c * 0.5)}" class="mod"/><circle cx="${f1(x)}" cy="${f1(y - c * 0.42)}" r="${f1(c * 0.05)}" class="iris"/>`; }
      if (sn === 'lidar' && R.sym !== 'radial') for (const s of PL.sense) { const [x, y] = q2(s); front += `<rect x="${f1(x - c * 0.16)}" y="${f1(y - c * 0.2)}" width="${f1(c * 0.32)}" height="${f1(c * 0.2)}" class="mod"/><rect x="${f1(x - c * 0.03)}" y="${f1(y - c * 0.16)}" width="${f1(c * 0.06)}" height="${f1(c * 0.12)}" class="iris"/>`; }
      if (sn === 'heat') for (const s of PL.sense) { const [x0, y0] = q2(s), sd = x0 >= 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const x = x0 - sd * (i * 0.07 + 0.03) * c, hh = c * FS[1] * (0.36 - i * 0.03); mid += `<line x1="${f1(x)}" y1="${f1(y0 - hh)}" x2="${f1(x)}" y2="${f1(y0 + hh)}" class="vent"/>`; } }
      if (sn === 'touch') for (const s of PL.sense) { const [x, y] = q2(s); let ex, ey, cx2, cy2; if (R.sym === 'radial') { const o = Math.hypot(s.d[0], s.d[1]) || 1; ex = x + s.d[0] / o * c * 0.7; ey = y - s.d[1] / o * c * 0.7; cx2 = x + s.d[0] / o * c * 0.3; cy2 = y - s.d[1] / o * c * 0.3; } else { const sd = x >= 0 ? 1 : -1; ex = x + sd * c * 0.75; ey = y - c * 0.45; cx2 = x + sd * c * 0.3; cy2 = y - c * 0.6; } front += `<path d="M${f1(x)},${f1(y)} Q${f1(cx2)},${f1(cy2)} ${f1(ex)},${f1(ey)}" class="whisk"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="${f1(c * 0.04)}" class="iris"/>`; }
    }
    // shell plates, radial round the lens
    for (let i = 0; i < R.shell.n && !F.armour; i++) {
      const al = R.shell.a0 + i / R.shell.n * TAU, Rp = R.core.r * 1.06, th0 = R.shell.theta0 - R.shell.open * 0.25, r0 = Math.sin(th0) * Rp * S, th1 = Math.min(Math.PI / 2, th0 + R.shell.len / Rp);
      const L = (Math.sin(th1) * Rp + R.shell.open * 0.4) * S - r0, ang = -al * 180 / Math.PI;
      mid += partG(by(R.shell.part), Math.cos(al) * r0, -Math.sin(al) * r0, ang, Math.max(20, L), false, 'kit plate');
    }
    front += marks;
    // lens
    const lr = R.lens.r * S, lp = by(R.lens.part), az = (R.lens.az || 0) * Math.PI / 180, el = (R.lens.el || 0) * Math.PI / 180;
    const lx = (F.lensC[0] + Math.sin(az) * Math.cos(el) * F.lensR) * c, ly = -(F.lensC[1] + Math.sin(el) * F.lensR) * c, all = front; front = '';
    const HUDL = typeof window !== 'undefined' && window.DroneHUD && window.DroneHUD.ready && !(window.DroneHUD.asHalo(R) && R.arch && R.arch.kind !== 'none') ? window.DroneHUD : null;   // Zac's HUD rings replace the lens
    if (HUDL) front += HUDL.svgAt(HUDL.pick(R), 0, 0, lr * 1.18, o.ink || '#e6e2d8');
    else { front += `<circle r="${f1(lr * 1.18)}" class="bezel"/>`; if (R.role.sense === 'beam') front += `<circle r="${f1(lr * 0.86)}" class="mod"/>`; }
    if (lp && !HUDL) { const s = lr * 2.3 / Math.max(lp.w, lp.h); front += `<g class="kit" transform="scale(${s.toFixed(4)})" stroke-width="${(1.1 / s).toFixed(3)}">${lp.svg}</g>`; }
    if (!HUDL) front += R.lens.iris === 'slit' ? `<rect x="${f1(-lr * 0.9)}" y="${f1(-lr * 0.18)}" width="${f1(lr * 1.8)}" height="${f1(lr * 0.36)}" rx="${f1(lr * 0.18)}" class="iris"/>` : `<circle r="${f1(lr * 0.45)}" class="iris"/>`;
    front = all + `<g transform="translate(${f1(lx)} ${f1(ly)}) scale(${Math.max(0.45, Math.cos(az)).toFixed(3)} ${Math.max(0.6, Math.cos(el)).toFixed(3)})">${front}</g>`;
    const css = `<style>.kit{fill:none;stroke:${o.ink || '#e6e2d8'}}.kit path,.kit polyline,.kit polygon,.kit circle,.kit ellipse{fill:${o.fill || '#15171b'};stroke:${o.ink || '#e6e2d8'}}.plate path{fill:#1b1e23}.core{fill:#14161a;stroke:${o.ink || '#e6e2d8'};stroke-width:1.4}.seam{fill:none;stroke:#5c574e;stroke-width:1}.ring{fill:none;stroke:#1b1e23}.ringl{fill:none;stroke:${o.accent || '#d8b46a'};stroke-width:1.1}.arch{fill:none;stroke:${o.accent || '#d8b46a'};stroke-opacity:.85}.node{fill:#0f1013;stroke:${o.accent || '#d8b46a'};stroke-width:1.2}.arm{stroke:${o.ink || '#e6e2d8'};stroke-width:4;stroke-linecap:round}.bezel{fill:#0b0c0e;stroke:${o.accent || '#d8b46a'};stroke-width:1.2}.iris{fill:${o.glow || '#7ad0ff'}}.glow{fill:${o.glow || '#7ad0ff'};fill-opacity:.35}.mod{fill:#1b1e23;stroke:${o.accent || '#d8b46a'};stroke-width:1.2}.vent{stroke:${o.glow || '#7ad0ff'};stroke-width:2.2;stroke-linecap:round}.whisk{fill:none;stroke:${o.ink || '#e6e2d8'};stroke-width:1.4}.grid{stroke:#5c574e;stroke-width:.8;stroke-dasharray:2 5}.sock{fill:#0b0c0e;stroke:#8a8375;stroke-width:.9}.sockT{fill:${o.accent || '#d8b46a'};stroke:#0b0c0e;stroke-width:.9}.glassl{fill:rgba(122,208,255,.06);stroke:${o.ink || '#e6e2d8'};stroke-width:1;stroke-dasharray:5 4}</style>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-300 -300 600 600">${css}<g class="fig-g">${back}${mid}${front}</g></svg>`;
  }

  /* the bloom: a variant one or two steps from R, each step a slot of the recipe changed (a kit part, the core, the rings, the arch, a count) */
  const OPS = [
    ['lens part', (R, r, P) => { R.lens.part = pick(r, P.lens); }], ['plate part', (R, r, P) => { R.shell.part = pick(r, P.shell); if (!R.shell.n) R.shell.n = 4; }],
    ['fin part', (R, r, P) => { R.fins.part = pick(r, P.fin); if (!R.fins.n) R.fins.n = 2; }], ['claws', (R, r, P) => { R.arms.tip = pick(r, P.tip); }],
    ['body', (R, r) => { R.core.form = pick(r, Object.keys(FORMS).filter((f) => f !== R.core.form)); if (R.core.form === 'dish') R.lens.iris = 'turbine'; R.lens.iris = R.core.form === 'split' ? 'slit' : (R.lens.iris === 'slit' ? 'eye' : R.lens.iris); }],
    ['arch', (R, r) => { R.arch.kind = pick(r, ['none', 'yoke', 'halo'].filter((f) => f !== R.arch.kind)); }],
    ['rings', (R, r) => { if (R.rings.length < 3 && (r() < 0.6 || !R.rings.length)) { const i = R.rings.length; R.rings.push({ r: 1.4 + i * 0.3, tx: rr(r, 0, 90), ty: rr(r, 0, 90), w: 0.08, d: 0.13, spin: rr(r, -0.6, 0.6), nodes: pick(r, [0, 2, 3, 4]) }); } else R.rings.pop(); }],
    ['plates', (R, r) => { R.shell.n = R.shell.n ? (r() < 0.3 ? 0 : clamp(R.shell.n + pick(r, [-1, 1, 2]), 3, 7)) : pick(r, [3, 4, 5]); R.shell.open = rr(r, 0, 0.4); }],
    ['fins', (R, r) => { R.fins.n = clamp(R.fins.n + pick(r, [-2, 2, 4]), 0, 10); R.fins.len *= rr(r, 0.8, 1.3); if (R.fins.n > 2 && R.fins.at === 'side') R.fins.at = 'back'; }],
    ['arms', (R, r) => { R.arms.n = R.arms.n ? (r() < 0.4 ? 0 : clamp(R.arms.n + pick(r, [-1, 1]), 1, 4)) : 2; R.arms.len = rr(r, 1.2, 2.1); }],
    ['sense', (R, r) => { R.role.sense = pick(r, Object.keys(SENSES).filter((f) => f !== R.role.sense)); }], ['thrusters', (R, r) => { R.role.move = pick(r, Object.keys(MOVES).filter((f) => f !== R.role.move)); }],
    ['lens place', (R, r) => { R.lens.az = rr(r, -45, 45); R.lens.el = rr(r, -10, 25); }],
    ['symmetry', (R, r) => { R.sym = pick(r, SYMS.filter((f) => f !== R.sym && f !== 'free')); }],
    ['proportion', (R, r) => { R.core.r = clamp(R.core.r * rr(r, 0.85, 1.18), 0.6, 1.4); R.lens.r *= rr(r, 0.85, 1.2); }]
  ];
  function mutate(R0, seed, pool) {
    const r = rng(seed * 7717 + 3), R = JSON.parse(JSON.stringify(R0)), n = r() < 0.6 ? 1 : 2, did = [];
    for (let i = 0; i < n; i++) { const op = pick(r, OPS); op[1](R, r, pool); did.push(op[0]); }
    R.name = KINDS[R.kind].name; return { recipe: fix(R), changed: did };
  }

  // a recipe from outside (pasted, or saved by an older version): laid over a fresh roll of its kind, so every field is there
  function normalize(o, pool) {
    const R = roll(+o.seed || 1, o.kind, pool);
    if (SYMS.includes(o.sym)) R.sym = o.sym;
    for (const key of ['core', 'lens', 'shell', 'fins', 'arch', 'arms', 'role']) if (o[key] && typeof o[key] === 'object') Object.assign(R[key], o[key]);
    if (Array.isArray(o.rings)) R.rings = o.rings.filter((g) => g && isFinite(g.r)).slice(0, 3).map((g) => Object.assign({ r: 1.5, tx: 90, ty: 0, w: 0.08, d: 0.13, spin: 0.4, nodes: 2 }, g));
    for (const [role, obj, key] of [['lens', R.lens, 'part'], ['shell', R.shell, 'part'], ['fin', R.fins, 'part'], ['tip', R.arms, 'tip']]) if (!pool[role].includes(obj[key])) obj[key] = pool[role][0];
    return fix(R);
  }
  const DroneKit = { OUT, partG, mirror, KINDS, KIND_IDS, FORMS, SENSES, MOVES, GRID, WANT, SYMS, RADIAL_FORMS, symmetric, form, armour, sockets, plan, lensAt, roll, fix, svg, finSlots, rng, mutate, normalize };
  root.DroneKit = DroneKit;
  if (typeof module !== 'undefined' && module.exports) module.exports = DroneKit;
})(typeof window !== 'undefined' ? window : globalThis);
