/* PartKit: new fins, plates and claws built ON the kit's own drawings, not on invented shapes.
   A part is made in three reads, the way hard-surface design is taught (primary / secondary / tertiary; detail next to rest):
     1 primary   - a kit outline (kit-hosts.json: every creature-kit outline, turned root-to-tip on a 0..100 frame), reduced to its big facets
     2 secondary - the kit's two dialects: the creature sweep as drawn, or the HUD kit's octilinear cut (edges at 0/45/90, corners cut at 45)
                   plus ONE edge event in ONE zone: hook notches (big, medium, small), a round bite, or a stepped recess
     3 tertiary  - in the same zone only: a row of 45-degree slashes, the host's own negative space, bolts; an inset line that follows the form;
                   one panel split on a 30/70 line. Everywhere else is left to rest.
   Classic script -> window.PartKit. Needs PartGen (rng, area, chamfer, bounds, mirrorHalf). */
(function (root) {
  'use strict';
  const PG = root.PartGen || (typeof require !== 'undefined' ? require('./part-gen.js') : null);
  let HOSTS = [], BY = { fin: [], plate: [], claw: [] };
  const ZONES = ['root', 'mid', 'tip'], EDGES = ['none', 'notches', 'bite', 'recess'], CUTS = ['none', 'slashes', 'kit holes', 'bolts'], ZR = { root: [6, 38], mid: [32, 68], tip: [58, 92] };

  function init(hosts) {
    HOSTS = hosts || []; BY = { fin: [], plate: [], claw: [] };
    HOSTS.forEach((h, i) => { if (h.asp >= 0.22 && h.asp < 0.75 && h.sym < 0.6) BY.fin.push(i); if (h.asp >= 0.3 && h.asp <= 1.1) BY.plate.push(i); if (h.asp < 0.36 && h.sym < 0.6) BY.claw.push(i); });
    return { fin: BY.fin.length, plate: BY.plate.length, claw: BY.claw.length };
  }
  const ready = () => HOSTS.length > 0;

  /* ---- geometry ---- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (v) => Math.hypot(v[0], v[1]);
  function inside(pt, P) { let c = false; const x = pt[0], y = pt[1]; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function segD(p, a, b) { const d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1] || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); }
  function edgeD(p, P) { let m = 1e9; for (let i = 0; i < P.length; i++) m = Math.min(m, segD(p, P[i], P[(i + 1) % P.length])); return m; }
  const deep = (p, P, m) => inside(p, P) && edgeD(p, P) >= m;
  function cross(a, b, c, d) { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d); return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9)); }
  function simple(P) { const n = P.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (cross(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return false; } return true; }
  function tidy(P, eps) { let Q = P.filter((q, i) => len(sub(q, P[(i + P.length - 1) % P.length])) > 0.05); let ch = true; while (ch && Q.length > 4) { ch = false; for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length]; if (segD(b, a, c) < (eps || 0.08)) { Q.splice(i, 1); ch = true; break; } } } return Q; }
  function rdp(P, eps) { if (P.length < 3) return P.slice(); const a = P[0], b = P[P.length - 1]; let dm = 0, k = 0; for (let j = 1; j < P.length - 1; j++) { const dd = segD(P[j], a, b); if (dd > dm) { dm = dd; k = j; } } return dm > eps ? rdp(P.slice(0, k + 1), eps).slice(0, -1).concat(rdp(P.slice(k), eps)) : [a, b]; }
  function rdpClosed(P, eps) { let j = 0, m = 0; for (let i = 1; i < P.length; i++) { const dd = len(sub(P[i], P[0])); if (dd > m) { m = dd; j = i; } } return rdp(P.slice(0, j + 1), eps).slice(0, -1).concat(rdp(P.slice(j).concat([P[0]]), eps).slice(0, -1)); }

  /* ---- the HUD dialect: every edge at 0, 45 or 90 degrees (the HUD kit: 79% of its line length lies on those) ---- */
  function octilinear(P, g, amount, R) {
    const S = tidy(P.map(([x, y]) => [Math.round(x / g) * g, Math.round(y / g) * g]), 0.01); if (S.length < 4) return P;
    const out = [];
    for (let i = 0; i < S.length; i++) {
      const a = S[i], b = S[(i + 1) % S.length], dx = b[0] - a[0], dy = b[1] - a[1], ax = Math.abs(dx), ay = Math.abs(dy); out.push(a);
      if (ax < 1e-6 || ay < 1e-6 || Math.abs(ax - ay) < 1e-6 || R() > amount) continue;
      const m = Math.min(ax, ay), sx = Math.sign(dx), sy = Math.sign(dy), straightFirst = [a[0] + sx * (ax - m), a[1] + sy * (ay - m)], diagFirst = [a[0] + sx * m, a[1] + sy * m];
      out.push(R() < 0.6 ? straightFirst : diagFirst);
    }
    const T = tidy(out, 0.01); return T.length >= 4 && simple(T) ? T : S.length >= 4 && simple(S) ? S : P;
  }

  /* ---- one edge event, in one zone: put on the longest edge whose middle lies in the zone ---- */
  function pickEdge(P, zone, minLen) { const [z0, z1] = ZR[zone]; let best = -1, bl = minLen; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], mx = (a[0] + b[0]) / 2, l = len(sub(b, a)); if (mx >= z0 && mx <= z1 && l > bl) { bl = l; best = i; } } return best; }
  function edgeEvent(P, kind, zone, size, R) {
    const i = pickEdge(P, zone, kind === 'notches' ? 22 : 16); if (i < 0) return P;
    const a = P[i], b = P[(i + 1) % P.length], L = len(sub(b, a)), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]], at = (t, h) => [a[0] + d[0] * t + n[0] * h, a[1] + d[1] * t + n[1] * h], ins = [];
    if (kind === 'notches') {                                  // hook notches: big, medium, small, bunched, the rest of the edge left clean
      const sizes = [1, 0.62, 0.38].map((k) => k * size), total = sizes.reduce((s, v) => s + v * 1.9, 0), fromTip = d[0] < 0; let t = fromTip ? L * 0.1 : Math.max(L * 0.1, L * 0.9 - total);
      if (total > L * 0.8) return P;
      (fromTip ? sizes : sizes.slice().reverse()).forEach((s) => { ins.push(at(t, 0), at(t + s * 0.35, s), at(t + s * 1.5, 0)); t += s * 1.9; });
    } else if (kind === 'bite') {                              // the HUD brackets' round bite
      const r = Math.min(size * 0.9, L * 0.22), c = L * (0.35 + R() * 0.3); for (let k = 0; k <= 8; k++) { const th = Math.PI * k / 8; ins.push(at(c - Math.cos(th) * r, Math.sin(th) * r)); }
    } else if (kind === 'recess') {                            // a stepped recess with 45-degree ends (the HUD joggle)
      const s = Math.min(size * 0.7, L * 0.14), t0 = L * (0.22 + R() * 0.1), t1 = L * (0.62 + R() * 0.16); ins.push(at(t0, 0), at(t0 + s, s), at(t1 - s, s), at(t1, 0));
    }
    const Q = P.slice(0, i + 1).concat(ins, P.slice(i + 1)); return simple(Q) && ins.every((q) => edgeD(q, P) < size * 1.6) ? Q : P;
  }

  /* ---- interior detail, kept to the zone ---- */
  function slashes(P, zone, size, R) {                         // a row of equal 45-degree parallelograms, as in the HUD kit
    const [z0, z1] = ZR[zone], w = size * 0.55, h = size * 1.5, gap = size * 0.5, sk = h, n = 3;
    for (let tries = 0; tries < 60; tries++) {
      const cx = z0 + R() * (z1 - z0), b = PG.bounds(P), cy = b.y0 + (0.2 + R() * 0.6) * (b.y1 - b.y0), out = []; let ok = true;
      for (let k = 0; k < n && ok; k++) { const x = cx + (k - (n - 1) / 2) * (w + gap), q = [[x - w / 2 - sk / 2, cy - h / 2], [x + w / 2 - sk / 2, cy - h / 2], [x + w / 2 + sk / 2, cy + h / 2], [x - w / 2 + sk / 2, cy + h / 2]]; if (!q.every((p) => deep(p, P, 2.5))) ok = false; out.push(q); }
      if (ok) return out;
    }
    return [];
  }
  function bolts(P, zone, R) { const [z0, z1] = ZR[zone], out = []; for (let tries = 0; tries < 80 && out.length < 2; tries++) { const b = PG.bounds(P), c = [z0 + R() * (z1 - z0), b.y0 + R() * (b.y1 - b.y0)], r = 1.6; if (!deep(c, P, r + 2.5) || out.some((o) => len(sub(o.c, c)) < 9)) continue; const q = []; for (let k = 0; k < 8; k++) q.push([c[0] + Math.cos(k * Math.PI / 4) * r, c[1] + Math.sin(k * Math.PI / 4) * r]); out.push({ c, q }); } return out.map((o) => o.q); }
  function insetLine(P, k) { const b = PG.bounds(P), c = [0, 0]; P.forEach((q) => { c[0] += q[0] / P.length; c[1] += q[1] / P.length; }); if (!inside(c, P)) return null; const Q = P.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]); if (!Q.every((q) => deep(q, P, 1.2))) return null; return Q.concat([Q[0]]); }
  function splitLine(P, x, R) { const ys = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] - x) * (b[0] - x) < 0) ys.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } if (ys.length !== 2) return null; ys.sort((p, q) => p - q); const y0 = ys[0] + 1.2, y1 = ys[1] - 1.2, h = y1 - y0; if (h < 8) return null; const j = Math.min(4, h * 0.2), ym = y0 + h * (0.4 + R() * 0.2); return [[x, y0], [x, ym - j / 2], [x + j, ym + j / 2], [x + j, y1]].filter((q, i, A) => i === 0 || i === A.length - 1 || deep(q, P, 0.8)); }

  /* ---- make ---- */
  function defaults(kind, R) {
    const pick = (A) => A[Math.floor(R() * A.length)], pool = BY[kind];
    return { host: pool.length ? pool[Math.floor(R() * pool.length)] : 0, facets: 1.2 + R() * 3.2, hud: R() < 0.4 ? 0 : R() < 0.5 ? 0.5 : 1, grid: pick([5, 5, 7.5, 10]), chamfer: R() < 0.7 ? 1.5 + R() * 3 : 0,
      zone: pick(kind === 'claw' ? ['root', 'mid'] : ZONES), edge: pick(kind === 'plate' ? ['none', 'bite', 'recess', 'recess'] : ['notches', 'notches', 'bite', 'recess', 'none']), size: 5 + R() * 5,
      cut: pick(kind === 'claw' ? ['none', 'none', 'bolts'] : ['slashes', 'slashes', 'kit holes', 'bolts', 'none']), inset: R() < 0.35, split: R() < 0.5, mirror: kind === 'plate', width: 1 };
  }
  function make(kind, seed, over) {
    if (!ready()) return PG[kind](seed, {});
    const R0 = PG.rng((seed * 2654435761 + (kind === 'fin' ? 11 : kind === 'plate' ? 23 : 37)) >>> 0), p = Object.assign(defaults(kind, R0), over || {});
    for (let attempt = 0; attempt < 6; attempt++) {
      const R = PG.rng((seed * 40503 + attempt * 977 + 5) >>> 0), host = HOSTS[((p.host + attempt * (attempt ? 1 : 0)) % HOSTS.length + HOSTS.length) % HOSTS.length]; if (!host) break;
      // 1 primary: the kit outline, to its big facets
      let P = rdpClosed(host.o.map((q) => [q[0], q[1] * p.width]), p.facets);
      if (p.mirror) { const b = PG.bounds(P), my = (b.y0 + b.y1) / 2, top = []; let hit = false; const S = P.map((q) => [q[0], q[1] - my]);
        for (let i = 0; i < S.length; i++) { const a = S[i], bb = S[(i + 1) % S.length]; if (a[1] >= 0) top.push(a); if ((a[1] > 0) !== (bb[1] > 0) && a[1] !== bb[1]) { top.push([a[0] + (bb[0] - a[0]) * (-a[1]) / (bb[1] - a[1]), 0]); hit = true; } }
        if (hit && top.length >= 3) { top.sort((u, v) => u[0] - v[0] || v[1] - u[1]); const env = []; top.forEach((q) => { if (!env.length || q[0] - env[env.length - 1][0] > 0.5) env.push(q); else if (q[1] > env[env.length - 1][1]) env[env.length - 1] = q; }); P = PG.mirrorHalf(env); } }
      if (PG.area(P) < 0) P.reverse(); if (P.length < 4 || !simple(P)) continue;
      // 2 secondary: the dialect, then one edge event
      if (p.hud > 0) P = octilinear(P, p.grid, p.hud, R);
      if (p.chamfer > 0) { const C = PG.chamfer(P, p.chamfer, 100, false); if (C && C.length >= 4 && simple(C)) P = C; }
      if (p.edge !== 'none') { P = edgeEvent(P, p.edge, p.zone, p.size, R); if (p.mirror) { const b = PG.bounds(P); if (Math.abs(b.y0 + b.y1) > 1) { /* the event broke the mirror: redo it on both halves */ const top = P.filter((q) => q[1] >= -0.01).sort((u, v) => u[0] - v[0]); } } }
      P = tidy(P, 0.05); if (PG.area(P) < 0) P.reverse(); if (P.length < 4 || !simple(P) || Math.abs(PG.area(P)) < 120) continue;
      // 3 tertiary: only in the zone
      let holes = [], lines = [];
      if (p.cut === 'slashes') holes = slashes(P, p.zone, p.size * 0.8, R);
      else if (p.cut === 'bolts') holes = bolts(P, p.zone, R);
      else if (p.cut === 'kit holes') holes = (host.h || []).map((H) => H.map((q) => [q[0], q[1] * p.width])).filter((H) => H.every((q) => deep(q, P, 1.5))).slice(0, 3);
      if (p.inset) { const L = insetLine(P, 0.78); if (L && !holes.some((H) => H.some((q) => edgeD(q, L) < 1.5))) lines.push(L); }
      if (p.split) { const x = p.zone === 'tip' ? 30 : 70, L = splitLine(P, x, R); if (L && L.length >= 2 && !holes.some((H) => H.some((q) => Math.abs(q[0] - x) < 5))) lines.push(L); }
      return { kind, outer: P, holes, lines, params: p, seed, host: host.sp, src: 'kit' };
    }
    return PG[kind](seed, {});
  }
  // a few plain kit outlines for a role, reduced: the examples the "with Claude" prompt is given
  function examples(kind, n) { const pool = BY[kind], out = []; for (let i = 0; i < pool.length && out.length < n; i += Math.max(1, Math.floor(pool.length / n))) { const h = HOSTS[pool[i]], P = rdpClosed(h.o, 2); if (P.length >= 6 && P.length <= 40) out.push({ outer: P, holes: (h.h || []).slice(0, 2), lines: [] }); } return out; }
  const pool = (kind) => BY[kind].slice(), host = (i) => HOSTS[i];

  root.PartKit = { init, ready, make, examples, pool, host, octilinear, ZONES, EDGES, CUTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PartKit;
})(typeof window !== 'undefined' ? window : globalThis);
