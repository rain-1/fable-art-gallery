// Vitrines: the furniture a museum uses to say "this is precious".
//
//   build({ kind: 'case' })    tall glass case on a plinth, lit inside      (default)
//   build({ kind: 'table' })   low manuscript table with a sloped glass top
//   build({ kind: 'plinth' })  a plain box for a sculpture — no glass
//
// The glass is deliberately cheap: one shared MeshStandardMaterial, low opacity,
// metal, glossy, no depth-write. What sells it is the metalwork — crisp dark
// edges catching a highlight along every corner. Panes alone read as nothing.

import * as THREE from 'three';
import { marble, brushed, glowSprite } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Vitrine',
  // the 'case'. 'table' is ~1.18 × 0.92 × 0.65, 'plinth' is √top × height square.
  // build() puts the true size in g.userData.footprint.
  footprint: [0.66, 1.62, 0.66],
  solid: true,
};

// ---------------------------------------------------------------- materials
// Hoisted: a gallery has a dozen of these and they must share.

let _cache = null;
function mats() {
  if (_cache) return _cache;

  const bm = brushed({ colour: [0.15, 0.155, 0.17], seed: 9, key: 'vitrine-metal' });
  const metal = new THREE.MeshStandardMaterial({
    map: bm.map,
    normalMap: bm.normalMap,
    color: 0x9aa0aa,
    roughness: 0.32,
    metalness: 0.95,
    envMapIntensity: 1.4,
  });

  // The glass. Transparent, unlit-looking, drawn last, never writing depth so
  // four panes can overlap without fighting each other.
  const glass = new THREE.MeshStandardMaterial({
    color: 0xc9dde6,
    transparent: true,
    opacity: 0.13,
    roughness: 0.03,
    metalness: 1.0,
    envMapIntensity: 2.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  glass.polygonOffset = true;

  // Interior: a felt-grey deck, and the lamp cove under the lid.
  const deck = new THREE.MeshStandardMaterial({
    color: 0x2c2b30,
    roughness: 0.92,
    metalness: 0.0,
  });
  const cove = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });

  const haze = new THREE.SpriteMaterial({
    map: glowSprite('#ffe6b8'),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const bezel = new THREE.MeshStandardMaterial({
    color: 0x17181b,
    roughness: 0.5,
    metalness: 0.25,
  });
  const eink = new THREE.MeshBasicMaterial({ color: 0xe8e6df });

  // the table's bed is lighter than the case's deck: it is seen through dark,
  // steeply-reflecting glass and would otherwise vanish
  const felt = new THREE.MeshStandardMaterial({ color: 0x5c5750, roughness: 0.95 });
  const card = new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.95 });

  _cache = { metal, glass, deck, cove, haze, bezel, eink, felt, card };
  return _cache;
}

function stoneMat(seed, dark) {
  const maps = marble({
    seed,
    base: dark ? [0.16, 0.16, 0.18] : [0.87, 0.86, 0.83],
    vein: dark ? [0.26, 0.27, 0.3] : [0.62, 0.61, 0.6],
    scale: 2.2,
    repeat: [1, 2],
    key: dark ? 'vitrine-stone-d' : 'vitrine-stone-l',
  });
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.5,
    metalness: 0.03,
  });
}

// ------------------------------------------------------------------ helpers

/** A box, positioned. */
function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Four vertical corner posts + a rail frame top and bottom, around a w×d box. */
function cage(g, M, w, d, y0, y1, t) {
  const h = y1 - y0;
  const postGeo = new THREE.BoxGeometry(t, h, t);
  const railX = new THREE.BoxGeometry(w - t, t, t);
  const railZ = new THREE.BoxGeometry(t, t, d - t);
  const hx = (w - t) / 2;
  const hz = (d - t) / 2;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, M.metal);
      p.position.set(sx * hx, y0 + h / 2, sz * hz);
      g.add(p);
    }
  }
  for (const y of [y0 + t / 2, y1 - t / 2]) {
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(railX, M.metal);
      r.position.set(0, y, sz * hz);
      g.add(r);
    }
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(railZ, M.metal);
      r.position.set(sx * hx, y, 0);
      g.add(r);
    }
  }
}

// -------------------------------------------------------------------- kinds

function buildCase(g, opts) {
  const M = mats();
  const {
    seed = 7,
    dark = false,
    deviceSlot = false,
    width = 0.62,
    depth = 0.62,
    height = 1.62,
  } = opts;

  const deckY = 0.95; // the display surface — where an object sits
  const capY = height - 0.06; // underside of the metal lid
  const t = 0.022; // edge stock

  const stone = stoneMat(seed, dark);

  // plinth: body, a shadow reveal at the floor, a slight overhang under the deck
  const base = box(width, deckY - 0.06, depth, stone, 0, (deckY - 0.06) / 2 + 0.03, 0);
  g.add(base);
  g.add(box(width - 0.05, 0.03, depth - 0.05, M.metal, 0, 0.015, 0)); // recessed toe
  g.add(box(width + 0.04, 0.03, depth + 0.04, stone, 0, deckY - 0.045, 0)); // cap lip

  // the deck itself, inset slightly so the glass sits proud of it
  const deck = box(width - 0.05, 0.03, depth - 0.05, M.deck, 0, deckY - 0.015, 0);
  g.add(deck);

  // glass box: four panes and a lid. depthWrite is off, so order does not matter.
  const gh = capY - deckY;
  const paneXZ = new THREE.PlaneGeometry(width - 2 * t, gh - t);
  const paneZ = new THREE.PlaneGeometry(depth - 2 * t, gh - t);
  const gy = deckY + gh / 2;
  for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(paneXZ, M.glass);
    p.position.set(0, gy, (sz * (depth - t)) / 2);
    g.add(p);
  }
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(paneZ, M.glass);
    p.position.set((sx * (width - t)) / 2, gy, 0);
    p.rotation.y = Math.PI / 2;
    g.add(p);
  }
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(width - 2 * t, depth - 2 * t), M.glass);
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = capY - t;
  g.add(lid);

  // the metalwork — this is the whole illusion
  cage(g, M, width, depth, deckY, capY, t);
  g.add(box(width + 0.03, 0.05, depth + 0.03, M.metal, 0, capY + 0.025, 0)); // lid coping

  // lamp cove: two bright bars tucked under the lid, seen through the glass
  for (const sz of [-1, 1]) {
    g.add(box(width - 0.12, 0.016, 0.05, M.cove, 0, capY - 0.042, sz * (depth / 2 - 0.07)));
    // a shade over each bar, so you see the light and not the bulb from below
    g.add(box(width - 0.1, 0.014, 0.07, M.metal, 0, capY - 0.025, sz * (depth / 2 - 0.07)));
  }

  // and the light it throws — a soft pool hanging in the case
  const haze = new THREE.Sprite(M.haze);
  haze.scale.set(width * 1.25, 0.8, 1);
  haze.position.set(0, deckY + 0.3, 0);
  g.add(haze);

  g.userData.lamps = [
    { pos: [0, capY - 0.07, 0], colour: 0xffe7c0, intensity: 6, distance: 3.0 },
  ];

  if (deviceSlot) addDevice(g, M, deckY, seed);

  return [width + 0.04, height, depth + 0.04];
}

/** The e-ink screen: 400×300 px, 4:3, on a little easel, tipped toward you. */
function addDevice(g, M, deckY, seed) {
  const rnd = mulberry32(seed);
  const sw = 0.18;
  const sh = (sw * 3) / 4;
  const tilt = -0.28 - rnd() * 0.04; // leaning back on its stand
  const holder = new THREE.Group();
  holder.position.set(0, deckY, 0.01);
  holder.rotation.y = (rnd() - 0.5) * 0.12;
  g.add(holder);

  // stand: a small wedge foot
  const foot = box(sw * 0.7, 0.012, 0.07, M.bezel, 0, 0.006, -0.012);
  holder.add(foot);
  const strut = box(0.02, 0.055, 0.02, M.bezel, 0, 0.04, -0.025);
  strut.rotation.x = 0.35;
  holder.add(strut);

  const dev = new THREE.Group();
  dev.position.set(0, 0.012 + (sh / 2) * Math.cos(tilt), 0);
  dev.rotation.x = tilt;
  holder.add(dev);

  const body = box(sw + 0.024, sh + 0.024, 0.012, M.bezel, 0, 0, 0);
  dev.add(body);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), M.eink);
  screen.position.z = 0.0065;
  dev.add(screen);
}

function buildTable(g, opts) {
  const M = mats();
  const { seed = 7, dark = false, width = 1.15, depth = 0.62 } = opts;
  const t = 0.02;
  const stone = stoneMat(seed, dark);

  const cabH = 0.7; // top of the cabinet
  const rise = 0.2; // how much the back of the glass lifts
  const height = cabH + rise + 0.02;

  g.add(box(width, cabH - 0.04, depth, stone, 0, (cabH - 0.04) / 2 + 0.02, 0));
  g.add(box(width - 0.05, 0.02, depth - 0.05, M.metal, 0, 0.01, 0));
  g.add(box(width + 0.03, 0.025, depth + 0.03, stone, 0, cabH - 0.028, 0));

  // the felt bed the manuscript lies on, sloped to match the glass
  const slope = Math.atan2(rise, depth);
  const bedLen = Math.hypot(depth - 0.06, rise);
  const bed = box(width - 0.06, 0.014, bedLen, M.felt, 0, cabH + rise / 2 - 0.012, 0);
  bed.rotation.x = slope;
  g.add(bed);

  // a pale mount board on the bed — without it the black glass reads as a slab
  const card = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.55, bedLen * 0.6), M.card);
  card.rotation.x = -Math.PI / 2 + slope;
  card.position.set(0, cabH + rise / 2 - 0.003, 0);
  g.add(card);

  // sloped glass lid + two triangular glass cheeks
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(width - 2 * t, bedLen + 0.05), M.glass);
  lid.rotation.x = -Math.PI / 2 + slope;
  lid.position.set(0, cabH + rise / 2 + 0.035, 0);
  g.add(lid);

  const tri = new THREE.Shape();
  tri.moveTo(-depth / 2, 0);
  tri.lineTo(depth / 2, 0);
  tri.lineTo(depth / 2, rise);
  tri.lineTo(-depth / 2, 0);
  const triGeo = new THREE.ShapeGeometry(tri);
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(triGeo, M.glass);
    c.rotation.y = Math.PI / 2;
    c.position.set((sx * (width - 2 * t)) / 2, cabH + 0.03, 0);
    g.add(c);
  }

  // metalwork: the sloped rails are what make this read as a case, not a desk
  const sideLen = Math.hypot(depth, rise);
  const railGeo = new THREE.BoxGeometry(t, t, sideLen);
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(railGeo, M.metal);
    r.position.set((sx * (width - t)) / 2, cabH + rise / 2 + 0.035, 0);
    r.rotation.x = slope;
    g.add(r);
  }
  g.add(box(width, t, t, M.metal, 0, cabH + 0.035, depth / 2 - t / 2)); // low front edge
  g.add(box(width, t, t, M.metal, 0, cabH + rise + 0.035, -(depth / 2 - t / 2))); // high back edge
  g.add(box(width, 0.035, 0.045, M.metal, 0, cabH + rise + 0.01, -(depth / 2 - 0.02))); // back spine
  // the back spine hides the lamp cove
  g.add(box(width - 0.12, 0.012, 0.02, M.cove, 0, cabH + rise - 0.015, -(depth / 2 - 0.055)));

  const haze = new THREE.Sprite(M.haze);
  haze.scale.set(width * 0.8, 0.35, 1);
  haze.position.set(0, cabH + rise * 0.5, -0.05);
  g.add(haze);

  g.userData.lamps = [
    { pos: [0, cabH + rise - 0.04, -(depth / 2 - 0.08)], colour: 0xffe7c0, intensity: 5, distance: 2.2 },
  ];

  return [width + 0.03, height, depth + 0.03];
}

function buildPlinth(g, opts) {
  const { seed = 7, dark = false, height = 1.1, top = 0.16, painted = false } = opts;
  const side = Math.max(0.2, Math.sqrt(top)); // opts.top is the AREA of the top face, m²

  const mat = painted
    ? new THREE.MeshStandardMaterial({
        color: dark ? 0x2a2a2e : 0xe6e3dc,
        roughness: 0.7,
        metalness: 0.0,
      })
    : stoneMat(seed, dark);

  // body, a 12mm shadow gap at the floor, and a whisper of a cap.
  // Nothing else. A plinth is proportion and nothing else.
  const bodyH = height - 0.012 - 0.014;
  const b = new THREE.Mesh(new THREE.BoxGeometry(side, bodyH, side), mat);
  b.position.y = 0.012 + bodyH / 2;
  b.geometry.computeVertexNormals();
  g.add(b);

  const toe = new THREE.Mesh(
    new THREE.BoxGeometry(side - 0.03, 0.012, side - 0.03),
    new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 })
  );
  toe.position.y = 0.006;
  g.add(toe);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(side + 0.006, 0.014, side + 0.006), mat);
  cap.position.y = height - 0.007;
  g.add(cap);

  return [side + 0.006, height, side + 0.006];
}

// ------------------------------------------------------------------- build

/**
 * @param {object} opts
 *   kind        'case' | 'table' | 'plinth'         (default 'case')
 *   seed        number
 *   dark        stone reads dark instead of pale
 *   deviceSlot  ('case') put the e-ink screen on the display surface
 *   height/top  ('plinth') height in m; top = area of the top face in m²
 * @returns {THREE.Group} origin centred on the footprint, standing on y = 0
 */
export function build(opts = {}) {
  const g = new THREE.Group();
  const kind = opts.kind ?? 'case';

  let size;
  if (kind === 'table') size = buildTable(g, opts);
  else if (kind === 'plinth') size = buildPlinth(g, opts);
  else size = buildCase(g, opts);

  g.userData.kind = kind;
  g.userData.footprint = size;

  g.traverse((o) => {
    if (!o.isMesh) return;
    const glassy = o.material.transparent === true;
    o.castShadow = !glassy && o.material !== mats().cove;
    o.receiveShadow = !glassy;
  });
  return g;
}
