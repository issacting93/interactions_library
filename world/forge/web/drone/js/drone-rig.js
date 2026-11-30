/* DroneRig: a DroneMass build stood up in three.js and rigged, so the forge and the field can each make as many drones as they like.
     const rig = DroneRig.create(recipe, parts, { matFor(groupIndex), groups })
     rig.update(dt, { t, anim, gx, gy, armTarget(i, A, out) -> bool, scan })   gx, gy: where it looks, -1..1, in its own frame
     rig.assemble(+1 | -1)   the pieces fly in and lock (+1), or break apart and tumble (-1); rig.assembling tells whether it is moving
   Rigging: the body turns toward its gaze and the lens leads it; plates open on hinges with a scan pulse; split halves breathe; fins on
   damped springs lag the turn; rings spin on their tilts; the halo sways; arms are solved by FABRIK (window.IK, packages/motion/ik.js).
   Needs THREE (0.160), DroneMass, IK. Classic script -> window.DroneRig. */
(function () {
  'use strict';
  const THREE = window.THREE;
  const DONE = 1.6, Yv = new THREE.Vector3(0, 1, 0), pole = new THREE.Vector3(0, 0, 1), tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
  function geo(D) {
    const g = new THREE.BufferGeometry(), n = D.positions.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(D.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(D.normals, 3));
    g.setAttribute('aAO', new THREE.BufferAttribute(D.ao, 1)); g.setAttribute('aJoin', new THREE.BufferAttribute(D.join || new Float32Array(n), 1)); g.setAttribute('aBlend', new THREE.BufferAttribute(D.blend || new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));   // the metal samples triplanar; a uv is declared, never read
    g.setIndex(new THREE.BufferAttribute(D.indices, 1)); return g;
  }
  const ORDER = { body: 0, 'half+': 0, 'half-': 0, heart: 0, lens: 1, petal: 2, fin: 3, ring: 4, halo: 4, bone: 5, tip: 6 };
  let _gt = null; function glowTex() { if (_gt) return _gt; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); _gt = new THREE.CanvasTexture(cv); return _gt; }
  function create(recipe, parts, o) {
    const built = window.DroneMass.build(recipe, parts), groups = o.groups;
    const root = new THREE.Group(), body = new THREE.Group(), lens = new THREE.Group(), halfP = new THREE.Group(), halfN = new THREE.Group(), heart = new THREE.Group(), halo = new THREE.Group();
    const lensMount = new THREE.Group(), az = (recipe.lens.az || 0) * Math.PI / 180, el = (recipe.lens.el || 0) * Math.PI / 180;
    lensMount.position.fromArray(built.lensC); lensMount.rotation.set(-el, az, 0, 'YXZ'); lensMount.add(lens);   // the lens set off the centre line
    root.add(body); body.add(lensMount, halfP, halfN, heart, halo);
    const petals = [], fins = [], rings = [], bones = [], tips = [], meshes = [], organs = [];
    const hinge = (arr, i, pv, ax) => { if (!arr[i]) { const g = new THREE.Group(); g.position.set(pv[0], pv[1], pv[2]); g.userData.axis = new THREE.Vector3(ax[0], ax[1], ax[2]).normalize(); g.userData.v = 0; g.userData.a = 0; body.add(g); arr[i] = g; } return arr[i]; };
    let tris = 0, seed = recipe.seed * 31 + 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const p of built.pieces) {
      const gi = groups.indexOf(p.group), m = new THREE.Mesh(geo(p.mesh), o.matFor(gi)); m.frustumCulled = false; tris += p.mesh.indices.length / 3;
      if (p.group === 'panes') m.renderOrder = 2; if (p.group === 'lamps') m.renderOrder = 3;
      // where this piece flies in from when the drone assembles
      const d = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.2, rnd() - 0.5).normalize().multiplyScalar(built.extent * (1.4 + rnd() * 1.6));
      m.userData = { g: gi, scatter: d, spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5), delay: (ORDER[p.node] || 0) * 0.09 + rnd() * 0.12 };
      meshes.push({ m, g: gi });
      switch (p.node) {
        case 'lens': lens.add(m); break;
        case 'half+': halfP.add(m); break; case 'half-': halfN.add(m); break; case 'heart': heart.add(m); break; case 'halo': halo.add(m); break;
        case 'petal': hinge(petals, p.index, p.pivot, p.axis).add(m); break;
        case 'fin': hinge(fins, p.index, p.pivot, p.axis).add(m); break;
        case 'ring': { if (!rings[p.index]) { const g = recipe.rings[p.index], t = new THREE.Group(), s = new THREE.Group(); t.rotation.set(g.tx * Math.PI / 180, g.ty * Math.PI / 180, 0, 'YXZ'); t.add(s); body.add(t); s.userData.spin = g.spin; s.userData.r = g.r; s.userData.nodes = g.nodes; rings[p.index] = s; } rings[p.index].add(m); break; }
        case 'bone': { const k = p.arm * 8 + p.bone; if (!bones[k]) { bones[k] = new THREE.Group(); body.add(bones[k]); } bones[k].add(m); break; }
        case 'organ': { if (!organs[p.index]) { const g = new THREE.Group(); g.position.fromArray(p.pivot); g.userData.spin = p.spin || 1; body.add(g); organs[p.index] = g; } organs[p.index].add(m); break; }
        case 'tip': { const g = new THREE.Group(); g.add(m); body.add(g); tips[p.arm] = g; break; }
        default: body.add(m);
      }
    }
    // a soft glow behind a lit core, where the body shows one (the page tints it to the look's light)
    let glow = null; if (recipe.core.form === 'shelled' || recipe.core.form === 'split') { glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x66ddff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(recipe.core.r * 4.2); glow.renderOrder = 1; body.add(glow); }
    const arms = built.armRoots.map((r0, i) => { const n = recipe.arms.segs, bl = recipe.arms.len / n, J = [], L = []; for (let k = 0; k <= n; k++) J.push(new THREE.Vector3(r0[0], r0[1] - k * bl, r0[2])); for (let k = 0; k < n; k++) L.push(bl);
      return { root: new THREE.Vector3(r0[0], r0[1], r0[2]), J, lens: L, side: Math.sign(r0[0]) || (i % 2 ? -1 : 1), ph: i * 2.1 }; });
    const rig = { glow, recipe, built, root, body, lens, halfP, halfN, heart, halo, petals, fins, rings, bones, tips, arms, meshes, tris, extent: built.extent,
      hoverY: built.extent * 0.95 + (recipe.arms.n ? recipe.arms.len * 0.55 : 0), gaze: new THREE.Vector2(), gv: new THREE.Vector2(), asm: { t: DONE, dir: 0 } };

    rig.assemble = (dir) => { rig.asm.dir = dir; rig.asm.t = dir > 0 ? 0 : DONE; };
    Object.defineProperty(rig, 'assembling', { get: () => rig.asm.dir !== 0 });
    // world position of a ring's k-th node (for docking)
    rig.ringNode = (i, k, out) => { const r = rings[i]; if (!r) return null; const a = k / Math.max(1, r.userData.nodes) * Math.PI * 2 + 0.4; out.set(Math.cos(a) * r.userData.r, Math.sin(a) * r.userData.r, 0); return r.localToWorld(out); };

    rig.update = (dt, s) => {
      const R = recipe, a = s.anim === false ? 0 : 1, T = s.t;
      const g = rig.gaze, gv = rig.gv, k = 1 - Math.exp(-dt * 2.2), ox = g.x, oy = g.y; g.x += (s.gx - g.x) * k; g.y += (s.gy - g.y) * k; gv.set((g.x - ox) / Math.max(dt, 1e-3), (g.y - oy) / Math.max(dt, 1e-3));
      body.rotation.set(-g.y * 0.35 + el * 0.7, g.x * 0.55 - az * 0.7, Math.sin(T * 0.7) * 0.04 * a - gv.x * 0.04, 'YXZ');   // it turns the lens, not its nose, toward what it looks at
      lens.rotation.set(-g.y * 0.18, g.x * 0.22, 0, 'YXZ');
      const sc = Math.max(Math.pow(Math.max(0, Math.sin(T * 0.9 + R.seed)), 6) * a, s.scan || 0), open = R.shell.open + sc * 0.55;
      petals.forEach((p, i) => { p.quaternion.setFromAxisAngle(p.userData.axis, -(open + Math.sin(T * 1.7 + i) * 0.03 * a)); });
      const gap = R.core.r * (0.05 + sc * 0.18 + Math.sin(T * 1.1) * 0.02 * a); halfP.position.y = gap; halfN.position.y = -gap; heart.rotation.y = T * 0.8;
      const fl = 1 + sc * 0.25; lens.children.forEach((m) => { if (m.userData.g === 3) m.scale.set(fl, fl, 1); });
      fins.forEach((f, i) => { const u = f.userData, target = (-gv.x * 0.08 * Math.sign(f.position.x || 1) + gv.y * 0.06) + Math.sin(T * 2.1 + i * 0.7) * 0.05 * a; u.v += ((target - u.a) * 40 - u.v * 7) * dt; u.a += u.v * dt; f.quaternion.setFromAxisAngle(u.axis, u.a); });
      rings.forEach((r) => { r.rotation.z += r.userData.spin * dt * a; });
      organs.forEach((q) => { q.rotation.y += q.userData.spin * dt * a * (1 + sc * 3); });
      halo.rotation.z = Math.sin(T * 0.4) * 0.12 * a;
      arms.forEach((A, i) => {
        if (!(s.armTarget && s.armTarget(i, A, tv))) { const reach = R.arms.len * 0.82; tv.set(A.root.x + A.side * 0.25 + Math.sin(T * 0.9 + A.ph) * 0.25 * a, A.root.y - reach * (0.75 + 0.15 * Math.sin(T * 1.3 + A.ph) * a), A.root.z + 0.35 + g.y * 0.3 + Math.cos(T * 0.7 + A.ph) * 0.3 * a); }
        window.IK.fabrik(A.J, A.lens, A.root, tv, pole, 0.12);
        for (let b = 0; b < A.lens.length; b++) { const m = bones[i * 8 + b]; if (!m) continue; m.position.copy(A.J[b]); tv2.subVectors(A.J[b + 1], A.J[b]).normalize(); m.quaternion.setFromUnitVectors(Yv, tv2); }
        const tip = tips[i]; if (tip) { const n = A.lens.length; tip.position.copy(A.J[n]); tv2.subVectors(A.J[n], A.J[n - 1]).normalize(); tip.quaternion.setFromUnitVectors(Yv, tv2); }
      });
      // assembly: each piece eases in from its scatter point, core first, arms last; breaking reverses it with a tumble
      const A = rig.asm;
      if (A.dir !== 0) { A.t = Math.min(DONE, Math.max(0, A.t + A.dir * dt * 0.9)); if ((A.dir > 0 && A.t >= DONE) || (A.dir < 0 && A.t <= 0)) A.dir = 0; }   // it rests where it ended: home (DONE) or scattered (0)
      const asmT = A.t;
      for (const { m } of meshes) { const u = m.userData, e0 = Math.min(1, Math.max(0, (asmT - u.delay) / 0.75)), e = 1 - Math.pow(1 - e0, 3), off = 1 - e;
        if (off > 1e-4) { m.position.copy(u.scatter).multiplyScalar(off); m.rotation.set(u.spin.x * off, u.spin.y * off, u.spin.z * off); } else if (m.position.lengthSq() > 0) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); } }
    };
    rig.dispose = () => { root.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); if (root.parent) root.parent.remove(root); };
    return rig;
  }
  window.DroneRig = { create, geo };
})();
