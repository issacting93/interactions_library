# Field Probe

A solarpunk ecology detective game built on the repo's ecology sim (`packages/ecology`), creature kit and Forge 3D. You fly a drone over a living garden and work out what is happening among the creatures. The drones **preserve** creatures: they never kill one.

## Pages

| Page | What it is | Artifact |
|---|---|---|
| `index.html` | the original field-probe page | |
| `maze.html` | the tile maze (grown by planting seeds), kept for reference | |
| `garden.html` | **Reliquary Garden**: one round field, drone and probes, three towers you seal by feeding them the creature they want | https://claude.ai/artifact/3uDgi4VE4eSTTktNFgp5rh |
| `drone-lab.html` | **Drone Lab**: a sandbox with the five drone kinds (sense, creature reactions, tool, ground effects, IK arms, auto) | https://claude.ai/artifact/6h4YXDzfCsY38bhvRzhBi9 |
| `mechanics.html` | **Mechanics Lab**: twenty small playable mechanics on the same garden, picked from a menu | https://claude.ai/artifact/PwbW4KRUQf88GNSmrT2u5r |

The artifacts are private to their owner.

Open a page over http from the repo root (`python3 -m http.server`, then `/games/field-probe/<page>.html`), or from a file:// URL in Chrome with `--allow-file-access-from-files`.

## Garden (`garden.html`)

- Fly by dragging (a stick) or with WASD / arrows. SONAR and CENSUS drop probes. The drone carries its own sonar.
- Each day the field regrows: 8 habitats, three towers, the outpost.
- **Feed the tower**: each tower wants one species that lives in the field today. GRAB catches the nearest creature, and DROP at the right tower seals it. The wrong creature is refused: you lose health and the tower adds an omen.
- Omens stack up until an ancient wakes. Sealing all three towers ends the day.
- 3D comes from `lib/garden3d.js`: the machine garden's ground and plants, Spine Machines towers, the helix outpost, and the Drone Forge drone and probe shells on a second three.js canvas.

## Drone Lab (`drone-lab.html`)

There are five drones. Keys 1–5 switch drones, Space uses the tool, and Q toggles AUTO (it flies and uses the tool itself).

| Drone | Sense | Creatures | Tool |
|---|---|---|---|
| Watcher | sonar ring | each ping startles the small | GRAB (small) |
| Shell | lidar sweep | quiet, nothing flees | SCAN tags every kind near |
| Servitor | heat (big or fast only) | a decoy: the big come to it | FLARE shoos all back |
| Warden | touch, close and detailed | the small come close | LIFT (even the big) |
| Lancer | forward beam | fast and loud, the small scatter | hold BEAM to pull in |

How the drones preserve creatures:
- A held creature is the same individual, taken out of the water alive and set down unharmed, with 4 s of safety after.
- Grabbing a creature from a hunter's jaws rescues it.
- Every drone guards a radius: hunters near it lose their target, and a creature already caught nearby is freed.

Feedback:
- Every drone has two IK arms posed per action, and the lens follows its target.
- Ground effects include rings, a sweep wedge, embers, a beam with sparks, brackets with names, and a carried creature on a thread.

## Mechanics Lab (`mechanics.html`)

Twenty mechanics to try one after another. Each has a goal, a status line, mode buttons, and an AGAIN / NEXT MODE result. The drone kind is set per mode.

| # | Mode | Inspired by | Goal |
|---|---|---|---|
| 1 | Case File | Return of the Obra Dinn | name the eater of three vanished creatures; checked only all three together |
| 2 | Food Web | Outer Wilds ship log | witness meals near the drone; find 6 who-eats-whom links |
| 3 | Mark & Recapture | field ecology | estimate a population within 30% (Chapman estimator) |
| 4 | Triage | rescue games | free 6 hunted creatures in 90 s |
| 5 | Escort | herding games | lead 6 small creatures, 4 must reach safe water |
| 6 | The Decline | Shadows of Doubt | gather evidence on three suspects and accuse (2 strikes) |
| 7 | Field Guide | Pokémon Snap, Alba | photograph kind × behaviour, 12 cells in 3 min |
| 8 | Tracks | tracking | follow fading trails, find 3 |
| 9 | Triangulate | radio tracking | distance-only beacons, find a hidden creature with 6 at most |
| 10 | Nursery | Terra Nil | 3 cover patches, lose no more than 2 in 75 s |
| 11 | Homing | aquarium keeping | carry 4 strays to a habitat where their kind lives |
| 12 | The Loop | Outer Wilds | a 45 s loop with an ambush; learn where, guard the school |
| 13 | The Shy One | stealth | watch 8 s without startling it |
| 14 | Decoy | lure play | hold a hunter away from a nest for 40 s |
| 15 | Impostor | mimics | tap the creature swimming against its school |
| 16 | Ping Budget | Minesweeper | find 5 kinds with 8 pings |
| 17 | Predict | nature documentaries | call which prey a hunter strikes; a right call saves it (3 of 5) |
| 18 | Lineage Sort | Obra Dinn, taxonomy keys | sort creatures into lineages, checked in threes |
| 19 | Transect | survey methods | fly A→B, then name the garden's most common kind |
| 20 | Calls | experiments | find which of three calls draws a kind; gather 5 |

The guard is switched off in the observation modes (1, 2, 6, 7, 10, 17), because watching a hunt and stopping it pull against each other.

**Editing the Mechanics Lab:** the modes live in `lib/mechanics-modes.src.js`. `mechanics.html` is generated from `drone-lab.html` by `python3 tools/publish/make-mechanics.py` (run it from the repo root). Edit the source and regenerate; don't edit `mechanics.html` by hand.

A mode is an object with:
- required: `id`, `name`, `from`, `kind`, `brief`, `setup(M)`, `step(M, dt)`, `status(M)`
- optional: `meal(M, a, b)`, `draw(M)`, `panel(M)`, `tap(M, f)`, `hide(f)`, `noGuard`, `guardR`, `view`

## Tests

Playwright with `/usr/bin/google-chrome`:

```
python3 tests/garden.py /tmp/gd            # garden: 3D up, probes, feed flow, wake, end of day
python3 tests/drone-lab.py /tmp/dl         # five drones: senses, hands, effects, auto
python3 tests/mechanics.py /tmp/mech       # every mode set up and run 40 s on auto
python3 tests/mechanics-solve.py [ids...]  # a scripted player per mode (slow; pass ids to run a few)
```

Each test takes an optional http URL as its last argument, to test a publish bundle.

## Publishing

```
python3 tools/publish/field-probe.py games/field-probe/<page>.html games/field-probe/.publish-<name>
```

This copies the page, its `lib/` and every `packages/` file it reads into a git-ignored folder, with relative import paths. Publish that folder's files to the page's artifact. After the first publish, only the changed files need sending.

## Not done

- None of the pages have been played by hand or on a phone, and none have been seen on a real GPU. Tuning values are first guesses.
- The garden game's GRAB still kills and respawns; hold-alive and the guard exist only in the labs.
- Awake ancients are flat drawings, and creatures are not 3D.
- No mechanic has been chosen yet for the main loop.

Design notes live in the Forge project: `forge-field-probe-garden.md`, `forge-drone-lab.md`, `forge-mechanics-lab.md`.
