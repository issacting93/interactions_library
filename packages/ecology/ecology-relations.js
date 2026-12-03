// packages/ecology/ecology-relations.js -- window.EcologyRelations: how creatures get along, beyond eating and fleeing.
//
// The sim already has two relations: hunt and flee. This adds eight more, all run by one rule engine from a table (RULES), so the
// same rules drive every creature, the Maw included:
//
//   ride    a small creature climbs on a much bigger one that will not eat it, and is left alone there (hunters smaller than the host
//           pass it by). Alarmed small ones do it to get safe; a calm one now and then, onto a host it trusts.
//   latch   a parasite (the leech) rides a host it found and feeds: the host's trust in leeches falls while it is carried.
//   clean   a cleaner goes to a host carrying parasites and eats them off it: the host comes to trust the cleaner's kind (and at
//           RULES.partner stops eating them), and the cleaner is fed.
//   guard   a big creature drives off a hunter that is after something it trusts, inside its reach.
//   mob     three or more of a small kind gang up on a hunter that is after one of their own (or a partner) or has just eaten one:
//           they circle and dart in, and after a few hits it gives up the chase.
//   feed    a creature that has just eaten leaves food by a partner it trusts.
//   follow  a scavenger trails a big hunter for the scraps of its meals; a leader that eats a follower loses that kind's trust.
//   hide    an alarmed small creature makes for thick, ungrazed cover; past a couple of its lengths a hunter cannot take it there.
//   lure    food that was given or fell from a plant draws anything that eats it from further than it could see.
//   companion  a kind that trusts the Maw (RULES.companion.trust) walks with it; past RULES.companion.guard it drives off what
//           hunts the Maw.
//
// FEEDING builds trust: a gift's worth is RULES.gift x the eater's taste for that food (ctx.taste(key, kind): love, like, meh, or hate,
// which it refuses and holds against the giver) x how sated its kind is (each gift fills it; it empties over ~25 s).
//
// The flora is the third party: it gives cover (hide), drops fruit where the ground is lush (ctx.lushAt), and grazing thins both
// (the page's ground grid).
//
// TRUST is a dial per pair of kinds, directed (how a feels about b), from -1 to 1, drifting back to its seed (RULES.decay). Feeding,
// cleaning, guarding and riding raise it; eating, latching and betrayal lower it. At RULES.partner a kind stops eating the other (and
// stops fearing it), so the same two kinds can drift from rivals to partners within a run, and back. The Maw is the kind 'maw'.
//
//   const R = EcologyRelations.create(sim, { tags, seed, ctx })
//     tags: { speciesKey: ['small', 'cleaner', 'mobber', 'parasite', 'guard', 'scavenger'] }
//     seed: { 'a>b': trust }                  starting trust (and what it drifts back to)
//     ctx:  the host's answers (below)
//   EcologyRelations.step(R, dt)             once a tick, after the sim has moved and the host has placed its own creatures
//   EcologyRelations.hook(R)                 keep the eats / fears gates on top of sim.hooks (call every tick: hosts re-wrap them)
//   EcologyRelations.onMeal(R, pred, prey)   from the host's onMeal
//   EcologyRelations.trust(R, a, b)          a, b: kinds (species keys or 'maw')
//   EcologyRelations.nudge(R, a, b, d, why)
//   EcologyRelations.gift(R, food, key)      mark food as given by kind key (who eats it comes to trust key)
//   EcologyRelations.mount(R, f, host) / dismount(R, f)    a creature the host drives itself (the Maw) riding another
//   EcologyRelations.riders(R, host)         who is on it
//   R.bonds (active), R.flash (moments, for drawing), R.counts (bonds begun, by kind), R.ev (events, by type), R.on
//
// ctx (every function optional unless marked):
//   key(f)*             a creature's kind ('maw' for the Maw)
//   len(f)*             body length, tank units
//   free(f)*            may the relations steer it (not driven by a pattern, not caught, not food)
//   isMaw(f)            the player's creature (never steered here)
//   targetOf(h)         whatever h is after (the sim's f.target, or a pattern's target)
//   canEat(f, o)        the food web's answer (may include these gates)
//   isHunter(f)         does its kind hunt
//   repel(h, x, y)      make h give up and back off from (x, y)
//   kill(f)             remove f (a parasite cleaned off)
//   drop(x, y, tag)     put a piece of food down; returns the creature or null
//   shelterAt(x, y)     0..1, how hidden a small creature is there (thick, ungrazed cover)
//   lushAt(x, y)        0..1, how lush the ground is (fruit falls above RULES.fruit.lush)
//   thin(x, y, a)       grazing on the ground there
//   point()             a random point in the field, { x, y }
//   seat(host, j, side) where a rider sits on a host without a chain (the Maw): { x, y, z }
//   onLatch(host, n, dt) a host is carrying n parasites
//   maw()               the Maw's creature, for companions
//   taste(key, kind)    how much a kind likes a food: a multiplier (RULES.taste), negative for food it refuses
//   emit(type, data)    for the host's log
(function (root) {
  'use strict';
  const TAU = Math.PI * 2,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    rnd = (a, b) => a + Math.random() * (b - a);

  // the table: one row per relation. Distances are in the actor's own body lengths unless said
  const RULES = {
    partner: 0.5, // trust at which one kind stops eating and fearing another
    decay: 1 / 240, // trust drifts back toward its seed at this rate a second
    scan: 0.6, // how often a free creature looks for something to do
    ride: { who: 'small', ratio: 2.2, range: 6, alarm: 0.3, calm: 0.04, dur: [10, 24], trustMin: -0.1, max: 4, gain: 0.006, turned: 0.3 },
    latch: { who: 'parasite', ratio: 2, range: 7, dur: [25, 45], max: 3, cost: 0.012 },
    clean: { who: 'cleaner', range: 14, trustMin: -0.3, give: [0.22, 0.1], dur: 10, reach: 1.3 },
    guard: { who: 'guard', range: 2.4, trustMin: 0.3, give: 0.1, cool: 1.5, ratio: 1.1 },
    mob: { who: 'mobber', range: 9, need: 3, max: 6, dur: 7, hits: 3, give: 0.15, sting: 0.15, kin: 8 },
    feed: { range: 8, cool: 25, full: 0.5 },
    follow: { who: 'scavenger', ratio: 1.8, range: 9, trustMin: -0.1, trusted: 0.3, dur: [15, 30], scrap: 0.5, give: 0.08, betray: 0.5, gap: 1.3 },
    hide: { who: 'small', alarm: 0.4, range: 7, dur: 6, cover: 0.5, lose: 2.2 },
    lure: { range: 14, dur: 6, near: 3 },
    fruit: { every: 3, tries: 3, lush: 0.72, max: 10 },
    meal: { prey: 0.12, maw: 0.3, witness: 0.06, see: 10 },
    gift: 0.25,
    // feeding: a gift's worth is scaled by the eater's taste for that food (ctx.taste) and by how sated its kind already is
    taste: { love: 1.6, like: 1, meh: 0.3, hate: -0.4 },
    sated: { per: 0.3, decay: 1 / 25, floor: 0.1 },
    // a kind that trusts the Maw this much walks with it (companion), and past `guard` drives off what hunts it
    companion: { trust: 0.5, guard: 0.75, range: 18, dur: [25, 45], gap: 0.9, max: 8, brave: 3 },
  };
  const KINDS = ['ride', 'latch', 'clean', 'guard', 'mob', 'feed', 'follow', 'hide', 'lure', 'companion'];

  function create(sim, o) {
    o = o || {};
    // trust lives in a square table indexed by kind (the gates on the food web read it on every 'can it eat that?', so no strings there)
    const R = { sim, on: true, ctx: o.ctx || {}, tags: o.tags || {}, seed: Object.assign({}, o.seed), idx: new Map(), names: [], spIdx: [], M: new Float32Array(CAP * CAP), S: new Float32Array(CAP * CAP), bonds: [], flash: [], counts: {}, ev: {}, t: 0, fruitT: 0, fruit: [], mobHits: new Map(), decayT: 0, sat: new Map() };
    for (const k in R.seed) { const [a, b] = k.split('>'), i = ix(R, a) * CAP + ix(R, b); R.S[i] = R.M[i] = R.seed[k]; }
    for (const k of KINDS) R.counts[k] = 0;
    return R;
  }

  // ---------------------------------------------------------------- trust
  const CAP = 96;
  function ix(R, k) { let i = R.idx.get(k); if (i === undefined) { i = R.names.length; if (i >= CAP) return CAP - 1; R.idx.set(k, i); R.names.push(k); } return i; }
  // a creature's row in the table: the Maw's, or its species' (cached by species number)
  function fx(R, f) { if (f.maw || (C(R).isMaw && C(R).isMaw(f))) return ix(R, 'maw'); let i = R.spIdx[f.sp]; if (i === undefined) i = R.spIdx[f.sp] = ix(R, C(R).key(f)); return i; }
  function trust(R, a, b) { if (!a || !b) return 0; const i = R.idx.get(a), j = R.idx.get(b); return i === undefined || j === undefined ? 0 : R.M[i * CAP + j]; }
  function nudge(R, a, b, d, why) {
    if (!a || !b || a === b || !d) return;
    const k = ix(R, a) * CAP + ix(R, b), was = R.M[k], now = clamp(was + d, -1, 1);
    R.M[k] = now;
    const P = RULES.partner, e = R.ctx.emit;
    if (e) { if (was < P && now >= P) e('ally', { a, b, why }); else if (was > -P && now <= -P) e('rival', { a, b, why }); else if (was >= P && now < P) e('estranged', { a, b, why }); }
  }
  function decay(R, dt) { const n = R.names.length, q = Math.min(1, RULES.decay * dt); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = i * CAP + j, v = R.M[k], s = R.S[k]; if (v !== s) R.M[k] = Math.abs(v - s) < 0.002 ? s : v + (s - v) * q; } }
  // the pairs that differ from where they started, for a readout
  function table(R) { const out = [], n = R.names.length; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = R.M[i * CAP + j], s = R.S[i * CAP + j]; if (Math.abs(v - s) > 0.03 || s) out.push({ a: R.names[i], b: R.names[j], v, seed: s }); } return out.sort((p, q) => Math.abs(q.v) - Math.abs(p.v)); }

  // ---------------------------------------------------------------- helpers
  const C = (R) => R.ctx;
  const keyOf = (R, f) => (f ? C(R).key(f) : null);
  const lenOf = (R, f) => C(R).len(f) || 1;
  const has = (R, f, tag) => { const t = R.tags[keyOf(R, f)]; return !!(t && t.includes(tag)); };
  const isMaw = (R, f) => !!(C(R).isMaw && C(R).isMaw(f));
  const alive = (f) => f && !f.dead;
  const st = (f) => f._rel || (f._rel = { bond: null, cool: Math.random() * 2, scan: Math.random() * RULES.scan, feedCool: 0 });
  const bondOf = (f) => (f && f._rel ? f._rel.bond : null);
  const riding = (f) => { const b = bondOf(f); return b && (b.kind === 'ride' || b.kind === 'latch') && b.phase === 'on' ? b : null; };
  function riders(R, host, kind) { const out = []; for (const b of R.bonds) if (b.b === host && (!kind || b.kind === kind)) out.push(b); return out; }
  function targetOf(R, h) { return C(R).targetOf ? C(R).targetOf(h) : h.target; }
  function canEat(R, f, o) { return C(R).canEat ? !!C(R).canEat(f, o) : false; }
  function steer(f, dx, dy, mag) { const l = Math.hypot(dx, dy) || 1; f.steer = { x: dx / l * mag, y: dy / l * mag, keep: false, rel: true }; return f.steer; }
  function letGo(f) { if (f && f.steer && f.steer.rel) f.steer = null; }
  function flash(R, kind, a, b, t) { R.flash.push({ kind, a, b, x: b ? b.x : a.x, y: b ? b.y : a.y, t: 0, life: t || 0.7 }); if (R.flash.length > 200) R.flash.shift(); }
  function emit(R, type, d) { R.ev[type] = (R.ev[type] || 0) + 1; if (C(R).emit) C(R).emit(type, d); }

  function begin(R, kind, a, b, o) {
    const s = st(a); if (s.bond) end(R, s.bond, 'replaced');
    const bd = Object.assign({ kind, a, b, t: 0, dur: 10, phase: 'go' }, o); s.bond = bd; R.bonds.push(bd);
    R.counts[kind] = (R.counts[kind] || 0) + 1; return bd;
  }
  function end(R, bd, why) {
    if (bd.over) return; bd.over = true; const i = R.bonds.indexOf(bd); if (i >= 0) R.bonds.splice(i, 1);
    const s = bd.a._rel; if (s && s.bond === bd) { s.bond = null; s.cool = bd.rest != null ? bd.rest : 1 + Math.random() * 2; }
    if (!isMaw(R, bd.a)) letGo(bd.a);
    bd.why = why;
  }

  // ---------------------------------------------------------------- the gates on the food web
  // o is safe from f if f's kind trusts o's (partners), if o rides something f would not dare (a smaller hunter), or if o hides in cover
  // and f is not close
  function gateEats(R, f, o) {
    if (!R.on || !f || !o) return undefined;
    if (R.M[fx(R, f) * CAP + fx(R, o)] >= RULES.partner) return false;
    if (!o._rel || !o._rel.bond) return undefined;
    const rb = riding(o); if (rb && rb.kind === 'ride' && rb.b !== f && alive(rb.b) && lenOf(R, f) < lenOf(R, rb.b) * 0.9) return false;
    const hb = bondOf(o); if (hb && hb.kind === 'hide' && hb.phase === 'in' && Math.hypot(f.x - o.x, f.y - o.y) > RULES.hide.lose * lenOf(R, o)) return false;
    return undefined;
  }
  function gateFears(R, f, h) { if (!R.on || !f || !h) return undefined; if (R.M[fx(R, f) * CAP + fx(R, h)] >= RULES.partner) return false; return undefined; }
  // wrappers carry the one they wrap (_prev), so a host that wraps the hooks too can be stacked with these without either wrapping twice
  function wrapped(fn, mark) { for (let h = fn, n = 0; h && n < 64; h = h._prev, n++) if (h[mark]) return true; return false; }
  function hook(R) {
    const H = R.sim.hooks;
    if (!wrapped(H.eats, '_rel')) { const prev = H.eats; const h = (f, o) => { const g = gateEats(R, f, o); if (g === false) return false; return prev ? prev(f, o) : undefined; }; h._rel = true; h._prev = prev; H.eats = h; }
    if (H.fears && !wrapped(H.fears, '_rel')) { const prev = H.fears; const h = (f, x) => (gateFears(R, f, x) === false ? false : prev(f, x)); h._rel = true; h._prev = prev; H.fears = h; }
  }

  // ---------------------------------------------------------------- choosing something to do
  function nearest(R, f, range, test) { let best = null, bd = range; for (const o of R.sim.fish) { if (o === f || o.dead || o.caught) continue; const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < bd && test(o, d)) { best = o; bd = d; } } return best; }
  function hostFor(R, f, rule, kind) {
    const L = lenOf(R, f), kf = keyOf(R, f);
    return nearest(R, f, rule.range * L, (H) => {
      if (H.hidden || has(R, H, 'parasite') || riding(H) || lenOf(R, H) < rule.ratio * L) return false;
      if (riders(R, H, kind).length >= rule.max) return false;
      if (kind === 'latch') return true;
      const kh = keyOf(R, H), t = trust(R, kh, kf);
      return t >= rule.trustMin && (t >= RULES.partner || !canEat(R, H, f)) && targetOf(R, H) !== f;
    });
  }
  function think(R, f) {
    const s = st(f), L = lenOf(R, f), kf = keyOf(R, f), alarm = f.alarm || 0;
    // a parasite: find a host
    if (has(R, f, 'parasite')) { const H = hostFor(R, f, RULES.latch, 'latch'); if (H) { begin(R, 'latch', f, H, { dur: rnd(...RULES.latch.dur), side: Math.random() < 0.5 ? -1 : 1 }); return; } }
    // in danger: climb on something big, else into cover
    if (has(R, f, 'small') && alarm > RULES.ride.alarm) {
      const H = hostFor(R, f, RULES.ride, 'ride'); if (H) { begin(R, 'ride', f, H, { dur: rnd(...RULES.ride.dur), side: Math.random() < 0.5 ? -1 : 1 }); return; }
      if (alarm > RULES.hide.alarm && C(R).shelterAt) { const p = cover(R, f); if (p) { begin(R, 'hide', f, null, { x: p.x, y: p.y, dur: RULES.hide.dur }); return; } } }
    // a cleaner: someone carrying parasites
    if (has(R, f, 'cleaner')) { let job = null, bd = RULES.clean.range * L; for (const b of R.bonds) { if (b.kind !== 'latch' || b.phase !== 'on' || b.claimed || !alive(b.a)) continue; const H = b.b, d = Math.hypot(H.x - f.x, H.y - f.y); if (d < bd && trust(R, keyOf(R, H), kf) >= RULES.clean.trustMin) { bd = d; job = b; } }
      if (job) { job.claimed = true; begin(R, 'clean', f, job.a, { host: job.b, job, dur: RULES.clean.dur }); return; } }
    // a mobber: a hunter after one of us, or after a partner, or that has just eaten one of us
    if (has(R, f, 'mobber') && mobCheck(R, f)) return;
    // just ate: leave something by a partner
    if ((f.full || 0) > RULES.feed.full && s.feedCool <= 0) {
      const p = nearest(R, f, RULES.feed.range * L, (o) => keyOf(R, o) !== kf && trust(R, kf, keyOf(R, o)) >= RULES.partner);
      if (p && C(R).drop) { s.feedCool = RULES.feed.cool; const food = C(R).drop(p.x + rnd(-1, 1) * lenOf(R, p) * 0.4, p.y + rnd(-1, 1) * lenOf(R, p) * 0.4, { gift: kf }); if (food) { food._gift = kf; R.fruit.push(food); flash(R, 'feed', f, p, 1.2); emit(R, 'feed', { a: kf, b: keyOf(R, p) }); } return; } }
    // food that was given or fell: go for it from further than it could see
    if ((f.full || 0) <= 0 && !has(R, f, 'parasite')) { let food = null, bd = RULES.lure.range * L;
      const any = !(C(R).isHunter && C(R).isHunter(f)) || has(R, f, 'small') || has(R, f, 'scavenger');   // grazers and small fry take a morsel the food web would not call prey
      let eats = false; for (const q of R.fruit) { if (!alive(q) || q.caught) continue; const d = Math.hypot(q.x - f.x, q.y - f.y); if (d >= bd) continue; if (q._kind && C(R).taste && C(R).taste(kf, q._kind) < 0 && (q._sniffed || (q._sniffed = new Set())).has(f)) continue; const e = canEat(R, f, q); if ((e && d > RULES.lure.near * L) || (!e && any)) { bd = d; food = q; eats = e; } }
      if (food) { begin(R, 'lure', f, food, { dur: RULES.lure.dur, eats }); return; } }
    // trusts the Maw: walk with it
    { const mf = C(R).maw && C(R).maw(), CP = RULES.companion;
      if (mf && !mf.dead && trust(R, kf, 'maw') >= CP.trust && riders(R, mf, 'companion').length < CP.max && Math.hypot(mf.x - f.x, mf.y - f.y) < CP.range * L) { begin(R, 'companion', f, mf, { dur: rnd(...CP.dur), slot: Math.random() * TAU }); return; } }
    // a scavenger: trail a big hunter for its scraps
    if (has(R, f, 'scavenger') && !(f.target)) { const F = RULES.follow;
      const Ld = nearest(R, f, F.range * L, (o) => { if (o.hidden || lenOf(R, o) < F.ratio * L || !(isMaw(R, o) || (C(R).isHunter && C(R).isHunter(o)))) return false; const t = trust(R, kf, keyOf(R, o)); return t >= F.trustMin && (t >= F.trusted || !canEat(R, o, f)) && riders(R, o, 'follow').length < 4; });
      if (Ld) { begin(R, 'follow', f, Ld, { dur: rnd(...F.dur) }); return; } }
    // calm and small: now and then hop on a host it trusts (a free ride)
    if (has(R, f, 'small') && Math.random() < RULES.ride.calm) { const H = hostFor(R, f, RULES.ride, 'ride'); if (H && trust(R, kf, keyOf(R, H)) >= RULES.partner * 0.6) begin(R, 'ride', f, H, { dur: rnd(...RULES.ride.dur), side: Math.random() < 0.5 ? -1 : 1 }); }
  }
  function cover(R, f) { const L = lenOf(R, f), S = C(R).shelterAt; let best = null, bs = RULES.hide.cover, ax = f.fleeX || 0, ay = f.fleeY || 0;
    for (let k = 0; k < 10; k++) { const a = Math.random() * TAU, r = L * rnd(1, RULES.hide.range), x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r, v = S(x, y) + 0.15 * (Math.cos(a) * ax + Math.sin(a) * ay) - 0.02 * r / L; if (v > bs) { bs = v; best = { x, y }; } }
    return best; }
  function mobCheck(R, f) {
    const M = RULES.mob, L = lenOf(R, f), kf = keyOf(R, f);
    for (const h of R.sim.fish) {
      if (h.dead || h === f || keyOf(R, h) === kf || lenOf(R, h) < L * 1.5) continue;
      const dh = Math.hypot(h.x - f.x, h.y - f.y); if (dh > M.range * L) continue;
      const T = targetOf(R, h), kin = h._ateKin && h._ateKin.key === kf && R.t - h._ateKin.t < M.kin;
      if (!kin && !(T && T !== f && (keyOf(R, T) === kf || trust(R, kf, keyOf(R, T)) >= RULES.partner))) continue;
      if (R.bonds.some((b) => b.kind === 'mob' && b.b === h)) continue;
      const crew = []; for (const o of R.sim.fish) { if (o.dead || keyOf(R, o) !== kf || !C(R).free(o) || bondOf(o)) continue; if (Math.hypot(o.x - h.x, o.y - h.y) < M.range * L) crew.push(o); if (crew.length >= M.max) break; }
      if (crew.length < M.need) continue;
      R.mobHits.set(h, 0); crew.forEach((o, i) => begin(R, 'mob', o, h, { dur: M.dur, slot: i / crew.length * TAU, victim: T, cool: Math.random() * 0.6 }));
      emit(R, 'mob_start', { a: kf, b: keyOf(R, h), n: crew.length, victim: T ? keyOf(R, T) : kf }); return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- doing it
  function seat(R, H, j, side) {
    if (isMaw(R, H) && C(R).seat) return C(R).seat(H, j, side);
    const c = H.chain; if (c && c.length >= 6) { const n = c.length / 2, i = clamp(Math.round(n * j), 1, n - 1), ax = c[(i - 1) * 2] - c[i * 2], ay = c[(i - 1) * 2 + 1] - c[i * 2 + 1], al = Math.hypot(ax, ay) || 1, w = lenOf(R, H) * 0.07 * side; return { x: c[i * 2] - ay / al * w, y: c[i * 2 + 1] + ax / al * w, z: H.z }; }
    if (C(R).seat) return C(R).seat(H, j, side);
    return { x: H.x, y: H.y, z: H.z };
  }
  function tickBond(R, bd, dt) {
    const f = bd.a, L = lenOf(R, f), M = isMaw(R, f); bd.t += dt;
    if (!alive(f) || f.caught || (!M && !C(R).free(f))) return end(R, bd, 'interrupted');
    const k = bd.kind, B = bd.b;
    if (B !== null && B !== undefined && (!alive(B) || B.caught)) return end(R, bd, 'gone');
    if (bd.t > bd.dur) { if (k === 'latch') { f.full = Math.max(f.full || 0, 3); } return end(R, bd, 'done'); }
    if (k === 'ride' || k === 'latch') {
      if (M) return; // the Maw is moved by its own rig; the bond only marks it as riding
      if (k === 'ride' && targetOf(R, B) === f) { nudge(R, keyOf(R, f), keyOf(R, B), -RULES.ride.turned, 'turned on its rider'); return end(R, bd, 'turned'); }
      const p = seat(R, B, bd.j != null ? bd.j : (bd.j = rnd(0.3, 0.6)), bd.side || 1), d = Math.hypot(p.x - f.x, p.y - f.y);
      if (bd.phase === 'go') { if (d > (k === 'latch' ? RULES.latch.range : RULES.ride.range) * L * 1.6) return end(R, bd, 'lost'); steer(f, p.x - f.x, p.y - f.y, 1); if (d < Math.max(L * 0.6, lenOf(R, B) * 0.12)) { bd.phase = 'on'; letGo(f); emit(R, k, { a: keyOf(R, f), b: keyOf(R, B) }); } return; }
      // on: carried at its seat
      const q = Math.min(1, dt * 10); f.x += (p.x - f.x) * q; f.y += (p.y - f.y) * q; if (p.z != null) f.z += (p.z - f.z) * q; f.vx = B.vx || 0; f.vy = B.vy || 0; f.alarm = 0;
      if (k === 'ride') nudge(R, keyOf(R, B), keyOf(R, f), RULES.ride.gain * dt);
      else { nudge(R, keyOf(R, B), keyOf(R, f), -RULES.latch.cost * dt); }
      return;
    }
    if (k === 'clean') { const P = bd.b; if (!alive(P) || !riding(P)) return end(R, bd, 'gone');
      steer(f, P.x - f.x, P.y - f.y, 1.4);
      if (Math.hypot(P.x - f.x, P.y - f.y) < Math.max(L, lenOf(R, P)) * RULES.clean.reach) { const H = bd.host, kh = keyOf(R, H), kf = keyOf(R, f);
        end(R, riding(P), 'cleaned'); if (C(R).kill) C(R).kill(P); f.full = Math.max(f.full || 0, 2);
        nudge(R, kh, kf, RULES.clean.give[0], 'cleaned'); nudge(R, kf, kh, RULES.clean.give[1], 'cleaned'); flash(R, 'clean', f, H, 1); emit(R, 'cleaned', { a: kf, b: kh }); end(R, bd, 'done'); }
      return; }
    if (k === 'mob') { const h = bd.b, Lh = lenOf(R, h), r = Lh * 0.6 + L, a = bd.slot + bd.t * 2.2; bd.cool -= dt;
      const tx = h.x + Math.cos(a) * r, ty = h.y + Math.sin(a) * r, dart = bd.cool <= 0;
      steer(f, (dart ? h.x : tx) - f.x, (dart ? h.y : ty) - f.y, dart ? 1.3 : 1.1);
      if (dart && Math.hypot(h.x - f.x, h.y - f.y) < Lh * 0.5 + L * 0.6) { bd.cool = 0.9 + Math.random() * 0.4; const n = (R.mobHits.get(h) || 0) + 1; R.mobHits.set(h, n); flash(R, 'mob', f, h, 0.35);
        if (n >= RULES.mob.hits) { const kf = keyOf(R, f), kh = keyOf(R, h), V = bd.victim; if (C(R).repel) C(R).repel(h, f.x, f.y, 'mob'); nudge(R, kh, kf, -RULES.mob.sting, 'mobbed');
          if (V && alive(V) && keyOf(R, V) !== kf) nudge(R, keyOf(R, V), kf, RULES.mob.give, 'defended');
          emit(R, 'mob', { a: kf, b: kh, victim: V ? keyOf(R, V) : null }); for (const o of R.bonds.slice()) if (o.kind === 'mob' && o.b === h) end(R, o, 'won'); R.mobHits.delete(h); } }
      return; }
    if (k === 'companion') { const mf = bd.b, LL = lenOf(R, mf); if (trust(R, keyOf(R, f), 'maw') < RULES.companion.trust * 0.8) return end(R, bd, 'cooled');
      let hx = mf.vx || 0, hy = mf.vy || 0; const hl = Math.hypot(hx, hy); if (hl < 1) { hx = Math.cos(mf.ang || 0); hy = Math.sin(mf.ang || 0); } else { hx /= hl; hy /= hl; }
      const a = bd.slot + Math.sin(bd.t * 0.4) * 0.5, r = LL * RULES.companion.gap + L, tx = mf.x - hx * LL * 0.3 + Math.cos(a) * r, ty = mf.y - hy * LL * 0.3 + Math.sin(a) * r, d = Math.hypot(tx - f.x, ty - f.y);
      steer(f, tx - f.x, ty - f.y, clamp(d / (LL * 0.6), 0.1, 1.3)); f.alarm = Math.min(f.alarm || 0, 0.2); return; }
    if (k === 'follow') { const Ld = bd.b, LL = lenOf(R, Ld); let hx = Ld.vx || 0, hy = Ld.vy || 0; const hl = Math.hypot(hx, hy); if (hl < 1) { hx = Math.cos(Ld.ang || 0); hy = Math.sin(Ld.ang || 0); } else { hx /= hl; hy /= hl; }
      const tx = Ld.x - hx * LL * RULES.follow.gap, ty = Ld.y - hy * LL * RULES.follow.gap, d = Math.hypot(tx - f.x, ty - f.y);
      if (d > RULES.follow.range * L * 2.5) return end(R, bd, 'lost');
      steer(f, tx - f.x, ty - f.y, clamp(d / (LL * 0.8), 0.15, 1.2)); return; }
    if (k === 'hide') { const d = Math.hypot(bd.x - f.x, bd.y - f.y); if (bd.phase !== 'in') { steer(f, bd.x - f.x, bd.y - f.y, 1.2); if (d < L) { bd.phase = 'in'; emit(R, 'hide', { a: keyOf(R, f) }); } }
      else { steer(f, bd.x - f.x, bd.y - f.y, clamp(d / (L * 3), 0.02, 0.4)); f.alarm = Math.min(f.alarm || 0, 0.2); }
      return; }
    if (k === 'lure') { const q = bd.b, d = Math.hypot(q.x - f.x, q.y - f.y); steer(f, q.x - f.x, q.y - f.y, 1);
      if (bd.eats) { if (d < RULES.lure.near * L) { end(R, bd, 'there'); f.target = q; } return; }   // the sim's own bite takes it from here (and tells onMeal)
      if (d < Math.max(L, lenOf(R, q)) * 0.9) { if (q._kind && C(R).taste && C(R).taste(keyOf(R, f), q._kind) < 0) { (q._sniffed || (q._sniffed = new Set())).add(f); if (q._gift) taken(R, f, q); return end(R, bd, 'refused'); }   // it sniffs a food it hates, turns away, and thinks less of whoever left it
        if (q._gift) taken(R, f, q); if (C(R).kill) C(R).kill(q); f.full = Math.max(f.full || 0, 1.5); end(R, bd, 'took'); }
      return; }
  }

  // hunters after something a guard trusts, inside its reach, are driven off; hunters after a creature hidden in cover lose it
  function guards(R) {
    const G = RULES.guard, now = R.t;
    for (const g of R.sim.fish) {
      const cb = bondOf(g), comp = cb && cb.kind === 'companion' && trust(R, keyOf(R, g), 'maw') >= RULES.companion.guard;
      if (g.dead || g.caught || !(comp || has(R, g, 'guard')) || ((g._rel && g._rel.guardT) || 0) > now) continue;
      const Lg = lenOf(R, g), kg = keyOf(R, g), rr = (comp ? RULES.companion.gap * 2.5 * lenOf(R, cb.b) / Lg + G.range : G.range) * Lg, ratio = comp ? RULES.companion.brave : G.ratio;
      for (const h of R.sim.fish) {
        if (h === g || h.dead || Math.abs(h.x - g.x) > rr * 1.5 || Math.abs(h.y - g.y) > rr * 1.5) continue;
        const T = targetOf(R, h); if (!T || T === g || T.dead || lenOf(R, h) > Lg * ratio || (comp && T !== cb.b)) continue;
        if (Math.hypot(T.x - g.x, T.y - g.y) > rr || trust(R, kg, keyOf(R, T)) < G.trustMin) continue;
        st(g).guardT = now + G.cool; if (C(R).repel) C(R).repel(h, g.x, g.y, 'guard');
        nudge(R, keyOf(R, T), kg, G.give, 'guarded'); nudge(R, keyOf(R, h), kg, -0.05, 'driven off');
        flash(R, 'guard', g, h, 0.9); emit(R, 'guard', { a: kg, b: keyOf(R, h), victim: keyOf(R, T) }); break;
      }
    }
    for (const b of R.bonds) { if (b.kind !== 'hide' || b.phase !== 'in') continue; const o = b.a, L = lenOf(R, o);
      for (const h of R.sim.fish) if (h.target === o && Math.hypot(h.x - o.x, h.y - o.y) > RULES.hide.lose * L) { h.target = null; h.ignore = o; h.ignoreT = 3; } }
  }
  function fruit(R, dt) {
    for (let i = R.fruit.length - 1; i >= 0; i--) if (!alive(R.fruit[i])) R.fruit.splice(i, 1);
    const F = RULES.fruit; if (!C(R).lushAt || !C(R).point || !C(R).drop || (R.fruitT -= dt) > 0) return; R.fruitT = F.every;
    let n = 0; for (const q of R.fruit) if (q._fruit) n++; if (n >= F.max) return;
    for (let k = 0; k < F.tries; k++) { const p = C(R).point(); if (!p || C(R).lushAt(p.x, p.y) < F.lush) continue; const q = C(R).drop(p.x, p.y, { fruit: true }); if (q) { q._fruit = true; R.fruit.push(q); emit(R, 'fruit', { x: p.x, y: p.y }); } break; }
  }

  function step(R, dt) {
    R.t += dt; if (!R.on) { if (R.bonds.length) for (const b of R.bonds.slice()) end(R, b, 'off'); return; }
    if ((R.decayT += dt) >= 1) { decay(R, R.decayT); for (const [k, v] of R.sat) { const n = v - RULES.sated.decay * R.decayT; if (n <= 0) R.sat.delete(k); else R.sat.set(k, n); } R.decayT = 0; }
    for (const b of R.bonds.slice()) tickBond(R, b, dt);
    for (const f of R.sim.fish) {
      if (f.dead) continue; const s = st(f); s.cool -= dt; s.scan -= dt; s.feedCool -= dt;
      if (s.bond || s.scan > 0 || s.cool > 0 || isMaw(R, f) || !C(R).free(f)) continue;
      s.scan = RULES.scan * (0.8 + Math.random() * 0.4); think(R, f);
    }
    if ((R.guardT = (R.guardT || 0) - dt) <= 0) { R.guardT = 0.25; guards(R); }
    fruit(R, dt);
    for (let i = R.flash.length - 1; i >= 0; i--) if ((R.flash[i].t += dt) > R.flash[i].life) R.flash.splice(i, 1);
    // parasites carried: told to the host every tick
    if (C(R).onLatch) { const m = new Map(); for (const b of R.bonds) if (b.kind === 'latch' && b.phase === 'on') m.set(b.b, (m.get(b.b) || 0) + 1); for (const [H, n] of m) C(R).onLatch(H, n, dt); }
  }

  // ---------------------------------------------------------------- meals, gifts, riding by hand
  function onMeal(R, pred, prey) {
    if (!pred || !prey) return; const kp = keyOf(R, pred), kq = keyOf(R, prey), M = RULES.meal;
    if (prey._gift && prey._gift !== kp) taken(R, pred, prey);
    if (prey._food || prey._fruit || prey._gift) return; // food is not kin
    { const lb = bondOf(prey); if (lb && lb.kind === 'latch' && lb.phase === 'on' && lb.b !== pred && alive(lb.b)) { const kh = keyOf(R, lb.b); nudge(R, kh, kp, RULES.clean.give[0], 'ate its parasite'); emit(R, 'cleaned', { a: kp, b: kh }); } }   // eating a parasite off a host is cleaning it, whoever does it
    if (!kq || !kp) return;
    pred._ateKin = { key: kq, t: R.t };
    const fb = bondOf(prey); if (fb && fb.kind === 'follow' && fb.b === pred) { nudge(R, kq, kp, -RULES.follow.betray, 'betrayed'); emit(R, 'betray', { a: kp, b: kq }); }
    nudge(R, kq, kp, -(kp === 'maw' ? M.maw : M.prey), 'ate one');
    if (kp === 'maw') { const see = M.see * lenOf(R, prey), seen = new Set(); for (const o of R.sim.fish) { if (o.dead || o === prey || o === pred) continue; const ko = keyOf(R, o); if (ko === kq || seen.has(ko)) continue; if (Math.hypot(o.x - prey.x, o.y - prey.y) < see) { seen.add(ko); nudge(R, ko, 'maw', -M.witness, 'saw it eat'); } } }
    // a leader's meal leaves scraps for its followers
    const fol = riders(R, pred, 'follow'); if (fol.length && C(R).drop && Math.random() < RULES.follow.scrap) { const q = C(R).drop(prey.x, prey.y, { scrap: kp }); if (q) { q._gift = kp; for (const b of fol) nudge(R, keyOf(R, b.a), kp, RULES.follow.give, 'scraps'); flash(R, 'feed', pred, q, 1); } }
  }
  function gift(R, food, key, kind) { if (!food) return; food._gift = key; if (kind) food._kind = kind; R.fruit.push(food); }
  // f's kind took a gift: trust in the giver by taste and by how sated the kind is
  function taken(R, f, q) {
    const kf = keyOf(R, f), g = q._gift; if (!g || g === kf) return;
    const t = C(R).taste ? C(R).taste(kf, q._kind || 'morsel') : 1, S = RULES.sated, s = R.sat.get(kf) || 0;
    const gain = t > 0 ? RULES.gift * t * Math.max(S.floor, 1 - s) : RULES.gift * t;
    if (t > 0) R.sat.set(kf, s + S.per);
    nudge(R, kf, g, gain, 'gift'); emit(R, 'gift_taken', { a: kf, b: g, kind: q._kind || 'morsel', taste: t, gain, sated: s });
  }
  function satedOf(R, k) { return R.sat.get(k) || 0; }
  function mount(R, f, host) { const b = begin(R, 'ride', f, host, { dur: 1e9, phase: 'on' }); emit(R, 'ride', { a: keyOf(R, f), b: keyOf(R, host) }); return b; }
  function dismount(R, f) { const b = bondOf(f); if (b && b.kind === 'ride') end(R, b, 'off'); }
  function reset(R) { for (const b of R.bonds.slice()) end(R, b, 'reset'); R.M.set(R.S); R.flash.length = 0; }

  root.EcologyRelations = { RULES, KINDS, satedOf, wrapped, create, step, hook, onMeal, trust, nudge, gift, mount, dismount, riders, bondOf, riding, table, reset, gateEats, gateFears };
  if (typeof module !== 'undefined') module.exports = root.EcologyRelations;
})(typeof window !== 'undefined' ? window : globalThis);
