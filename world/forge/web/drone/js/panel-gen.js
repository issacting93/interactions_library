/* Panel line generator core. Pure functions: options in, SVG string out. */
(function (root) {
'use strict';

function RNG(seed) {
  let a = seed >>> 0;
  const f = () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.chance = p => f() < p;
  return f;
}
function wpick(R, items) {
  let t = 0; for (const it of items) t += it[1];
  let r = R() * t;
  for (const it of items) { if ((r -= it[1]) < 0) return it[0]; }
  return items[0][0];
}
const n2 = v => Math.round(v * 100) / 100;
const P = (x, y) => n2(x) + ' ' + n2(y);
function hex2rgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function mix(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
function gray(v) {
  const n = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return '#' + n + n + n;
}
function vhash(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function fmt(f) {
  return f === 'square' ? [1200, 1200] : f === 'landscape' ? [1600, 900] : [900, 1600];
}
function wrap(w, h, body) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n2(w) + ' ' + n2(h) + '" width="' + n2(w) + '" height="' + n2(h) + '">' + body + '</svg>';
}

/* ---------- region engine: cell grid -> inset outlines with styled corners ---------- */

function traceRegions(grid, cols, rows) {
  const regs = new Map();
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? -1 : grid[y * cols + x];
  const VW = cols + 1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const id = grid[y * cols + x];
    if (id < 0) continue;
    let r = regs.get(id);
    if (!r) { r = { id, cells: 0, x0: x, y0: y, x1: x, y1: y, edges: new Map(), cellList: [] }; regs.set(id, r); }
    r.cells++; r.cellList.push([x, y]);
    if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
    const add = (ax, ay, bx, by) => {
      const k = ay * VW + ax; let l = r.edges.get(k);
      if (!l) { l = []; r.edges.set(k, l); }
      l.push({ bx, by, dx: bx - ax, dy: by - ay, used: false });
    };
    if (at(x, y - 1) !== id) add(x, y, x + 1, y);
    if (at(x + 1, y) !== id) add(x + 1, y, x + 1, y + 1);
    if (at(x, y + 1) !== id) add(x + 1, y + 1, x, y + 1);
    if (at(x - 1, y) !== id) add(x, y + 1, x, y);
  }
  for (const r of regs.values()) {
    r.loops = [];
    for (const [k, list] of r.edges) for (const e of list) {
      if (e.used) continue;
      const pts = [];
      let cx = k % VW, cy = Math.floor(k / VW), cur = e;
      while (!cur.used) {
        cur.used = true;
        pts.push({ x: cx, y: cy, dx: cur.dx, dy: cur.dy });
        cx = cur.bx; cy = cur.by;
        const nl = r.edges.get(cy * VW + cx);
        const rdx = -cur.dy, rdy = cur.dx;
        const nx = nl.find(n => n.dx === rdx && n.dy === rdy) ||
                   nl.find(n => n.dx === cur.dx && n.dy === cur.dy) || nl[0];
        cur = nx;
      }
      const v = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const pv = pts[(i - 1 + n) % n], p = pts[i];
        if (pv.dx !== p.dx || pv.dy !== p.dy) v.push({ x: p.x, y: p.y, ax: pv.dx, ay: pv.dy, bx: p.dx, by: p.dy });
      }
      r.loops.push(v);
    }
    delete r.edges;
  }
  return regs;
}

function regionPath(reg, c, inset, cornerFn, ox, oy) {
  let d = '';
  for (const loop of reg.loops) {
    const n = loop.length;
    const Q = loop.map(v => ({
      x: ox + v.x * c + inset * (-v.ay - v.by),
      y: oy + v.y * c + inset * (v.ax + v.bx),
      convex: (v.bx === -v.ay && v.by === v.ax), v
    }));
    for (let i = 0; i < n; i++) {
      const a = Q[i], b = Q[(i + 1) % n];
      a.len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    }
    for (let i = 0; i < n; i++) {
      const q = Q[i], prev = Q[(i - 1 + n) % n];
      const cf = cornerFn(q.v.x, q.v.y, q.convex);
      q.t = cf.t; q.s = Math.max(0, Math.min(cf.s, prev.len / 2, q.len / 2));
    }
    const seg = q => {
      const ax = q.x - q.v.ax * q.s, ay = q.y - q.v.ay * q.s;
      const bx = q.x + q.v.bx * q.s, by = q.y + q.v.by * q.s;
      if (q.s < 0.01 || q.t === 'sharp') return { a: P(q.x, q.y), mid: '', b: P(q.x, q.y) };
      if (q.t === 'round') return { a: P(ax, ay), mid: 'A' + n2(q.s) + ' ' + n2(q.s) + ' 0 0 ' + (q.convex ? 1 : 0) + ' ' + P(bx, by), b: P(bx, by) };
      return { a: P(ax, ay), mid: 'L' + P(bx, by), b: P(bx, by) };
    };
    const s0 = seg(Q[0]);
    d += 'M' + s0.b;
    for (let i = 1; i <= n; i++) { const s = seg(Q[i % n]); d += 'L' + s.a + s.mid; }
    d += 'Z';
  }
  return d;
}

function makeCorner(style, c, g, seed) {
  return (vx, vy, convex) => {
    let t = style, s;
    if (style === 'mixed') {
      if (vhash(vx, vy, seed) < 0.3) { t = 'chamfer'; s = c * [0.25, 0.35, 0.5, 1][Math.floor(vhash(vy, vx, seed + 7) * 4)]; }
      else { t = 'round'; s = c * 0.07; }
    } else if (style === 'round') s = (c - g) / 2;
    else if (style === 'chamfer') s = (c - g) * 0.32;
    else return { t: 'sharp', s: 0 };
    if (!convex) s += (t === 'round' ? g : g * 0.586);
    return { t, s };
  };
}

function worm(R, cols, rows, isFree, sx, sy, len, turnP) {
  const cells = [[sx, sy]], key = (x, y) => y * cols + x, own = new Set([key(sx, sy)]);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let d = R.int(0, 3);
  const ok = (x, y, hx, hy) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows || !isFree(x, y) || own.has(key(x, y))) return false;
    for (const [dx, dy] of D) {
      const qx = x + dx, qy = y + dy;
      if (qx === hx && qy === hy) continue;
      if (own.has(key(qx, qy))) return false;
    }
    return true;
  };
  while (cells.length < len) {
    const [hx, hy] = cells[cells.length - 1];
    let order = R.chance(turnP) ? [(d + (R.chance(0.5) ? 1 : 3)) % 4, d, (d + 2) % 4] : [d, (d + 1) % 4, (d + 3) % 4];
    if (R.chance(0.5)) { const t = order[1]; order[1] = order[2]; order[2] = t; if (order[0] !== d) { /* keep */ } }
    let moved = false;
    for (const nd of order) {
      if (nd === (d + 2) % 4) continue;
      const nx = hx + D[nd][0], ny = hy + D[nd][1];
      if (ok(nx, ny, hx, hy)) { cells.push([nx, ny]); own.add(key(nx, ny)); d = nd; moved = true; break; }
    }
    if (!moved) break;
  }
  return cells;
}

function labelComponents(grid, cols, rows, base, nextId) {
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== -1) continue;
    const id = nextId++, b = base ? base[i] : 0, stack = [i];
    grid[i] = id;
    while (stack.length) {
      const k = stack.pop(), x = k % cols, y = (k - x) / cols;
      for (const [dx, dy] of D) {
        const qx = x + dx, qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= cols || qy >= rows) continue;
        const q = qy * cols + qx;
        if (grid[q] === -1 && (!base || base[q] === b)) { grid[q] = id; stack.push(q); }
      }
    }
  }
  return nextId;
}

/* ---------- 1. Cards: chamfered cut lines on 1:2 panels ---------- */

function cardSpec(R, cx) {
  let lines = [], closed = [];
  const prim = wpick(R, [['split', 3], ['corner', 2], ['diag', 1.5], ['inset', 2.2], ['frame', 1.2]]);
  if (prim === 'split') {
    let x = R.int(2, 6), y = R.int(2, 7);
    const p = [[x, 0], [x, y]];
    const jogs = 1 + (R.chance(cx * 0.7) ? 1 : 0);
    for (let j = 0; j < jogs; j++) {
      const opts = [-3, -2, -1, 1, 2, 3].filter(d => x + d >= 1 && x + d <= 7 && y + Math.abs(d) <= 14);
      if (!opts.length) break;
      const dx = R.pick(opts);
      x += dx; y += Math.abs(dx); p.push([x, y]);
      if (j < jogs - 1) { const ny = y + R.int(1, 3); if (ny > 12) break; y = ny; p.push([x, y]); }
    }
    p.push([x, 16]);
    lines.push(p);
    const side = p.every(q => q[0] < 4) ? -1 : p.every(q => q[0] > 4) ? 1 : 0;
    if (side !== 0 && R.chance(0.55)) lines.push(p.map(q => [8 - q[0], q[1]]));
    else if (R.chance(0.15 + 0.3 * cx)) {
      const s = R.pick([-1, 1]);
      if (p.every(q => q[0] + s >= 1 && q[0] + s <= 7)) lines.push(p.map(q => [q[0] + s, q[1]]));
    }
  } else if (prim === 'corner') {
    const x = R.int(2, 6), side = R.pick([-1, 1]), y = R.int(1, 8);
    const maxd = side < 0 ? x : 8 - x, d = R.int(1, maxd), edge = side < 0 ? 0 : 8;
    const p = [[x, 0], [x, y], [x + side * d, y + d]];
    if (x + side * d !== edge) p.push([edge, y + d]);
    lines.push(p);
    if ((x - 4) * side > 0 && R.chance(0.5)) lines.push(p.map(q => [8 - q[0], q[1]]));
  } else if (prim === 'diag') {
    const ya = R.int(2, 8), xa = R.int(1, 4), d = R.int(2, 7 - xa);
    const p = [[0, ya], [xa, ya], [xa + d, ya + d]];
    if (xa + d < 8) p.push([8, ya + d]);
    lines.push(p);
    const k = R.int(2, 4);
    if (R.chance(0.3 + 0.3 * cx) && ya + d + k <= 15) lines.push(p.map(q => [q[0], q[1] + k]));
  } else if (prim === 'inset') {
    const x1 = 8 - R.int(1, 2), y0 = R.int(1, 4), y1 = 16 - R.int(1, 4);
    const ch = () => R.chance(0.5) ? R.int(1, 2) : 0;
    if (R.chance(0.3)) {
      const c1 = ch(), c2 = ch();
      lines.push([[0, y0], [x1 - c1, y0], [x1, y0 + c1], [x1, y1 - c2], [x1 - c2, y1], [0, y1]]);
    } else {
      const x0 = R.int(1, 2), c = [ch(), ch(), ch(), ch()], pts = [];
      if (c[0]) pts.push([x0, y0 + c[0]], [x0 + c[0], y0]); else pts.push([x0, y0]);
      if (c[1]) pts.push([x1 - c[1], y0], [x1, y0 + c[1]]); else pts.push([x1, y0]);
      if (c[2]) pts.push([x1, y1 - c[2]], [x1 - c[2], y1]); else pts.push([x1, y1]);
      if (c[3]) pts.push([x0 + c[3], y1], [x0, y1 - c[3]]); else pts.push([x0, y1]);
      closed.push(pts);
      if (R.chance(0.4)) lines.push([[4, 0], [4, y0]]);
      if (R.chance(0.4)) lines.push([[4, y1], [4, 16]]);
    }
  } else {
    const a = R.int(1, 3), b = R.int(1, 3), c = R.int(1, 3);
    lines.push([[0, a], [8, a]], [[0, 16 - b], [8, 16 - b]]);
    if (R.chance(0.75)) lines.push([[c, a], [c, 16 - b]], [[8 - c, a], [8 - c, 16 - b]]);
    if (R.chance(0.3 + 0.4 * cx)) lines.push([[0, 16 - b - 1], [8, 16 - b - 1]]);
  }
  if (prim !== 'frame' && prim !== 'inset' && R.chance(0.1 + 0.35 * cx)) {
    const y = R.pick([1, 2, 14, 15]);
    lines.push([[0, y], [8, y]]);
  }
  const fv = R.chance(0.5), fh = R.chance(0.5);
  const tf = q => [fh ? 8 - q[0] : q[0], fv ? 16 - q[1] : q[1]];
  lines = lines.map(l => l.map(tf)); closed = closed.map(l => l.map(tf));

  // sample points for collision checks
  const samples = [];
  const sampleLine = (l, close) => {
    const m = close ? l.length : l.length - 1;
    for (let i = 0; i < m; i++) {
      const a = l[i], b = l[(i + 1) % l.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(len / 0.25));
      for (let j = 0; j <= k; j++) samples.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    }
  };
  lines.forEach(l => sampleLine(l, false)); closed.forEach(l => sampleLine(l, true));
  const slots = [], dashes = [];
  let nd = (R.chance(0.3 + 0.5 * cx) ? 1 : 0) + (R.chance(cx * 0.4) ? 1 : 0);
  for (let i = 0; i < nd; i++) {
    for (let t = 0; t < 14; t++) {
      const kind = R.chance(0.55) ? 'slot' : 'dash';
      const horiz = R.chance(0.6);
      const w = kind === 'slot' ? (horiz ? R.int(2, 3) : 0.8) : (horiz ? 2 : 0.01);
      const h = kind === 'slot' ? (horiz ? 0.8 : 2) : (horiz ? 0.01 : 2);
      const x = 1 + R() * (6 - w), y = 1 + R() * (14 - h), m = 0.55;
      if (samples.some(s => s[0] > x - m && s[0] < x + w + m && s[1] > y - m && s[1] < y + h + m)) continue;
      if (kind === 'slot') slots.push({ x, y, w, h }); else dashes.push({ x1: x, y1: y, x2: x + (horiz ? w : 0), y2: y + (horiz ? 0 : h) });
      for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) samples.push([x + w * a / 4, y + h * b / 4]);
      break;
    }
  }
  return { lines, closed, slots, dashes };
}

function genCards(o) {
  const cw = 100, chh = 200, sp = 56, u = cw / 8;
  const W = o.cols * cw + (o.cols + 1) * sp, H = o.rows * chh + (o.rows + 1) * sp;
  let body = '<rect width="' + W + '" height="' + H + '" fill="' + o.paper + '"/>';
  const blocks = [];
  for (let r = 0; r < o.rows; r++) for (let c = 0; c < o.cols; c++) {
    const i = r * o.cols + c, R = RNG(o.seed * 7919 + i * 104729 + 11);
    const ox = sp + c * (cw + sp), oy = sp + r * (chh + sp);
    blocks.push({ x: ox, y: oy, w: cw, h: chh });
    const s = cardSpec(R, o.complexity);
    const useAcc = R.chance(o.accentAmt);
    const dcol = useAcc ? o.accent : o.ink;
    let g = '<g fill="none" stroke="' + o.ink + '" stroke-width="' + o.weight + '" stroke-linejoin="miter" stroke-linecap="butt">';
    const pt = q => P(ox + q[0] * u, oy + q[1] * u);
    for (const l of s.lines) g += '<path d="M' + l.map(pt).join('L') + '"/>';
    for (const l of s.closed) g += '<path d="M' + l.map(pt).join('L') + 'Z"/>';
    for (const k of s.slots) g += '<rect x="' + n2(ox + k.x * u) + '" y="' + n2(oy + k.y * u) + '" width="' + n2(k.w * u) + '" height="' + n2(k.h * u) + '" stroke="' + dcol + '"/>';
    for (const k of s.dashes) g += '<path d="M' + P(ox + k.x1 * u, oy + k.y1 * u) + 'L' + P(ox + k.x2 * u, oy + k.y2 * u) + '" stroke="' + dcol + '" stroke-width="' + n2(o.weight * 2.2) + '"/>';
    if (!o.relief) g += '<rect x="' + ox + '" y="' + oy + '" width="' + cw + '" height="' + chh + '" stroke-width="' + n2(o.weight * 1.5) + '"/>';
    body += g + '</g>';
  }
  return { svg: wrap(W, H, body), w: W, h: H, blocks };
}

/* ---------- 2. Tiles: rounded glyph tiles ---------- */

function genTiles(o) {
  const c = 40, N = o.n, T = N * c, g = o.gap * c, pad = c * 0.75;
  const W = o.cols * T + 2 * pad, H = o.rows * T + 2 * pad;
  let body = '<rect width="' + W + '" height="' + H + '" fill="' + o.paper + '"/>';
  const blocks = [];
  for (let r = 0; r < o.rows; r++) for (let q = 0; q < o.cols; q++) {
    const ti = r * o.cols + q, R = RNG(o.seed * 7919 + ti * 104729 + 23);
    const ox = pad + q * T, oy = pad + r * T;
    blocks.push({ x: ox, y: oy, w: T, h: T });
    const grid = new Int32Array(N * N).fill(-1);
    const free = (x, y) => grid[y * N + x] === -1;
    let id = 0;
    const dens = o.density * (0.2 + R() * 1.7);
    const nf = Math.round(dens * N * N / 6.5);
    for (let k = 0; k < nf; k++) {
      let x = R.int(0, N - 1), y = R.int(0, N - 1);
      const t = R();
      if (t < 0.45) {
        if (R.chance(0.6)) { if (R.chance(0.5)) x = R.pick([0, N - 1]); else y = R.pick([0, N - 1]); }
        if (free(x, y)) grid[y * N + x] = id++;
      } else {
        if (!free(x, y)) continue;
        const cells = worm(R, N, N, free, x, y, t < 0.65 ? R.int(2, 3) : R.int(3, N + 3), t < 0.65 ? 0 : 0.35);
        if (cells.length < 2) continue;
        for (const [cx, cy] of cells) grid[cy * N + cx] = id;
        id++;
      }
    }
    const nFeat = id;
    labelComponents(grid, N, N, null, id);
    const regs = traceRegions(grid, N, N);
    const cf = makeCorner(o.corner, c, g, o.seed + ti * 13);
    for (const reg of regs.values()) {
      const d = regionPath(reg, c, g / 2, cf, ox, oy);
      const col = (reg.id < nFeat && R.chance(o.accentAmt)) ? o.accent : o.ink;
      if (o.fill === 'solid') body += '<path d="' + d + '" fill="' + col + '" fill-rule="evenodd"/>';
      else body += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + o.weight + '" stroke-linejoin="round"/>';
    }
  }
  return { svg: wrap(W, H, body), w: W, h: H, blocks };
}

/* ---------- 3. Poster: bundles of parallel 45-degree bands ---------- */

function lanePath(pts, off, R0, trunc) {
  const n = pts.length, dirs = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy);
    dirs.push([dx / l, dy / l]);
  }
  const V = [];
  for (let i = 0; i < n; i++) {
    const a = dirs[i - 1], b = dirs[i];
    if (!a || !b) { const dd = a || b; V.push({ x: pts[i][0] + off * dd[1], y: pts[i][1] - off * dd[0] }); continue; }
    const na = [a[1], -a[0]], nb = [b[1], -b[0]];
    const k = off / (1 + na[0] * nb[0] + na[1] * nb[1]);
    const right = (a[0] * b[1] - a[1] * b[0]) > 0;
    const rad = Math.max(0.01, right ? R0 + off : R0 - off);
    V.push({ x: pts[i][0] + k * (na[0] + nb[0]), y: pts[i][1] + k * (na[1] + nb[1]), a, b, t: rad * 0.41421, rad, sw: right ? 1 : 0 });
  }
  let start = 0, end = n - 1, first = V[0], last = V[n - 1];
  if (trunc) {
    const A = V[trunc.k], B = V[trunc.k + 1];
    const Q = { x: A.x + (B.x - A.x) * trunc.f, y: A.y + (B.y - A.y) * trunc.f };
    if (trunc.head) { first = Q; start = trunc.k; } else { last = Q; end = trunc.k + 1; }
  }
  let d = 'M' + P(first.x, first.y);
  for (let i = start + 1; i < end; i++) {
    const c = V[i];
    d += 'L' + P(c.x - c.a[0] * c.t, c.y - c.a[1] * c.t) + 'A' + n2(c.rad) + ' ' + n2(c.rad) + ' 0 0 ' + c.sw + ' ' + P(c.x + c.b[0] * c.t, c.y + c.b[1] * c.t);
  }
  return d + 'L' + P(last.x, last.y);
}

function genPoster(o) {
  const [W, H] = fmt(o.format), R = RNG(o.seed * 17 + 3), u = W / o.scale, S = Math.SQRT1_2;
  const DIRS = [[1, 0], [S, S], [0, 1], [-S, S], [-1, 0], [-S, -S], [0, -1], [S, -S]];
  let body = '<defs><clipPath id="pc"><rect width="' + W + '" height="' + H + '"/></clipPath></defs>' +
    '<rect width="' + W + '" height="' + H + '" fill="' + o.paper + '"/><g clip-path="url(#pc)" fill="none" stroke-linecap="round">';
  for (let b = 0; b < o.bundles; b++) {
    const items = [], nl = R.int(3, 6);
    let pos = 0;
    for (let i = 0; i < nl; i++) {
      const w = R.pick([1, 1.5, 2.5, 4, 6]) * u;
      items.push({ o: pos + w / 2, w, col: o.ink, kind: 'band' }); pos += w;
      if (i < nl - 1) {
        const g = R.pick([0.6, 0.9, 1.4]) * u;
        if (R.chance(o.accentAmt * 0.8)) { const gw = Math.max(g, 1.5 * u); items.push({ o: pos + gw / 2, w: 0.24 * u, col: o.accent, kind: 'acc' }); pos += gw; }
        else pos += g;
      }
    }
    const half = pos / 2;
    items.forEach(it => { it.o -= half; });
    for (const it of items.slice()) {
      if (it.kind === 'band' && it.w >= 2.5 * u && R.chance(0.45)) items.push({ o: it.o + R.pick([-1, 1]) * it.w * 0.25, w: 0.17 * u, col: o.paper, kind: 'inl', parent: it });
    }
    const R0 = half + u * (0.6 + o.round * 5), maxR = R0 + half, minSeg = 2 * 0.4143 * maxR + u;
    const edge = R.int(0, 3), M = half + 2 * u;
    let p, main;
    if (edge === 0) { p = [W * (0.1 + 0.8 * R()), -M]; main = R.pick([1, 2, 3]); }
    else if (edge === 1) { p = [-M, H * (0.1 + 0.8 * R())]; main = R.pick([7, 0, 1]); }
    else if (edge === 2) { p = [W + M, H * (0.1 + 0.8 * R())]; main = R.pick([3, 4, 5]); }
    else { p = [W * (0.1 + 0.8 * R()), H + M]; main = R.pick([5, 6, 7]); }
    let d = main, cur = p.slice();
    const pts = [[p[0] - DIRS[d][0] * M * 2, p[1] - DIRS[d][1] * M * 2]];
    const nseg = R.int(3, 6);
    for (let s = 0; s < nseg; s++) {
      const len = minSeg + R() * Math.min(W, H) * 0.35 + (s === 0 ? M * 2 : 0);
      const from = s === 0 ? pts[0] : cur;
      cur = [from[0] + DIRS[d][0] * len, from[1] + DIRS[d][1] * len];
      pts.push(cur.slice());
      const opts = [-1, 1].filter(t => { const nd = ((d + t) % 8 + 8) % 8, diff = ((nd - main) % 8 + 8) % 8; return diff <= 1 || diff >= 7; });
      d = ((d + R.pick(opts)) % 8 + 8) % 8;
    }
    pts.push([cur[0] + DIRS[d][0] * (W + H) * 1.5, cur[1] + DIRS[d][1] * (W + H) * 1.5]);
    if (b > 0) body += '<path d="' + lanePath(pts, 0, R0) + '" stroke="' + o.paper + '" stroke-width="' + n2(pos + 1.6 * u) + '" stroke-linecap="butt"/>';
    for (const it of items) {
      let trunc = null;
      if (it.kind === 'band' && R.chance(0.28)) { trunc = { k: R.int(1, pts.length - 3), f: 0.35 + R() * 0.3, head: R.chance(0.5) }; it.trunc = trunc; }
      if (it.kind === 'inl') trunc = it.parent.trunc || null;
      body += '<path d="' + lanePath(pts, it.o, R0, trunc) + '" stroke="' + it.col + '" stroke-width="' + n2(it.w) + '"/>';
    }
  }
  body += '</g>';
  return { svg: wrap(W, H, body), w: W, h: H, blocks: [{ x: 0, y: 0, w: W, h: H }] };
}

/* ---------- 4. Plate: bevelled hull plating ---------- */

function genPlate(o) {
  const [W0, H0] = fmt(o.format), R = RNG(o.seed * 31 + 5);
  const cols = o.res, c = W0 / cols, rows = Math.max(4, Math.round(H0 / c)), W = W0, H = rows * c;
  const g = o.gap * c, rel = !!o.relief;
  const base = new Int32Array(cols * rows);
  let nb = 0;
  const target = cols * rows / (3 + o.split * 45);
  (function split(x, y, w, h) {
    const canV = w >= 4, canH = h >= 4;
    if ((!canV && !canH) || (w * h <= target && R.chance(0.8))) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) base[j * cols + i] = nb;
      nb++; return;
    }
    if (canV && (!canH || w * (0.6 + R() * 0.8) > h)) { const k = R.int(2, w - 2); split(x, y, k, h); split(x + k, y, w - k, h); }
    else { const k = R.int(2, h - 2); split(x, y, w, k); split(x, y + k, w, h - k); }
  })(0, 0, cols, rows);

  const grid = new Int32Array(cols * rows).fill(-1);
  const free = (x, y) => grid[y * cols + x] === -1;
  const kinds = new Map();
  let id = 0;
  const nf = Math.round(o.density * cols * rows / 40);
  for (let k = 0; k < nf; k++) {
    const x = R.int(0, cols - 1), y = R.int(0, rows - 1);
    if (!free(x, y)) continue;
    const pipe = R.chance(0.5);
    const cells = worm(R, cols, rows, free, x, y, pipe ? R.int(6, rows) : R.int(2, 5), pipe ? 0.14 : 0);
    if (cells.length < (pipe ? 4 : 2)) continue;
    for (const [cx, cy] of cells) grid[cy * cols + cx] = id;
    kinds.set(id, { kind: pipe ? 'pipe' : 'bar', cells });
    id++;
  }
  labelComponents(grid, cols, rows, base, id);
  const regs = traceRegions(grid, cols, rows);
  const cf = makeCorner(o.corner, c, g, o.seed);

  const panel = mix(o.paper, o.ink, 0.13), groove = mix(o.paper, o.ink, 0.82);
  const bv = Math.max(1, c * 0.035);
  let body = '<rect width="' + n2(W) + '" height="' + n2(H) + '" fill="' + (rel ? '#000000' : groove) + '"/>';
  const raised = (d, tone, level, inv) => {
    if (rel) return '<path d="' + d + '" fill="' + gray(level) + '" fill-rule="evenodd"/>';
    const hi = mix(tone, '#ffffff', 0.75), sh = mix(tone, o.ink, 0.5);
    return '<path d="' + d + '" fill="' + (inv ? sh : hi) + '" fill-rule="evenodd" transform="translate(' + (-bv) + ' ' + (-bv) + ')"/>' +
      '<path d="' + d + '" fill="' + (inv ? hi : sh) + '" fill-rule="evenodd" transform="translate(' + bv + ' ' + bv + ')"/>' +
      '<path d="' + d + '" fill="' + tone + '" fill-rule="evenodd"/>';
  };
  let details = '';
  for (const reg of regs.values()) {
    const d = regionPath(reg, c, g / 2, cf, 0, 0);
    const k = kinds.get(reg.id);
    if (k && k.kind === 'pipe') {
      body += raised(d, mix(panel, o.ink, 0.38), 0.3, true);
      const line = 'M' + k.cells.map(q => P((q[0] + 0.5) * c, (q[1] + 0.5) * c)).join('L');
      const tw = (c - g) * 0.58;
      if (rel) details += '<path d="' + line + '" fill="none" stroke="' + gray(0.72) + '" stroke-width="' + n2(tw) + '" stroke-linejoin="round"/>';
      else details += '<g fill="none" stroke-linejoin="round"><path d="' + line + '" stroke="' + mix(panel, o.ink, 0.7) + '" stroke-width="' + n2(tw + bv * 2) + '"/>' +
        '<path d="' + line + '" stroke="' + mix(panel, o.ink, 0.22) + '" stroke-width="' + n2(tw) + '"/>' +
        '<path d="' + line + '" stroke="' + mix(panel, '#ffffff', 0.55) + '" stroke-width="' + n2(tw * 0.22) + '" transform="translate(' + n2(-tw * 0.18) + ' ' + n2(-tw * 0.18) + ')"/></g>';
      continue;
    }
    if (k && k.kind === 'bar') {
      const acc = !rel && R.chance(o.accentAmt);
      body += raised(d, acc ? o.accent : mix(panel, '#ffffff', 0.35), 1, false);
      continue;
    }
    const recessed = R.chance(0.12);
    const L = recessed ? 0.42 : R.pick([0.62, 0.74, 0.86, 1]);
    const tone = mix(panel, o.ink, (1 - L) * 0.28);
    body += raised(d, tone, L, recessed);
    if (reg.cells < 3) continue;
    const own = new Set(reg.cellList.map(q => q[1] * cols + q[0])), used = new Set();
    const tries = Math.round(reg.cells / 4 * (0.15 + o.detail * 1.3));
    for (let t = 0; t < tries; t++) {
      const [sw, sh] = R.pick([[1, 2], [2, 1], [1, 3], [3, 1], [2, 2], [1, 1], [1, 1]]);
      const [sx, sy] = R.pick(reg.cellList);
      let okk = true;
      for (let j = 0; j < sh && okk; j++) for (let i = 0; i < sw; i++) {
        const q = (sy + j) * cols + sx + i;
        if (sx + i >= cols || !own.has(q) || used.has(q)) { okk = false; break; }
      }
      if (!okk) continue;
      for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) used.add((sy + j) * cols + sx + i);
      const m = g / 2 + c * 0.2;
      const rx = sx * c + m, ry = sy * c + m, rw = sw * c - 2 * m, rh = sh * c - 2 * m;
      const dark = rel ? gray(L * 0.25) : groove, lite = rel ? gray(Math.min(1, L + 0.14)) : mix(tone, '#ffffff', 0.6);
      const type = wpick(R, [['vents', 3], ['holes', 2], ['rivets', 2], ['plate', 2], ['mark', rel ? 0 : o.accentAmt * 5]]);
      if (type === 'vents') {
        const horiz = rw >= rh, span = horiz ? rw : rh, pitch = c * 0.2, cnt = Math.max(2, Math.floor(span / pitch));
        for (let i = 0; i < cnt; i++) {
          const off = (i + 0.5) * span / cnt - c * 0.04;
          details += horiz
            ? '<rect x="' + n2(rx + off) + '" y="' + n2(ry) + '" width="' + n2(c * 0.08) + '" height="' + n2(rh) + '" rx="' + n2(c * 0.04) + '" fill="' + dark + '"/>'
            : '<rect x="' + n2(rx) + '" y="' + n2(ry + off) + '" width="' + n2(rw) + '" height="' + n2(c * 0.08) + '" rx="' + n2(c * 0.04) + '" fill="' + dark + '"/>';
        }
      } else if (type === 'holes') {
        const pitch = c * 0.24, nx = Math.max(1, Math.floor(rw / pitch)), ny = Math.max(1, Math.floor(rh / pitch));
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
          details += '<circle cx="' + n2(rx + (i + 0.5) * rw / nx) + '" cy="' + n2(ry + (j + 0.5) * rh / ny) + '" r="' + n2(c * 0.05) + '" fill="' + dark + '"/>';
      } else if (type === 'rivets') {
        for (const [px, py] of [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]])
          details += (rel ? '' : '<circle cx="' + n2(px + bv * 0.6) + '" cy="' + n2(py + bv * 0.6) + '" r="' + n2(c * 0.06) + '" fill="' + mix(tone, o.ink, 0.5) + '"/>') +
            '<circle cx="' + n2(px) + '" cy="' + n2(py) + '" r="' + n2(c * 0.06) + '" fill="' + lite + '"/>';
      } else if (type === 'plate') {
        const rr = c * 0.08, pd = 'M' + P(rx + rr, ry) + 'H' + n2(rx + rw - rr) + 'L' + P(rx + rw, ry + rr) + 'V' + n2(ry + rh - rr) + 'L' + P(rx + rw - rr, ry + rh) + 'H' + n2(rx + rr) + 'L' + P(rx, ry + rh - rr) + 'V' + n2(ry + rr) + 'Z';
        details += raised(pd, mix(tone, '#ffffff', 0.25), Math.min(1, L + 0.14), false);
      } else {
        details += '<rect x="' + n2(rx) + '" y="' + n2(ry) + '" width="' + n2(rw) + '" height="' + n2(Math.min(rh, c * 0.16)) + '" fill="' + o.accent + '"/>';
      }
    }
  }
  return { svg: wrap(W, H, body + details), w: W, h: H, blocks: [{ x: 0, y: 0, w: W, h: H }] };
}

function generate(mode, o) {
  o = Object.assign({}, o);
  if (o.relief) { o.paper = '#ffffff'; o.ink = '#000000'; o.accent = '#000000'; }
  if (mode === 'cards') return genCards(o);
  if (mode === 'tiles') return genTiles(o);
  if (mode === 'poster') return genPoster(o);
  return genPlate(o);
}

root.PanelGen = { generate };
})(typeof window !== 'undefined' ? window : globalThis);
