/* DroneField: drones as creatures in a small ecology, each kind seeing the creatures its own way (prototype).
     sonar   Watcher   patrols a ring and pings (echolocation, after Field Probe's SONAR): a wavefront sweeps out, and every creature it crosses
                       lights in the energy look, then fades over 2.8 s
     beam    Lancer    hunts: a scanning cone sweeps for prey, locks on what anyone has seen, and chases it; prey in the cone glow amber and flee
     heat    Servitor  guards a pillar and sees heat: within its radius creatures show as warm bodies, hotter the bigger they are, through the fog.
                       It is also the swarm's mother: its rings dock small Shells, which it launches when it sees enough and calls home again
     lidar   Shell     the swarm: launched, they school round the mother and spray points onto nearby creatures
     touch   Warden    hauls a pod between two beacons in its arms (IK); a creature that comes close is reached for with one arm and tagged
   The fog is dark: an unseen creature is a faint silhouette. Creatures are kit body parts made solid by PartSolid, schooling by species and
   fleeing drones. Every drone assembles from its parts when it arrives.
   DroneField.init(ctx) with ctx = { renderer, env, makeRig, dropRig, DK, KIT, applyLook }; then enter(), leave(), step(dt, t), scene, cam.
   Classic script -> window.DroneField (window.Field is the instance). */
(function () {
  'use strict';
  const THREE = window.THREE, TAU = Math.PI * 2, V = () => new THREE.Vector3();
  const COL = { sonar: new THREE.Color('#5fe3ff'), beam: new THREE.Color('#ffb547'), heat: new THREE.Color('#ff5a3c'), lidar: new THREE.Color('#7dff9a'), touch: new THREE.Color('#ffffff') };
  const ARENA = 26;

  // the sense look for creatures: dark silhouette in the fog; lit rim and energy bands when sensed; a heat ramp when seen as heat
  const CVS = `varying vec3 vN; varying vec3 vW; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vP = position; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const CFS = `uniform vec3 uCol; uniform float uAmt, uHeat, uTemp, uTime, uFog; varying vec3 vN; varying vec3 vW; varying vec3 vP;
  vec3 ramp(float t){ return t < 0.33 ? mix(vec3(0.1,0.05,0.4), vec3(0.75,0.1,0.55), t/0.33) : t < 0.66 ? mix(vec3(0.75,0.1,0.55), vec3(1.0,0.35,0.05), (t-0.33)/0.33) : mix(vec3(1.0,0.35,0.05), vec3(1.0,0.95,0.6), (t-0.66)/0.34); }
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float ndv = abs(dot(n, v)), fr = pow(1.0 - ndv, 2.2);
    vec3 dim = vec3(0.05, 0.06, 0.07) + vec3(0.06, 0.08, 0.1) * fr; float a = mix(0.85, 0.12, uFog);
    float band = 0.5 + 0.5 * sin(vP.z * 9.0 - uTime * 6.0 + vP.x * 4.0); vec3 lit = uCol * (0.25 + fr * 1.6 + band * 0.35);
    vec3 heat = ramp(clamp(uTemp * (0.55 + 0.45 * ndv), 0.0, 1.0)) * (0.6 + 0.6 * ndv);
    vec3 c = mix(mix(dim, lit, uAmt), heat, uHeat); a = max(a, max(uAmt * (0.55 + fr * 0.45), uHeat * 0.9));
    gl_FragColor = vec4(c, a); }`;

  function init(ctx) {
    const F = { active: false };
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07090c); scene.environment = ctx.env; scene.fog = new THREE.FogExp2(0x07090c, 0.018);
    const sun = new THREE.DirectionalLight(0xfff4e6, 1.4); sun.position.set(6, 12, 4); scene.add(sun); scene.add(new THREE.HemisphereLight(0x5a6c80, 0x0a0c10, 1.1));
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
    F.scene = scene; F.cam = cam;
    // ground, pillars, beacons
    /* the floor: radial tiles, ring and wedge (as the city's ring-and-wedge grid), wedges per ring growing with the radius so tiles stay
       close to square; each tile a slab with a gap round it, its own height and tone; a few left out. The sonar wavefront lights the tiles it crosses. */
    const floorU = { uPingC: { value: new THREE.Vector2() }, uPingR: { value: 0 }, uPingA: { value: 0 }, uPingCol: { value: new THREE.Color('#5fe3ff') }, uHeatC: { value: new THREE.Vector2() }, uHeatR: { value: 13 } };
    function radialTiles() {
      const P = [], N = [], C = [], I = [], gap = 0.09, ringW = 2.3, tone = (k) => { const v = 0.045 + k * 0.035; return [v, v * 1.05, v * 1.18]; };
      let seed = 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const quad = (a, b, c, d, n, col) => { const i = P.length / 3; for (const q of [a, b, c, d]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); C.push(col[0], col[1], col[2]); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
      const pt = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      function slab(r0, r1, a0, a1, y, col) {
        const seg = Math.max(1, Math.ceil((a1 - a0) * r1 / 0.6)), b = y - 0.5;
        for (let s = 0; s < seg; s++) { const u0 = a0 + (a1 - a0) * s / seg, u1 = a0 + (a1 - a0) * (s + 1) / seg;
          quad(pt(r0, u0, y), pt(r0, u1, y), pt(r1, u1, y), pt(r1, u0, y), [0, 1, 0], col);                                                    // top
          const m = (u0 + u1) / 2; quad(pt(r1, u0, y), pt(r1, u1, y), pt(r1, u1, b), pt(r1, u0, b), [Math.cos(m), 0, Math.sin(m)], col.map((v) => v * 0.7));   // outer wall
          quad(pt(r0, u1, y), pt(r0, u0, y), pt(r0, u0, b), pt(r0, u1, b), [-Math.cos(m), 0, -Math.sin(m)], col.map((v) => v * 0.6)); }       // inner wall
        for (const [a, sd] of [[a0, -1], [a1, 1]]) quad(pt(r0, a, y), pt(r1, a, y), pt(r1, a, b), pt(r0, a, b), [-Math.sin(a) * sd, 0, Math.cos(a) * sd], col.map((v) => v * 0.65));
      }
      // the dais at the centre, then the rings
      slab(0.01, 2.2 - gap, 0, TAU, 0.32, tone(1.2));
      for (let r = 2.2, ring = 0; r < ARENA + 6; r += ringW, ring++) {
        const n = Math.max(6, Math.round(TAU * (r + ringW / 2) / 2.5)), off = ring % 2 ? Math.PI / n : 0;
        for (let k = 0; k < n; k++) {
          if (r > ARENA - 2 && rnd() < (r - ARENA + 2) / 9) continue;   // the edge breaks up into loose tiles
          if (rnd() < 0.035) continue;
          const a0 = off + k / n * TAU + gap / (r + 0.1), a1 = off + (k + 1) / n * TAU - gap / (r + 0.1), y = 0.06 + rnd() * 0.12 - Math.max(0, r - ARENA) * 0.04;
          slab(r + gap / 2, r + ringW - gap / 2, a0, a1, y, tone(rnd() * (r < 8 ? 1.2 : 1)));
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.45 });
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, floorU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWF;').replace('#include <project_vertex>', '#include <project_vertex>\nvWF = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWF; uniform vec2 uPingC, uHeatC; uniform float uPingR, uPingA, uHeatR; uniform vec3 uPingCol;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float d = length(vWF.xz - uPingC); totalEmissiveRadiance += uPingCol * (1.0 - smoothstep(0.0, 1.1, abs(d - uPingR))) * uPingA * 0.9;\n  float h = length(vWF.xz - uHeatC); totalEmissiveRadiance += vec3(0.5, 0.08, 0.03) * (1.0 - smoothstep(uHeatR - 0.6, uHeatR, h)) * smoothstep(uHeatR - 3.0, uHeatR, h) * 0.25; }'); };
      return new THREE.Mesh(g, m);
    }
    scene.add(radialTiles());
    const stone = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.7, metalness: 0.4 });
    const pillarAt = new THREE.Vector3(-9, 0, -6), beacons = [new THREE.Vector3(14, 0, 8), new THREE.Vector3(-4, 0, 16)];
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 9, 8), stone); p.position.copy(pillarAt).setY(4.5); scene.add(p); const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.2, 0.6, 8), stone); cap.position.copy(pillarAt).setY(9.2); scene.add(cap); }
    for (const b of beacons) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 1.6, 6), stone); m.position.copy(b).setY(0.8); scene.add(m); const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffb547 })); l.position.copy(b).setY(1.8); scene.add(l); }

    /* ---------- creatures ---------- */
    const species = [], creatures = [];
    function bakeCreature(id) {
      const p = ctx.KIT.parts[id], r = window.PartSolid.read(p.svg), b = window.PartSolid.build(r, { mode: 'belly', thick: 0.55, res: 40, grid: 96 });
      const n = b.positions.length / 3, s = 1 / Math.max(r.box.w, r.box.h), P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { P[i * 3] = b.positions[i * 3] * s; P[i * 3 + 1] = b.positions[i * 3 + 2] * s * 0.8; P[i * 3 + 2] = -b.positions[i * 3 + 1] * s; }   // the drawing laid flat, head forward (+z)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(b.indices, 1)); g.computeVertexNormals(); return g;
    }
    function makeCreatures() {
      const pool = ctx.KIT.pool.creature.slice(0, 6);
      pool.forEach((id, si) => { const geo = bakeCreature(id), size = [1.6, 1.1, 1.9, 0.9, 1.3, 2.4][si % 6]; species.push({ id, geo, size, temp: Math.min(1, size / 2.4) });
        const n = Math.round(14 / size) + 3, c0 = V().set(Math.cos(si * 1.7) * 12, 2 + si % 3, Math.sin(si * 1.7) * 12);
        for (let k = 0; k < n; k++) {
          const mat = new THREE.ShaderMaterial({ vertexShader: CVS, fragmentShader: CFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color() }, uAmt: { value: 0 }, uHeat: { value: 0 }, uTemp: { value: 0.5 }, uTime: { value: 0 }, uFog: { value: 1 } } });
          const m = new THREE.Mesh(geo, mat); m.scale.setScalar(size); scene.add(m);
          const pos = c0.clone().add(V().set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6)), vel = V().set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(2);
          creatures.push({ m, mat, sp: si, pos, vel, size, sense: 0, mode: null, heat: 0, seen: -99, tag: false, wob: Math.random() * TAU });
        } });
    }
    const sense = (c, mode, amt, t) => { if (amt >= c.sense || mode === c.mode) { c.sense = Math.max(c.sense, amt); c.mode = mode; } c.seen = t; F.seen.add(c); F.counts[mode] = (F.counts[mode] || 0) + (amt > 0.9 ? 1 : 0); };

    /* ---------- drones ---------- */
    const drones = [];
    function addDrone(kind, seed, role, scale) {
      const R = ctx.DK.roll(seed, kind, ctx.KIT.pool), rig = ctx.makeRig(R); rig.root.scale.setScalar(scale || 1); scene.add(rig.root); rig.assemble(1);
      const d = { kind, role, rig, R, scale: scale || 1, pos: V(), vel: V(), yaw: 0, look: V(), t0: Math.random() * 10, state: {} }; drones.push(d); return d;
    }
    // sense props
    const pingMat = new THREE.MeshBasicMaterial({ color: COL.sonar, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: true });
    const ping = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), pingMat); scene.add(ping); ping.visible = false;
    const pingDisc = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: COL.sonar, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pingDisc.rotation.x = -Math.PI / 2; scene.add(pingDisc);
    const beamGeo = new THREE.ConeGeometry(1, 1, 32, 1, true); beamGeo.translate(0, -0.5, 0); beamGeo.rotateX(-Math.PI / 2);   // apex at origin, opening along +z
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: COL.beam, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); scene.add(beam);
    const heatRing = new THREE.Mesh(new THREE.RingGeometry(0.0, 1, 96), new THREE.MeshBasicMaterial({ color: COL.heat, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); heatRing.rotation.x = -Math.PI / 2; scene.add(heatRing);
    const NP = 1500, ptsPos = new Float32Array(NP * 3), ptsAge = new Float32Array(NP).fill(9), ptsGeo = new THREE.BufferGeometry(); ptsGeo.setAttribute('position', new THREE.BufferAttribute(ptsPos, 3)); ptsGeo.setAttribute('age', new THREE.BufferAttribute(ptsAge, 1));
    const pts = new THREE.Points(ptsGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: COL.lidar } },
      vertexShader: 'attribute float age; varying float vA; void main(){ vA = age; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = max(1.5, 60.0 / -mv.z) * (1.0 - clamp(age/1.6,0.0,1.0)); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; if (dot(q,q) > 0.25) discard; gl_FragColor = vec4(uCol, 1.0 - clamp(vA/1.6,0.0,1.0)); }' })); pts.frustumCulled = false; scene.add(pts);
    let ptI = 0; const addPt = (p) => { ptsPos[ptI * 3] = p.x; ptsPos[ptI * 3 + 1] = p.y; ptsPos[ptI * 3 + 2] = p.z; ptsAge[ptI] = 0; ptI = (ptI + 1) % NP; };
    const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: 0xffb547, emissive: 0xff8a1a, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.6 })); scene.add(pod);

    let mother = null, minis = [], watcher = null, lancer = null, warden = null, pingT = 0, pingFrom = V(), manualPing = false;
    function build() {
      F.clear();
      makeCreatures();
      watcher = addDrone('watcher', 2, 'patrol', 1);
      lancer = addDrone('lancer', 3, 'hunt', 0.8);
      mother = addDrone('servitor', 4, 'mother', 1);
      warden = addDrone('warden', 2, 'haul', 0.9);
      minis = [];
      const shellR = ctx.DK.roll(5, 'shell', ctx.KIT.pool);
      const nodes = Math.max(1, mother.R.rings.length ? mother.R.rings[0].nodes : 4);
      for (let i = 0; i < nodes; i++) { const d = addDrone('shell', 5 + i, 'mini', 0.32); d.state.node = i; d.state.docked = true; minis.push(d); }
      void shellR;
      watcher.pos.set(14, 6, 0); lancer.pos.set(-6, 4, 10); mother.pos.copy(pillarAt).setY(12.5); warden.pos.copy(beacons[0]).setY(4); warden.state.leg = 1;
      ctx.applyLook();
    }
    F.clear = () => { for (const d of drones) ctx.dropRig(d.rig); drones.length = 0; for (const c of creatures) { scene.remove(c.m); c.mat.dispose(); } creatures.length = 0; for (const s of species) s.geo.dispose(); species.length = 0; };
    F.seen = new Set(); F.counts = {};

    /* ---------- steering ---------- */
    const tmp = V(), tmp2 = V(), loc = V();
    function face(d, target, dt) {   // turn the drone's root toward its heading, and its gaze toward what it looks at
      const r = d.rig.root, h = d.vel.lengthSq() > 0.04 ? Math.atan2(d.vel.x, d.vel.z) : d.yaw; let dy = h - d.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; d.yaw += dy * (1 - Math.exp(-dt * 2.5));
      r.position.copy(d.pos); r.rotation.set(0, d.yaw, 0); r.updateMatrixWorld(true);
      loc.copy(target); r.worldToLocal(loc); const gx = Math.max(-1, Math.min(1, Math.atan2(loc.x, loc.z) / 1.1)), gy = Math.max(-1, Math.min(1, Math.atan2(loc.y, Math.hypot(loc.x, loc.z)) / 0.8));
      return [gx, gy];
    }
    const seek = (d, target, speed, dt, k) => { tmp.subVectors(target, d.pos); const dist = tmp.length(); tmp.multiplyScalar(dist > 1e-3 ? Math.min(speed, dist * 1.2) / dist : 0); d.vel.lerp(tmp, 1 - Math.exp(-dt * (k || 1.6))); d.pos.addScaledVector(d.vel, dt); return dist; };
    const nearest = (p, maxD, filt) => { let best = null, bd = maxD * maxD; for (const c of creatures) { if (filt && !filt(c)) continue; const q = c.pos.distanceToSquared(p); if (q < bd) { bd = q; best = c; } } return best; };

    F.step = (dt, t) => {
      if (!creatures.length) return;
      F.counts = {};
      // creatures: school by species, wander, keep inside, flee drones
      for (const c of creatures) {
        const acc = tmp2.set(0, 0, 0); let nC = 0; const coh = V(), sep = V(), ali = V();
        for (const o of creatures) { if (o === c) continue; const dd = o.pos.distanceTo(c.pos); if (o.sp === c.sp && dd < 5) { coh.add(o.pos); ali.add(o.vel); nC++; } if (dd < (c.size + o.size) * 0.6) sep.add(tmp.subVectors(c.pos, o.pos).multiplyScalar(1 / Math.max(dd, 0.2))); }
        if (nC) { coh.multiplyScalar(1 / nC).sub(c.pos).multiplyScalar(0.25); ali.multiplyScalar(1 / nC).sub(c.vel).multiplyScalar(0.4); acc.add(coh).add(ali); }
        acc.addScaledVector(sep, 1.4);
        c.wob += dt * 0.5; acc.x += Math.sin(c.wob * 1.3 + c.sp) * 0.6; acc.z += Math.cos(c.wob * 1.1 + c.sp * 2) * 0.6; acc.y += (2.2 + (c.sp % 3) - c.pos.y) * 0.5;
        const rr = Math.hypot(c.pos.x, c.pos.z); if (rr > ARENA - 3) { acc.x -= c.pos.x / rr * (rr - ARENA + 3) * 1.5; acc.z -= c.pos.z / rr * (rr - ARENA + 3) * 1.5; }
        for (const d of drones) { if (d.role === 'mini' && d.state.docked) continue; const dd = d.pos.distanceTo(c.pos), fear = d.role === 'hunt' ? 9 : 5; if (dd < fear) acc.add(tmp.subVectors(c.pos, d.pos).setY(0).normalize().multiplyScalar((fear - dd) * (d.role === 'hunt' ? 2.2 : 1))); }
        c.vel.addScaledVector(acc, dt); const sp = c.vel.length(), mx = 3.2 / Math.sqrt(c.size); if (sp > mx) c.vel.multiplyScalar(mx / sp);
        c.pos.addScaledVector(c.vel, dt); c.pos.y = Math.max(0.6, c.pos.y);
        c.m.position.copy(c.pos); c.m.rotation.set(-c.vel.y * 0.2, Math.atan2(c.vel.x, c.vel.z), Math.sin(t * 2 + c.wob) * 0.12);
        c.sense = Math.max(0, c.sense - dt / 2.8); c.heat = Math.max(0, c.heat - dt * 2.5);
      }

      // Watcher: patrol a ring; sonar ping every 3.2 s (or on demand)
      { const d = watcher, a = t * 0.12 + d.t0, tgt = tmp.set(Math.cos(a) * 14, 6 + Math.sin(t * 0.5), Math.sin(a) * 14); seek(d, tgt, 3, dt);
        pingT += dt; if (pingT > 3.2 || manualPing) { pingT = 0; manualPing = false; pingFrom.copy(d.pos); d.state.scan = 1; }
        const age = pingT, R = Math.min(1, age / 1.1) * 16;
        ping.visible = age < 1.4; ping.position.copy(pingFrom); ping.scale.setScalar(Math.max(0.01, R)); pingMat.opacity = 0.09 * (1 - age / 1.4);
        floorU.uPingC.value.set(pingFrom.x, pingFrom.z); floorU.uPingR.value = R; floorU.uPingA.value = Math.max(0, 1 - age / 1.4);
        pingDisc.position.set(pingFrom.x, 0.03, pingFrom.z); pingDisc.scale.setScalar(Math.max(0.01, R)); pingDisc.material.opacity = 0.0;
        if (age < 1.1) for (const c of creatures) { if (Math.abs(c.pos.distanceTo(pingFrom) - R) < 0.9) sense(c, 'sonar', 1, t); }
        const near = nearest(d.pos, 16, (c) => t - c.seen < 2); const [gx, gy] = face(d, near ? near.pos : tmp.copy(d.pos).add(d.vel).setY(2), dt);
        d.rig.update(dt, { t, gx, gy, scan: (d.state.scan = Math.max(0, (d.state.scan || 0) - dt * 1.5)) }); }

      // Lancer: hunt what anyone has seen; sweep a beam otherwise
      { const d = lancer; let prey = d.state.prey; if (!prey || t - prey.seen > 4) prey = d.state.prey = nearest(d.pos, 30, (c) => t - c.seen < 1.5);
        let look; if (prey) { tmp.subVectors(d.pos, prey.pos).setY(0).normalize().multiplyScalar(5).add(prey.pos).setY(prey.pos.y + 3); seek(d, tmp, 6.5, dt, 2.2); look = prey.pos; }
        else { const a = t * 0.18 + 2; seek(d, tmp.set(Math.cos(a) * 10, 5, Math.sin(a * 1.3) * 10), 4, dt); look = tmp2.copy(d.pos).add(V().set(Math.sin(t * 0.9) * 8, -4, Math.cos(t * 0.9) * 8)); }
        const [gx, gy] = face(d, look, dt); d.rig.update(dt, { t, gx, gy, scan: prey ? 0.6 : 0 });
        const dir = V().subVectors(look, d.pos).normalize(), len = 13, ang = 0.26;
        beam.position.copy(d.pos); beam.quaternion.setFromUnitVectors(V().set(0, 0, 1), dir); beam.scale.set(Math.tan(ang) * len, Math.tan(ang) * len, len); beam.material.opacity = prey ? 0.2 : 0.11;
        for (const c of creatures) { tmp.subVectors(c.pos, d.pos); const L = tmp.length(); if (L < len && tmp.dot(dir) / L > Math.cos(ang)) sense(c, 'beam', 1, t); } }

      // Servitor: guard the pillar, see heat, mother the swarm
      { const d = mother, a = t * 0.2; seek(d, tmp.set(pillarAt.x + Math.cos(a) * 3, 12.5 + Math.sin(t * 0.7) * 0.6, pillarAt.z + Math.sin(a) * 3), 2, dt);
        const HR = 13; let hot = 0, near = null, nd = 1e9;
        for (const c of creatures) { const dd = Math.hypot(c.pos.x - d.pos.x, c.pos.z - d.pos.z); if (dd < HR) { c.heat = 1; c.mat.uniforms.uTemp.value = species[c.sp].temp; hot++; F.seen.add(c); if (dd < nd) { nd = dd; near = c; } } }
        F.counts.heat = hot; heatRing.position.set(d.pos.x, 0.3, d.pos.z); heatRing.scale.setScalar(HR); floorU.uHeatC.value.set(d.pos.x, d.pos.z); floorU.uHeatR.value = HR;
        const [gx, gy] = face(d, near ? near.pos : tmp.copy(pillarAt).setY(2), dt); d.rig.update(dt, { t, gx, gy });
        // launch the swarm when it sees enough, call it home after a while
        d.state.cool = (d.state.cool || 0) - dt;
        if (d.state.cool <= 0 && hot >= 4 && minis.every((m) => m.state.docked)) { minis.forEach((m) => { m.state.docked = false; m.vel.set(Math.random() - 0.5, -0.5, Math.random() - 0.5).multiplyScalar(4); }); d.state.out = 10; d.state.cool = 18; }
        if (d.state.out > 0) { d.state.out -= dt; if (d.state.out <= 0) minis.forEach((m) => { m.state.home = true; }); } }

      mother.rig.root.updateMatrixWorld(true);
      // Shell minis: docked on the mother's ring nodes, or schooling round her spraying lidar
      for (const d of minis) {
        if (d.state.docked) { const ok = mother.rig.ringNode(0, d.state.node, tmp); d.pos.copy(ok ? tmp : mother.pos); d.vel.set(0, 0, 0); }
        else if (d.state.home) { const ok = mother.rig.ringNode(0, d.state.node, tmp2); const dist = seek(d, ok ? tmp2 : mother.pos, 9, dt, 3); if (dist < 0.4) { d.state.home = false; d.state.docked = true; } }
        else { const acc = V().subVectors(mother.pos, d.pos).multiplyScalar(0.12); acc.y += (4 - d.pos.y) * 0.6; for (const o of minis) if (o !== d) { const dd = o.pos.distanceTo(d.pos); if (dd < 2) acc.add(tmp.subVectors(d.pos, o.pos).multiplyScalar(2 / Math.max(dd, 0.3))); }
          const prey = nearest(d.pos, 9); if (prey) { acc.add(tmp.subVectors(prey.pos, d.pos).multiplyScalar(0.3)); if (Math.random() < dt * 30) { for (let k = 0; k < 6; k++) addPt(tmp.copy(prey.pos).add(V().randomDirection().multiplyScalar(prey.size * 0.45))); sense(prey, 'lidar', 0.7, t); } }
          acc.x += Math.sin(t * 1.7 + d.state.node) * 2; acc.z += Math.cos(t * 1.3 + d.state.node) * 2;
          d.vel.addScaledVector(acc, dt); const sp = d.vel.length(); if (sp > 7) d.vel.multiplyScalar(7 / sp); d.pos.addScaledVector(d.vel, dt); }
        const [gx, gy] = face(d, tmp.copy(d.pos).add(d.vel).setY(d.pos.y - 1), dt); d.rig.update(dt, { t, gx, gy });
      }

      // Warden: haul the pod between beacons; reach for what comes close
      { const d = warden, b = beacons[d.state.leg]; const dist = seek(d, tmp.copy(b).setY(4.2), 2.6, dt); if (dist < 0.6) d.state.leg = 1 - d.state.leg;
        const near = nearest(d.pos, 5.5); const [gx, gy] = face(d, near ? near.pos : tmp.copy(beacons[d.state.leg]).setY(2), dt);
        const podW = V().copy(d.pos).add(V().set(0, -d.rig.recipe.arms.len * 0.8 * d.scale, 0.35 * d.scale)); pod.position.lerp(podW, 1 - Math.exp(-dt * 6)); pod.rotation.y += dt;
        if (near) { sense(near, 'touch', 1, t); near.tag = true; }
        d.rig.update(dt, { t, gx, gy, armTarget: (i, A, out) => { const tgtW = (i === 0 && near) ? near.pos : pod.position; out.copy(tgtW); d.rig.body.worldToLocal(out); return true; } }); }

      // creature looks from what saw them
      for (const c of creatures) { const u = c.mat.uniforms; u.uTime.value = t; u.uAmt.value = c.sense; u.uHeat.value = Math.max(c.heat, 0) * (c.sense > 0.6 ? 0.35 : 1); if (c.mode) u.uCol.value.copy(COL[c.mode]); u.uFog.value = F.fog ? 1 : 0; }
      for (let i = 0; i < NP; i++) ptsAge[i] += dt; ptsGeo.attributes.position.needsUpdate = true; ptsGeo.attributes.age.needsUpdate = true;
      F.counts = { heat: F.counts.heat || 0 }; for (const c of creatures) if (c.sense > 0.05 && c.mode) F.counts[c.mode] = (F.counts[c.mode] || 0) + 1;
      F.seenNow = creatures.filter((c) => c.sense > 0.05 || c.heat > 0.05).length; F.total = creatures.length; F.tagged = creatures.filter((c) => c.tag).length;
    };
    F.fog = true;
    F.ping = () => { manualPing = true; };
    F.swarm = () => { if (!mother) return; const out = minis.some((m) => !m.state.docked); if (out) minis.forEach((m) => { m.state.home = true; }); else { minis.forEach((m) => { m.state.docked = false; m.vel.set(Math.random() - 0.5, -0.5, Math.random() - 0.5).multiplyScalar(4); }); mother.state.out = 10; mother.state.cool = 18; } };
    F.reassemble = () => { drones.forEach((d, i) => { d.rig.assemble(-1); setTimeout(() => d.rig.assemble(1), 1400 + i * 120); }); };
    F.enter = () => { F.active = true; if (!drones.length) build(); };
    F.leave = () => { F.active = false; };
    F.rebuild = () => { build(); };
    F.drones = drones; F.creatures = creatures;
    return F;
  }
  window.DroneField = { init };
})();
