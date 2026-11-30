# Forge Drone: state and plan

Written 2026-11-30. Code lives in `world/forge/web/drone/` (static files, no build step).

## Pages

| Page | What it is |
|---|---|
| `index.html` | **Drone page.** Kit-first (`DronePlan`) and classic (`DroneKit`) engines, 3D rig, metal looks, HUD ring as lens or halo, Panel Line Forge etch. |
| `gallery.html` | Browse and keep drones. Kept designs are saved to the artifact db (`kept/latest`). |
| `hull.html` | **Hull Forge.** Hulls built from primitives (`js/hull-box.js`): boxes, chamfers, taper, notch; extruded in 3D. No curves, no horns. |
| `kits.html` | **Kit Gallery.** Only Zac's own parts now: 40 HUD rings and 56 panel cards (as etching). "Save as one SVG" exports it. |
| `walker.html`, `studio.html`, `classic.html`, `parts.html` | Earlier pages, unchanged this round. |

## Parts that came from Zac

- `hud/` — 40 black SVG rings (`hud-ring-NN-seedS.svg`) and `index.json` (`{f, R, r}` outer/inner radius). Used as the lens bezel or the halo (`js/drone-hud.js`).
- `cards.json` — panel cards vectorised from his STLs/PNGs (`{aspect, sets:{...}}`, each card `{lines, rects, bars}`), used as etching.
- `js/panel-gen.js` — copy of his Panel Line Forge generator, used as the metal finish (`js/metal-surface.js`, `EXTERN`).
- Mech legs were redrawn from his trace as 1px line drawings, then from primitives (not in this folder; see the project docs).

Retired: generated rings, pods, plates and curved hull bodies. Zac: "they aren't working".

## Quality problem and plan

We have the right parts and ideas but the output quality is not there. Plan agreed with Zac, in order:

1. **Silhouettes first** (done: `tools/silhouettes/`). Roll 300 kit-first drones, flatten each front view to one flat colour, pick 100 (60 nearest the kept shapes by raster features, 40 by farthest-point for range) and make a sheet. Strong designs show in the outline, and throwing away is cheap at this stage.
2. **Breed from the kept drones.** Take 4–6 silhouettes Zac picks as parents, mutate and cross them (`DronePlan.mutate` already exists), he picks again.
3. **Split massing from detail.** Lock the big shapes first, then add etch, ring and small parts as a separate pass.
4. **Reference overlay.** Render each candidate next to Zac's reference and critique the gap before showing it.

Also agreed earlier: hand-author 5–8 hero templates (`tools/heroes/drone-heroes-8.svg` is the first 8 from his 23 kept) and have the generator vary only in tight ranges around them.

## What the silhouette pass found

- Clean outlines come from the round-body-with-two-wings family (sheet numbers 2, 5, 14, 17, 29, 34, 39, 41, 48, 55, 60).
- Many others are noisy: halo parts and small fragments break the outline into spikes. **To fix:** merge or drop fragments below a size, and keep the halo inside a clear radius.
- **Open:** Zac has not picked parents yet. Step 2 waits on that.

## Reproducing the silhouette sheet

```
cd world/forge/web/drone && python3 -m http.server 8765 &
python3 tools/silhouettes/gen.py 300     # rolls -> plan_rolls.json
python3 tools/silhouettes/gen2.py        # hero thumbs -> plan_heroes.json
python3 tools/silhouettes/sel.py         # features + selection -> sel.json
python3 tools/silhouettes/sheet.py       # sheet SVG + PNG
```

The scripts use Playwright with `/usr/bin/google-chrome`, route three.js and delaunator to local copies, and write to the working directory. Paths inside them point at the original scratch locations; adjust before reuse. `npm install` in the drone folder for delaunator and three.

## Known gaps

- Nothing verified on a phone.
- Etch on painted looks, a second panel level from the panel plate, walker (hull + legs) and a ring picker UI on the Drone page are not done.
- `hull-gen.js` (curve hulls) is still loaded by `kits.html` for palettes but is retired from the Hull Forge page.
