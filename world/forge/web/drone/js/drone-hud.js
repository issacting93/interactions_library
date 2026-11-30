/* DroneHUD: Zac's HUD rings as every drone's lens. Loads hud/index.json and the 40 SVGs once; the sheets draw a ring
   where the lens was, the 3D rig stands an extruded ring in place of the lens meshes (done in index.html, which has THREE). */
(function (root) {
  'use strict';
  const H = { list: [], ready: false };
  H.load = async function () { if (H.ready) return H; try { const idx = await (await fetch('hud/index.json')).json();
      H.list = await Promise.all(idx.map(async (o, i) => { const t = await (await fetch('hud/' + o.f)).text(); return { id: i, f: o.f, R: o.R, r: o.r, text: t, g: t.slice(t.indexOf('<g'), t.lastIndexOf('</svg>')).replace(/fill="#000000"/g, 'fill="FILL"') }; }));
      H.ready = H.list.length > 0; } catch (e) { console.warn('hud rings', e); } return H; };
  // which ring a recipe uses: its own choice, else one picked from its seed
  H.pick = (R) => (!H.ready ? -1 : (R && Number.isFinite(+R.hudLens) && +R.hudLens >= 0 ? +R.hudLens : Math.abs(((R && R.seed) || 1) * 7)) % H.list.length);
  // one ring per drone: as its halo (when it has one) or as its lens, never both; the recipe can say (hudAs 1 = halo), else the seed decides
  H.asHalo = (R) => (R && R.hudAs != null ? +R.hudAs === 1 : (((R && R.seed) || 0) % 2) === 1);
  // the ring as SVG: centred at cx, cy, its outer edge at radius rad; extra is an optional transform applied first (an ellipse seen at an angle)
  H.svgAt = (i, cx, cy, rad, fill, extra) => { const h = H.list[i]; if (!h) return ''; const s = rad / h.R;
    return `<g transform="translate(${(+cx).toFixed(2)} ${(+cy).toFixed(2)})${extra ? ' ' + extra : ''} scale(${s.toFixed(5)}) translate(-500 -500)">${h.g.split('FILL').join(fill)}</g>`; };
  root.DroneHUD = H;
})(typeof window !== 'undefined' ? window : globalThis);
