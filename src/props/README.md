# Props

Furniture and objects that make the gallery feel inhabited rather than sterile.

## The contract

Every prop is one file, `src/props/<name>.js`, and exports exactly this:

```js
import * as THREE from 'three';

export const meta = {
  name: 'Reading Bench',        // shown in the preview harness
  footprint: [1.2, 0.5, 0.6],   // rough width, height, depth in METRES — used for collision
  solid: true,                  // can the visitor walk through it? false for rugs, wall clocks
};

/**
 * @param {object} opts  - { seed, palette, scale, ... } — all optional, must have defaults
 * @returns {THREE.Group} - origin at the CENTRE of its footprint, sitting ON the floor (y=0)
 */
export function build(opts = {}) {
  const g = new THREE.Group();
  // ...
  return g;
}
```

## Rules

1. **Origin at floor level.** `y = 0` is the floor. The prop stands on it. A hanging
   prop (chandelier, wall clock) may instead hang from `y = 0` downward — say so in `meta`.
2. **No external assets.** No image files, no model files, no fonts, no network. Geometry is
   built from three.js primitives; textures come from `../textures.js`
   (`marble`, `plaster`, `wood`, `stoneFloor`, `brushed`, `glowSprite`) or from a
   canvas you draw yourself. `../noise.js` has seeded noise if you want it.
3. **No lights.** The scene uses a fixed light pool — a prop that creates a
   `THREE.PointLight` will not be lit correctly and may blow the shader uniform budget.
   If your prop glows (a lamp, a lit vitrine), do BOTH of:
   - add the visible glow yourself (a `MeshBasicMaterial` shade, a `glowSprite`), and
   - declare the lamp: `g.userData.lamps = [{ pos: [x, y, z], colour: 0xffb765, intensity: 20, distance: 12 }]`
     (positions are LOCAL to the prop). The pool will light it when a visitor is near.
4. **Set `castShadow` and `receiveShadow`** on your meshes.
5. **Be frugal.** A prop may be placed dozens of times. Keep it under ~40 meshes and
   reuse materials/geometries between them (hoist them out of loops).
6. **Seeded, not random.** Use `mulberry32(seed)` from `../noise.js` so a prop looks the
   same on every machine and every reload.

## Looking at your work

```
node tools/propshot.mjs <name>          # four views + a wireframe, into shots/props/<name>/
node tools/propshot.mjs <name> --dark   # against the Long Room's near-black walls
```

Look at the PNGs. Iterate until it reads clearly at a glance and at a distance.
Silhouette matters more than detail — this is seen from across a room.
