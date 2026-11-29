/* TowerForm: the genome's "in the round" genes, applied to a built tower as a deformation of every vertex.
   g.form = { plan: 'lathe'|'facet'|'slab'|'cross', sides, depth, arm, rot, twist (deg over the band), flare, lean, from, to }
   plan reshapes each horizontal ring: facet = a polygon of `sides`; slab = a rectangle `depth` deep (1 = square);
   cross = two slabs at right angles with arms `arm` wide. from/to (0..1 of the height) say which part of the tower
   takes the plan and the twist; outside that band it fades back to round. Flare widens the top (negative narrows it),
   lean bends the tower over (a share of its height). Normals follow through the deformation's Jacobian.
   apply(arrays, form, y0, H): arrays = [{ P, N }] in tower space (y up, axis at x = z = 0). Classic script -> window.TowerForm. */
(function () {
  'use strict';
  const DEF = { plan: 'lathe', sides: 6, depth: 0.45, arm: 0.42, rot: 0, twist: 0, flare: 0, lean: 0, from: 0, to: 1 };
  const isRound = (F) => !F || ((F.plan || 'lathe') === 'lathe' && !+F.twist && !+F.flare && !+F.lean);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
  function planF(F, th) {
    const p = F.plan || 'lathe', c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th)), ex = (hx, hz) => Math.min(c > 1e-6 ? hx / c : 1e9, s > 1e-6 ? hz / s : 1e9);
    if (p === 'facet') { const n = Math.max(3, Math.round(F.sides || 6)), seg = 2 * Math.PI / n; let ph = ((th % seg) + seg) % seg - seg / 2; return Math.sqrt(Math.cos(Math.PI / n)) / Math.cos(ph); }
    if (p === 'slab') return 0.92 * ex(1, Math.max(0.12, F.depth || 0.45));
    if (p === 'cross') { const a = Math.max(0.12, F.arm || 0.42); return 0.95 * Math.max(ex(1, a), ex(a, 1)); }
    return 1;
  }
  function maker(F0, y0, H) {
    const F = Object.assign({}, DEF, F0), fr = Math.min(F.from, F.to - 0.02), to = Math.max(F.to, fr + 0.02), fe = 0.05;
    const rot = (F.rot || 0) * Math.PI / 180, tw = (F.twist || 0) * Math.PI / 180;
    return (x, y, z) => {
      const h = (y - y0) / H, w = ss(fr - fe, fr, h) * (1 - ss(to, to + fe, h)), r = Math.hypot(x, z);
      let th = Math.atan2(z, x);
      const k = 1 + (planF(F, th - rot) - 1) * w, fl = Math.max(0.2, 1 + F.flare * (h - 0.5) * 2);
      th += tw * Math.min(1, Math.max(0, (h - fr) / (to - fr)));
      const R = r * k * fl, bend = F.lean * H * h * h;
      return [R * Math.cos(th) + bend, y, R * Math.sin(th)];
    };
  }
  function apply(arrays, form, y0, H) {
    if (isRound(form)) return false;
    const D = maker(form, y0, H), e = Math.max(0.005, H * 0.0015), done = new Set();
    for (const { P, N } of arrays) {
      if (!P || done.has(P)) continue; done.add(P);
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2], q = D(x, y, z);
        if (N && !done.has(N)) {
          const a = D(x + e, y, z), a2 = D(x - e, y, z), b = D(x, y + e, z), b2 = D(x, y - e, z), c = D(x, y, z + e), c2 = D(x, y, z - e);
          const J0 = [a[0] - a2[0], a[1] - a2[1], a[2] - a2[2]], J1 = [b[0] - b2[0], b[1] - b2[1], b[2] - b2[2]], J2 = [c[0] - c2[0], c[1] - c2[1], c[2] - c2[2]];
          // cofactor matrix (det * inverse-transpose): columns are J1×J2, J2×J0, J0×J1
          const C0 = [J1[1] * J2[2] - J1[2] * J2[1], J1[2] * J2[0] - J1[0] * J2[2], J1[0] * J2[1] - J1[1] * J2[0]];
          const C1 = [J2[1] * J0[2] - J2[2] * J0[1], J2[2] * J0[0] - J2[0] * J0[2], J2[0] * J0[1] - J2[1] * J0[0]];
          const C2 = [J0[1] * J1[2] - J0[2] * J1[1], J0[2] * J1[0] - J0[0] * J1[2], J0[0] * J1[1] - J0[1] * J1[0]];
          const nx = N[i], ny = N[i + 1], nz = N[i + 2], ox = C0[0] * nx + C1[0] * ny + C2[0] * nz, oy = C0[1] * nx + C1[1] * ny + C2[1] * nz, oz = C0[2] * nx + C1[2] * ny + C2[2] * nz, l = Math.hypot(ox, oy, oz) || 1;
          N[i] = ox / l; N[i + 1] = oy / l; N[i + 2] = oz / l;
        }
        P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2];
      }
      if (N) done.add(N);
    }
    return true;
  }
  window.TowerForm = { apply, DEF, isRound };
})();
