/* WalkerKit: walking machines as a recipe, the Forge way. One recipe -> a skeleton of nodes (joints) carrying shapes (segments) ->
   the 2D design sheet and the rigged 3D both read the same shapes.
   Kinds, after Zac's sketchbook and a scout reference:
     automaton  capsule-block limbs on ball joints, a boxy torso, a small head on a neck, an antenna (the segmented robot pages)
     brute      great rounded shoulder and chest masses, the head sunk low and forward, huge fists, pistons across the joints (the brute pages)
     stalker    tall and lean, long panelled limbs, a narrow waist, a long head pushed forward (the scout reference)
     beetle     a low dome on short legs, two eyes in its face, the shell split into wing panels hinged on gears, a solar panel (the dome sketch)
   recipe = { format: 'walker', seed, kind, name, body: { ... }, parts: { plate, pad, lens, claw } }
   WalkerKit.build(recipe) -> { nodes: [{ id, parent, at, rot, shapes, role, side }], ground } ; a node's frame: y up, z forward; limbs hang along -y.
   Shapes: box { a, b, w, d, side, taper, round, g }, ball { c, r, g }, rod { a, b, r, g }, lens { c, r, n, g }, dome { c, r, h, g },
           cap { c, r, th0, th1, al0, al1, thk, g } (a patch of a sphere), gear { c, r, n, teeth, g }, kit { part, c, n, up, L, W, g }
   g: the look group (body, trim, fins, lamps, panes, collar). Classic script -> window.WalkerKit. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (r, a, b) => a + (b - a) * r(), pick = (r, a) => a[Math.floor(r() * a.length)];
  const KINDS = {
    automaton: { name: 'Automaton', ref: 'capsule-block limbs on ball joints, a boxy torso, a small head on a neck' },
    brute:     { name: 'Brute',     ref: 'great rounded shoulders, the head sunk low, huge fists, pistons across the joints' },
    stalker:   { name: 'Stalker',   ref: 'tall and lean, long panelled limbs, a long head pushed forward' },
    beetle:    { name: 'Beetle',    ref: 'a low dome on short legs, two eyes, shell wings hinged on gears, a solar panel' }
  };
  const KIND_IDS = Object.keys(KINDS);
  const HEADS = { box: 'Box', dome: 'Dome', wedge: 'Wedge', pod: 'Pod' }, HANDS = { fingers: 'Fingers', fist: 'Fist', claw: 'Claw', cannon: 'Cannon' };
  const BACKS = { none: 'None', pack: 'Pack', solar: 'Solar panel', fins: 'Fins' }, PADS = { round: 'Round', block: 'Block', none: 'None' };

  function roll(seed, kind, pool) {
    const k = KINDS[kind] ? kind : KIND_IDS[seed % KIND_IDS.length], r = rng(seed * 7919 + KIND_IDS.indexOf(k) * 131 + 3), P = pool || {};
    const parts = { plate: pick(r, P.shell || ['']), pad: pick(r, P.shell || ['']), lens: pick(r, P.lens || ['']), claw: pick(r, P.tip || ['']) };
    let b;
    if (k === 'automaton') b = { torsoW: rr(r, 0.6, 0.74), chestH: rr(r, 0.42, 0.52), absH: rr(r, 0.24, 0.32), torsoD: rr(r, 0.36, 0.44), taper: rr(r, 0.85, 1.05), hipW: rr(r, 0.46, 0.54),
      head: pick(r, ['box', 'box', 'dome']), headS: rr(r, 0.26, 0.32), neck: rr(r, 0.1, 0.16), fwd: 0.02, eyes: pick(r, [1, 1, 2]), antenna: r() < 0.75,
      upper: rr(r, 0.4, 0.46), fore: rr(r, 0.38, 0.44), armW: rr(r, 0.13, 0.16), foreK: 1, hand: pick(r, ['fingers', 'fist', 'claw']),
      thigh: rr(r, 0.48, 0.56), shin: rr(r, 0.46, 0.54), legW: rr(r, 0.15, 0.19), joints: 'ball', jr: 0.085, pistons: r() < 0.3, pad: pick(r, ['round', 'block', 'none']), padS: 0.17,
      hunch: rr(r, 0.02, 0.1), back: pick(r, ['none', 'pack', 'pack']), panels: 2 };
    else if (k === 'brute') b = { torsoW: rr(r, 1.15, 1.45), chestH: rr(r, 0.72, 0.88), absH: rr(r, 0.3, 0.4), torsoD: rr(r, 0.75, 0.9), taper: rr(r, 1.15, 1.35), hipW: rr(r, 0.6, 0.72),
      head: 'pod', headS: rr(r, 0.24, 0.3), neck: -0.06, fwd: rr(r, 0.2, 0.32), eyes: pick(r, [1, 2]), antenna: r() < 0.3,
      upper: rr(r, 0.5, 0.58), fore: rr(r, 0.56, 0.66), armW: rr(r, 0.24, 0.3), foreK: rr(r, 1.3, 1.55), hand: pick(r, ['fist', 'fist', 'claw', 'cannon']),
      thigh: rr(r, 0.42, 0.5), shin: rr(r, 0.42, 0.5), legW: rr(r, 0.27, 0.33), joints: 'ball', jr: 0.13, pistons: true, pad: 'round', padS: rr(r, 0.36, 0.44),
      hunch: rr(r, 0.28, 0.42), back: pick(r, ['pack', 'pack', 'solar']), panels: 3 };
    else if (k === 'stalker') b = { torsoW: rr(r, 0.66, 0.78), chestH: rr(r, 0.6, 0.7), absH: rr(r, 0.4, 0.48), torsoD: rr(r, 0.42, 0.5), taper: rr(r, 1.45, 1.75), hipW: rr(r, 0.38, 0.44),
      head: 'wedge', headS: rr(r, 0.2, 0.25), neck: rr(r, 0.26, 0.34), fwd: rr(r, 0.12, 0.2), eyes: 'visor', antenna: false,
      upper: rr(r, 0.68, 0.78), fore: rr(r, 0.68, 0.78), armW: rr(r, 0.12, 0.14), foreK: 1.1, hand: pick(r, ['fingers', 'fingers', 'claw']),
      thigh: rr(r, 0.82, 0.92), shin: rr(r, 0.85, 0.96), legW: rr(r, 0.15, 0.18), joints: 'hinge', jr: 0.07, pistons: r() < 0.4, pad: pick(r, ['block', 'block', 'none']), padS: rr(r, 0.18, 0.22),
      hunch: rr(r, 0.1, 0.2), back: pick(r, ['fins', 'none']), panels: 4 };
    else b = { dome: rr(r, 0.8, 1.05), domeH: rr(r, 0.62, 0.8), legsN: pick(r, [4, 6, 6]), legL: rr(r, 0.5, 0.66), legW: rr(r, 0.1, 0.13), eyes: 2, eyeS: rr(r, 0.13, 0.17),
      wings: true, gears: r() < 0.85, solar: r() < 0.55, open: rr(r, 0.1, 0.3), jr: 0.07, joints: 'ball', back: 'none', pistons: r() < 0.5 };
    return fix({ format: 'walker', seed, kind: k, name: KINDS[k].name, body: b, parts });
  }
  function fix(R) {
    const b = R.body;
    if (R.kind !== 'beetle') { b.torsoW = clamp(b.torsoW, 0.3, 1.8); b.headS = clamp(b.headS, 0.14, 0.45); b.upper = clamp(b.upper, 0.2, 1.1); b.fore = clamp(b.fore, 0.2, 1.1); b.thigh = clamp(b.thigh, 0.25, 1.2); b.shin = clamp(b.shin, 0.25, 1.2);
      if (!HEADS[b.head]) b.head = 'box'; if (!HANDS[b.hand]) b.hand = 'fist'; if (!BACKS[b.back]) b.back = 'none'; if (!PADS[b.pad]) b.pad = 'none'; }
    else { b.dome = clamp(b.dome, 0.5, 1.5); b.legsN = b.legsN <= 4 ? 4 : 6; b.legL = clamp(b.legL, 0.3, 1.1); }
    return R;
  }

  /* ---------- the skeleton ---------- */
  function build(R) {
    const b = R.body, nodes = [], N = (id, parent, at, rot, role, side) => { const n = { id, parent, at, rot: rot || [0, 0, 0], shapes: [], role: role || id, side: side || 0 }; nodes.push(n); return n; };
    const box = (n, a, bb, w, d, o) => n.shapes.push(Object.assign({ t: 'box', a, b: bb, w, d, g: 'body', round: 0.4, taper: 1 }, o || {}));
    const ball = (n, c, r, g) => n.shapes.push({ t: 'ball', c, r, g: g || 'collar' }), rod = (n, a, bb, r, g) => n.shapes.push({ t: 'rod', a, b: bb, r, g: g || 'collar' });
    const lens = (n, c, r, nn, g) => n.shapes.push({ t: 'lens', c, r, n: nn || [0, 0, 1], g: g || 'lamps' }), kit = (n, part, c, nn, up, L, W, g) => { if (part) n.shapes.push({ t: 'kit', part, c, n: nn, up, L, W, g: g || 'trim' }); };
    if (R.kind === 'beetle') return beetle(R, N, box, ball, rod, lens, kit, nodes);
    const jr = b.jr, joint = (n, c, r) => { if (b.joints === 'ball') ball(n, c, r || jr); else n.shapes.push({ t: 'rod', a: [c[0] - (r || jr) * 1.3, c[1], c[2]], b: [c[0] + (r || jr) * 1.3, c[1], c[2]], r: (r || jr) * 0.9, g: 'collar' }); };
    const W = b.torsoW, D = b.torsoD, top = b.absH + b.chestH;
    // pelvis and torso
    const pel = N('pelvis', null, [0, 0, 0]); box(pel, [0, -0.11, 0], [0, 0.11, 0], b.hipW, D * 0.75, { g: 'body' });
    const sp = N('spine', 'pelvis', [0, 0.11, 0], [b.hunch, 0, 0]);
    box(sp, [0, 0.02, 0], [0, b.absH, 0], W * 0.62, D * 0.78, { g: 'trim', round: 0.5 });
    box(sp, [0, b.absH, 0], [0, top, 0], W / Math.max(0.8, b.taper), D, { taper: b.taper, g: 'body', round: R.kind === 'brute' ? 0.85 : 0.45 });
    for (let i = 0; i < b.panels; i++) { const y = b.absH + b.chestH * (0.22 + i * 0.5 / Math.max(1, b.panels)), ww = W * (0.55 + 0.35 * b.taper * (y - b.absH) / b.chestH) / Math.max(0.8, b.taper); box(sp, [-ww * 0.5, y, D * 0.5], [ww * 0.5, y, D * 0.5], 0.02, 0.025, { g: 'collar', side: [0, 1, 0], round: 0 }); }
    kit(sp, R.parts.plate, [0, b.absH + b.chestH * 0.55, D * 0.5 + 0.012], [0, 0, 1], [0, 1, 0], b.chestH * 0.62, W * 0.42);
    if (R.kind !== 'brute') lens(sp, [0, b.absH + b.chestH * 0.3, D * 0.5 + 0.01], W * 0.07, [0, 0, 1]);
    // back
    if (b.back === 'pack') box(sp, [0, b.absH + 0.06, -D * 0.5 - D * 0.22], [0, top - 0.04, -D * 0.5 - D * 0.22], W * 0.62, D * 0.45, { g: 'trim', round: 0.6 });
    if (b.back === 'solar') { rod(sp, [0, top - 0.05, -D * 0.45], [0, top + 0.45, -D * 0.7], 0.035); box(sp, [-W * 0.75, top + 0.5, -D * 0.75], [W * 0.75, top + 0.5, -D * 0.75], 0.03, W * 0.7, { side: [0, 1, 0], g: 'panes', round: 0.1 });
      for (let i = -2; i <= 2; i++) box(sp, [i * W * 0.3, top + 0.52, -D * 0.75 - W * 0.35], [i * W * 0.3, top + 0.52, -D * 0.75 + W * 0.35], 0.02, 0.012, { side: [1, 0, 0], g: 'collar', round: 0 }); }
    if (b.back === 'fins') for (const s of [-1, 1]) n2fin(sp, s);
    function n2fin(n, s) { const a = [s * W * 0.22, top - 0.12, -D * 0.48], e = [s * W * 0.42, top + 0.12, -D * 1.35]; box(n, a, e, 0.05, 0.16, { g: 'fins', taper: 0.25, round: 0.2, side: [0, 0, 1] }); }
    // neck and head
    const nk = N('neck', 'spine', [0, top, D * 0.05], [-b.hunch * 0.9 + (R.kind === 'stalker' ? 0.35 : 0), 0, 0]);
    if (b.neck > 0) { rod(nk, [0, 0, 0], [0, b.neck, 0], b.headS * 0.18); joint(nk, [0, 0, 0], jr * 0.9); }
    const hd = N('head', 'neck', [0, Math.max(0, b.neck), b.fwd], [R.kind === 'stalker' ? 0.25 : 0, 0, 0]), h = b.headS;
    if (b.head === 'box') { box(hd, [0, 0, 0], [0, h, 0], h * 1.15, h * 1.05, { round: 0.35 }); box(hd, [0, h * 0.18, h * 0.5], [0, h * 0.78, h * 0.5], h * 0.95, 0.05, { g: 'trim', round: 0.3 }); }
    if (b.head === 'dome') { hd.shapes.push({ t: 'dome', c: [0, h * 0.25, 0], r: h * 0.62, h: h * 0.75, g: 'body' }); box(hd, [0, 0, 0], [0, h * 0.28, 0], h * 1.2, h * 1.2, { g: 'trim', round: 0.8 }); }
    if (b.head === 'wedge') { box(hd, [0, h * 0.5, -h * 0.9], [0, h * 0.5, h * 1.2], h * 0.85, h * 0.9, { side: [1, 0, 0], taper: 0.45, round: 0.3 }); box(hd, [0, h * 0.95, -h * 0.8], [0, h * 0.95, h * 0.6], h * 0.25, h * 0.12, { side: [1, 0, 0], g: 'trim', taper: 0.5, round: 0.2 }); }
    if (b.head === 'pod') { box(hd, [0, 0, -h * 0.3], [0, 0, h * 0.7], h * 1.3, h * 1.1, { side: [1, 0, 0], round: 0.9 }); }
    const ez = b.head === 'wedge' ? h * 1.1 : b.head === 'pod' ? h * 0.72 : h * 0.55, ey = b.head === 'wedge' ? h * 0.45 : b.head === 'pod' ? 0 : h * 0.55;
    if (b.eyes === 'visor') box(hd, [-h * 0.22, ey, ez - h * 0.25], [h * 0.22, ey, ez - h * 0.25], 0.035, 0.03, { g: 'lamps', side: [0, 1, 0], round: 0.5 });
    else if (b.eyes === 2) for (const s of [-1, 1]) lens(hd, [s * h * 0.24, ey, ez], h * 0.15, [0, 0, 1]);
    else lens(hd, [0, ey, ez], h * 0.24, [0, 0, 1]);
    if (b.antenna) { rod(hd, [h * 0.3, b.head === 'pod' ? h * 0.4 : h, -h * 0.2], [h * 0.42, (b.head === 'pod' ? h * 0.4 : h) + h * 1.3, -h * 0.35], 0.012); ball(hd, [h * 0.42, (b.head === 'pod' ? h * 0.4 : h) + h * 1.3, -h * 0.35], 0.03, 'lamps'); }
    // arms
    for (const s of [-1, 1]) {
      const sy = top - (R.kind === 'brute' ? b.padS * 0.5 : jr * 1.2), sh = N('shoulder' + s, 'spine', [s * (W * 0.5 + jr * 0.6), sy, 0], [-0.12, 0, s * (R.kind === 'brute' ? 0.22 : 0.1)], 'shoulder', s);
      joint(sh, [0, 0, 0], jr * 1.2);
      if (b.pad === 'round') sh.shapes.push({ t: 'dome', c: [s * b.padS * 0.15, b.padS * 0.15, 0], r: b.padS, h: b.padS * 0.95, g: 'body' });
      if (b.pad === 'block') box(sh, [s * 0.02, -b.padS * 0.5, 0], [s * 0.02, b.padS * 0.5, 0], b.padS * 1.1, b.padS * 1.3, { round: 0.4 });
      kit(sh, b.pad !== 'none' ? R.parts.pad : '', [s * (b.padS * 0.62 + 0.02), b.padS * 0.25, 0], [s, 0, 0], [0, 1, 0], b.padS * 0.8, b.padS * 0.6);
      const aw = b.armW; box(sh, [0, -jr, 0], [0, -b.upper, 0], aw, aw * 1.1, { taper: 0.9 });
      if (b.panels > 2) box(sh, [s * aw * 0.52, -b.upper * 0.25, 0], [s * aw * 0.52, -b.upper * 0.85, 0], 0.02, aw * 0.5, { g: 'trim', round: 0.2 });
      if (b.pistons) rod(sh, [0, -b.upper * 0.3, aw * 0.75], [0, -b.upper * 0.95, aw * 0.75], aw * 0.17);
      const el = N('elbow' + s, 'shoulder' + s, [0, -b.upper, 0], [-0.32, 0, 0], 'elbow', s), fw = aw * b.foreK;
      joint(el, [0, 0, 0], jr); box(el, [0, -jr * 0.8, 0], [0, -b.fore, 0], fw, fw * 1.05, { taper: R.kind === 'brute' ? 1.15 : 0.85, round: R.kind === 'brute' ? 0.75 : 0.4 });
      if (b.pistons) rod(el, [0, 0.05, aw * 0.75], [0, -b.fore * 0.45, aw * 0.75], aw * 0.1, 'trim');
      const hn = N('hand' + s, 'elbow' + s, [0, -b.fore, 0], [0, 0, 0], 'hand', s), hw = fw * (R.kind === 'brute' ? 1.15 : 1.05);
      if (b.hand === 'fist') box(hn, [0, 0, 0], [0, -hw * 1.2, 0], hw * 1.15, hw * 1.25, { round: 0.6, g: 'trim' });
      if (b.hand === 'cannon') { box(hn, [0, 0, 0], [0, -hw * 0.9, 0], hw * 1.1, hw * 1.1, { g: 'trim' }); rod(hn, [0, -hw * 0.45, hw * 0.3], [0, -hw * 0.45, hw * 2.4], hw * 0.28, 'collar'); lens(hn, [0, -hw * 0.45, hw * 2.42], hw * 0.22, [0, 0, 1]); }
      if (b.hand === 'fingers' || b.hand === 'claw') { box(hn, [0, 0, 0], [0, -hw * 0.75, 0], hw * 1.1, hw * 0.6, { g: 'trim', round: 0.3 });
        const nf = R.kind === 'stalker' ? 4 : 3, fl = (R.kind === 'stalker' ? 2.2 : 1.1) * hw;
        for (let i = 0; i < nf; i++) { const fx = (i / (nf - 1) - 0.5) * hw * 0.85;
          if (b.hand === 'claw' && R.parts.claw) kit(hn, R.parts.claw, [fx, -hw * 0.75, hw * 0.1], [0, 0, 1], [0, -1, 0], fl * 0.9, hw * 0.35, 'fins');
          else { box(hn, [fx, -hw * 0.75, 0], [fx, -hw * 0.75 - fl * 0.55, hw * 0.08], hw * 0.2, hw * 0.22, { round: 0.5 }); box(hn, [fx, -hw * 0.75 - fl * 0.58, hw * 0.08], [fx, -hw * 0.75 - fl, hw * 0.25], hw * 0.17, hw * 0.19, { round: 0.5, taper: 0.7 }); } }
        box(hn, [s * hw * 0.6, -hw * 0.2, hw * 0.1], [s * hw * 0.75, -hw * 0.75, hw * 0.35], hw * 0.22, hw * 0.24, { round: 0.5 }); }
    }
    // legs
    for (const s of [-1, 1]) {
      const hp = N('hip' + s, 'pelvis', [s * b.hipW * 0.3, -0.08, 0], [-0.14, 0, s * 0.05], 'hip', s), lw = b.legW;
      joint(hp, [0, 0, 0], jr * 1.15); box(hp, [0, -jr, 0], [0, -b.thigh, 0], lw * 1.1, lw * 1.2, { taper: 0.82 });
      kit(hp, R.kind === 'stalker' ? '' : R.parts.pad, [0, -b.thigh * 0.45, lw * 0.62], [0, 0, 1], [0, 1, 0], b.thigh * 0.5, lw * 0.8);
      if (b.panels > 3) box(hp, [s * lw * 0.56, -b.thigh * 0.2, 0], [s * lw * 0.56, -b.thigh * 0.9, 0], 0.018, lw * 0.6, { g: 'trim', round: 0.2 });
      if (b.pistons) rod(hp, [0, -b.thigh * 0.3, -lw * 0.75], [0, -b.thigh * 0.95, -lw * 0.75], lw * 0.15);
      const kn = N('knee' + s, 'hip' + s, [0, -b.thigh, 0], [0.3, 0, 0], 'knee', s);
      joint(kn, [0, 0, 0], jr); box(kn, [0, -0.02, lw * 0.5], [0, -b.shin * 0.25, lw * 0.55], lw * 0.9, 0.06, { g: 'trim', round: 0.4 });
      box(kn, [0, -jr * 0.8, 0], [0, -b.shin, 0], lw, lw * 1.1, { taper: R.kind === 'brute' ? 1.15 : 0.8 });
      if (b.pistons) rod(kn, [0, 0.05, -lw * 0.75], [0, -b.shin * 0.45, -lw * 0.75], lw * 0.09, 'trim');
      const ft = N('foot' + s, 'knee' + s, [0, -b.shin, 0], [-0.16, 0, 0], 'foot', s), fh = lw * 0.55;
      joint(ft, [0, 0, 0], jr * 0.85); box(ft, [0, -fh * 0.9, -lw * 0.55], [0, -fh * 0.9, lw * (R.kind === 'stalker' ? 2.2 : 1.9)], lw * 1.25, fh, { side: [1, 0, 0], round: 0.45, taper: 0.8 });
    }
    return ground({ nodes, R });
  }

  function beetle(R, N, box, ball, rod, lens, kit, nodes) {
    const b = R.body, Rr = b.dome, H = Rr * b.domeH;
    const bd = N('body', null, [0, 0, 0]);
    bd.shapes.push({ t: 'dome', c: [0, 0, 0], r: Rr * 0.93, h: H * 0.9, g: 'trim' });                       // the inner body under the wings
    bd.shapes.push({ t: 'dome', c: [0, 0, 0], r: Rr, h: -Rr * 0.28, g: 'body' });                            // the belly
    box(bd, [-Rr * 0.6, Rr * 0.05, Rr * 0.82], [Rr * 0.6, Rr * 0.05, Rr * 0.82], Rr * 0.4, Rr * 0.3, { side: [0, 1, 0], g: 'body', round: 0.7 });   // the face plate
    for (const s of [-1, 1]) lens(bd, [s * Rr * 0.3, Rr * 0.08, Rr * 0.98], Rr * b.eyeS, [0, 0, 1]);
    lens(bd, [0, Rr * 0.32, Rr * 0.86], Rr * 0.05, [0, 0.4, 1], 'lamps');
    kit(bd, R.parts.plate, [0, -Rr * 0.12, Rr * 0.97], [0, 0, 1], [0, 1, 0], Rr * 0.2, Rr * 0.5);
    // the shell: two wing panels hinged along the top, gears at the hinges
    for (const s of [-1, 1]) { const w = N('wing' + s, 'body', [0, H * 0.82, -Rr * 0.15], [0, 0, 0], 'wing', s);
      w.shapes.push({ t: 'cap', c: [0, -H * 0.82, Rr * 0.15], r: Rr * 1.02, th0: 0.12, th1: 1.62, al0: s > 0 ? -0.95 : Math.PI - 1.1, al1: s > 0 ? 1.1 : Math.PI + 0.95, thk: Rr * 0.05, g: 'body', side: s, squash: b.domeH });
      w.shapes.push({ t: 'cap', c: [0, -H * 0.82, Rr * 0.15], r: Rr * 1.06, th0: 0.62, th1: 0.72, al0: s > 0 ? -0.9 : Math.PI - 1.05, al1: s > 0 ? 1.05 : Math.PI + 0.9, thk: Rr * 0.03, g: 'collar', side: s, squash: b.domeH });
      kit(w, R.parts.pad, [s * Rr * 0.55, -H * 0.1, Rr * 0.15], [s * 0.7, 0.7, 0], [0, 0, 1], Rr * 0.5, Rr * 0.3, 'trim'); }
    if (b.gears) for (const s of [-1, 1]) { const gN = N('gear' + s, 'body', [s * Rr * 0.12, H * 0.84, Rr * 0.45], [0, 0, 0], 'gear', s);
      gN.shapes.push({ t: 'gear', c: [0, 0, 0], r: Rr * 0.13, n: [1, 0, 0], teeth: 12, g: 'collar' }); gN.shapes.push({ t: 'gear', c: [s * 0.02, Rr * 0.05, -Rr * 0.2], r: Rr * 0.09, n: [1, 0, 0], teeth: 9, g: 'trim' }); }
    if (b.solar) { const so = N('solar', 'body', [0, H * 0.95, -Rr * 0.35], [-0.35, 0, 0], 'solar');
      rod(so, [0, 0, 0], [0, Rr * 0.5, 0], Rr * 0.035); box(so, [-Rr * 0.7, Rr * 0.55, 0], [Rr * 0.7, Rr * 0.55, 0], 0.03, Rr * 0.75, { side: [0, 1, 0], g: 'panes', round: 0.1 });
      for (let i = -3; i <= 3; i++) box(so, [i * Rr * 0.2, Rr * 0.565, -Rr * 0.37], [i * Rr * 0.2, Rr * 0.565, Rr * 0.37], 0.016, 0.01, { side: [1, 0, 0], g: 'collar', round: 0 }); }
    // legs round the rim
    const n = b.legsN;
    for (let i = 0; i < n; i++) { const side = i < n / 2 ? 1 : -1, k = i % (n / 2), ang = (k / (n / 2 - 1) - 0.5) * 1.6, ax = side * Math.cos(ang), az = Math.sin(ang) * 1.1;
      const hp = N('hip' + i, 'body', [ax * Rr * 0.8, -Rr * 0.1, az * Rr * 0.8], [0, Math.atan2(ax, az), 0], 'leg', side), L = b.legL;
      ball(hp, [0, 0, 0], b.jr * 1.2); box(hp, [0, 0, b.jr], [0, L * 0.35, L * 0.75], b.legW, b.legW * 1.2, { side: [1, 0, 0], round: 0.5, taper: 0.8 });
      if (b.pistons) rod(hp, [0, b.legW * 0.6, b.jr], [0, L * 0.4, L * 0.55], b.legW * 0.15);
      const kn = N('knee' + i, 'hip' + i, [0, L * 0.35, L * 0.75], [0, 0, 0], 'knee', side);
      ball(kn, [0, 0, 0], b.jr); box(kn, [0, 0, 0], [0, -L * 1.05, L * 0.25], b.legW * 0.9, b.legW, { side: [1, 0, 0], round: 0.5, taper: 0.6 });
      ball(kn, [0, -L * 1.05, L * 0.25], b.legW * 0.55, 'trim'); }
    return ground({ nodes, R });
  }

  /* ---------- forward kinematics: world matrices, the ground, world-space shapes for the sheet ---------- */
  function rotM(e) { const [x, y, z] = e, a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), ee = Math.cos(z), f = Math.sin(z);
    // THREE 'XYZ': R = Rx * Ry * Rz
    return [c * ee, -c * f, d, a * f + b * d * ee, a * ee - b * d * f, -b * c, b * f - a * d * ee, b * ee + a * d * f, a * c]; }
  const mulM = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
  const apM = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  function world(nodes, pose) {
    const W = {}; for (const n of nodes) { const p = n.parent ? W[n.parent] : { M: [1, 0, 0, 0, 1, 0, 0, 0, 1], o: [0, 0, 0] }, rot = pose && pose[n.id] ? n.rot.map((v, i) => v + pose[n.id][i]) : n.rot;
      const o = p.o.map((v, i) => v + apM(p.M, n.at)[i]); W[n.id] = { M: mulM(p.M, rotM(rot)), o }; }
    return W; }
  const toW = (w, v) => { const q = apM(w.M, v); return [q[0] + w.o[0], q[1] + w.o[1], q[2] + w.o[2]]; };
  function corners(s) { const a = s.a, b = s.b, ax = norm(sub(b, a)); let sd = s.side || (Math.abs(ax[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0]); sd = norm(sub(sd, mul(ax, dot(sd, ax)))); const dp = cross(ax, sd), o = [];
    for (const [p, k] of [[a, 1], [b, s.taper || 1]]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push(add(add(p, mul(sd, u * s.w * 0.5 * k)), mul(dp, v * s.d * 0.5 * k))); return o; }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function capPts(s, n) { const o = []; const sq = s.squash || 1, P = (th, al) => add(s.c, [Math.sin(th) * Math.cos(al) * s.r, Math.cos(th) * s.r * sq, Math.sin(th) * Math.sin(al) * s.r]);
    for (let i = 0; i <= n; i++) o.push(P(s.th0, s.al0 + (s.al1 - s.al0) * i / n)); for (let i = 0; i <= n; i++) o.push(P(s.th0 + (s.th1 - s.th0) * i / n, s.al1)); for (let i = n; i >= 0; i--) o.push(P(s.th1, s.al0 + (s.al1 - s.al0) * i / n)); for (let i = n; i >= 0; i--) o.push(P(s.th0 + (s.th1 - s.th0) * i / n, s.al0)); return o; }
  // sample points of a shape, in its node's frame (for bounds and the ground)
  function samples(s) {
    if (s.t === 'box') return corners(s); if (s.t === 'rod') return [s.a, s.b]; if (s.t === 'kit') return [s.c];
    if (s.t === 'ball' || s.t === 'lens' || s.t === 'gear') { const r = s.r; return [[0, -r, 0], [0, r, 0], [r, 0, 0], [-r, 0, 0], [0, 0, r], [0, 0, -r]].map((d) => add(s.c, d)); }
    if (s.t === 'dome') { const o = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; o.push(add(s.c, [Math.cos(a) * s.r, 0, Math.sin(a) * s.r])); } o.push(add(s.c, [0, s.h, 0])); return o; }
    if (s.t === 'cap') return capPts(s, 4); return [];
  }
  function ground(B) { const W = world(B.nodes); let minY = Infinity; for (const n of B.nodes) for (const s of n.shapes) for (const p of samples(s)) minY = Math.min(minY, toW(W[n.id], p)[1]);
    B.nodes[0].at = [0, -minY, 0]; B.height = 0; const W2 = world(B.nodes); let maxY = 0, ext = 0; for (const n of B.nodes) for (const s of n.shapes) for (const p of samples(s)) { const q = toW(W2[n.id], p); maxY = Math.max(maxY, q[1]); ext = Math.max(ext, Math.abs(q[0]), Math.abs(q[2])); }
    B.height = maxY; B.extent = Math.max(maxY * 0.6, ext); return B; }

  /* ---------- the 2D sheet: front and side elevations drawn from the same shapes, a parts list ---------- */
  const f1 = (v) => (+v).toFixed(1);
  function hull(P) { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); }
  const COLS = { body: ['#191b20', '#e6e2d8'], trim: ['#22252b', '#cfc8b8'], fins: ['#1f2227', '#e6e2d8'], collar: ['#2a2418', '#d8b46a'], lamps: ['#7ad0ff', '#c8f0ff'], panes: ['#14303a', '#7ad0ff'] };
  function elevation(B, parts, view, box, partG) {
    const W = world(B.nodes), items = [], P = view === 'front' ? (q) => [q[0], -q[1], q[2]] : (q) => [q[2], -q[1], q[0]];
    for (const n of B.nodes) for (const s of n.shapes) {
      const w = W[n.id], T = (v) => P(toW(w, v));
      if (s.t === 'box') { const pts = corners(s).map(T), dz = pts.reduce((a, q) => a + q[2], 0) / pts.length; items.push({ z: dz, k: 'poly', pts: hull(pts.map((q) => [q[0], q[1]])), g: s.g }); }
      else if (s.t === 'rod') { const a = T(s.a), b2 = T(s.b); items.push({ z: (a[2] + b2[2]) / 2, k: 'line', a, b: b2, r: s.r, g: s.g }); }
      else if (s.t === 'ball' || s.t === 'gear') { const c = T(s.c); items.push({ z: c[2], k: 'circ', c, r: s.r, g: s.g, gear: s.t === 'gear' }); }
      else if (s.t === 'lens') { const c = T(s.c), nn = norm(apM(w.M, s.n)), face = view === 'front' ? nn[2] : nn[0]; items.push({ z: c[2] + 0.01, k: 'circ', c, r: s.r, rx: s.r * Math.max(0.2, Math.abs(face)), g: 'lamps' }); }
      else if (s.t === 'dome') { const pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; pts.push(T(add(s.c, [Math.cos(a) * s.r, Math.sin(a) * s.h, 0]))); pts.push(T(add(s.c, [0, Math.sin(a) * s.h, Math.cos(a) * s.r]))); } for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; pts.push(T(add(s.c, [Math.cos(a) * s.r, 0, Math.sin(a) * s.r]))); }
        items.push({ z: pts.reduce((a, q) => a + q[2], 0) / pts.length - 0.05, k: 'poly', pts: hull(pts.map((q) => [q[0], q[1]])), g: s.g }); }
      else if (s.t === 'cap') { const pts = capPts(s, 10).map(T); items.push({ z: pts.reduce((a, q) => a + q[2], 0) / pts.length + 0.1, k: 'poly', pts: pts.map((q) => [q[0], q[1]]), g: s.g, open: true }); }
      else if (s.t === 'kit' && parts[s.part]) { const c = T(s.c), nn = norm(apM(w.M, s.n)), face = view === 'front' ? nn[2] : nn[0]; if (face > 0.3) items.push({ z: c[2] + 0.02, k: 'kit', c, s, w }); }
    }
    // fit
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const grow = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (const it of items) { if (it.k === 'poly') it.pts.forEach((q) => grow(q[0], q[1])); else if (it.k === 'line') { grow(it.a[0], it.a[1]); grow(it.b[0], it.b[1]); } else if (it.k === 'circ' || it.k === 'kit') grow(it.c[0], it.c[1]); }
    const k = Math.min(box.w / (x1 - x0 || 1), box.h / (y1 - y0 || 1)) * 0.9, ox = box.x + box.w / 2 - (x0 + x1) / 2 * k, oy = box.y + box.h - 10 - y1 * k, S = (q) => [ox + q[0] * k, oy + q[1] * k];
    items.sort((a, b) => a.z - b.z); let out = '';
    for (const it of items) { const [fill, ink] = COLS[it.g] || COLS.body;
      if (it.k === 'poly') out += `<path d="${it.pts.map((q, i) => (i ? 'L' : 'M') + S(q).map(f1).join(',')).join('')}Z" fill="${fill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`;
      if (it.k === 'line') { const a = S(it.a), b2 = S(it.b); out += `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b2[0])}" y2="${f1(b2[1])}" stroke="${ink}" stroke-width="${f1(Math.max(1.5, it.r * 2 * k))}" stroke-linecap="round"/>`; }
      if (it.k === 'circ') { const c = S(it.c); out += it.rx != null ? `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(it.rx * k)}" ry="${f1(it.r * k)}" fill="${fill}" stroke="${ink}" stroke-width="1.2"/>` : `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(it.r * k)}" fill="${fill}" stroke="${ink}" stroke-width="1.3"${it.gear ? ' stroke-dasharray="3 2"' : ''}/>`; }
      if (it.k === 'kit' && partG) { const c = S(it.c), up = norm(apM(it.w.M, it.s.up)), ang = Math.atan2(-up[1], view === 'front' ? up[0] : up[2]) * 180 / Math.PI; out += `<g opacity=".9">${partG(parts[it.s.part], c[0] - Math.cos(ang * Math.PI / 180) * it.s.L * k * 0.5, c[1] - Math.sin(ang * Math.PI / 180) * it.s.L * k * 0.5, ang, it.s.L * k, false, 'kit')}</g>`; } }
    return { svg: out, k, ground: oy };
  }
  function svg(R, parts) {
    const B = build(R), Wd = 1000, H = 1200, DK = root.DroneKit, partG = DK && DK.partG, b = R.body;
    const txt = (x, y, s, c, an) => `<text x="${f1(x)}" y="${f1(y)}" class="${c || 't'}"${an ? ` text-anchor="${an}"` : ''}>${String(s).replace(/[<>&]/g, '')}</text>`;
    let out = `<rect x="20" y="20" width="960" height="104" class="pn"/><line x1="720" y1="20" x2="720" y2="124" class="hl"/>` + txt(40, 74, R.name.toUpperCase(), 'big') + txt(40, 106, KINDS[R.kind].ref, 'it');
    out += txt(740, 50, 'No.', 'm') + txt(960, 64, String(R.seed).padStart(4, '0'), 'no', 'end') + txt(740, 92, `height ${B.height.toFixed(2)} m`, 'm') + txt(740, 112, R.kind === 'beetle' ? `${b.legsN} legs · ${b.solar ? 'solar' : 'no panel'}` : `${HEADS[b.head]} head · ${HANDS[b.hand]}`, 'm');
    out += `<rect x="20" y="140" width="580" height="800" class="pn"/>` + txt(34, 166, 'FRONT', 'h') + `<rect x="616" y="140" width="364" height="800" class="pn"/>` + txt(630, 166, 'SIDE', 'h');
    const fv = elevation(B, parts, 'front', { x: 40, y: 185, w: 540, h: 740 }, partG), sv = elevation(B, parts, 'side', { x: 630, y: 185, w: 336, h: 740 }, partG);
    out += `<line x1="30" y1="${f1(fv.ground)}" x2="590" y2="${f1(fv.ground)}" class="gl"/><line x1="626" y1="${f1(sv.ground)}" x2="970" y2="${f1(sv.ground)}" class="gl"/>` + fv.svg + sv.svg;
    // a head-height ruler beside the front view
    { const hh = (R.kind === 'beetle' ? b.dome * 0.5 : b.headS) * fv.k, n = Math.floor((B.height * fv.k) / hh); let r = ''; for (let i = 0; i <= n; i++) r += `<line x1="34" y1="${f1(fv.ground - i * hh)}" x2="${i % 2 ? 40 : 46}" y2="${f1(fv.ground - i * hh)}" class="dm"/>`; out += r + txt(50, fv.ground - n * hh - 6, R.kind === 'beetle' ? `${n} half-shells` : `${(B.height / b.headS).toFixed(1)} heads tall`, 'm'); }
    // the parts list
    const rows = R.kind === 'beetle' ? [['Shell', `dome r ${b.dome.toFixed(2)} · wings on ${b.gears ? 'gears' : 'hinges'}`], ['Eyes', `2 · r ${(b.dome * b.eyeS).toFixed(2)}`], ['Legs', `${b.legsN} · ${b.legL.toFixed(2)} m${b.pistons ? ' · pistons' : ''}`], ['Back', b.solar ? 'solar panel on a mast' : 'bare'], ['Kit', `${R.parts.plate} face · ${R.parts.pad} wing badge`]]
      : [['Torso', `${b.torsoW.toFixed(2)} wide · chest ${b.chestH.toFixed(2)} · hunch ${(b.hunch * 57.3).toFixed(0)}°`], ['Head', `${HEADS[b.head]} · ${b.eyes === 'visor' ? 'visor' : b.eyes + ' eye' + (b.eyes > 1 ? 's' : '')}${b.antenna ? ' · antenna' : ''}`], ['Arms', `${b.upper.toFixed(2)} + ${b.fore.toFixed(2)} m · ${HANDS[b.hand]}`],
        ['Legs', `${b.thigh.toFixed(2)} + ${b.shin.toFixed(2)} m · ${b.joints} joints${b.pistons ? ' · pistons' : ''}`], ['Shoulders', `${PADS[b.pad]} pads · back: ${BACKS[b.back]}`], ['Kit', `${R.parts.plate} chest · ${R.parts.pad} pads · ${b.hand === 'claw' ? R.parts.claw + ' claws' : ''}`]];
    out += `<rect x="20" y="956" width="960" height="224" class="pn"/>` + txt(34, 982, 'PARTS', 'h');
    rows.forEach(([a, v], i) => { const x = 40 + (i % 2) * 470, y = 1016 + Math.floor(i / 2) * 52; out += txt(x, y, a, 'cb') + txt(x, y + 22, v, 'm'); });
    const css = `<style>.t{font:15px ui-monospace,Menlo,monospace;fill:#e6e2d8}.big{font:600 44px ui-monospace,Menlo,monospace;letter-spacing:.12em;fill:#e6e2d8}.no{font:300 40px ui-monospace,Menlo,monospace;fill:#d8b46a}.it{font:italic 18px Georgia,serif;fill:#a49d8f}
      .h{font:600 17px ui-monospace,Menlo,monospace;letter-spacing:.16em;fill:#d8b46a}.m{font:15px ui-monospace,Menlo,monospace;fill:#a49d8f}.cb{font:600 19px ui-monospace,Menlo,monospace;fill:#e6e2d8}.pn{fill:#101216;stroke:#2a2d33}.hl{stroke:#2a2d33}.gl{stroke:#5c574e;stroke-dasharray:8 5}.dm{stroke:#5c574e;stroke-width:1.2}
      .kit{fill:none;stroke:#d8b46a}.kit path,.kit polyline,.kit polygon,.kit circle,.kit ellipse{fill:#2a2418;stroke:#d8b46a}</style>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="xMidYMin meet">${css}<g class="fig-g">${out}</g></svg>`;
  }
  // a small front view alone, for the bloom
  function thumb(R, parts) { const B = build(R), fv = elevation(B, parts, 'front', { x: 0, y: 0, w: 300, h: 300 }, root.DroneKit && root.DroneKit.partG); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><style>.kit{fill:none;stroke:#d8b46a}.kit path{fill:#2a2418;stroke:#d8b46a}</style><g class="fig-g">${fv.svg}</g></svg>`; }

  /* ---------- the bloom: one or two slots changed ---------- */
  const OPS = [
    ['head', (R, r) => { if (R.kind !== 'beetle') R.body.head = pick(r, Object.keys(HEADS).filter((h) => h !== R.body.head)); else R.body.eyeS *= rr(r, 0.75, 1.35); }],
    ['hands', (R, r) => { if (R.kind !== 'beetle') R.body.hand = pick(r, Object.keys(HANDS).filter((h) => h !== R.body.hand)); else R.body.legsN = R.body.legsN === 4 ? 6 : 4; }],
    ['back', (R, r) => { if (R.kind !== 'beetle') R.body.back = pick(r, Object.keys(BACKS).filter((h) => h !== R.body.back)); else R.body.solar = !R.body.solar; }],
    ['pistons', (R) => { R.body.pistons = !R.body.pistons; }],
    ['shoulders', (R, r) => { if (R.kind !== 'beetle') { R.body.pad = pick(r, Object.keys(PADS).filter((h) => h !== R.body.pad)); R.body.padS *= rr(r, 0.8, 1.3); } else R.body.gears = !R.body.gears; }],
    ['bulk', (R, r) => { const k = rr(r, 0.8, 1.25); if (R.kind !== 'beetle') { R.body.torsoW *= k; R.body.armW *= k; R.body.legW *= k; } else R.body.dome *= k; }],
    ['limbs', (R, r) => { const k = rr(r, 0.8, 1.25); if (R.kind !== 'beetle') { R.body.upper *= k; R.body.fore *= k; R.body.thigh *= rr(r, 0.85, 1.2); R.body.shin *= rr(r, 0.85, 1.2); } else R.body.legL *= k; }],
    ['hunch', (R, r) => { if (R.kind !== 'beetle') R.body.hunch = clamp(R.body.hunch + rr(r, -0.2, 0.25), 0, 0.5); else R.body.domeH = clamp(R.body.domeH * rr(r, 0.8, 1.2), 0.5, 1); }],
    ['kit plate', (R, r, P) => { R.parts.plate = pick(r, P.shell); }], ['kit pad', (R, r, P) => { R.parts.pad = pick(r, P.shell); }]
  ];
  function mutate(R0, seed, pool) { const r = rng(seed * 7717 + 5), R = JSON.parse(JSON.stringify(R0)), n = r() < 0.6 ? 1 : 2, did = []; for (let i = 0; i < n; i++) { const op = pick(r, OPS); op[1](R, r, pool); did.push(op[0]); } return { recipe: fix(R), changed: did }; }
  function normalize(o, pool) { const R = roll(+o.seed || 1, o.kind, pool); if (o.body) Object.assign(R.body, o.body); if (o.parts) Object.assign(R.parts, o.parts); return fix(R); }

  root.WalkerKit = { KINDS, KIND_IDS, HEADS, HANDS, BACKS, PADS, roll, fix, build, world, rotM, svg, thumb, mutate, normalize, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.WalkerKit;
})(typeof window !== 'undefined' ? window : globalThis);
