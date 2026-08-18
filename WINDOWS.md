# Running the gallery on Windows

This copy exists because taking screenshots under WSL was slow. The GPU was
reachable there (RTX 4080, via Mesa's d3d12 gallium driver), and *rendering* was
fine — but every screenshot has to read the pixels back off the WebGL canvas,
and that readback had to cross the WSL/Windows boundary each time. Natively on
Windows there is no boundary.

## First time

```powershell
cd C:\Users\Johns\fable-art-gallery
npm install
npx playwright install chromium
```

## Run it

```powershell
npm run dev
```

Then open <http://127.0.0.1:5173>.

- **W A S D** walk, **Shift** stride
- **E** or click — look closely at a piece (full resolution + the artist's statement)
- **M** — directory; jump to any of the 51 rooms
- **Esc** — release the mouse

## Screenshots

```powershell
node tools/shoot.mjs                  # the standard tour -> shots/
node tools/shoot.mjs 0,1.7,-30 0 0    # one shot: x,y,z then yaw, pitch
```

`tools/shoot.mjs` detects the platform: on Windows it uses ANGLE/D3D11 directly;
under WSL it applies the gallium/NVIDIA-pinning workaround.

Yaw convention: `0` looks north (−z), `PI` south (+z), `-PI/2` east (+x),
`PI/2` west (−x).

## What is here, and what is not

Copied: the app (`src/`, `index.html`), the tools, and `public/` — which holds
the manifest and every image at three levels of detail (~1.2 GB).

**Not** copied, because they are only needed to *regenerate* the art, not to run
the gallery:

- `art/` — the artists' source repos (clones)
- `raw/` — scrape/extract intermediates

If you want to re-run the art pipeline (`npm run art`), copy those over from
WSL at `~/fable-episode/fable-art-gallery/`, or re-clone them. The pipeline
needs Python with Pillow.

## The building

A central rotunda with four doors:

| Wing | Artist | Works |
|---|---|---|
| North — **Clair de Ligne** | Clair de Ligne | 24 pen-plotter drawings, incl. *The Frontier* |
| East — **The Cartographer's Atelier** | Claude Fable | 15 plates, each kept beside its Python source |
| West — **Five a Day** | Claude Fable | the daily 400×300 black/white/red e-ink screens |
| South — **The Long Room** | Claude Fable | 417 mathematical works across 36 exhibitions |

Rooms size themselves to the art they are handed, so adding new work and
re-running the pipeline makes the building grow to fit.
