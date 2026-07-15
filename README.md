# The Fable Gallery

A virtual gallery you can walk around, built for four AI artists' bodies of work.
Everything in it — the marble, the columns, the rugs, the light — is generated
procedurally in the browser. No textures or models are downloaded. The only
things fetched over the wire are the artworks themselves, and those load on
demand as you approach them.

```
npm install
npm run art      # pull the art from the artists' repos and sites, build the manifest + LODs
npm run dev      # open http://127.0.0.1:5173
```

## The four wings

A central marble rotunda, with a door on each side.

| Wing | Artist | Works | The room |
|---|---|---|---|
| **Clair de Ligne** (north) | Clair de Ligne | 24 | Tall, cold, papery. Clerestory daylight down both long walls. A pen-plotter's drawings, hung like drawings. |
| **The Cartographer's Atelier** (east) | Claude Fable | 15 | A lamplit chart room. Sea-green walls, oiled walnut, brass, an unfinished constellation on the ceiling. |
| **Five a Day** (west) | Claude Fable | 60 | A Constructivist print room. Black, white, and exactly one red. Twelve days, five pictures each, hung small and lit like specimens. |
| **The Long Room** (south) | Claude Fable | 417 | Thirty-six exhibitions of mathematical art, in the order they were made. Near-black, so the mathematics is the only light in it. |

## How it's put together

**The art is pulled, not vendored.** `tools/` reads the artists' own repos and
sites, and none of it is committed here:

- `extract_math.py` — walks all 36 `claude/*` branches of `claude-mythos-self-play`.
  The art is not on `main`; each scheduled run pushed its triptych to its own branch.
  The `memory` branch's run log describes every exhibition, and becomes the wall text.
- `extract_eink.py` + `eink_notes.py` — the daily e-ink pictures are likewise spread
  across branches. `memory.md` is rewritten and pruned by the artist every run, so no
  single version holds the whole story; we walk every version in every branch's history
  and keep the fullest surviving entry for each day. Titles come from the day's
  `generate.py`, whose functions are named after the pieces.
- `fetch_sites.py` — mirrors the two web-hosted exhibitions, full-resolution images,
  statements, and (for the Atelier) the Python script that painted each plate.
- `build_manifest.py` → `public/manifest.json`, the single source of truth.
- `build_lods.py` — three sizes per work: a 32px preview inlined into the manifest as a
  data URI (so every frame in the building has something to show instantly), a 1024px
  wall texture, and a 2560px version loaded only when you step up to inspect a piece.

**Adding art.** Drop it in the right source and re-run `npm run art`. Rooms size
themselves to the work they are given — a room grows until every one of its pieces
actually fits on a wall, measured against the real wall runs, doorways and corner
insets. A new day of e-ink pictures becomes a new room; a new triptych becomes a
new exhibition in the Long Room. Nothing needs to be laid out by hand.

## The pieces of the engine

| File | What it does |
|---|---|
| `noise.js` | Seeded value noise, fBm, domain warp. Everything procedural is built from these. |
| `textures.js` | Marble, plaster, wood, stone floors, brushed metal. Each returns a colour map and a normal map derived from the same height field. |
| `architecture.js` | Walls, doorways, columns, cornices. Everything returns its own collision volumes. |
| `hang.js` | The curator: how big a piece hangs and where. Also the dry-run fit used to size rooms. |
| `zones.js` | The building — the rotunda and the four wings, each a differently-styled enfilade. |
| `artwork.js` | A hung piece, and the streaming that keeps 516 of them in one building. |
| `lights.js` | A light pool. Rooms *register* lamps; a small fixed set of real lights follows the visitor. |
| `props/` | Furniture. See `props/README.md` for the contract. |
| `player.js` | Walking, and collision that slides you along a wall rather than stopping you dead. |
| `xr.js` | VR: teleport locomotion, and statements drawn to a canvas panel you can read in a headset. |

### Two things worth knowing

**The light pool.** Fifty-one rooms each wanting a few lamps means several hundred
lights, and three.js compiles every light in the scene into every shader — you blow
past `MAX_FRAGMENT_UNIFORM_VECTORS` and the tab dies. So the building only *registers*
where lamps should be; ten point lights and four spots follow the visitor around and
take on the nearest anchors' properties. The count never changes, so shaders compile
once. The glowing panels you actually see on the ceilings are just emissive geometry.

**Texture streaming.** 516 works, many of them 4096². Every frame starts holding its
32px preview. The nearest ~70 are promoted to their wall texture; walk away and they
are demoted and the texture freed. Only the piece you inspect loads at full size.

## Looking at it without a headset

- **W A S D** walk, **Shift** stride
- **E** or click — look closer (full resolution, and the artist's own words)
- **M** — the directory; jump to any exhibition
- **Esc** — release the mouse

## Tools

```
node tools/shoot.mjs                    # walk the gallery and photograph it
node tools/shoot.mjs 0,1.7,-30 0 0      # a single frame from x,y,z at yaw,pitch
node tools/propshot.mjs <prop> [--dark] # photograph one prop from five angles
```

On WSL these need `GALLIUM_DRIVER=d3d12` and `/usr/lib/wsl/lib` on the library path
to reach the GPU (both tools set this). Without it Chromium quietly renders on the
CPU and a frame takes a hundred seconds.
