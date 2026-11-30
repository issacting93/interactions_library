/* Drone: the drone shape grammar as a generator, then warped.
 *
 * Read from three reference boards (spherical scouts, sentries, saucers, split pods, crescent turbine shells,
 * faceted cores, domed crawlers). The grammar they share, as rules:
 *
 *   1  One shell dominates: the body is about two thirds of everything drawn; appendages are small.
 *   2  One lens leads: a single big eye, set off-centre toward the front; the rest are small sensors.
 *   3  Appendages come in pairs: X of cone fins, swept blades, side cannons, tripod legs.
 *   4  The shell is plated, not smooth: an equator seam, one or two panels, one accent stripe or band.
 *   5  Two colours and one glow: a body material, one accent, and the light in the lens.
 *   6  Hang-ons are few and dark: cables, antennae and vents sit on the underside and never outweigh the shell.
 *   7  Silhouette is roughly as wide as tall.
 *
 * Same structure as the other forges (packages/forge/eldritch.js): bases are the designed kinds as drawn,
 * departure 0 is the base untouched, each warp changes one thing in place, and measure() / judge() score the
 * result against the designed set (and against the base as drawn, so a base is never flagged for what it was).
 * Pure: generate(seed, warps, opts) gives the same spec every time; svg(spec, opts) draws it.
 * Plain-script IIFE (window.Drone); also loads under node for checks.
 */
(function (root) {
  "use strict";

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RAD = Math.PI / 180;
  const f1 = v => (+v).toFixed(1), f2 = v => (+v).toFixed(2);
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rr = (r, a, b) => a + (b - a) * r();
  const CX = 200, CY = 210, PITCH = 14 * RAD;

  /* ---------- palettes: body, one accent, one glow ---------- */
  const PALETTES = {
    bone:   { name: "Bone and gold",  base: "#d9d4c6", light: "#f4f0e4", dark: "#8d887a", trim: "#ebe6d8", accent: "#e7c35a", glow: "#5aa7ff", ink: "#23221d", glass: "#0b1422" },
    slate:  { name: "Slate and cyan", base: "#56667c", light: "#93a5bc", dark: "#262f3c", trim: "#3a475a", accent: "#35d3ff", glow: "#ff5646", ink: "#0c1118", glass: "#0a0e14" },
    rust:   { name: "Teal and amber", base: "#6c8782", light: "#a9bdb6", dark: "#2c3c3b", trim: "#c9a083", accent: "#ff9a1f", glow: "#ff9a1f", ink: "#141a19", glass: "#10100c" },
    ash:    { name: "Ash and red",    base: "#aab0b6", light: "#e3e7ea", dark: "#5a5f65", trim: "#d3d7da", accent: "#ff5a3c", glow: "#ff5a3c", ink: "#1b1d20", glass: "#150b0a" },
    brass:  { name: "Grey and brass", base: "#8d8f90", light: "#cbcac4", dark: "#47494b", trim: "#c9a24a", accent: "#c9a24a", glow: "#ffd36a", ink: "#1a1b1c", glass: "#14110a" },
    hazard: { name: "Hazard yellow",  base: "#d6b73a", light: "#f3dc72", dark: "#7b681a", trim: "#2b4743", accent: "#2b4743", glow: "#4ff2d0", ink: "#1d1a08", glass: "#06201c" }
  };

  /* ---------- bases: the designed kinds ---------- */
  // Every feature is relative to the shell radius R where it sits on the shell (lens r, stripes, cannons, vents),
  // absolute where it hangs off it (fins, legs, cables), so the Mass warp swells the shell and leaves hang-ons alone.
  const blank = (id, kind, R, pal) => ({ base: id, kind, R, rx: R, ry: R, pal, lenses: [], seams: [], panels: [], stripes: [], vents: [], bolts: [],
    fins: [], cannons: [], legs: [], cables: [], antennas: [], dents: [], cracks: [], soot: [], split: null, ring: false, dim: 0 });
  const X_FINS = [-42, 42, 138, 222];
  function fin(a, len, w, style, rootf, o) { return Object.assign({ a, len, w, style, rootf, sweep: 0, stripe: false, layer: "back" }, o || {}); }
  function pickPal(r, list) { return list[Math.floor(r() * list.length)]; }

  const BASES = {
    lantern: { name: "Lantern drone", order: "Orbis", build(r) {
      const R = rr(r, 66, 80), S = blank("lantern", "sphere", R, pickPal(r, ["bone", "bone", "hazard", "ash"]));
      S.lenses.push({ az: rr(r, -40, -14), el: rr(r, -14, -2), rf: rr(r, .3, .38), type: "eye" });
      S.seams.push({ az: 0, el: rr(r, 60, 80), d: 0 }, { az: rr(r, 55, 90), el: rr(r, -10, 10), d: rr(r, -.1, .2) });
      S.stripes.push({ az: rr(r, -62, -44), el: rr(r, 8, 28), d: rr(r, .1, .3), wf: .1 });
      S.panels.push({ az: rr(r, 58, 80), el: rr(r, -10, 10), a: rr(r, 18, 26), tone: 2 });
      const len = R * rr(r, .66, .86), w = R * rr(r, .26, .34), sw = R * rr(r, .04, .14);
      X_FINS.forEach(a => S.fins.push(fin(a, len, w, "cone", .72, { sweep: sw, stripe: true })));
      return S;
    } },
    sentry: { name: "Spiked sentry", order: "Orbis", build(r) {
      const R = rr(r, 66, 78), S = blank("sentry", "sphere", R, pickPal(r, ["slate", "slate", "rust", "brass"]));
      S.lenses.push({ az: rr(r, -44, -24), el: rr(r, -8, 6), rf: rr(r, .24, .3), type: "eye" });
      S.seams.push({ az: 0, el: rr(r, 55, 75), d: .1 }, { az: rr(r, -30, 30), el: rr(r, 5, 25), d: rr(r, -.25, -.05) });
      S.panels.push({ az: rr(r, 20, 50), el: rr(r, 15, 40), a: rr(r, 20, 28), tone: 0 }, { az: rr(r, -60, -35), el: rr(r, -35, -15), a: rr(r, 16, 22), tone: 2 }, { az: rr(r, 40, 65), el: rr(r, -35, -20), a: 18, tone: 0 });
      S.vents.push({ az: rr(r, 30, 50), el: rr(r, -50, -36), n: 3, rf: .028 });
      const ang = [-70, -112, -38];
      ang.forEach((a, i) => S.fins.push(fin(a + rr(r, -6, 6), R * (.5 - i * .06), R * .15, "spike", .82, { layer: "back", accentTip: true })));
      S.cannons.push({ az: rr(r, 70, 84), el: rr(r, 4, 16), lf: .36, wf: .17 }, { az: -rr(r, 70, 84), el: rr(r, -4, 8), lf: .36, wf: .17 });
      return S;
    } },
    helm: { name: "Helm drone", order: "Orbis", build(r) {
      const R = rr(r, 70, 84), S = blank("helm", "sphere", R, pickPal(r, ["rust", "rust", "slate", "bone"]));
      S.lenses.push({ az: rr(r, 58, 76), el: rr(r, -8, 4), rf: rr(r, .22, .28), type: "eye" });
      const pa = rr(r, -24, -10), pe = rr(r, 14, 26), pr = rr(r, 48, 58);
      S.panels.push({ az: pa, el: pe, a: pr, tone: 2 }, { az: rr(r, 10, 40), el: rr(r, -45, -30), a: rr(r, 24, 32), tone: 0 });
      S.seams.push({ az: pa, el: pe, d: Math.cos(pr * RAD) });
      S.stripes.push({ az: rr(r, -50, -30), el: rr(r, 20, 40), d: rr(r, .2, .4), wf: .08 });
      S.fins.push(fin(rr(r, -138, -118), R * rr(r, .8, 1.0), R * rr(r, .3, .38), "blade", .74, { sweep: R * rr(r, .1, .25) }));
      S.fins.push(fin(150 + rr(r, -8, 8), R * .34, R * .16, "cone", .8), fin(30 + rr(r, -8, 8), R * .34, R * .16, "cone", .8, { flipY: true }));
      for (let i = 0; i < 3; i++) S.cables.push({ az: (i - 1) * 32 + rr(r, -8, 8), el: -62 + rr(r, -6, 6), len: R * rr(r, .5, .8), off: R * rr(r, -.25, .25), w: R * .07 });
      return S;
    } },
    saucer: { name: "Threat saucer", order: "Discata", build(r) {
      const R = rr(r, 66, 78), S = blank("saucer", "saucer", R, pickPal(r, ["ash", "brass", "slate"]));
      S.rx = R * 1.22; S.ry = R * .5; S.ring = true;
      S.lenses.push({ az: rr(r, -14, 14), el: rr(r, 28, 40), rf: .11, type: "slit" });
      S.seams.push({ az: 0, el: 90, d: .55 }, { az: 0, el: 90, d: .85 });
      S.panels.push({ az: -50, el: 20, a: 22, tone: 0 }, { az: 50, el: 20, a: 22, tone: 0 }, { az: 0, el: 40, a: 26, tone: 2 });
      [-1, 1, 0].forEach(s => S.legs.push({ x: s * R * .62, y: R * .18, spread: s === 0 ? 4 : 24 * s, l1: R * .5, l2: R * .5, bend: 34, w: R * .17, front: s === 0 }));
      return S;
    } },
    crescent: { name: "Turbine crescent", order: "Falcata", build(r) {
      const R = rr(r, 68, 80), S = blank("crescent", "crescent", R, pickPal(r, ["ash", "ash", "rust", "brass"]));
      S.cut = { d: R * rr(r, .46, .56), r2: R * rr(r, .74, .84) };
      S.lenses.push({ az: 0, el: 0, rf: rr(r, .46, .54), type: "turbine" });
      S.stripes.push({ az: -40, el: 20, d: .2, wf: .06 });
      S.panels.push({ az: -45, el: 30, a: 24, tone: 2 }, { az: -40, el: -35, a: 22, tone: 0 });
      S.seams.push({ az: -30, el: 0, d: .2 });
      S.fins.push(fin(-152 + rr(r, -8, 8), R * .55, R * .26, "shell", .8, { sweep: R * .12 }), fin(152 + rr(r, -8, 8), R * .55, R * .26, "shell", .8, { sweep: R * .12, flipY: true }));
      return S;
    } },
    pod: { name: "Pulse pod", order: "Orbis", build(r) {
      const R = rr(r, 66, 76), S = blank("pod", "sphere", R, pickPal(r, ["brass", "slate", "rust"]));
      S.split = { phi: rr(r, 20, 160), gap: R * rr(r, .14, .22) };
      S.seams.push({ az: 0, el: 80, d: 0 }, { az: 0, el: 50, d: .3 });
      S.panels.push({ az: -30, el: 10, a: 30, tone: 0 }, { az: 40, el: -20, a: 26, tone: 2 });
      S.vents.push({ az: -10, el: -40, n: 3, rf: .03 });
      S.lenses.push({ az: 24, el: 10, rf: .1, type: "eye" });
      S.stripes.push({ az: 55, el: 10, d: .3, wf: .06 });
      S.fins.push(fin(-35, R * .45, R * .2, "blade", .8, { sweep: R * .08 }), fin(215, R * .45, R * .2, "blade", .8, { sweep: R * .08, flipY: true }));
      return S;
    } },
    facet: { name: "Facet drone", order: "Cruciata", build(r) {
      const R = rr(r, 66, 78), S = blank("facet", "facet", R, pickPal(r, ["brass", "brass", "ash", "slate"]));
      S.lenses.push({ az: 0, el: 0, rf: .17, type: "eye" });
      S.facetAccent = [Math.floor(r() * 5), (Math.floor(r() * 4) + 1 + Math.floor(r() * 5)) % 5];
      S.rot = rr(r, 0, 72);
      for (let i = 0; i < 5; i++) S.bolts.push({ az: (i * 72 + S.rot + 36) * 1, el: 0, facetBolt: i });
      S.fins.push(fin(-30, R * .4, R * .13, "spike", .9), fin(210, R * .4, R * .13, "spike", .9, { flipY: true }));
      return S;
    } },
    crawler: { name: "Domed crawler", order: "Discata", build(r) {
      const R = rr(r, 50, 60), S = blank("crawler", "dome", R, pickPal(r, ["hazard", "hazard", "rust", "bone"]));
      S.rx = R * 1.15; S.ry = R * .42; S.baseY = R * .62;
      S.lenses.push({ az: rr(r, -20, 20), el: rr(r, -10, 10), rf: rr(r, .38, .46), type: "eye" });
      S.stripes.push({ az: 0, el: 0, d: 0, wf: .1, flat: true });
      S.seams.push({ az: 0, el: 90, d: 0 });
      [[-.9, 1], [-.45, 1], [.45, 1], [.9, 1]].forEach((p, i) => S.legs.push({ x: p[0] * R * 1.0, y: R * .75, spread: (p[0] < 0 ? -1 : 1) * (i === 1 || i === 2 ? 16 : 34), l1: R * .34, l2: R * .34, bend: 40, w: R * .17, front: i === 1 || i === 2, foot: true }));
      S.antennas.push({ az: -35, el: 55, len: R * .7 }, { az: 35, el: 55, len: R * .55 });
      return S;
    } }
  };
  const BASE_IDS = Object.keys(BASES);

  /* ---------- warps ---------- */
  const WARP_KEYS = ["armour", "fins", "optics", "limbs", "split", "wear", "cable", "mass"];
  const WARPS = {
    armour: { label: "Armour", rule: "4", note: "More panels, seams and bolts; the plates take different tones" },
    fins:   { label: "Fins",   rule: "3, 1", note: "Fins lengthen and widen; more are grown in pairs, or three are added to a finless shell" },
    optics: { label: "Optics", rule: "2", note: "The main lens swells, sensors multiply over the shell, at the top it becomes a turbine" },
    limbs:  { label: "Limbs",  rule: "3", note: "Legs grow under the shell, longer and more of them" },
    split:  { label: "Split",  rule: "1", note: "The shell opens along a seam and the core shows between the halves" },
    wear:   { label: "Wear",   rule: "4", note: "Dents, cracks and soot; fins bend or break; the lens dims" },
    cable:  { label: "Cabling", rule: "6", note: "Cables trail under the shell and feelers rise from it" },
    mass:   { label: "Mass",   rule: "1", note: "The shell swells and the appendages stay as they were" }
  };
  const ARCHETYPES = {
    species:   { name: "Species",   depart: 0, w: {} },
    scout:     { name: "Scout",     depart: 1, w: { fins: .6, optics: .3 } },
    sentinel:  { name: "Sentinel",  depart: 1, w: { armour: .8, optics: .6, cable: .2 } },
    hauler:    { name: "Hauler",    depart: 1, w: { cable: 1, limbs: .7, mass: .6, armour: .4 } },
    breacher:  { name: "Breacher",  depart: 1, w: { armour: 1, split: .6, fins: .4 } },
    companion: { name: "Companion", depart: 1, w: { optics: .4, fins: .7, mass: .3 } },
    wreck:     { name: "Wreck",     depart: 1, w: { wear: 1, split: .7, cable: .6, armour: .3 } }
  };
  const EPITHET = { armour: "Armoured", fins: "Winged", optics: "Many-eyed", limbs: "Legged", split: "Split", wear: "Wrecked", cable: "Trailing", mass: "Hulking" };
  function warpsOf(key) {
    const a = ARCHETYPES[key] || ARCHETYPES.scout, w = { depart: a.depart };
    WARP_KEYS.forEach(k => { w[k] = a.w[k] || 0; });
    return w;
  }

  /* ---------- generate: pick a base, change it in place ---------- */
  function generate(seed, warps, opts) {
    opts = opts || {};
    const r = rng(seed), wr = rng(seed * 7 + 13);          // two streams: the base, and what is done to it
    const id = (opts.base && BASES[opts.base]) ? opts.base : BASE_IDS[Math.floor(r() * BASE_IDS.length)];
    const S = BASES[id].build(rng(seed * 31 + id.length));
    const d = clamp(warps.depart == null ? 1 : warps.depart, 0, 1);
    const e = k => clamp((warps[k] || 0) * d, 0, 1);
    const meta = { seed, base: id, baseName: BASES[id].name, order: BASES[id].order };
    const R0 = S.R;
    const surfOK = (az, el) => !(Math.abs(az) > 80);

    if (e("mass") > .02) { const k = 1 + e("mass") * .55; S.R *= k; S.rx *= k; S.ry *= k; if (S.baseY) S.baseY *= k; if (S.cut) { S.cut.d *= k; S.cut.r2 *= k; } }

    if (e("armour") > .02) {
      const n = Math.round(e("armour") * 6);
      for (let i = 0; i < n; i++) S.panels.push({ az: rr(wr, -62, 62), el: rr(wr, -50, 60), a: rr(wr, 13, 26), tone: wr() < .5 ? 0 : 2 });
      for (let i = 0; i < Math.round(e("armour") * 3); i++) S.seams.push({ az: rr(wr, -90, 90), el: rr(wr, -80, 80), d: rr(wr, -.5, .5) });
      for (let i = 0; i < Math.round(e("armour") * 10); i++) S.bolts.push({ az: rr(wr, -70, 70), el: rr(wr, -55, 60) });
      S.fins.forEach(f => { if (wr() < e("armour")) f.stripe = true; });
    }
    if (e("fins") > .02) {
      const k = e("fins");
      S.fins.forEach(f => { f.len *= 1 + .9 * k; f.w *= 1 + .4 * k; });
      const extra = Math.round(k * 4);
      const style = S.fins[0] ? S.fins[0].style : "blade";
      for (let i = 0; i < extra; i += 2) {
        const a = rr(wr, -165, -15);
        S.fins.push(fin(a, S.R * rr(wr, .5, .9) * (1 + k * .4), S.R * rr(wr, .18, .3), style, .76, { sweep: S.R * rr(wr, .04, .16), stripe: wr() < .5 }));
        S.fins.push(fin(180 - a, S.fins[S.fins.length - 1].len, S.fins[S.fins.length - 1].w, style, .76, { sweep: S.fins[S.fins.length - 1].sweep, stripe: S.fins[S.fins.length - 1].stripe, flipY: true }));
      }
      if (!S.fins.length && k > .05) for (let i = 0; i < 3; i++) S.fins.push(fin([-150, -90, -30][i], S.R * .6, S.R * .22, "blade", .78, { sweep: S.R * .1, flipY: i === 2 }));
    }
    if (e("optics") > .02) {
      const k = e("optics"), main = S.lenses[0];
      if (main) { main.rf = Math.min(.54, main.rf * (1 + .7 * k)); if (k > .75 && wr() < k) main.type = "turbine"; }
      const n = Math.round(k * 5);
      for (let i = 0; i < n; i++) {
        let az, el, tries = 0;
        do { az = rr(wr, -75, 75); el = rr(wr, -40, 45); tries++; } while (main && tries < 8 && Math.hypot(az - main.az, el - main.el) < 24);
        S.lenses.push({ az, el, rf: rr(wr, .07, .15), type: "eye" });
      }
    }
    if (e("limbs") > .02) {
      const k = e("limbs"), n = Math.round(k * 5) + (S.legs.length ? 1 : 2), L = S.R * (.5 + .5 * k);
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1) * 2 - 1;
        S.legs.push({ x: t * S.R * .7, y: S.baseY ? S.baseY * .9 : S.R * .5, spread: t * 28 + rr(wr, -6, 6), l1: L * rr(wr, .8, 1), l2: L * rr(wr, .8, 1.1), bend: rr(wr, 30, 48), w: S.R * .12, front: i % 3 === 1, foot: true });
      }
    }
    if (e("split") > .02) {
      const gap = Math.max(S.split ? S.split.gap : 0, S.R * e("split") * .4);
      S.split = { phi: S.split ? S.split.phi : rr(wr, 10, 170), gap };
    }
    if (e("wear") > .02) {
      const k = e("wear");
      for (let i = 0; i < Math.round(k * 5); i++) S.dents.push({ az: rr(wr, -60, 60), el: rr(wr, -50, 55), s: rr(wr, .08, .17) });
      for (let i = 0; i < Math.round(k * 4); i++) {
        let az = rr(wr, -50, 50), el = rr(wr, -40, 45), pts = [[az, el]];
        for (let j = 0; j < 6; j++) { az += rr(wr, -9, 9); el += rr(wr, -4, 12); pts.push([az, el]); }
        S.cracks.push(pts);
      }
      for (let i = 0; i < Math.round(k * 3); i++) S.soot.push({ az: rr(wr, -60, 60), el: rr(wr, -40, 50), s: rr(wr, .22, .4) });
      S.dim = k * .6;
      S.fins.forEach(f => { f.sweep = (f.sweep || 0) + (wr() - .5) * S.R * .5 * k; f.len *= 1 - wr() * .25 * k; });
      if (S.fins.length > 2 && wr() < k * .6) S.fins.splice(Math.floor(wr() * S.fins.length), 1);
    }
    if (e("cable") > .02) {
      const k = e("cable");
      for (let i = 0; i < Math.round(k * 6); i++) S.cables.push({ az: rr(wr, -50, 50), el: -52 + rr(wr, -14, 6), len: S.R * rr(wr, .5, 1.1), off: S.R * rr(wr, -.4, .4), w: S.R * rr(wr, .05, .09) });
      for (let i = 0; i < Math.round(k * 3); i++) S.antennas.push({ az: rr(wr, -50, 50), el: rr(wr, 35, 70), len: S.R * rr(wr, .45, .9) });
    }
    // name
    const top = WARP_KEYS.map(k => [k, e(k)]).sort((a, b) => b[1] - a[1])[0];
    meta.name = (top && top[1] > .3 ? EPITHET[top[0]] + " " : "") + meta.baseName.toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/^(.)(.*)$/, (m, a, b) => (top && top[1] > .3 ? a.toLowerCase() + b : a + b));
    if (opts.pal && PALETTES[opts.pal]) S.pal = opts.pal;
    return { spec: S, meta, R0 };
  }

  /* ---------- measures ---------- */
  function bounds(S) {
    let x0 = CX - S.rx, x1 = CX + S.rx, y0 = CY - S.ry, y1 = CY + S.ry;
    const add = (x, y, m) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m); };
    S.fins.forEach(f => { const a = f.a * RAD, rx = CX + Math.cos(a) * S.R * f.rootf, ry = CY + Math.sin(a) * S.R * f.rootf; add(rx + Math.cos(a) * f.len, ry + Math.sin(a) * f.len, f.w * .3); });
    S.legs.forEach(l => add(CX + l.x + Math.sin(l.spread * RAD) * l.l1 + Math.sin((l.spread - l.bend) * RAD) * l.l2, CY + l.y + Math.cos(l.spread * RAD) * l.l1 + Math.cos((l.spread - l.bend) * RAD) * l.l2, l.w));
    S.cables.forEach(c => add(CX + c.off, CY + S.R * .8 + c.len, c.w));
    S.antennas.forEach(a => add(CX + Math.sin(a.az * RAD) * S.R, CY - Math.sin(a.el * RAD) * S.R - a.len, 3));
    if (S.split) add(CX, CY, S.R + S.split.gap);
    return { w: x1 - x0, h: y1 - y0 };
  }
  function measure(S) {
    const bodyA = Math.PI * S.rx * S.ry * (S.kind === "crescent" ? .62 : 1);
    const app = S.fins.reduce((s, f) => s + .55 * f.len * f.w, 0) + S.legs.reduce((s, l) => s + (l.l1 + l.l2) * l.w * .8, 0)
      + S.cannons.reduce((s, c) => s + c.lf * S.R * c.wf * S.R, 0) + S.cables.reduce((s, c) => s + c.len * c.w, 0);
    const la = S.lenses.map(l => Math.PI * (l.rf * S.R) ** 2), lt = la.reduce((a, b) => a + b, 0) || 1;
    const roles = ["lenses", "seams", "panels", "stripes", "vents", "bolts", "fins", "cannons", "legs", "cables", "antennas"].filter(k => S[k].length).length;
    const paired = S.fins.filter(f => f.flipY || (f.a > 90 || f.a < -90)).length * 2 + S.legs.filter(l => l.spread !== 0).length + S.cannons.length;
    const pa = S.fins.length + S.legs.length + S.cannons.length;
    const b = bounds(S), main = S.lenses[0];
    const gaze = main ? Math.hypot(Math.sin(main.az * RAD), Math.sin(main.el * RAD)) : 0;
    const marks = S.seams.length + S.panels.length + S.stripes.length + S.vents.length + S.bolts.length * .3 + S.dents.length + S.cracks.length;
    return {
      mass: bodyA / (bodyA + app),
      lensDom: S.lenses.length ? Math.max(...la) / lt : 0,
      lenses: S.lenses.length,
      roles,
      appendages: S.fins.length + S.legs.length + S.cannons.length,
      paired: pa ? Math.min(1, paired / (pa * 2)) : 1,
      aspect: b.w / b.h,
      density: marks / (S.R * S.R) * 1e4,
      gaze
    };
  }
  const MEASURES = [
    ["mass", "One shell dominates (share of drawn area)", v => (v * 100).toFixed(0) + "%"],
    ["lensDom", "One lens leads (its share of lens area)", v => (v * 100).toFixed(0) + "%"],
    ["lenses", "Lenses", v => String(v)],
    ["appendages", "Appendages (fins, legs, cannons)", v => String(v)],
    ["paired", "Appendages paired or mirrored", v => (v * 100).toFixed(0) + "%"],
    ["roles", "Kinds of detail on the shell", v => String(v)],
    ["density", "Marks per shell area", v => v.toFixed(1)],
    ["gaze", "Main lens off the centre line", v => v.toFixed(2)],
    ["aspect", "Width over height", v => v.toFixed(2)]
  ];
  let REF = null;
  function reference() {
    if (REF) return REF;
    const rows = [];
    for (const id of BASE_IDS) for (let s = 1; s <= 24; s++) rows.push(measure(generate(s, warpsOf("species"), { base: id }).spec));
    REF = {};
    for (const [k] of MEASURES) {
      const v = rows.map(x => x[k]).sort((a, b) => a - b), q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))];
      REF[k] = { q25: q(.25), q50: q(.5), q75: q(.75), lo: q(.04), hi: q(.96) };
    }
    return REF;
  }
  function judge(m, drawnM) {
    const ref = reference(), rows = []; let broken = 0;
    for (const [k, label, fmt] of MEASURES) {
      const q = ref[k], v = m[k], span = Math.max(1e-6, q.hi - q.lo), pad = span * .08 + (k === "lenses" || k === "appendages" ? .5 : 0);
      const outside = v < q.lo - pad || v > q.hi + pad;
      const was = drawnM && Math.abs(v - drawnM[k]) <= Math.max(1e-6, span * .01);
      const ok = !outside || was;
      if (!ok) broken++;
      rows.push({ key: k, label, q: fmt(q.q25) + " / " + fmt(q.q50) + " / " + fmt(q.q75), drawn: drawnM ? fmt(drawnM[k]) : "", value: fmt(v), ok });
    }
    return { rows, broken };
  }

  /* ---------- drawing ---------- */
  let UID = 0;
  function vec(az, el) { const a = az * RAD, e = el * RAD; return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]; }
  function pitch(v) { const c = Math.cos(PITCH), s = Math.sin(PITCH); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function svg(spec, o) {
    o = o || {};
    const S = spec, pal = PALETTES[o.pal && PALETTES[o.pal] ? o.pal : S.pal], id = "d" + (++UID);
    const line = o.look === "line", flat = o.look === "flat", BG = "#0f1013", live = !!o.live;
    const amp = clamp(o.presence == null ? .5 : o.presence, 0, 1);
    const R = S.R, RX = S.rx, RY = S.ry, cx = CX, cy = S.kind === "dome" ? CY - R * .1 : CY;
    const edge = line ? `stroke="${pal.light}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"` : `stroke="${pal.ink}" stroke-opacity=".62" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;
    const thin = line ? `stroke="${pal.light}" stroke-opacity=".7" stroke-width=".9"` : `stroke="${pal.ink}" stroke-opacity=".5" stroke-width="1"`;
    const FB = line ? BG : flat ? pal.base : `url(#${id}b)`, FF = line ? BG : flat ? pal.base : `url(#${id}f)`, FD = line ? BG : pal.dark, FT = line ? BG : pal.trim, FG = line ? BG : pal.glass;
    const accentStroke = (w, extra) => `stroke="${pal.accent}" stroke-width="${f1(w)}" fill="none" stroke-linecap="butt" ${extra || ""}`;
    const dimA = 1 - (S.dim || 0);

    // projection onto this shell (sphere; the flatter kinds squash it)
    const rX = S.kind === "saucer" ? RX : S.kind === "dome" ? RX : R, rY = S.kind === "saucer" ? RY * 1.9 : S.kind === "dome" ? R : R;
    const ccy = S.kind === "saucer" ? cy - RY * .35 : cy;
    function proj(v) { const p = pitch(v); return { x: cx + (S.kind === "saucer" || S.kind === "dome" ? rX : R) * p[0] * (S.kind === "saucer" ? .82 : 1), y: ccy - rY * p[1], z: p[2], p }; }
    const surf = (az, el) => { const q = proj(vec(az, el)); return q; };
    const limb = q => { const dx = q.x - cx, dy = q.y - ccy, l = Math.hypot(dx, dy) || 1; return [cx + dx / l * R, ccy + dy / l * R]; };
    function circle3(az, el, dd, N) {
      const n = vec(az, el); let u = cross(n, [0, 1, 0]); if (Math.hypot(...u) < 1e-3) u = cross(n, [1, 0, 0]); u = norm(u); const v = cross(n, u), rad = Math.sqrt(Math.max(0, 1 - dd * dd)), pts = [];
      for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pts.push(proj([n[0] * dd + rad * (u[0] * c + v[0] * s), n[1] * dd + rad * (u[1] * c + v[1] * s), n[2] * dd + rad * (u[2] * c + v[2] * s)])); }
      return pts;
    }
    const runs = pts => { const out = []; let cur = []; for (const p of pts) { if (p.z > .02) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); return out; };
    const pathOf = (pts, close) => "M" + pts.map(p => f1(p.x) + "," + f1(p.y)).join("L") + (close ? "Z" : "");
    const gx = (x, y, rot, sc, inner, cls, st) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})${sc && sc !== 1 ? ` scale(1 ${f2(sc)})` : ""}"${cls ? ` class="${cls}"` : ""}${st ? ` style="${st}"` : ""}>${inner}</g>`;
    const place = (az, el) => { const q = surf(az, el), dx = q.x - cx, dy = q.y - ccy; return { q, x: q.x, y: q.y, rot: Math.atan2(dy, dx) / RAD - 90, sq: clamp(q.z, .12, 1), vis: q.z > .08 }; };

    /* lens: bezel, ring, glass, iris, pupil; turbine; slit */
    function lens(l, x, y, rot, sq) {
      const r = l.rf * R, gA = dimA * (l.glow == null ? 1 : l.glow);
      let in_ = "";
      if (l.type === "turbine") {
        let bl = ""; const nb = 9;
        for (let i = 0; i < nb; i++) bl += `<path transform="rotate(${f1(i * 360 / nb)})" d="M0,0C${f1(r * .3)},${f1(-r * .25)} ${f1(r * .75)},${f1(-r * .45)} ${f1(r * .9)},${f1(-r * .08)}C${f1(r * .6)},${f1(-r * .02)} ${f1(r * .3)},${f1(r * .06)} 0,0Z" fill="${line ? BG : pal.trim}" ${edge}/>`;
        in_ = `<circle r="${f1(r * 1.3)}" fill="${FD}" ${edge}/><circle r="${f1(r * 1.02)}" fill="${line ? BG : pal.glow}" fill-opacity="${f2(.55 * gA + .2)}" ${thin} class="gl"/><circle r="${f1(r * .94)}" fill="${line ? "none" : `url(#${id}g)`}" fill-opacity="${f2(gA)}" class="gl"/><g class="sp">${bl}</g><circle r="${f1(r * .16)}" fill="${FD}" ${edge}/>`;
      } else if (l.type === "slit") {
        in_ = `<rect x="${f1(-r * 2.4)}" y="${f1(-r * .6)}" width="${f1(r * 4.8)}" height="${f1(r * 1.2)}" rx="${f1(r * .6)}" fill="${FD}" ${edge}/><rect x="${f1(-r * 2)}" y="${f1(-r * .32)}" width="${f1(r * 4)}" height="${f1(r * .64)}" rx="${f1(r * .32)}" fill="${line ? "none" : pal.glow}" fill-opacity="${f2(gA)}" ${line ? `stroke="${pal.glow}"` : ""} class="gl"/>`;
      } else {
        in_ = `<circle r="${f1(r * 1.3)}" fill="${FD}" ${edge}/><circle r="${f1(r * 1.06)}" fill="${FT}" ${edge}/><circle r="${f1(r * .88)}" fill="${FG}" ${edge}/>`
          + (line ? `<circle r="${f1(r * .6)}" fill="none" stroke="${pal.glow}" stroke-opacity="${f2(gA)}"/>` : `<circle r="${f1(r * 2)}" fill="url(#${id}h)" fill-opacity="${f2(gA)}" class="gl"/><circle r="${f1(r * .64)}" fill="url(#${id}g)" fill-opacity="${f2(gA)}" class="gl"/>`)
          + `<circle r="${f1(r * .24)}" fill="${FG}"/>` + (line ? "" : `<circle cx="${f1(-r * .3)}" cy="${f1(-r * .32)}" r="${f1(r * .11)}" fill="#fff" fill-opacity=".75"/>`);
      }
      return gx(x, y, rot, sq, in_);
    }

    /* the shell: everything that is on the body, in one group so Split can cut it */
    let sh = "";
    const shellEdge = line ? edge : edge;
    if (S.kind === "sphere" || S.kind === "dome" || S.kind === "facet") {
      /* body outline handled below by kind */
    }
    let clipD = "", bodySvg = "";
    if (S.kind === "sphere") {
      clipD = `<circle cx="${cx}" cy="${cy}" r="${f1(R)}"/>`; bodySvg = `<circle cx="${cx}" cy="${cy}" r="${f1(R)}" fill="${FB}" ${edge}/>`;
    } else if (S.kind === "dome") {
      const by = cy + S.baseY;
      clipD = `<ellipse cx="${cx}" cy="${f1(by)}" rx="${f1(RX)}" ry="${f1(RY)}"/><path d="M${f1(cx - R)},${f1(by - RY * .2)}A${f1(R)} ${f1(R)} 0 0 1 ${f1(cx + R)},${f1(by - RY * .2)}Z"/>`;
      bodySvg = `<ellipse cx="${cx}" cy="${f1(by)}" rx="${f1(RX)}" ry="${f1(RY)}" fill="${FB}" ${edge}/><ellipse cx="${cx}" cy="${f1(by - RY * .35)}" rx="${f1(RX * .86)}" ry="${f1(RY * .5)}" fill="${FD}" fill-opacity=".5" ${thin}/>`
        + `<path d="M${f1(cx - R)},${f1(by - RY * .2)}A${f1(R)} ${f1(R)} 0 0 1 ${f1(cx + R)},${f1(by - RY * .2)}Z" fill="${line ? "none" : "url(#" + id + "w)"}" ${edge}/>`;
    } else if (S.kind === "saucer") {
      const lo = cy + RY * .3;
      clipD = `<ellipse cx="${cx}" cy="${f1(lo)}" rx="${f1(RX)}" ry="${f1(RY)}"/><ellipse cx="${cx}" cy="${f1(cy - RY * .5)}" rx="${f1(RX * .78)}" ry="${f1(RY * .8)}"/>`;
      bodySvg = `<ellipse cx="${cx}" cy="${f1(lo)}" rx="${f1(RX)}" ry="${f1(RY)}" fill="${line ? BG : pal.dark}" ${edge}/>`
        + `<ellipse cx="${cx}" cy="${f1(lo - RY * .15)}" rx="${f1(RX)}" ry="${f1(RY * .86)}" fill="${FB}" ${edge}/>`
        + `<ellipse cx="${cx}" cy="${f1(cy - RY * .5)}" rx="${f1(RX * .78)}" ry="${f1(RY * .8)}" fill="${FB}" ${edge}/>`;
      if (S.ring) bodySvg += `<ellipse cx="${cx}" cy="${f1(lo - RY * .1)}" rx="${f1(RX * .94)}" ry="${f1(RY * .7)}" fill="none" stroke="${pal.accent}" stroke-width="${f1(R * .05)}" stroke-opacity="${f2(dimA)}" class="gl"/>`;
    } else if (S.kind === "crescent") {
      const d = S.cut.d, r2 = S.cut.r2, xi = (d * d + R * R - r2 * r2) / (2 * d), yi = Math.sqrt(Math.max(0, R * R - xi * xi)), a1 = Math.atan2(yi, xi), pts = [];
      for (let i = 0; i <= 40; i++) { const t = a1 + (2 * Math.PI - 2 * a1) * i / 40; pts.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
      const b1 = Math.atan2(yi, xi - d);
      // inner arc: from P2 (angle b1 about c2, upper) round the near side (through angle PI) to P1
      const inner = []; let s0 = b1, s1 = Math.atan2(-yi, xi - d) + 2 * Math.PI; if (s1 < s0) s1 += 2 * Math.PI;
      for (let i = 0; i <= 40; i++) { const t = s0 + (s1 - s0) * i / 40; inner.push([cx + d + r2 * Math.cos(t), cy + r2 * Math.sin(t)]); }
      const all = pts.concat(inner.reverse());
      const dpath = "M" + all.map(p => f1(p[0]) + "," + f1(p[1])).join("L") + "Z";
      clipD = `<path d="${dpath}"/>`; bodySvg = `<path d="${dpath}" fill="${FB}" ${edge}/>`;
      S._cavity = { x: cx + d * .78, y: cy };
    } else if (S.kind === "facet") {
      const rot = (S.rot || 0) * RAD, pt = (k, rad) => [cx + rad * Math.cos(rot + k * Math.PI / 5 - Math.PI / 2), cy + rad * Math.sin(rot + k * Math.PI / 5 - Math.PI / 2)];
      const outer = [], inn = [];
      for (let k = 0; k < 10; k++) outer.push(pt(k, R * .98)); for (let k = 0; k < 5; k++) inn.push(pt(k * 2, R * .44));
      clipD = `<path d="M${outer.map(p => f1(p[0]) + "," + f1(p[1])).join("L")}Z"/>`;
      bodySvg = `<path d="M${outer.map(p => f1(p[0]) + "," + f1(p[1])).join("L")}Z" fill="${FB}" ${edge}/>`;
      const ac = S.facetAccent || [];
      for (let k = 0; k < 5; k++) {
        const a = inn[k], b = inn[(k + 1) % 5], oa = outer[k * 2], ob = outer[(k * 2 + 2) % 10], om = outer[k * 2 + 1];
        const isA = ac.includes(k), tone = isA ? (line ? "none" : pal.accent) : (k % 2 ? "#000" : "#fff");
        bodySvg += `<path d="M${f1(a[0])},${f1(a[1])}L${f1(oa[0])},${f1(oa[1])}L${f1(om[0])},${f1(om[1])}L${f1(ob[0])},${f1(ob[1])}L${f1(b[0])},${f1(b[1])}Z" fill="${tone}" fill-opacity="${isA ? .85 : .1}" ${line ? (isA ? `stroke="${pal.accent}"` : thin) : thin}/>`;
      }
      bodySvg += `<path d="M${inn.map(p => f1(p[0]) + "," + f1(p[1])).join("L")}Z" fill="${FD}" fill-opacity=".55" ${edge}/>`;
      S._facetBolt = (i) => { const p = pt(i * 2 + 1, R * .74); return p; };
    }
    sh += bodySvg;

    // panels
    for (const p of S.panels) {
      const alpha = p.tone > 1 ? .16 : p.tone < 1 ? .2 : .1, col = p.tone > 1 ? "#fff" : "#000";
      if (S.kind === "sphere") {
        const pts = circle3(p.az, p.el, Math.cos(p.a * RAD), 40).map(q => q.z > 0 ? q : { x: limb(q)[0], y: limb(q)[1] });
        sh += `<path d="${pathOf(pts, true)}" fill="${line ? "none" : col}" fill-opacity="${alpha}" ${line ? thin : edge.replace('stroke-opacity=".62"', 'stroke-opacity=".4"')}/>`;
      } else {
        const pl = place(p.az, p.el); if (!pl.vis) continue;
        const w = Math.sin(p.a * RAD) * R * .9;
        sh += gx(pl.x, pl.y, pl.rot, pl.sq, `<rect x="${f1(-w)}" y="${f1(-w * .7)}" width="${f1(w * 2)}" height="${f1(w * 1.4)}" rx="${f1(w * .3)}" fill="${line ? "none" : col}" fill-opacity="${alpha * 1.1}" ${thin}/>`);
      }
    }
    // stripes (accent, drawn as a thick curve clipped to the shell)
    for (const st of S.stripes) {
      if (st.flat) { const by = cy + (S.baseY || 0); sh += `<ellipse cx="${cx}" cy="${f1(by + RY * .1)}" rx="${f1(RX * .9)}" ry="${f1(RY * .62)}" ${accentStroke(st.wf * R, `stroke-opacity="${line ? .9 : 1}"`)} clip-path="url(#${id}c)"/>`; continue; }
      if (S.kind === "facet" || S.kind === "saucer") continue;
      const rs = runs(circle3(st.az, st.el, st.d, 60));
      for (const run of rs) sh += `<path d="${pathOf(run)}" ${accentStroke(st.wf * R)} clip-path="url(#${id}c)"/>`;
    }
    // seams
    for (const sm of S.seams) {
      if (S.kind === "saucer") { const lo = cy + RY * .3, k = clamp(Math.abs(sm.d), .15, .9); sh += `<ellipse cx="${cx}" cy="${f1(lo - RY * .15)}" rx="${f1(RX * (k + .1))}" ry="${f1(RY * (k + .1) * .86)}" fill="none" ${thin}/>`; continue; }
      if (S.kind === "facet") continue;
      for (const run of runs(circle3(sm.az, sm.el, sm.d, 60))) sh += `<path d="${pathOf(run)}" fill="none" ${line ? thin : `stroke="${pal.ink}" stroke-opacity=".6" stroke-width="1.1"`} stroke-linecap="round" clip-path="url(#${id}c)"/>`;
    }
    // vents
    for (const v of S.vents) {
      for (let i = 0; i < v.n; i++) for (let j = 0; j < v.n; j++) {
        const pl = place(v.az + (i - (v.n - 1) / 2) * 9, v.el + (j - (v.n - 1) / 2) * 9); if (!pl.vis) continue;
        sh += gx(pl.x, pl.y, pl.rot, pl.sq, `<circle r="${f1(v.rf * R * 1.2)}" fill="${FD}" ${thin}/>`);
      }
    }
    // bolts
    for (const b of S.bolts) {
      if (b.facetBolt != null && S._facetBolt) { const p = S._facetBolt(b.facetBolt); sh += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(R * .028)}" fill="${FD}" ${thin}/>`; continue; }
      const pl = place(b.az, b.el); if (!pl.vis) continue;
      sh += gx(pl.x, pl.y, pl.rot, pl.sq, `<circle r="${f1(R * .03)}" fill="${FD}" ${thin}/>`);
    }
    // wear: soot, dents, cracks
    for (const s of S.soot) { const pl = place(s.az, s.el); if (!pl.vis) continue; sh += gx(pl.x, pl.y, pl.rot, pl.sq, `<circle r="${f1(s.s * R)}" fill="${line ? "none" : `url(#${id}s)`}"/>`); }
    for (const dn of S.dents) { const pl = place(dn.az, dn.el); if (!pl.vis) continue; sh += gx(pl.x, pl.y, pl.rot, pl.sq, `<ellipse rx="${f1(dn.s * R)}" ry="${f1(dn.s * R * .8)}" fill="${line ? "none" : "#000"}" fill-opacity=".28" ${thin}/><path d="M${f1(-dn.s * R)},${f1(dn.s * R * .2)}A${f1(dn.s * R)} ${f1(dn.s * R * .8)} 0 0 0 ${f1(dn.s * R * .6)},${f1(dn.s * R * .5)}" fill="none" stroke="#fff" stroke-opacity="${line ? 0 : .3}" stroke-width="1.2"/>`); }
    for (const c of S.cracks) {
      const pts = c.map(p => place(p[0], p[1])).filter(p => p.vis); if (pts.length < 3) continue;
      sh += `<path d="${pathOf(pts)}" fill="none" stroke="${line ? pal.accent : pal.ink}" stroke-width="1.3" stroke-opacity=".85" stroke-linejoin="bevel" clip-path="url(#${id}c)"/>`;
    }
    // cannons
    for (const cn of S.cannons) {
      const pl = place(cn.az, cn.el), len = cn.lf * R, w = cn.wf * R; if (pl.z < 0) continue;
      const dir = Math.atan2(pl.y - ccy, pl.x - cx) / RAD;
      sh += `<g transform="translate(${f1(pl.x)} ${f1(pl.y)}) rotate(${f1(dir)})"><rect x="${f1(-w * .4)}" y="${f1(-w / 2)}" width="${f1(len + w * .4)}" height="${f1(w)}" rx="${f1(w * .3)}" fill="${FD}" ${edge}/><rect x="${f1(len * .25)}" y="${f1(-w * .6)}" width="${f1(w * .35)}" height="${f1(w * 1.2)}" fill="${FT}" ${thin}/><circle cx="${f1(len)}" r="${f1(w * .28)}" fill="${line ? "none" : pal.accent}" ${line ? `stroke="${pal.accent}"` : ""} class="gl"/></g>`;
    }
    // lenses
    for (const l of S.lenses) {
      if (S.kind === "crescent" && l.type === "turbine") { sh += lens(l, S._cavity.x, S._cavity.y, 0, 1); continue; }
      if (S.kind === "facet") { sh += lens(l, cx, cy, 0, 1); continue; }
      const pl = place(l.az, l.el); if (!pl.vis) continue;
      sh += lens(l, pl.x, pl.y, pl.rot, pl.sq);
    }

    /* behind the shell: back fins, back legs, glow halo */
    const finSvg = (f, i) => {
      const a = f.a * RAD, rx = cx + Math.cos(a) * R * f.rootf * (S.kind === "saucer" ? 1.1 : 1), ry = ccy + Math.sin(a) * R * f.rootf * (S.kind === "saucer" ? .5 : 1), L = f.len, w = f.w, sw = (f.sweep || 0);
      let d;
      if (f.style === "blade") d = `M0,${f1(-w / 2)}C${f1(L * .35)},${f1(-w * .55)} ${f1(L * .75)},${f1(-w * .25 + sw * .6)} ${f1(L)},${f1(sw)}C${f1(L * .7)},${f1(w * .15 + sw * .4)} ${f1(L * .3)},${f1(w * .4)} 0,${f1(w / 2)}Z`;
      else if (f.style === "shell") d = `M0,${f1(-w / 2)}C${f1(L * .4)},${f1(-w * .9)} ${f1(L * .9)},${f1(-w * .4 + sw)} ${f1(L)},${f1(sw)}C${f1(L * .9)},${f1(w * .1 + sw * .5)} ${f1(L * .5)},${f1(w * .1)} 0,${f1(w / 2)}Z`;
      else d = `M0,${f1(-w / 2)}C${f1(L * .3)},${f1(-w * .62)} ${f1(L * .78)},${f1(-w * .3 + sw * .3)} ${f1(L)},${f1(sw)}C${f1(L * .8)},${f1(w * .28 + sw * .3)} ${f1(L * .3)},${f1(w * .62)} 0,${f1(w / 2)}Z`;
      const cid = `${id}k${i}`, rnd = ((i * 7919) % 97) / 97;
      let inner = `<path d="${d}" fill="${FF}" ${edge}/>`;
      if (f.stripe) inner += `<clipPath id="${cid}"><path d="${d}"/></clipPath><rect x="${f1(L * .4)}" y="${f1(-w)}" width="${f1(L * .15)}" height="${f1(w * 2 + Math.abs(sw))}" fill="${line ? "none" : pal.accent}" clip-path="url(#${cid})"/>`
        + (line ? `<path d="M${f1(L * .4)},${f1(-w * .5)}L${f1(L * .4)},${f1(w * .5 + sw)}M${f1(L * .55)},${f1(-w * .5)}L${f1(L * .55)},${f1(w * .5 + sw)}" ${thin}/>` : "");
      if (f.accentTip) inner += `<circle cx="${f1(L * .94)}" cy="${f1(sw * .9)}" r="${f1(w * .22)}" fill="${line ? "none" : pal.accent}" ${line ? `stroke="${pal.accent}"` : ""} class="gl"/>`;
      return `<g transform="translate(${f1(rx)} ${f1(ry)}) rotate(${f1(f.a)})"><g class="fn" style="--a:${f2(amp * 2.4 * (.4 + rnd))};--dur:${f1(4 + rnd * 5)}s;--dl:${f1(-rnd * 7)}s"><g${f.flipY ? ' transform="scale(1 -1)"' : ""}>${inner}</g></g></g>`;
    };
    const legSvg = l => {
      const x0 = cx + l.x, y0 = cy + l.y + (S.kind === "saucer" ? RY * .3 : 0), a1 = l.spread * RAD, a2 = (l.spread - l.bend * Math.sign(l.spread || 1)) * RAD;
      const k = [x0 + Math.sin(a1) * l.l1, y0 + Math.cos(a1) * l.l1], fo = [k[0] + Math.sin(a2) * l.l2, k[1] + Math.cos(a2) * l.l2];
      const seg = (p, q, w0, w1) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; return `M${f1(p[0] + nx * w0 / 2)},${f1(p[1] + ny * w0 / 2)}L${f1(q[0] + nx * w1 / 2)},${f1(q[1] + ny * w1 / 2)}L${f1(q[0] - nx * w1 / 2)},${f1(q[1] - ny * w1 / 2)}L${f1(p[0] - nx * w0 / 2)},${f1(p[1] - ny * w0 / 2)}Z`; };
      return `<path d="${seg([x0, y0], k, l.w, l.w * .8)}" fill="${FD}" ${edge}/><path d="${seg(k, fo, l.w * .8, l.w * .6)}" fill="${FD}" ${edge}/><circle cx="${f1(k[0])}" cy="${f1(k[1])}" r="${f1(l.w * .5)}" fill="${FT}" ${edge}/>`
        + `<ellipse cx="${f1(fo[0])}" cy="${f1(fo[1] + 1)}" rx="${f1(l.w * (l.foot ? .55 : .9))}" ry="${f1(l.w * .3)}" fill="${FT}" ${edge}/>`;
    };
    const cableSvg = (c, i) => {
      const p = place(c.az, c.el), rnd = ((i * 5011) % 89) / 89, L = c.len, o = c.off;
      const d = `M0,0C${f1(o * .5)},${f1(L * .4)} ${f1(o)},${f1(L * .7)} ${f1(o * 1.25)},${f1(L)}`;
      return `<g transform="translate(${f1(p.x)} ${f1(p.y)})"><g class="fn" style="--a:${f2(amp * 3)};--dur:${f1(3 + rnd * 4)}s;--dl:${f1(-rnd * 6)}s"><path d="${d}" fill="none" stroke="${line ? pal.light : pal.ink}" stroke-width="${f1(c.w)}" stroke-linecap="round" ${line ? 'stroke-opacity=".8"' : ""}/>${line ? "" : `<path d="${d}" fill="none" stroke="${pal.dark}" stroke-width="${f1(c.w * .4)}" stroke-linecap="round" stroke-dasharray="3 5"/>`}<circle cx="${f1(o * 1.25)}" cy="${f1(L)}" r="${f1(c.w * .8)}" fill="${FD}" ${edge}/></g></g>`;
    };
    const antSvg = (a, i) => {
      const p = place(a.az, a.el), rnd = ((i * 3571) % 83) / 83, dir = Math.atan2(p.y - ccy, p.x - cx);
      const tx = Math.cos(dir) * a.len, ty = Math.sin(dir) * a.len;
      return `<g transform="translate(${f1(p.x)} ${f1(p.y)})"><g class="fn" style="--a:${f2(amp * 4)};--dur:${f1(3 + rnd * 3)}s;--dl:${f1(-rnd * 5)}s"><path d="M0,0Q${f1(tx * .5 + 4)},${f1(ty * .5)} ${f1(tx)},${f1(ty)}" fill="none" stroke="${line ? pal.light : pal.ink}" stroke-width="1.4" stroke-linecap="round"/><circle cx="${f1(tx)}" cy="${f1(ty)}" r="3" fill="${line ? "none" : pal.accent}" stroke="${line ? pal.accent : pal.ink}" stroke-opacity=".7" class="gl"/></g></g>`;
    };

    const back = S.fins.filter(f => f.layer !== "front"), frontF = S.fins.filter(f => f.layer === "front");
    let out = "";
    // ground shadow
    out += `<ellipse cx="${cx}" cy="${f1(cy + R * 1.25 + (S.legs.length ? R * .1 : 0))}" rx="${f1(R * .95)}" ry="${f1(R * .13)}" fill="${line ? "none" : "#000"}" fill-opacity=".28" ${line ? thin : ""}/>`;
    const hov = `<g class="hov" style="--b:${f1(amp * 7)}px">`;
    out += hov;
    out += S.legs.filter(l => !l.front).map(legSvg).join("");
    out += back.map((f, i) => finSvg(f, i)).join("");
    // split shell: backing, core, spokes, halves
    if (S.split && S.split.gap > 1) {
      const g = S.split.gap, phi = S.split.phi * RAD, nx = Math.cos(phi), ny = Math.sin(phi), big = R * 3;
      const half = sgn => { const px = cx + nx * 0 , bx = [cx, cy]; const a = [bx[0] - ny * big, bx[1] + nx * big], b = [bx[0] + ny * big, bx[1] - nx * big], c = [b[0] + nx * big * sgn, b[1] + ny * big * sgn], d = [a[0] + nx * big * sgn, a[1] + ny * big * sgn]; void px; return `M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}L${f1(c[0])},${f1(c[1])}L${f1(d[0])},${f1(d[1])}Z`; };
      out += `<g clip-path="url(#${id}c)"><rect x="${f1(cx - R * 1.2)}" y="${f1(cy - R * 1.2)}" width="${f1(R * 2.4)}" height="${f1(R * 2.4)}" fill="${line ? BG : "#05060a"}" fill-opacity=".92"/></g>`;
      let core = `<circle cx="${cx}" cy="${cy}" r="${f1(R * .5)}" fill="${line ? BG : pal.dark}" ${edge}/><circle cx="${cx}" cy="${cy}" r="${f1(R * .4)}" fill="${line ? "none" : `url(#${id}g)`}" ${line ? `stroke="${pal.glow}"` : ""} class="gl"/>`;
      core += `<ellipse cx="${cx}" cy="${cy}" rx="${f1(R * .78)}" ry="${f1(R * .26)}" fill="none" stroke="${pal.glow}" stroke-opacity=".65" stroke-width="1.4" transform="rotate(${f1(S.split.phi + 70)} ${cx} ${cy})" class="gl"/>`;
      for (let i = 0; i < 3; i++) { const a = (S.split.phi + 90 + i * 40 - 40) * RAD; core += `<line x1="${f1(cx + Math.cos(a) * R * .42)}" y1="${f1(cy + Math.sin(a) * R * .42)}" x2="${f1(cx + Math.cos(a) * R * .96)}" y2="${f1(cy + Math.sin(a) * R * .96)}" stroke="${line ? pal.light : pal.dark}" stroke-width="${f1(R * .05)}" stroke-linecap="round"/>`; }
      out += core;
      out += `<defs><clipPath id="${id}hA"><path d="${half(1)}"/></clipPath><clipPath id="${id}hB"><path d="${half(-1)}"/></clipPath></defs>`;
      out += `<g transform="translate(${f1(nx * g)} ${f1(ny * g)})"><g clip-path="url(#${id}hA)"><use href="#${id}sh"/></g></g><g transform="translate(${f1(-nx * g)} ${f1(-ny * g)})"><g clip-path="url(#${id}hB)"><use href="#${id}sh"/></g></g>`;
    } else out += `<use href="#${id}sh"/>`;
    out += frontF.map((f, i) => finSvg(f, i + back.length)).join("");
    out += S.legs.filter(l => l.front).map(legSvg).join("");
    out += S.cables.map(cableSvg).join("") + S.antennas.map(antSvg).join("");
    // cannons on a split shell stay in the shell; nothing else
    out += "</g>";

    const defs = `<defs>
<radialGradient id="${id}b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="${pal.light}"/><stop offset=".5" stop-color="${pal.base}"/><stop offset="1" stop-color="${pal.dark}"/></radialGradient>
<linearGradient id="${id}f" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${pal.light}"/><stop offset=".55" stop-color="${pal.base}"/><stop offset="1" stop-color="${pal.dark}"/></linearGradient>
<linearGradient id="${id}w" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".6" stop-color="${pal.glass}" stop-opacity=".18"/><stop offset="1" stop-color="${pal.glass}" stop-opacity=".5"/></linearGradient>
<radialGradient id="${id}g"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="${pal.glow}"/><stop offset="1" stop-color="${pal.glow}" stop-opacity=".55"/></radialGradient>
<radialGradient id="${id}h"><stop offset="0" stop-color="${pal.glow}" stop-opacity=".5"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}s"><stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<clipPath id="${id}c">${clipD}</clipPath>
<g id="${id}sh">${sh}</g>
</defs>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 440">${defs}<g class="fig-g">${out}</g></svg>`;
  }

  const Drone = { PALETTES, BASES, BASE_IDS, WARPS, WARP_KEYS, ARCHETYPES, warpsOf, generate, measure, judge, reference, MEASURES, svg, bounds };
  root.Drone = Drone;
  if (typeof module !== "undefined" && module.exports) module.exports = Drone;
})(typeof window !== "undefined" ? window : globalThis);
