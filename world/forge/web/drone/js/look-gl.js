/* Shader text lifted unchanged from the tower studio (Forge tower studio artifact): the per-part look of Specimen and the towers.
   Materials plain, skin, glass, ember, shell, golem, energy; growth; painted. window.LookGL = { VS, FS }. */
(function(){
const STONE_GL = `
// ---- stone (Golem) and overgrowth: 3D noise in highp, the same text in the vertex shader (lumps) and the fragment shader (colour, bump),
// so a lump and the stone drawn on it line up. p is where on the body at rest, in stone sizes; sd a seed ----
highp float gh3(highp vec3 p, highp float sd) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)) + sd * 17.0) * 43758.5453); }
highp float gn3(highp vec3 p, highp float sd) { highp vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gh3(i, sd), gh3(i + vec3(1.0, 0.0, 0.0), sd), f.x), mix(gh3(i + vec3(0.0, 1.0, 0.0), sd), gh3(i + vec3(1.0, 1.0, 0.0), sd), f.x), f.y),
             mix(mix(gh3(i + vec3(0.0, 0.0, 1.0), sd), gh3(i + vec3(1.0, 0.0, 1.0), sd), f.x), mix(gh3(i + vec3(0.0, 1.0, 1.0), sd), gh3(i + vec3(1.0, 1.0, 1.0), sd), f.x), f.y), f.z); }
highp float gf3(highp vec3 p, highp float sd) { return gn3(p, sd) * 0.55 + gn3(p * 2.1 + 3.7, sd) * 0.3 + gn3(p * 4.3 + 9.1, sd) * 0.15; }
// stones: x how far into its stone from the seam (0 in the seam), y which stone (0 to 1), z how far from the stone's own middle
highp vec3 stones(highp vec3 p, highp float sd) { highp vec3 c = floor(p); highp float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { highp vec3 o = c + vec3(float(i), float(j), float(k));
    highp vec3 pt = o + 0.15 + 0.7 * vec3(gh3(o, sd), gh3(o + 7.3, sd), gh3(o + 3.1, sd)); highp float d = length(p - pt);
    if (d < d1) { d2 = d1; d1 = d; id = gh3(o + 2.1, sd); } else if (d < d2) d2 = d; }
  return vec3(d2 - d1, id, d1); }
// how high a stone stands (0 in a seam, 1 on its crown), its edge chipped
highp float stoneH(highp vec3 st, highp vec3 p, highp float sd) { return smoothstep(0.0, 0.45, st.x + (gn3(p * 3.0, sd) - 0.5) * 0.14); }`;
const LOOK = `
uniform vec3 uLd; uniform float uCourse;

uniform float uTint; uniform vec3 uPal[5]; uniform highp float uTimeL; uniform float uMat, uPat, uSeedL, uVein, uFres, uOpac, uEmis, uVSize, uGrain, uRough, uGrow, uGrowA, uGrowP; uniform vec3 uGrowC[2]; uniform highp float uSeedG; uniform float uPaint, uPaintS, uPaintB, uPaintW, uPaintT, uPaintD, uPaintO;   // golem: uGrain the stones' size (1 as designed), uRough how rough. Overgrowth on any material: uGrow 0 none, 1 moss, 2 frost, 3 rust, 4 fungus; uGrowA how much, uGrowP how clumped; uGrowC its colour and its tip's
// set by the caller before look(): where on the body at rest (across, signed; along; height off the body; in body lengths), the body's own up (1 on its back) and the point in the world
vec3 lkP = vec3(0.0); float lkUp = 0.0, lkEdge = 0.0; highp vec3 lkW = vec3(0.0);   // lkEdge: 1 at the rim of a part (a core knows it from its height; a walker's solid does not, and gives 0)
${STONE_GL}
// laid blocks, in the same terms as stones(): x how far into its block from the joint, y which block, z how far from its middle. Courses run round the drum (arc length
// at this radius) and are staggered; on a flat top they run along x. Not in the repo yet: a candidate for ecology-render's STONE_GL.
highp vec3 masonry(highp vec3 P, vec3 n, highp float sd) {
  highp float rr = max(floor(length(P.xz) * 2.0 + 0.5) * 0.5, 0.5), row, fy, bl, x, col, fx; highp vec2 uv;
  if (abs(n.y) > 0.7) { uv = P.xz; row = floor(uv.y / 0.6); bl = 1.3 + 0.9 * gh3(vec3(row, 1.7, 4.0), sd); x = uv.x / bl + gh3(vec3(row, 3.1, 0.0), sd) * 4.0; }
  else {   // round a drum: a whole number of bricks in every course, so the ring closes with no odd joint; each course turned by its own amount
    uv = vec2(atan(P.z, P.x), P.y); row = floor(uv.y / 0.6);
    highp float N = max(6.0, floor(6.2832 * rr / (1.3 + 0.9 * gh3(vec3(row, 1.7, 4.0), sd)) + 0.5));
    bl = 6.2832 * rr / N; x = uv.x / 6.2832 * N + gh3(vec3(row, 3.1, 0.0), sd) * 4.0; }
  fy = fract(uv.y / 0.6); col = floor(x); fx = fract(x);
  if (abs(n.y) <= 0.7) { highp float N2 = max(6.0, floor(6.2832 * rr / (1.3 + 0.9 * gh3(vec3(row, 1.7, 4.0), sd)) + 0.5)); col = mod(col, N2); }
  highp float d = min(min(fx, 1.0 - fx) * bl, min(fy, 1.0 - fy) * 0.6) + (gn3(vec3(abs(n.y) > 0.7 ? uv : vec2(uv.x * rr, uv.y), 3.0) * 3.0, sd) - 0.5) * 0.1;
  return vec3(d, gh3(vec3(col, row, 7.0), sd), length(vec2((fx - 0.5) * bl, (fy - 0.5) * 0.6))); }
float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeedL * 17.0) * 43758.5453); }
float ln2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
float lfbm(vec2 p) { return ln2(p) * 0.55 + ln2(p * 2.1 + 3.7) * 0.3 + ln2(p * 4.3 + 9.1) * 0.15; }
float ridge(vec2 p) { return abs(lfbm(p) * 2.0 - 1.0); }
float pattern(vec2 q) {
  if (uPat < 0.5) return 0.0;
  if (uPat < 1.5) {   // spots: one in about every other cell of a grid, each its own size
    vec2 g = q * 20.0, c = floor(g); float best = 1.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = c + vec2(float(i), float(j)), pt = o + vec2(lh(o), lh(o + 7.3)); best = min(best, mix(1.0, length(g - pt) / (0.22 + 0.3 * lh(o + 1.7)), step(0.5, lh(o + 3.1)))); }
    return 1.0 - smoothstep(0.7, 1.0, best); }
  if (uPat < 2.5) return smoothstep(0.5, 0.72, 0.5 + 0.5 * sin(q.y * 30.0 + lfbm(q * vec2(7.0, 3.0)) * 4.0 + q.x * 5.0));   // bands across the body, wavering
  if (uPat > 3.5) { vec2 v = q / max(0.15, uVSize);
    if (uPat < 4.5) return smoothstep(0.56, 0.59, lfbm(v * vec2(3.0, 2.2) + uSeedL * 0.37)) * (1.0 - smoothstep(0.1, 0.13, abs(q.x))) * (1.0 - smoothstep(0.66, 0.72, q.y));   // koi: a few large patches, not mirrored (q.x is signed for this one), on the body only: the fins and tail stay plain
    vec2 g = v * vec2(24.0, 30.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5; vec2 c = fract(g) - vec2(0.5, 0.0);   // scales: overlapping arcs in offset rows,
    float d = length(c * vec2(1.0, 1.2)); return smoothstep(0.36, 0.44, d) * (1.0 - smoothstep(0.48, 0.56, d)); }          // each open toward the tail
  vec2 v = q / max(0.15, uVSize);
  return 1.0 - smoothstep(0.0, 0.03 + 0.14 * uVein, min(ridge(v * 13.0), ridge(v * 29.0 + 4.2) * 1.7));                                   // veins: the creases of a noise
}
vec4 look(vec3 n, vec3 V, vec2 q, float dim) {
  vec3 Ld = normalize(uLd); float pat0 = pattern(q) * min(1.0, uVein * 1.7);
  // stone and growth come first: their height tilts the surface before it is lit
  bool golem = uMat > 4.5 && uMat < 5.5; highp vec3 P = lkP * 9.0 * uGrain, st = vec3(1.0, 0.0, 0.5); float crack = 0.0, hs = 1.0, rgh = 0.5, H = 0.0;
  if (golem) { st = uCourse > 0.5 ? masonry(P, n, uSeedG) : stones(P, uSeedG); crack = (1.0 - smoothstep(0.0, 0.04 + 0.22 * uVein, st.x)) * min(1.0, 0.3 + uVein * 2.0); hs = stoneH(st, P, uSeedG); rgh = gf3(P * 2.0, uSeedG);
    H = hs * 0.7 + (rgh - 0.5) * 0.5 * uRough + (gn3(P * 9.0, uSeedG) - 0.5) * 0.08 * uRough; }
  float up = clamp(lkUp, 0.0, 1.0), crev = golem ? crack : pat0, m = 0.0, gfz = 0.5, cap = 0.0;
  if (uGrow > 0.5 && uGrowA > 0.001) {
    float clump = gf3(P * 0.7 + 11.0, uSeedG), field; gfz = gn3(P * 7.0 + 5.0, uSeedG);
    if (uGrow < 1.5) field = up * 0.6 + crev * 0.45 + (clump - 0.5) * (0.3 + 0.9 * uGrowP) + (gfz - 0.5) * 0.14;                                   // moss: on its back and in the cracks, a fuzzy edge
    else if (uGrow < 2.5) field = lkEdge * 0.55 + crev * 0.5 + up * 0.2 + (clump - 0.5) * (0.35 + 0.9 * uGrowP) + (gfz - 0.5) * 0.04;          // frost: from the edges in, and in the cracks
    else if (uGrow < 3.5) field = crev * 0.7 + lkEdge * 0.45 + 0.1 + (gf3(P * vec3(1.6, 1.6, 0.3) + 2.0, uSeedG) - 0.5) * (0.4 + 0.8 * uGrowP);      // rust: out of the seams and edges, in streaks
    else { highp vec3 fs = stones(P * 0.8 + 17.0, uSeedG + 3.0); cap = 1.0 - smoothstep(0.18, 0.42, fs.z); field = cap * 0.55 + up * 0.2 + crev * 0.3 + (clump - 0.5) * (0.4 + 0.9 * uGrowP); }   // fungus: caps in clusters
    float t = 1.3 - uGrowA * 1.55, soft = uGrow < 1.5 ? 0.16 : uGrow < 2.5 ? 0.05 : 0.1;
    m = smoothstep(t, t + soft, field) * smoothstep(0.0, 0.04, uGrowA);
    H += m * (uGrow < 1.5 ? 0.3 + gfz * 0.4 : uGrow < 2.5 ? 0.15 + 0.3 * step(0.55, gn3(P * 14.0, uSeedG)) : uGrow < 3.5 ? 0.1 * gfz : 0.5 * cap); }
  if (golem || m > 0.0) {   // the bump: the height above tilts the normal (the surface gradient, from screen-space derivatives), scaled to the stones' size in the world
    highp vec3 dpx = dFdx(lkW), dpy = dFdy(lkW); float wpp = (length(dpx) + length(dpy)) / max(1e-6, length(dFdx(P)) + length(dFdy(P)));
    float Hw = H * wpp * (golem ? 0.16 : 0.1), hx = dFdx(Hw), hy = dFdy(Hw); vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
    vec3 nb = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2)); if (abs(det) > 1e-12) n = nb; }
  float d = max(0.0, dot(n, Ld)), ndv = max(0.0, dot(n, V)), fr = pow(1.0 - ndv, 2.6), wrap = d * 0.75 + 0.25 * (0.5 - 0.5 * n.z);
  float pat = pat0, koi = step(3.5, uPat) * step(uPat, 4.5), rim = pow(1.0 - ndv, 3.0) * uFres, spec = pow(max(0.0, dot(reflect(-Ld, n), V)), 26.0), a = 1.0; vec3 body = mix(uPal[0], uPal[4], pat * mix(uMat > 0.5 && uMat < 1.5 ? 0.55 : 0.8, 0.96, koi)), c;   // koi patches are solid colour
  if (uMat < 0.5) { float w = dot(n, Ld) * 0.5 + 0.5; c = mix(uPal[1], body, smoothstep(0.1, 0.95, w)) + uPal[2] * pow(1.0 - ndv, 1.6) * 0.55; }   // plain: matte, no highlight; a soft sheen of the glow colour toward the edge, like velvet
  else if (uMat < 1.5) {   // skin: one soft mass. Light wraps round it, turns warm where it goes to shade, and pores show only in strong light
    float w = dot(n, Ld) * 0.5 + 0.5, lit = smoothstep(0.6, 0.95, w); vec3 fl = mix(body, body * 0.78 + uPal[2] * 0.22, lfbm(q * 9.0));
    c = mix(uPal[1], fl, smoothstep(0.15, 1.0, w)); c += mix(uPal[4], vec3(0.6, 0.1, 0.06), 0.55) * smoothstep(0.2, 0.46, w) * (1.0 - smoothstep(0.46, 0.8, w)) * 0.4;
    c *= 1.0 - 0.2 * ln2(q * 240.0) * lit; c += spec * 0.1 * lit + uPal[2] * fr * 0.22; }
  else if (uMat < 2.5) {   // glass: clear face-on, bright at the rim; the pattern and a slow noise are where it is denser
    a = clamp((0.08 + 0.5 * pat + 0.22 * lfbm(q * 5.0)) * 0.7 + fr * 0.95, 0.0, 1.0);
    c = mix(body * 0.7, uPal[2], fr) + spec * 0.7 + uPal[2] * fr * fr * 0.6;
    if (uTint > 0.0) { a = max(a, uTint * (0.62 + 0.3 * pat)); c = mix(c, body * (1.35 + 0.5 * fr), uTint * 0.9); } }   // tint: a coloured glass, not a clear one; the body colour shows through it
  else if (uMat < 3.5) {   // ember: dark, and lit from inside along the pattern (or along veins of its own), a pulse running down the body
    float pulse = 0.5 + 0.5 * sin(q.y * 9.0 - uTimeL * 1.6), vein = uPat > 0.5 ? pat : 1.0 - smoothstep(0.0, 0.12, ridge(q * 12.0));
    c = mix(uPal[1] * 0.5, uPal[1] * 1.7 + uPal[0] * 0.14, wrap) + uPal[2] * vein * (0.5 + 1.0 * pulse * pulse) + uPal[4] * fr * 0.5; }
  else if (uMat < 4.5) {   // shell: a beetle's back. Dark face-on, and the colour it shows turns with the angle of view: body, then accent, then glow at the edge
    float th = ndv * 1.6 + lfbm(q * 6.0) * 0.5; vec3 film = mix(body, uPal[4], smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(th * 6.2831))); film = mix(film, uPal[2], pow(1.0 - ndv, 1.5));
    c = mix(uPal[1], film, 0.3 + 0.7 * wrap) * (0.55 + 0.75 * fr) + pow(spec, 3.0) * 0.5; }
  else if (uMat < 5.5) {   // golem: stones, each its own tone between body and accent and rough within, sunk at the seams. Shade is the crevice; glow is what lights the cracks (Emissive)
    vec3 rock = mix(uPal[0], uPal[4], clamp(st.y * 0.7 + (rgh - 0.5) * 0.5 * uRough, 0.0, 1.0)); rock *= 1.0 + (gn3(P * 9.0, uSeedG) - 0.5) * 0.35 * uRough;
    float w = dot(n, Ld) * 0.5 + 0.5; c = mix(uPal[1], rock, smoothstep(0.08, 0.95, w)) * mix(0.5, 1.0, hs);   // the low edge of a stone darker, as if shadowed by the next
    c = mix(c, uPal[1] * 0.6, crack * 0.8) + spec * 0.12 * (1.0 - uRough) * hs; }
  else {   // energy: a clear shell with a hot rim, thin ribbons arcing round it like orbits, and light streaming off toward the tail. Blended additively. Colour runs body (head) to glow to accent (tail); Veins is the ribbons, Stone size their scale, Roughness the streaming
    float gz = clamp(lkP.y * 0.9 + 0.5, 0.0, 1.0), fre = pow(1.0 - ndv, 2.6), rb = 0.0, tt = uTimeL;
    for (int i = 0; i < 3; i++) { float fi = float(i);
      vec3 ax = normalize(vec3(sin(tt * 0.23 + fi * 2.1), cos(tt * 0.17 + fi * 1.3), 0.6 + 0.4 * sin(fi * 3.0 + tt * 0.1)));                          // each ribbon's own axis, turning slowly
      float f = dot(n, ax) * (2.6 + fi * 1.1) * uGrain + tt * 0.12 * (1.0 + fi), line = 1.0 - smoothstep(0.0, 0.05 + 0.025 * fi, abs(fract(f) - 0.5));
      float gate = smoothstep(0.38, 0.66, gn3(n * 2.2 + tt * 0.15 + fi * 5.0, uSeedG + fi));                                                       // a ribbon fades in and out along its length
      rb += line * gate * (0.55 + 0.45 * fre + 0.4 * (1.0 - ndv)); }
    rb *= min(1.6, uVein * 1.6);
    highp vec3 wp = vec3(lkP.x * 7.0 * uGrain, lkP.y * 1.5 - tt * 0.9, lkP.z * 7.0 * uGrain);                                                    // streaming: noise stretched along the body and carried toward the tail
    float wf = gf3(wp, uSeedG + 1.0), wisp = smoothstep(0.42, 0.82, wf) * smoothstep(0.15, 1.0, gz) * uRough * 1.4, core = smoothstep(0.7, 0.95, wf) * uRough;
    vec3 grad = mix(uPal[0], mix(uPal[2], uPal[4], smoothstep(0.7, 1.0, gz)), smoothstep(0.0, 0.6, gz));   // violet at the head, blue through the middle, pink only at the very tail
    c = grad * (0.35 + 0.4 * lfbm(q * 4.0 + tt * 0.1)) + mix(uPal[2], uPal[4], smoothstep(0.7, 1.0, gz)) * fre * 1.1
      + (mix(uPal[2], vec3(1.0), 0.15) * rb + mix(uPal[4], uPal[2], 0.3) * wisp * 0.8 + vec3(1.0) * core * 0.12) * 0.9;
    c = 1.0 - exp(-c * 1.1);   // many plates overlap and the light adds up: keep the hue as it climbs, rather than clipping to white
    a = clamp(0.05 + 0.2 * lfbm(q * 3.0) + fre * 0.6 + rb * 0.55 + wisp * 0.45, 0.0, 0.85); }
  if (m > 0.0) {   // overgrowth, over whatever the material is
    float w = dot(n, Ld) * 0.5 + 0.5; vec3 gc;
    if (uGrow < 1.5) { gc = mix(uGrowC[0], uGrowC[1], clamp(gfz * 0.9 + up * 0.35 - 0.25, 0.0, 1.0)) * mix(0.42, 1.0, smoothstep(0.0, 0.85, w)); gc += uGrowC[1] * pow(1.0 - ndv, 2.0) * 0.22; }   // moss: light wraps it, a velvet sheen of the tip colour
    else if (uGrow < 2.5) { gc = mix(uGrowC[0], uGrowC[1], gfz) * mix(0.5, 1.0, w); gc += vec3(1.0) * step(0.93, gh3(floor(P * 24.0), uSeedG)) * pow(max(0.0, dot(reflect(-Ld, n), V)), 6.0) * 0.8 + uGrowC[1] * fr * 0.3; }   // frost: glints
    else if (uGrow < 3.5) { gc = mix(uGrowC[0], uGrowC[1], gf3(P * 3.0 + 1.0, uSeedG)) * mix(0.35, 1.0, w); }   // rust: matte
    else { gc = mix(uGrowC[0], uGrowC[1], cap) * mix(0.45, 1.0, w) + uGrowC[1] * (fr * 0.25 + uEmis * 0.6 * cap); }   // fungus: pale caps, lit from inside by Emissive
    c = mix(c, gc, m); a = mix(a, 1.0, m); }
  float ink = 0.0;
  if (uPaint > 0.001) {   // painted: the light broken into a few flat steps whose edges follow brush strokes; warm where it is lit and cool in shade, across one hard line; dabs and scratches inside a step; a rim of light on the lit side and an ink line on the other; the strokes are dealt again eight times a second (uPaintW)
    highp vec3 Q = lkP * (26.0 / max(0.2, uPaintB)); float tk = floor(uTimeL * 8.0) * 1.7 * uPaintW;
    float s1 = gf3(Q * vec3(1.0, 0.22, 1.0) + tk, uSeedG + 5.0), s2 = gn3(Q * vec3(0.35, 1.4, 0.35) * 2.0 + 7.0 - tk, uSeedG + 9.0);   // long strokes along the body, short ones across
    float lum = max(1e-4, dot(c, vec3(0.299, 0.587, 0.114))), f = sqrt(lum) * uPaintS + (s1 - 0.5) * 1.1 + (s2 - 0.5) * 0.4, aa = clamp(fwidth(f) * 1.5, 0.01, 0.5);
    float ql = (floor(f) + smoothstep(0.5 - aa, 0.5 + aa, fract(f))) / uPaintS; ql = max(0.02, ql * ql);
    vec3 cp = c * (ql / lum); cp = mix(vec3(dot(cp, vec3(0.299, 0.587, 0.114))), cp, 1.25) * (1.0 + (s2 - 0.5) * 0.22);   // a little more colour, each stroke its own value
    float litW = smoothstep(0.47, 0.53, dot(n, Ld) * 0.5 + 0.5 + (s1 - 0.5) * 0.3);                                        // the line between light and shade, its edge a brush's
    cp *= mix(vec3(1.0), mix(vec3(0.7, 0.9, 1.32), vec3(1.22, 1.04, 0.78), litW), uPaintT);                               // warm light, cool shade
    float d1 = gn3(Q * vec3(2.6, 0.6, 2.6) + 13.0 + tk, uSeedG + 2.0), d2 = gn3(Q * vec3(7.0, 0.35, 7.0) + 3.0 - tk, uSeedG + 4.0);
    cp *= 1.0 + (smoothstep(0.62, 0.66, d1) - (1.0 - smoothstep(0.32, 0.36, d1))) * 0.18 * uPaintD;                        // dabs: a lighter or darker touch inside a step
    cp += cp * (1.0 - smoothstep(0.0, 0.035, abs(d2 - 0.5))) * 0.4 * uPaintD * (0.3 + 0.7 * litW);                         // scratches: thin dry strokes along the body
    cp = mix(cp, uPal[1] * 0.5, smoothstep(0.42, 0.16, ndv + (s1 - 0.5) * 0.25) * 0.8 * (1.0 - litW));                    // the edge turning away in shade, painted dark
    cp += mix(vec3(1.0), uPal[0], 0.4) * step(0.55, spec + (s1 - 0.5) * 0.35) * 0.3 * (1.0 - m);                           // a highlight laid on in one stroke
    c = mix(c, max(cp, 0.0), uPaint);
    rim = mix(rim, smoothstep(0.34, 0.4, pow(1.0 - ndv, 3.0) + (s1 - 0.5) * 0.22) * litW * uFres * 0.9, uPaint);           // the rim light: one hard band, on the lit side only
    float eT = 1.0 - 0.8 * uPaintO, nT = 0.08 + 0.3 * uPaintO;                                                             // the ink line: at a part's rim (a core knows it) and where the surface turns from the eye; the lit side keeps its rim light instead
    ink = max(smoothstep(eT, eT + 0.15, lkEdge + (s1 - 0.5) * 0.2), 1.0 - smoothstep(nT - 0.05, nT, ndv + (s2 - 0.5) * 0.1)) * (1.0 - 0.85 * litW) * step(0.001, uPaintO) * uPaint; }
  c += (golem ? uPal[0] * 0.9 : mix(uPal[2], vec3(1.0), 0.25)) * rim * 1.5 * (1.0 - 0.8 * m); a = min(1.0, a + rim * 0.6);   // a golem's rim is lit stone, not its crack glow; growth takes little rim
  if (golem) { float pulse = 0.5 + 0.5 * sin(lkP.y * 9.0 - uTimeL * 1.6); c += uPal[2] * crack * (1.0 - m) * uEmis * (1.0 + 1.4 * pulse * pulse) + mix(body, uPal[2], 0.55) * uEmis * 0.12; }   // a golem glows in its cracks, a pulse running down them
  else c += mix(body, uPal[2], 0.55) * uEmis * 1.3 * (1.0 - m); a *= uOpac;   // growth covers the glow under it   // emissive: its own light, the same in shade as in light; opacity last   // Fresnel: the edge turning away from the eye takes the glow colour
  c = mix(c, uPal[1] * 0.3, ink); a = max(a, ink * uOpac);   // the ink line lies over everything, glass too
  return vec4(c * (0.55 + 0.45 * dim), a);
}`;
const VS = `varying vec3 vPos; varying vec3 vNo; varying vec3 vV; varying vec3 vW; varying float vAO; varying float vJoin; varying vec3 vBl;
attribute float aAO; attribute float aJoin; attribute vec3 aBlend;
void main(){ vPos = position; vNo = normalize(mat3(modelMatrix) * normal); vBl = mat3(modelMatrix) * aBlend; vJoin = aJoin; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = mv.xyz; vAO = aAO; gl_Position = projectionMatrix * mv; }`;
const FS = `precision highp float;
varying vec3 vPos; varying vec3 vNo; varying vec3 vV; varying vec3 vW; varying float vAO; varying float vJoin; varying vec3 vBl;
uniform float uSplitPx, uMode, uH, uTimeX, uBlend, uFoot, uRimJ; uniform vec3 uBase, uC, uLight;
${LOOK}
void main(){
  vec3 n = normalize(vNo); vec3 V0 = normalize(cameraPosition - vW);
  if (dot(vBl, vBl) > 0.01) n = normalize(mix(n, normalize(vBl), vJoin * uBlend));   // a relief's foot is lit like the wall it stands on (the sink's blend normal and join weight)
  float foot = 1.0 - uFoot * vJoin * 0.45;   // and a little contact shadow there
  float on = uMode > 1.5 ? 1.0 : (uMode < 0.5 ? 0.0 : step(uSplitPx, gl_FragCoord.x));
  vec3 col; float al = 1.0;
  if (on > 0.5) {
    vec3 p = (vPos - uC) / uH; lkP = p; lkUp = clamp(n.y, 0.0, 1.0); lkW = vW; lkEdge = vJoin * uRimJ;   // the part's rim, from the sink's join weight (1 at a part's foot): frost, rust and the ink line start there
    vec2 q = abs(n.y) > 0.7 ? vec2(p.x + 0.5, p.z + 0.5) : vec2(abs(atan(p.z, p.x)) * 0.18, p.y + 0.5);   // flat tops: plan view, no pinch at the centre
    vec4 L = look(n, V0, q, 1.0); col = L.rgb * mix(1.0, vAO, 0.55) * (uMat > 5.5 ? 0.3 : 1.0) * foot; al = L.a;
  } else {
    vec3 L = normalize(uLight); float lam = max(dot(n, L), 0.0), fill = max(dot(n, normalize(vec3(0.6,-0.3,0.4))), 0.0);
    float rim = pow(1.0 - max(dot(n, V0), 0.0), 3.0);
    col = uBase * (0.22 + 0.85 * lam + 0.18 * fill) * mix(1.0, vAO, 0.75) * foot + vec3(0.25,0.4,0.6) * rim * 0.22;
  }
  float fog = smoothstep(60.0, 190.0, length(vV));
  col = mix(col, vec3(0.04,0.055,0.075), fog);
  gl_FragColor = vec4(col, al);
}`;
window.LookGL = { VS, FS };
})();
