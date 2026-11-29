/* Garden3D: the 3D of the other Forge pages, brought into Reliquary Garden.

   From the machine garden (games/the-maw/garden):
     the ground    FloraGPU's styled ground and the plants (FloraPlanting recipes), stood by a noise map that each habitat bends
                   (a thicket grows tall and fern, a trench stays bare, a reef is turf in mounds ...); lit only where something carries a lamp
     the towers    Spine Machines' kit (spine-kit.js), one design per lineage, drawn by MachineGL in the tank's own view and depth
     the outpost   the machine garden's helix, standing on the landing ground
     shadows       FieldFX soft blobs under the drone, the probes and the creatures nearest
   From the Drone Forge:
     the drone     DroneMass + DroneRig (three.js), a Watcher with its rings, plates and fins rigged; its sonar ping opens the plates
     the probes    Shells of the same kit, one per dropped probe, spinning on the ground

   The tank draws everything but the drone and the probes, on its own context: `under(cam, st)` is EcologyRender.frame's opt.under (ground,
   plants and machines go into the frame with its depth, so a creature behind a tower is hidden), `after(opt)` rewrites the machines as depth
   alone for what is drawn over the frame. The drone and the probes are three.js on a second canvas laid over the tank's, with the tank's own
   camera (`drawDrone`): three.js has no say in the tank's depth, so a tower never hides the drone.

   Classic script -> window.Garden3D. Needs MachineGL, FloraGPU, FloraPlanting, StyleRecipes, FieldFX (and, for the 3D drone, DroneKit,
   DroneMass, TowerMass, TowerSweep, IK, DroneRig, three.js as window.THREE). */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  // Night, the machine garden's own recipe on Route Zero: near-black green ink, a deep green fog, a warm lantern reaching a few body lengths
  const NIGHT = { id: 'garden-night', name: 'Night', base: 'route-zero', palette: { ink: '#0a1812', fog: '#1a3025', line: '#5f8f74', warm: '#d99a48', sky: ['#010202', '#040907', '#08110c'], moon: '#c9d6cc' },
    depth: { bands: 6, curve: 1.4, roof: 0.05 }, light: { steps: 4, strength: 0.9, glow: 0.45 }, lines: { strength: 0.2 } };
  const GREEN = [[0.1, 0.3, 0.18], [0.14, 0.39, 0.23], [0.19, 0.48, 0.29], [0.25, 0.58, 0.35], [0.33, 0.68, 0.42], [0.45, 0.78, 0.53], [0.62, 0.87, 0.67]];
  const COVER = { bare: null,
    clover: { plants: [['clump-clover', 0.7], ['grown-turf', 0.3]], keep: 0.5, size: [0.8, 1.15], col: [GREEN[1], GREEN[2]] },
    turf: { plants: [['grown-turf', 1]], keep: 0.85, size: [0.75, 1.1], col: [GREEN[2], GREEN[3]] },
    grass: { plants: [['grown-grass', 1]], keep: 0.8, size: [0.75, 1.15], col: [GREEN[3], GREEN[4]] },
    tall: { plants: [['grown-grass', 0.6], ['grown-horsetail', 0.4]], keep: 0.6, size: [1, 1.35], col: [GREEN[4], GREEN[5]] },
    fern: { plants: [['clump-fern', 0.6], ['grown-swordfern', 0.4]], keep: 0.6, size: [0.8, 1.15], col: [GREEN[0], GREEN[1]] } };
  // what each habitat does to the ground: [lushness, wetness]. The landing ground is turf, a thicket is tall and fern, a trench is nearly bare ...
  const BIAS = { landing: [0.1, -0.05], shoal: [0.02, 0], reef: [-0.07, 0.05], thicket: [0.2, 0.2], trench: [-0.2, 0.1], drift: [-0.05, -0.1], spire: [0.06, -0.06] };
  // one machine design per lineage: arch, seed, tiers, and the kit's own options
  const AX7 = { sym: 14, sil: 'hourglass', grow: 0.84, edit: (M) => { M.crane = false; M.tiers[M.tiers.length - 1].spread = 1; } };
  const DESIGNS = { Spinata: ['spire', 3, 6, {}], Velata: ['core', 7, 10, AX7], Coronata: ['core', 21, 4, { sym: 10 }], Falcata: ['spire', 9, 7, {}], Alata: ['spine', 5, 6, {}], Cruciata: ['spine', 14, 5, {}] };

  const hash2 = (x, y, s) => { let q = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); q = Math.imul(q ^ (q >>> 13), 1103515245); return ((q ^ (q >>> 16)) >>> 0) / 4294967295; };
  function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
  const fbm = (x, y, s) => (vnoise(x, y, s) + 0.5 * vnoise(x * 2.03 + 11.7, y * 2.03 - 4.1, s + 1) + 0.25 * vnoise(x * 4.1 - 3.3, y * 4.1 + 8.6, s + 2)) / 1.75;

  // the helix of the machine garden: two ramps wound two turns round a column. Its own space: radius 1, y up
  function helixMesh() { const H = 1.9, TURNS = 2, N = Math.round(64 * TURNS), RI = 0.16, RD = 0.62, TH = 0.035, A = {}; for (const k of ['bone', 'dark', 'accent']) A[k] = { pos: [], nrm: [], idx: [], edge: [] };
    const P = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
    const quad = (o, a, b, c, d) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const base = o.pos.length / 3; for (const q of [a, b, c, d]) { o.pos.push(q[0], q[1], q[2]); o.nrm.push(nx, ny, nz); } o.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); };
    const line = (o, a, b) => o.edge.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (const ph of [0, Math.PI]) for (let i = 0; i < N; i++) { const a0 = ph + TAU * TURNS * i / N, a1 = ph + TAU * TURNS * (i + 1) / N, y0 = 0.1 + (H - 0.2) * i / N, y1 = 0.1 + (H - 0.2) * (i + 1) / N;
      const i0 = P(RD, a0, y0), o0 = P(1, a0, y0), i1 = P(RD, a1, y1), o1 = P(1, a1, y1), i0b = P(RD, a0, y0 - TH), o0b = P(1, a0, y0 - TH), i1b = P(RD, a1, y1 - TH), o1b = P(1, a1, y1 - TH), k0 = P(1, a0, y0 + 0.06), k1 = P(1, a1, y1 + 0.06);
      quad(A.bone, i0, o0, o1, i1); quad(A.dark, i0b, i1b, o1b, o0b); quad(A.dark, o0b, o1b, o1, o0); quad(A.accent, o0, o1, k1, k0);
      line(A.bone, o0, o1); line(A.bone, i0, i1); line(A.accent, k0, k1); if (i % 4 === 0) line(A.bone, i0, o0);
      if (i % 8 === 0) { const c0 = P(RI, a0, y0 - TH), c1 = P(RI, a0, y0 - TH - 0.03), j1 = P(RD, a0, y0 - TH - 0.03); quad(A.dark, c0, i0b, j1, c1); line(A.dark, c0, i0b); line(A.dark, c1, j1); line(A.dark, o0b, P(1, a0, Math.max(0.05, y0 - (H - 0.2) / TURNS / 2))); } }
    for (let k = 0; k < 12; k++) { const a0 = k / 12 * TAU, a1 = (k + 1) / 12 * TAU; quad(A.dark, P(RI, a0, 0), P(RI, a1, 0), P(RI, a1, H), P(RI, a0, H)); if (k % 2 === 0) line(A.dark, P(RI, a0, 0), P(RI, a0, H)); }
    for (let k = 0; k < 32; k++) { const a0 = k / 32 * TAU, a1 = (k + 1) / 32 * TAU; quad(A.dark, P(1.08, a0, 0), P(1.08, a1, 0), P(1.08, a1, 0.06), P(1.08, a0, 0.06)); line(A.bone, P(1.08, a0, 0.06), P(1.08, a1, 0.06));
      quad(A.bone, P(0, 0, H), P(0.34, a0, H), P(0.34, a1, H), P(0, 0, H)); quad(A.accent, P(0.34, a0, H - 0.05), P(0.34, a1, H - 0.05), P(0.34, a1, H), P(0.34, a0, H)); line(A.accent, P(0.34, a0, H), P(0.34, a1, H)); }
    const out = { roles: {}, edges: {}, top: H, maxR: 1.08 }; for (const [k, a] of Object.entries(A)) { out.roles[k] = { pos: new Float32Array(a.pos), nrm: new Float32Array(a.nrm), idx: new Uint32Array(a.idx) }; out.edges[k] = new Float32Array(a.edge); } return out; }

  const S = { ok: false, gl: null, MG: null, GF: null, FX: null, style: null, kit: null, made: {}, helix: null, towers: [], home: null, plants: 0, t0: 0, W: 4000, FC: 2000, FR: 1780, td: 640, fz: 620,
    regions: [], list: [], lamps: [], push: new Float32Array(16), stats: { plants: 0, ms: 0 } };

  function init(gl) {
    if (!window.MachineGL || !window.FloraGPU || !window.FloraPlanting || !window.StyleRecipes) return false;
    try { S.gl = gl; S.MG = MachineGL.create(gl); S.GF = FloraGPU.create(gl); S.FX = window.FieldFX ? FieldFX.create(gl) : null; S.style = StyleRecipes.resolve(NIGHT); S.ok = true; } catch (e) { console.warn('Garden3D', e); S.ok = false; }
    return S.ok;
  }
  // the kit (spine-kit.js's makeKit): one design per lineage, plain first, panelled after
  function setKit(kit) {
    if (!S.ok) return; S.kit = kit;
    for (const lin of Object.keys(DESIGNS)) { const [arch, seed, tiers, more] = DESIGNS[lin];
      try { const mc = kit.machine(Object.assign({ arch, seed, tiers, greeble: 0 }, more)); S.made[lin] = { lo: MachineGL.add(S.MG, mc), hi: null, top: mc.top, maxR: mc.maxR, arch, seed, tiers, more }; } catch (e) { console.warn('machine', lin, e); } }
    try { const hx = helixMesh(), h = MachineGL.add(S.MG, hx); S.helix = { lo: h, hi: h, top: hx.top, maxR: hx.maxR }; } catch (e) { console.warn('helix', e); }
    let i = 0; const names = Object.keys(S.made); const next = () => { const d = S.made[names[i++]]; if (!d) return; try { d.hi = MachineGL.add(S.MG, kit.machine(Object.assign({ arch: d.arch, seed: d.seed, tiers: d.tiers, greeble: 0.1 }, d.more))); } catch (e) { console.warn('machine', e); } setTimeout(next, 80); };
    setTimeout(next, 600); seat();
  }
  // a tower's machine: as wide as its radius, as tall as it can be held (squashed to 0.6 at least)
  function seat() {
    if (!S.kit) return; const H = S.td * 1.15, R = 135;
    for (const q of S.towers) { const d = S.made[q.lin]; if (!d) { q.m = null; continue; } const s = R / d.maxR, ky = Math.min(1.25, Math.max(0.6, H / (d.top * s)));
      q.d = d; q.m = MachineGL.matrix(q.x, q.y, S.fz, s, ky, hash2(Math.round(q.x), Math.round(q.y), 3) * TAU); q.top = d.top * s * ky; q.zc = S.fz - q.top / 2; q.rad = Math.max(q.top / 2, d.maxR * s) * 1.2; }
    const h = S.helix, home = S.home; if (h && home) { const s = 115 / h.maxR; S.hm = MachineGL.matrix(home.x, home.y, S.fz, s, 1, 0.4); S.htop = h.top * s; S.hzc = S.fz - S.htop / 2; S.hrad = Math.max(S.htop / 2, h.maxR * s) * 1.2; }
  }

  // the ground: what grows at a point (null: bare) and how lush, from two slow noise fields bent by the habitats round it
  function bias(x, y) { let g = 0, w = 0, sum = 0; for (const r of S.regions) { const k = Math.max(0, 1 - Math.hypot(r.x - x, r.y - y) / (r.size * 0.78)); if (k <= 0) continue; const b = BIAS[r.biome] || [0, 0]; g += b[0] * k; w += b[1] * k; sum += k; }
    const f = Math.min(1, sum); return [sum ? g / sum * f : 0, sum ? w / sum * f : 0]; }
  function coverAt(x, y, near) {
    const k = 1 / 560, b = bias(x, y), g = fbm(x * k, y * k, 31) + b[0], w = fbm(x * k * 0.7 + 40, y * k * 0.7 - 17, 57) + b[1];
    if (near < 1.1) return { kind: 'bare', lush: 0, g, w };
    if (near < 1.45) return { kind: 'fern', lush: 1 - Math.abs(near - 1.27) / 0.18, g, w, ring: true };
    if (g < 0.4) return { kind: 'bare', lush: 0, g, w };
    if (g > 0.47 && w > 0.63) return { kind: 'fern', lush: Math.min(1, (w - 0.63) / 0.1), g, w };
    const z = g < 0.47 ? ['clover', 0.4, 0.47] : g < 0.55 ? ['turf', 0.47, 0.55] : g < 0.66 ? ['grass', 0.55, 0.66] : ['tall', 0.66, 0.8];
    return { kind: z[0], lush: Math.max(0, Math.min(1, (g - z[1]) / (z[2] - z[1]))), g, w };
  }
  // a day: where the field is, the habitats, the towers (each { ref, x, y, lin }) and the outpost. td: the water's depth; the ground is at 0.97 of it
  function setDay(o) {
    if (!S.ok) return; const t0 = performance.now();
    S.W = o.W; S.FC = o.cx; S.FR = o.R; S.td = o.td; S.fz = o.td * 0.97; S.regions = o.regions; S.home = o.home;
    S.towers = o.towers.map((q) => ({ ref: q.ref, lin: q.lin, x: q.x, y: q.y }));
    seat();
    // the plants: a jittered grid over the field, a fern ring at the foot of every tower and the outpost
    const U = o.plantUnit || 30, cell = 0.72 * U, n = Math.ceil((S.FR + 20) / cell), out = [], FP = FloraPlanting; let kept = 0;
    const feet = S.towers.map((q) => [q.x, q.y, 135]).concat(S.home ? [[S.home.x, S.home.y, 150]] : []);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const r1 = hash2(i, j, 7), r2 = hash2(i, j, 8), x = S.FC + (i + r1) * cell, y = S.FC + (j + r2) * cell; if (Math.hypot(x - S.FC, y - S.FC) > S.FR + 20) continue;
      let near = 9; for (const f of feet) near = Math.min(near, Math.hypot(f[0] - x, f[1] - y) / f[2]);
      const c = coverAt(x, y, near), K = COVER[c.kind]; if (!K || hash2(i, j, 9) > K.keep * (0.55 + 0.45 * c.lush)) continue;
      let pick = hash2(i, j, 10) * K.plants.reduce((a, q) => a + q[1], 0), key = K.plants[0][0]; for (const q of K.plants) { pick -= q[1]; if (pick <= 0) { key = q[0]; break; } }
      const def = FP.grown(key, null, 1 + ((i + j) & 1)); if (!def) continue; const v = 0.94 + 0.12 * hash2(i, j, 11), m = Math.min(1, c.w), col = K.col[0].map((a, q) => (a + (K.col[1][q] - a) * m) * v);
      out.push({ def, x, y, size: def.eco.height * (K.size[0] + (K.size[1] - K.size[0]) * c.lush) * (0.92 + 0.16 * hash2(i, j, 12)) * U / 1000, yaw: hash2(i, j, 13) * TAU, phase: (x + y) * 0.004 + hash2(i, j, 14),
        dz: 0, delay: Math.hypot(x - (S.home ? S.home.x : S.FC), y - (S.home ? S.home.y : S.FC)) / 900 + hash2(i, j, 15) * 0.8, tint: col, sway: 1, g: c.ring ? 1 : c.g }); kept++;
    }
    FloraGPU.set(S.GF, out); S.plants = out.length; S.t0 = performance.now() / 1000 + 0.4; S.stats.plants = out.length; S.stats.ms = Math.round(performance.now() - t0);
  }

  // what a frame needs of the page: st = { time, ccx, ccy, ys, yc, lamps: [{ x, y, z, radius }], shadows: Float32Array, nShadows, push: [x, y, r, k], seen: (ref) => bool }
  const machList = [];
  function inView(vp, x, y, z, r) { return MachineGL.inView(vp, x, y, z, r); }
  function listFor(c, st) {
    machList.length = 0;
    for (const q of S.towers) { if (!q.m || (st.seen && !st.seen(q.ref))) continue; if (!inView(c.vp, q.x, q.y, q.zc, q.rad)) continue;
      const tall = q.top / Math.max(1, Math.hypot(q.x - c.eye[0], q.y - c.eye[1], q.zc - c.eye[2])); machList.push({ h: q.d.hi && tall > 0.13 ? q.d.hi : q.d.lo, m: q.m, pal: 'bone', plain: q.d.lo }); }
    if (S.hm && inView(c.vp, S.home.x, S.home.y, S.hzc, S.hrad)) machList.push({ h: S.helix.hi, m: S.hm, pal: 'bone', plain: S.helix.lo });
    return machList;
  }
  function under(c, st) {
    if (!S.ok) return; const gl = S.gl, d = Math.hypot(c.eye[0] - st.ccx, c.eye[1] - st.ccy, c.eye[2] - S.fz), fog = [d * 1.6, d * 4.5];
    const lamps = st.lamps.slice(0, 8), frame = { cam: c.eye, near: d * 0.74, far: d * 2.0, up: [0, 0, -1], sun: [-0.5, 0.45, -0.74], lights: lamps };
    const sk = StyleRecipes.rgb(S.style.palette.sky[1]); gl.clearColor(sk[0], sk[1], sk[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const list = listFor(c, st);
    if (list.length) MachineGL.draw(S.MG, { vp: c.vp, eye: c.eye, shift: c.shift, shiftX: c.shiftX, list, look: 'lit', fog, style: S.style, frame, lamp: [(st.ys * 0.82 - st.yc * 0.57) * 0.62, (st.yc * 0.82 + st.ys * 0.57) * 0.62, -0.78] });
    const P = S.push; P.fill(0); if (st.push) { const L = Array.isArray(st.push[0]) ? st.push : [st.push]; for (let q = 0; q < Math.min(4, L.length); q++) for (let w = 0; w < 4; w++) P[q * 4 + w] = L[q][w]; }
    FloraGPU.draw(S.GF, { vp: c.vp, eye: c.eye, time: st.time, grow: st.time - S.t0, fz: S.fz, view: [st.ys, st.yc], inPlace: true, fill: true, alpha: 0.9, shift: c.shift, shiftX: c.shiftX, bias: 0.85, fog, gust: 1.6, gustDir: [Math.cos(st.time * 0.05), Math.sin(st.time * 0.05)], push: P,
      style: S.style, frame, tint: 0.5, caustics: 0, floor: true, cx: st.ccx, cy: st.ccy, span: d * 12 });
    if (S.FX && st.nShadows) FieldFX.shadows(S.FX, { vp: c.vp, shift: c.shift, shiftX: c.shiftX, list: st.shadows, n: st.nShadows });
  }
  // after the frame, on the canvas: its depth cleared and the machines written to it alone, for what is drawn over the frame (the echoes)
  function after(R, c, st, canvas) {
    if (!S.ok) return; const gl = S.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    const list = listFor(c, st); if (list.length) MachineGL.draw(S.MG, { vp: c.vp, eye: c.eye, shift: c.shift, shiftX: c.shiftX, list, depthOnly: true }); gl.disable(gl.DEPTH_TEST);
  }

  /* ---------------- the drone and the probes: three.js on a second canvas ---------------- */
  const D = { ok: false, THREE: null, renderer: null, scene: null, camera: null, rig: null, probes: new Map(), parts: null, pool: null, mats: null, canvas: null, last: 0, hover: 190, scale: 1 };
  const GROUPS = ['body', 'trim', 'fins', 'lamps', 'panes', 'collar'];
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  function initDrone(THREE, parts, pool, glCanvas) {
    try {
      if (!window.DroneRig || !window.DroneMass || !window.DroneKit) return false;
      D.THREE = THREE; D.parts = parts; D.pool = pool; D.canvas = document.createElement('canvas'); D.canvas.id = 'gl3'; D.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
      glCanvas.parentNode.insertBefore(D.canvas, glCanvas.nextSibling);
      D.renderer = new THREE.WebGLRenderer({ canvas: D.canvas, alpha: true, antialias: true, premultipliedAlpha: true }); D.renderer.setClearColor(0x000000, 0); D.renderer.setPixelRatio(1);
      D.scene = new THREE.Scene(); D.scene.add(new THREE.HemisphereLight(0xc4dbe6, 0x26352e, 2.1)); const sun = new THREE.DirectionalLight(0xfff1dc, 2.1); sun.position.set(-500, 450, -740); D.scene.add(sun);
      D.camera = new THREE.PerspectiveCamera(); D.camera.matrixAutoUpdate = false; D.camera.matrixWorldAutoUpdate = false;
      const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide }, o));
      D.mats = [std({ color: 0xb4bcc6, metalness: 0.4, roughness: 0.42 }), std({ color: 0x56606a, metalness: 0.45, roughness: 0.5 }), std({ color: 0xc9d0d8, metalness: 0.4, roughness: 0.36 }),
        new THREE.MeshBasicMaterial({ color: 0x5be3ff, side: THREE.DoubleSide, toneMapped: false }), std({ color: 0x103845, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.45 }), std({ color: 0x2b3036, metalness: 0.7, roughness: 0.5 })];
      const matFor = (g) => D.mats[g] || D.mats[1];
      const make = (seed, kind, tweak) => { const R = DroneKit.roll(seed, kind, pool); if (tweak) tweak(R, pool); const rig = DroneRig.create(R, parts, { groups: GROUPS, matFor }); rig.root.matrixAutoUpdate = false; rig.root.frustumCulled = false; D.scene.add(rig.root); return rig; };
      D.make = make; D.rig = make(7, 'watcher', window.__droneTweak); D.rig.assemble(+1); D.ok = true; resize3(glCanvas.width, glCanvas.height);
    } catch (e) { console.warn('3D drone unavailable', e); D.ok = false; }
    return D.ok;
  }
  function setDroneKind(kind, seed, tweak) { if (!D.ok || !D.make) return false; try { const old = D.rig; D.scene.remove(old.root); old.dispose(); D.rig = D.make(seed, kind, tweak); D.rig.assemble(+1); return true; } catch (e) { console.warn('drone kind', e); return false; } }
  function resize3(w, h) { if (D.ok) D.renderer.setSize(Math.max(2, w), Math.max(2, h), false); }
  // the drone's matrix: the model's y is up (tank -z), its z the way it heads. s: tank units a metre
  function place(rig, x, y, z, ang, s) {
    const c = Math.cos(ang) * s, n = Math.sin(ang) * s, m = rig.root.matrix; m.fromArray([-n, c, 0, 0, 0, 0, -s, 0, c, n, 0, 0, x, y, z, 1]); rig.root.matrixWorldNeedsUpdate = true; rig.root.visible = true;
  }
  // st: { time, dt, drone: { x, y, ang, scan }, probes: [{ type, x, y, id }], show }
  function drawDrone(c, st) {
    if (!D.ok) return false; const THREE = D.THREE, cam = D.camera;
    if (!st.show) { D.renderer.clear(); for (const r of D.probes.values()) r.rig.root.visible = false; D.rig.root.visible = false; D.renderer.render(D.scene, cam); return true; }
    const e = c.eye, vp = new Float32Array(c.vp); for (let k = 0; k < 4; k++) { vp[k * 4 + 1] += (c.shift || 0) * vp[k * 4 + 3]; vp[k * 4] += (c.shiftX || 0) * vp[k * 4 + 3]; }
    cam.matrixWorld.fromArray(trans(e[0], e[1], e[2])); cam.matrixWorldInverse.fromArray(trans(-e[0], -e[1], -e[2])); cam.projectionMatrix.fromArray(mul(vp, trans(e[0], e[1], e[2]))); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const dt = Math.min(0.05, st.dt || 0.016), d = st.drone, ext = D.rig.extent || 1.5; D.scale = 104 / ext;
    D.rig.update(dt, { t: st.time, anim: true, gx: d.gx || 0, gy: d.gy || 0, scan: d.scan || 0, armTarget: d.armTarget });
    place(D.rig, d.x, d.y, S.fz - D.hover - Math.sin(st.time * 2.1) * 4, d.ang, D.scale);
    const live = new Set();
    for (const p of st.probes) { live.add(p); let q = D.probes.get(p);
      if (!q) { try { q = { rig: D.make(p.type === 'sonar' ? 3 : 12, 'shell') }; q.rig.assemble(+1); } catch (err) { console.warn('probe rig', err); q = { rig: null }; } D.probes.set(p, q); }
      if (!q.rig) continue; q.rig.update(dt, { t: st.time + p.x * 0.01, anim: true, gx: 0, gy: 0, scan: p.scan || 0 }); place(q.rig, p.x, p.y, S.fz - 26 - (q.rig.extent || 1) * 14, st.time * 0.4 + p.x, 26 / (q.rig.extent || 1)); }
    for (const [p, q] of D.probes) if (!live.has(p)) { if (q.rig) q.rig.dispose(); D.probes.delete(p); }
    D.renderer.render(D.scene, cam); return true;
  }
  function clearProbes() { for (const q of D.probes.values()) if (q.rig) q.rig.dispose(); D.probes.clear(); }

  window.Garden3D = { init, setKit, setDay, under, after, initDrone, setDroneKind, drawDrone, resize3, clearProbes, get ok() { return S.ok; }, get droneOk() { return D.ok; }, get fz() { return S.fz; }, S, D, coverAt, bias, hash2 };
})();
