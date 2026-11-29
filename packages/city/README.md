# @forge/city

Places: the city grammar and its tiles (grammar/), wave-function collapse, placement, terrain, towers and spires, patterns.

Needs: @forge/core, @forge/kit.

These are classic scripts: a page loads each with `<script src>` and it puts its name on `window` (in the order of what it needs). Nothing here imports anything yet; see `docs/PACKAGES.md`.

Scripts: `city-grammar-mesh.js`, `city-grammar.js`, `city-placement.js`, `city-wfc.js`, `creature-spire.js`, `forge-building.js`, `naqsh-pattern-engine.js`, `radial-lattice.js`, `rule-sets.js`, `spire-generator.js`, `terrain.js`, `tower-engine-gl2.js`, `tower-engine.js`, `tower-presets.js`.

## Tower Forge modules (29 Nov 2026)

Tower Forge is `world/forges/spire-forge/` (Spire Forge's page with a 3D view, `tower3d.html`). The Spire Forge genome is the one tower description; these add the 3D:

| File | What it does |
|---|---|
| `creature-spire.js` | wraps the genome round its axis (now also records wall features for `spire-wall.js`) |
| `spire-solid.js` | kit parts as solids (`SHAPE.inner`, `SHAPE.crease` for the shapes drawn inside a part) |
| `spire-wall.js` | courses, buttresses, pinnacles, windows and merlons as solid wall |
| `spire-generator.js` | the genome; `REFINE.on` (off by default, Tower Forge turns it on) is a design pass that keeps a seed's parts |
| `tower-form.js` | `g.form`: round / faceted / slab / cross plan, twist, flare, lean, over a height band (a deformation of the built tower) |
| `tower-attach.js` | `g.att`: detached floating sections, a core in a cradle, rings, arms, holes, a beam, frames |
| `tower-sweep.js` | profiles swept along paths, collars, plinths |
| `structure-mass.js` | the oculus ring, monolith gate and fracture rotunda, standalone or attached round a tower |
| `tower-mass.js` | retired as a builder; its mesh and lathe helpers and `addFrame` are still used |
