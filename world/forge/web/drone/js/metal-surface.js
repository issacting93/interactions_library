/* MetalSurface: the metal finish from Spine Machines (the robot forge), lifted out of its page unchanged in substance.
   One procedural height field per finish (panels, voronoi plates, greebled, brushed, perforated, hammered, etched, cast), from which normal,
   roughness/metal/AO, colour and a light mask are derived the way a texturing tool would; sampled triplanar in each part's own space (no UVs),
   with parallax occlusion and a world-space grunge layer, patched into MeshStandardMaterial. Lit by a RoomEnvironment PMREM on the page.
   MetalSurface.build(FIN) -> { unit, wrap } texture sets; MetalSurface.shader(mat) patches a MeshStandardMaterial; GR, TRI uniforms.
   FIN: { surf, seed, gloss, wear, grunge, pom, relief, lights }. Needs window.THREE (0.160). Classic script -> window.MetalSurface. */
(function () {
'use strict';
const THREE = window.THREE;
const clamp = (v,a,b) => Math.min(b, Math.max(a, v)), lerp = (a,b,t) => a + (b-a)*t, TAU = Math.PI*2;
function rng(seed){ let a = seed>>>0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a>>>15, 1|a); t = t + Math.imul(t ^ t>>>7, 61|t) ^ t; return ((t ^ t>>>14)>>>0)/4294967296; }; }
const EXTERN = {};   // kind -> image (canvas), set by the page before build: the Panel Line Forge finishes
let FIN = { tri:true, pom:0.03, grunge:0.6, surf:'panels', seed:1, relief:1.2, wear:0.6, gloss:0.8, lights:1.2 };
function tnoise(S, cell, seed){ const n = S/cell, r = rng(seed), v = Float32Array.from({ length:n*n }, () => r()), out = new Float32Array(S*S); for (let y=0;y<S;y++) for (let x=0;x<S;x++){ const gx = x/cell, gy = y/cell, x0 = Math.floor(gx), y0 = Math.floor(gy); let fx = gx-x0, fy = gy-y0; fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy); const a = v[(y0%n)*n+(x0%n)], b = v[(y0%n)*n+((x0+1)%n)], c = v[((y0+1)%n)*n+(x0%n)], d = v[((y0+1)%n)*n+((x0+1)%n)]; out[y*S+x] = lerp(lerp(a,b,fx), lerp(c,d,fx), fy); } return out; }
const SURFS = { plfplate:'Panel lines: plate (Panel Line Forge)', plftiles:'Panel lines: tiles (Panel Line Forge)', plfcards:'Panel lines: cards (Panel Line Forge)', plain:'Plain', panels:'Panels', voronoi:'Voronoi plates', greeble:'Greebled', brushed:'Brushed', perforated:'Perforated', hammered:'Hammered', etched:'Etched', cast:'Cast' };
function surfaceFields(kind, seed){ const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); return [c, g]; }, [hc, g] = mk(), [gc, gg] = mk(), [ec, eg] = mk(), r = rng(seed*131 + 7);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); gg.fillStyle = '#808080'; gg.fillRect(0, 0, S, S); eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S); // height, gloss identity, light mask
  const tile = fn => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]){ g.save(); g.translate(dx, dy); fn(); g.restore(); } }, gray = v => { const q = Math.round(clamp(v, 0, 1)*255); return `rgb(${q},${q},${q})`; };
  if (kind === 'panels' || kind === 'greeble'){ // brick-style recursive panel layout: seams stay dark, each panel gets its own level and gloss
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, S, S); const rects = [], split = (x, y, w, h, d) => { const big = Math.max(w, h); if (d > 0 && big > 70 && (big > 190 || r() < 0.72)){ const f = lerp(0.34, 0.66, r()); if (w >= h){ const a = Math.round(w*f/8)*8; split(x, y, a, h, d-1); split(x+a, y, w-a, h, d-1); } else { const a = Math.round(h*f/8)*8; split(x, y, w, a, d-1); split(x, y+a, w, h-a, d-1); } } else rects.push([x, y, w, h]); }; split(0, 0, S, S, kind === 'greeble' ? 6 : 5);
    for (const [x, y, w, h] of rects){ const lvl = lerp(0.46, 0.66, r()), s = 3; g.fillStyle = gray(lvl); g.fillRect(x+s, y+s, w-2*s, h-2*s); gg.fillStyle = gray(r()); gg.fillRect(x, y, w, h); const k = r();
      if (k < 0.22 && w > 60 && h > 40){ const n = Math.floor((h-24)/12); g.fillStyle = gray(lvl-0.28); for (let i=0;i<n;i++) g.fillRect(x+14, y+14+i*12, w-28, 5); } // vent slots
      else if (k < 0.4){ g.fillStyle = gray(lvl+0.13); g.fillRect(x+w*0.2, y+h*0.2, w*0.6, h*0.6); g.fillStyle = gray(lvl+0.02); g.fillRect(x+w*0.2+5, y+h*0.2+5, w*0.6-10, h*0.6-10); } // raised frame
      else if (k < 0.52 && Math.min(w, h) > 36){ eg.fillStyle = '#fff'; if (w > h) eg.fillRect(x+12, y+h-14, Math.min(w-24, 60), 4); else eg.fillRect(x+w-14, y+12, 4, Math.min(h-24, 60)); g.fillStyle = gray(lvl-0.2); if (w > h) g.fillRect(x+10, y+h-16, Math.min(w-20, 64), 8); else g.fillRect(x+w-16, y+10, 8, Math.min(h-20, 64)); } // light strip in a recess
      else if (k < 0.6){ eg.fillStyle = '#fff'; for (let i=0;i<1+Math.floor(r()*3);i++){ eg.beginPath(); eg.arc(x+16+i*12, y+16, 3, 0, 7); eg.fill(); } } // indicator dots
      if (Math.min(w, h) > 44){ g.fillStyle = gray(lvl+0.2); for (const [cx, cy] of [[x+9, y+9], [x+w-9, y+9], [x+9, y+h-9], [x+w-9, y+h-9]]){ g.beginPath(); g.arc(cx, cy, 2.6, 0, 7); g.fill(); } }
      if (kind === 'greeble') for (let i=0;i<Math.floor(r()*4);i++){ const bw = lerp(10, w*0.4, r()), bh = lerp(8, h*0.4, r()), bx = x+6+r()*(w-bw-12), by = y+6+r()*(h-bh-12); if (bw > w-14 || bh > h-14) continue; g.fillStyle = gray(lvl + lerp(0.12, 0.3, r())); g.fillRect(bx, by, bw, bh); gg.fillStyle = gray(r()); gg.fillRect(bx, by, bw, bh); } } }
  if (kind === 'trim'){ // a trim sheet: horizontal bands of bevels, vents, bolts, latches and light strips, wrapped round turned parts
    g.fillStyle = '#6e6e6e'; g.fillRect(0, 0, S, S); let y = 0; while (y < S){ const k = Math.floor(r()*6), bh = Math.min(S-y, [56, 28, 40, 20, 72, 16][k]), per = [128, 32, 64, 64, 128, 256][k], lvl = lerp(0.42, 0.62, r()); g.fillStyle = gray(lvl); g.fillRect(0, y+2, S, bh-4); g.fillStyle = '#161616'; g.fillRect(0, y, S, 2); gg.fillStyle = gray(r()); gg.fillRect(0, y, S, bh);
      for (let x=0;x<S;x+=per){ if (k === 0){ g.fillStyle = '#1a1a1a'; g.fillRect(x, y+2, 3, bh-4); g.fillStyle = gray(lvl+0.2); for (const [cx, cy] of [[x+12, y+11], [x+per-9, y+11], [x+12, y+bh-11], [x+per-9, y+bh-11]]){ g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill(); } }
        if (k === 1){ g.fillStyle = gray(lvl+0.22); g.beginPath(); g.arc(x+16, y+bh/2, 4.5, 0, 7); g.fill(); g.fillStyle = gray(lvl-0.15); g.beginPath(); g.arc(x+16, y+bh/2, 1.6, 0, 7); g.fill(); }
        if (k === 2){ g.fillStyle = gray(lvl-0.3); for (let i=0;i<5;i++) g.fillRect(x+8+i*10, y+8, 5, bh-16); }
        if (k === 3){ g.fillStyle = gray(lvl+0.16); g.fillRect(x, y+5, S, bh-10); }
        if (k === 4){ g.fillStyle = gray(lvl+0.18); g.fillRect(x+20, y+16, 56, bh-32); g.fillStyle = gray(lvl+0.04); g.fillRect(x+26, y+22, 44, bh-44); eg.fillStyle = '#fff'; eg.fillRect(x+92, y+bh/2-3, 14, 6); }
        if (k === 5){ g.fillStyle = gray(lvl-0.22); g.fillRect(x, y+4, S, bh-8); eg.fillStyle = '#fff'; eg.fillRect(x+24, y+6, per-80, 4); } }
      y += bh; } }
  if (kind === 'voronoi'){ const pts = Array.from({ length:26 }, () => [r()*S, r()*S, lerp(0.44, 0.68, r()), r(), r() < 0.14]), hd = g.getImageData(0, 0, S, S), gd = gg.getImageData(0, 0, S, S), ed = eg.getImageData(0, 0, S, S);
    for (let y=0;y<S;y++) for (let x=0;x<S;x++){ let d1 = 1e9, d2 = 1e9, b = null; for (const p of pts){ let dx = Math.abs(x-p[0]), dy = Math.abs(y-p[1]); if (dx > S/2) dx = S-dx; if (dy > S/2) dy = S-dy; const d = Math.hypot(dx, dy); if (d < d1){ d2 = d1; d1 = d; b = p; } else if (d < d2) d2 = d; }
      const e = d2-d1, i = (y*S+x)*4, hv = (e < 5 ? 0.1 : b[2])*255, gv = b[3]*255; hd.data[i] = hd.data[i+1] = hd.data[i+2] = hv; gd.data[i] = gd.data[i+1] = gd.data[i+2] = gv; if (b[4] && e >= 5 && e < 9) ed.data[i] = ed.data[i+1] = ed.data[i+2] = 255; }
    g.putImageData(hd, 0, 0); gg.putImageData(gd, 0, 0); eg.putImageData(ed, 0, 0); }
  if (kind === 'brushed'){ for (let i=0;i<3000;i++){ const x = r()*S, y = r()*S, len = 40 + r()*300; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)'; g.lineWidth = 1; for (const dx of [-S, 0]){ g.beginPath(); g.moveTo(x+dx, y); g.lineTo(x+dx+len, y); g.stroke(); } } }
  if (kind === 'perforated') tile(() => { g.fillStyle = '#0c0c0c'; for (let j=0;j<16;j++) for (let i=0;i<16;i++){ g.beginPath(); g.arc(i*32 + (j % 2 ? 16 : 0), j*32, 9, 0, 7); g.fill(); } });
  if (kind === 'hammered'){ const ds = Array.from({ length:220 }, () => [r()*S, r()*S, 14 + r()*26]); tile(() => { for (const [x, y, rad] of ds){ const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x-rad, y-rad, rad*2, rad*2); } }); }
  if (kind === 'etched') tile(() => { g.strokeStyle = '#262626'; g.lineWidth = 3; for (const rad of [52, 116, 128, 200]){ g.beginPath(); g.arc(256, 256, rad, 0, 7); g.stroke(); } for (let i=0;i<24;i++){ const a = i/24*TAU; g.beginPath(); g.moveTo(256+Math.cos(a)*132, 256+Math.sin(a)*132); g.lineTo(256+Math.cos(a)*(i % 2 ? 168 : 196), 256+Math.sin(a)*(i % 2 ? 168 : 196)); g.stroke(); } g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 28, 0, 7); g.stroke(); });
  // Panel Line Forge finishes: its relief render (white field, lines and panels cut in) mirrored into a seamless tile, read as height
  if (EXTERN[kind]){ const im = EXTERN[kind], hS = S/2; for (const [mx, my] of [[0, 0], [1, 0], [0, 1], [1, 1]]){ g.save(); g.translate(mx ? S : 0, my ? S : 0); g.scale(mx ? -1 : 1, my ? -1 : 1); g.drawImage(im, 0, 0, hS, hS); g.restore(); }
    const id = g.getImageData(0, 0, S, S), gd = gg.getImageData(0, 0, S, S); for (let i = 0; i < S*S; i++){ const v = id.data[i*4]/255, hgt = 0.22 + 0.42*v; id.data[i*4] = id.data[i*4+1] = id.data[i*4+2] = hgt*255; gd.data[i*4] = gd.data[i*4+1] = gd.data[i*4+2] = (0.35 + 0.4*v)*255; }
    g.putImageData(id, 0, 0); gg.putImageData(gd, 0, 0); }
  return { S, h:g.getImageData(0, 0, S, S).data, gl:gg.getImageData(0, 0, S, S).data, em:ec }; }
function blur(src, S, rad){ const tmp = new Float32Array(S*S), out = new Float32Array(S*S), n = rad*2+1; for (let y=0;y<S;y++){ let s = 0; for (let k=-rad;k<=rad;k++) s += src[y*S+((k+S)%S)]; for (let x=0;x<S;x++){ tmp[y*S+x] = s/n; s += src[y*S+((x+rad+1)%S)] - src[y*S+((x-rad+S)%S)]; } }
  for (let x=0;x<S;x++){ let s = 0; for (let k=-rad;k<=rad;k++) s += tmp[((k+S)%S)*S+x]; for (let y=0;y<S;y++){ out[y*S+x] = s/n; s += tmp[((y+rad+1)%S)*S+x] - tmp[((y-rad+S)%S)*S+x]; } } return out; }
let SURF = null; const CUSTOM = null;
const mkTex = (img, srgb, rx, ry) => { const t = img.getContext ? new THREE.CanvasTexture(img) : new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
function buildSurface(){ if (SURF) for (const k of ['unit','wrap']) for (const t of Object.values(SURF[k])) if (t) t.dispose();
  if (FIN.surf === 'custom' && CUSTOM){ const set = (rx, ry) => ({ normal:CUSTOM.normal && mkTex(CUSTOM.normal, false, rx, ry), rough:CUSTOM.rough && mkTex(CUSTOM.rough, false, rx, ry), metal:CUSTOM.metal && mkTex(CUSTOM.metal, false, rx, ry), ao:CUSTOM.ao && mkTex(CUSTOM.ao, false, rx, ry), color:CUSTOM.color && mkTex(CUSTOM.color, true, rx, ry), emis:CUSTOM.emis && mkTex(CUSTOM.emis, true, rx, ry) }); SURF = { custom:true, unit:set(1.2, 1.2), wrap:set(2, 1) }; return; }
  const maps = F => { const S = F.S, h = new Float32Array(S*S), fine = tnoise(S, 4, 7), g1 = tnoise(S, 64, 3), g2 = tnoise(S, 16, 5), g3 = tnoise(S, 8, 9), amp = FIN.surf === 'cast' ? 0.3 : 0.035;
  for (let i=0;i<S*S;i++) h[i] = F.h[i*4]/255 + (fine[i]-0.5)*amp;
  const wide = blur(h, S, 7), near = blur(h, S, 2), mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, nc = mk(), oc = mk(), cc = mk(), nd = new ImageData(S, S), od = new ImageData(S, S), cd = new ImageData(S, S);
  for (let y=0;y<S;y++) for (let x=0;x<S;x++){ const i = y*S+x, dx = h[y*S+(x+1)%S] - h[y*S+(x+S-1)%S], dy = h[((y+1)%S)*S+x] - h[((y+S-1)%S)*S+x], nx = -dx*6, ny = dy*6, l = Math.hypot(nx, ny, 1);
    const grunge = g1[i]*0.5 + g2[i]*0.3 + g3[i]*0.2, cavity = clamp((wide[i]-h[i])*5, 0, 1), curv = clamp((near[i]-wide[i])*9, 0, 1), edge = clamp((curv-0.12)*2.4, 0, 1)*clamp((grunge-0.3)*3, 0, 1)*FIN.wear, panel = F.gl[i*4]/255, dirt = clamp((grunge-0.5)*2.2, 0, 1)*FIN.wear;
    const rough = clamp(0.5 + (panel-0.5)*FIN.gloss*1.1 + (grunge-0.5)*FIN.gloss*0.5 + cavity*0.3 + dirt*0.3 - edge*0.5, 0.06, 1), metal = clamp(0.45 + edge*0.55 - dirt*0.2, 0, 1), ao = 1 - cavity*0.75, col = clamp((1 - cavity*0.55)*(1 - dirt*0.45)*(0.92 + (panel-0.5)*0.14) + edge*0.5, 0.05, 1.25);
    nd.data.set([(nx/l*0.5+0.5)*255, (ny/l*0.5+0.5)*255, (1/l*0.5+0.5)*255, clamp(h[i], 0, 1)*255], i*4); od.data.set([ao*255, rough*255, metal*255, 255], i*4); const cv = Math.min(255, col*215); cd.data.set([cv, cv, cv, 255], i*4); }
  nc.getContext('2d').putImageData(nd, 0, 0); oc.getContext('2d').putImageData(od, 0, 0); cc.getContext('2d').putImageData(cd, 0, 0);
    return (rx, ry) => ({ normal:mkTex(nc, false, rx, ry), orm:mkTex(oc, false, rx, ry), color:mkTex(cc, true, rx, ry), emis:mkTex(F.em, true, rx, ry) }); };
  const tileSet = maps(surfaceFields(FIN.surf, FIN.seed)), trim = ['panels','voronoi','greeble'].includes(FIN.surf); // plates take the panel tile; turned parts take the trim sheet
  SURF = { unit:tileSet(1.5, 1.5), wrap:trim ? maps(surfaceFields('trim', FIN.seed))(3, 1) : tileSet(3, 1.5) }; }

const GR = { value: 0.6 }, TRI = { pom: { value: 0.03 } };
/* one shader patch for every part: triplanar sampling of all surface maps in each part's own space (no UVs, no stretching),
   parallax occlusion from the height stored in the normal map's alpha, and a world-space grunge layer that breaks up tiling */
function surfaceShader(mat){ mat.userData.uTri = { value:1.5 };
  mat.onBeforeCompile = sh => { sh.uniforms.uGrunge = GR; sh.uniforms.uTri = mat.userData.uTri; sh.uniforms.uPom = TRI.pom;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vOP; varying vec3 vON; varying vec3 vOC;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vOP = transformed; vON = objectNormal; vOC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vOP; varying vec3 vON; varying vec3 vOC; uniform float uGrunge; uniform float uTri; uniform float uPom; uniform mat3 normalMatrix;
float wh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)))*43758.5453); }
float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(wh(i), wh(i+vec3(1,0,0)), f.x), mix(wh(i+vec3(0,1,0)), wh(i+vec3(1,1,0)), f.x), f.y), mix(mix(wh(i+vec3(0,0,1)), wh(i+vec3(1,0,1)), f.x), mix(wh(i+vec3(0,1,1)), wh(i+vec3(1,1,1)), f.x), f.y), f.z); }
#ifdef TRI
vec2 tUX; vec2 tUY; vec2 tUZ; vec3 tW;
#define TRIS(t) (texture2D(t, tUX)*tW.x + texture2D(t, tUY)*tW.y + texture2D(t, tUZ)*tW.z)
#endif`)
      .replace('#include <normalmap_pars_fragment>', `#include <normalmap_pars_fragment>
#if defined(TRI) && defined(USE_NORMALMAP)
float pomDepth(vec2 uv){ return clamp((0.62 - textureLod(normalMap, uv, 1.0).a)*2.4, 0.0, 1.0); }
vec2 pomUV(vec2 uv, vec2 dir){ if (uPom <= 0.0) return uv; vec2 st = -dir*uPom*uTri/14.0; float d = 0.0; float h = pomDepth(uv); vec2 pu = uv; float ph = h; float pd = 0.0;
  for (int i=0; i<14; i++){ if (d >= h) break; pu = uv; ph = h; pd = d; uv += st; d += 1.0/14.0; h = pomDepth(uv); }
  float a = h - d; float b = ph - pd; return mix(uv, pu, clamp(a/(a - b - 1e-5), 0.0, 1.0)); }
#endif`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
#ifdef TRI
{ vec3 bn = normalize(vON)*(gl_FrontFacing ? 1.0 : -1.0); tW = pow(abs(bn), vec3(4.0)); tW /= (tW.x + tW.y + tW.z); vec3 V = normalize(vOC);
  tUX = vOP.zy*uTri; tUY = vOP.xz*uTri; tUZ = vOP.xy*uTri;
  #ifdef USE_NORMALMAP
  if (tW.x > 0.02) tUX = pomUV(tUX, V.zy/max(abs(V.x), 0.25)); if (tW.y > 0.02) tUY = pomUV(tUY, V.xz/max(abs(V.y), 0.25)); if (tW.z > 0.02) tUZ = pomUV(tUZ, V.xy/max(abs(V.z), 0.25));
  #endif
}
#endif`)
      .replace('#include <map_fragment>', `#ifdef TRI
#ifdef USE_MAP
diffuseColor *= TRIS(map);
#endif
#else
#include <map_fragment>
#endif
float wg2 = wn(vWP*1.3+7.3)*0.6 + wn(vWP*4.7+2.1)*0.4; diffuseColor.rgb *= 1.0 - smoothstep(0.45, 0.8, wg2)*uGrunge*0.5;`)
      .replace('#include <roughnessmap_fragment>', `#ifdef TRI
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
roughnessFactor *= TRIS(roughnessMap).g;
#endif
#else
#include <roughnessmap_fragment>
#endif
float wg = wn(vWP*1.9)*0.6 + wn(vWP*6.1)*0.4; roughnessFactor = clamp(roughnessFactor + (wg-0.5)*uGrunge, 0.04, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#ifdef TRI
float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
metalnessFactor *= TRIS(metalnessMap).b;
#endif
#else
#include <metalnessmap_fragment>
#endif`)
      .replace('#include <normal_fragment_maps>', `#if defined(TRI) && defined(USE_NORMALMAP)
{ vec3 bn = normalize(vON)*faceDirection; vec3 nX = texture2D(normalMap, tUX).xyz*2.0-1.0; vec3 nY = texture2D(normalMap, tUY).xyz*2.0-1.0; vec3 nZ = texture2D(normalMap, tUZ).xyz*2.0-1.0;
  nX.xy *= normalScale; nY.xy *= normalScale; nZ.xy *= normalScale;
  nX = vec3(nX.xy + bn.zy, abs(nX.z)*bn.x); nY = vec3(nY.xy + bn.xz, abs(nY.z)*bn.y); nZ = vec3(nZ.xy + bn.xy, abs(nZ.z)*bn.z);
  normal = normalize(normalMatrix*normalize(nX.zyx*tW.x + nY.xzy*tW.y + nZ.xyz*tW.z)); }
#else
#include <normal_fragment_maps>
#endif`)
      .replace('#include <emissivemap_fragment>', `#if defined(TRI) && defined(USE_EMISSIVEMAP)
totalEmissiveRadiance *= TRIS(emissiveMap).rgb;
#else
#include <emissivemap_fragment>
#endif`)
      .replace('#include <aomap_fragment>', `#if defined(TRI) && defined(USE_AOMAP)
{ float ambientOcclusion = (TRIS(aoMap).r - 1.0)*aoMapIntensity + 1.0; reflectedLight.indirectDiffuse *= ambientOcclusion;
  #if defined( USE_ENVMAP ) && defined( STANDARD )
  float dotNV = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNV, ambientOcclusion, material.roughness);
  #endif
}
#else
#include <aomap_fragment>
#endif`); };
  mat.customProgramCacheKey = () => 'surface-shader'; return mat; }

function build(fin){ FIN = Object.assign(FIN, fin || {}); GR.value = FIN.grunge; TRI.pom.value = FIN.pom; buildSurface(); return SURF; }
window.MetalSurface = { SURFS, EXTERN, build, shader: surfaceShader, GR, TRI, get FIN(){ return FIN; }, get SURF(){ return SURF; } };
})();
