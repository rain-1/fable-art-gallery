// Hanging light fittings. Three kinds, one origin convention: the origin sits at
// the CEILING attachment point and the whole fitting hangs downward into -y.
//
//   build({ kind: 'chandelier' })  a crystal-and-brass chandelier for the rotunda
//   build({ kind: 'pendant' })     a small brass/opal pendant for a gallery room
//   build({ kind: 'lantern' })     a warm framed lantern for the chart room
//
// Nothing here makes a THREE light. The glowing parts are MeshBasicMaterial and
// glow sprites; the real illumination is declared in g.userData.lamps for the
// scene's light pool.

import * as THREE from 'three';
import { brushed, glowSprite } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Hanging Lights',
  // HANGS. Origin is the ceiling attachment point; the fitting descends in -y,
  // so its geometry occupies y < 0. footprint is the chandelier (the default);
  // the pendant is ~0.30 × 0.44 and the lantern ~0.47 × 1.10.
  footprint: [1.85, 2.8, 1.85],
  hanging: true,
  solid: false,
};

// ---- shared materials, built once and reused across every placement ----------

let cache = null;
function materials() {
  if (cache) return cache;

  const brassMaps = brushed({ seed: 7, colour: [0.68, 0.52, 0.26], key: 'lamp-brass' });
  const brass = new THREE.MeshStandardMaterial({
    map: brassMaps.map,
    normalMap: brassMaps.normalMap,
    color: 0xffd79a,
    roughness: 0.32,
    metalness: 0.95,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x2a2622,
    roughness: 0.45,
    metalness: 0.85,
  });

  // Faceted "crystal": one MeshPhysicalMaterial, no transmission (that would cost a
  // whole extra render pass per fitting). Low-poly facets + a bright specular +
  // a faint emissive rim do the sparkle work instead.
  const crystal = new THREE.MeshPhysicalMaterial({
    color: 0xdfe9f2,
    roughness: 0.06,
    metalness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: 0xffe3b0,
    emissiveIntensity: 0.16,
  });

  const flame = new THREE.MeshBasicMaterial({ color: 0xffd79a });
  const opal = new THREE.MeshBasicMaterial({ color: 0xffeacd });
  const pane = new THREE.MeshBasicMaterial({
    color: 0xffc987,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const wax = new THREE.MeshStandardMaterial({ color: 0xf3e6cf, roughness: 0.8 });

  cache = { brass, darkMetal, crystal, flame, opal, pane, wax };
  return cache;
}

function halo(colour, size, scale) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite(colour, size),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  s.scale.set(scale, scale, scale);
  return s;
}

function shade(g) {
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// -----------------------------------------------------------------------------

export function build(opts = {}) {
  const { kind = 'chandelier' } = opts;
  if (kind === 'pendant') return pendant(opts);
  if (kind === 'lantern') return lantern(opts);
  return chandelier(opts);
}

/** A short brass suspension rod hanging from the ceiling, plus its rose. */
function suspension(g, m, { drop, radius = 0.016, rose = 0.11 }) {
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(rose, rose * 0.72, 0.05, 16), m);
  cap.position.y = -0.025;
  g.add(cap);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, drop, 8), m);
  rod.position.y = -0.05 - drop / 2;
  g.add(rod);
  return -0.05 - drop; // y of the rod's bottom
}

// ---- chandelier -------------------------------------------------------------

function chandelier(opts = {}) {
  const { seed = 3, arms = 8, radius = 0.9, drop = 1.5 } = opts;
  const rnd = mulberry32(seed);
  const m = materials();
  const g = new THREE.Group();

  // 1. suspension: rose, rod, and a run of chain links so it reads as *hung*
  const rodBottom = suspension(g, m.brass, { drop: drop * 0.35, radius: 0.02, rose: 0.14 });

  const linkGeo = new THREE.TorusGeometry(0.045, 0.011, 5, 12);
  const nLinks = 10;
  const links = new THREE.InstancedMesh(linkGeo, m.brass, nLinks);
  const t = new THREE.Object3D();
  for (let i = 0; i < nLinks; i++) {
    t.position.set(0, rodBottom - 0.055 - i * 0.072, 0);
    t.rotation.set(Math.PI / 2, (i % 2) * (Math.PI / 2), 0);
    t.updateMatrix();
    links.setMatrixAt(i, t.matrix);
  }
  const chainBottom = rodBottom - 0.055 - (nLinks - 1) * 0.072 - 0.05;
  g.add(links);

  // 2. the corona: a turned brass column with a crown ring at the top and a
  //    wider ring below, which is what actually gives the thing its silhouette.
  const profile = [];
  const pts = [
    [0.05, 0.0], [0.09, -0.06], [0.05, -0.14], [0.07, -0.2], [0.13, -0.3],
    [0.09, -0.42], [0.05, -0.5], [0.1, -0.62], [0.16, -0.74], [0.08, -0.86],
    [0.04, -0.95], [0.07, -1.02], [0.03, -1.12], [0.0, -1.2],
  ];
  for (const [x, y] of pts) profile.push(new THREE.Vector2(x, y));
  const column = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), m.brass);
  column.position.y = chainBottom;
  g.add(column);

  const crown = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.5, 0.022, 6, 28), m.brass);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = chainBottom - 0.28;
  g.add(crown);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.026, 6, 36), m.brass);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = chainBottom - 0.9;
  g.add(hoop);

  // 3. two tiers of curved arms. Same geometry for every arm: one instanced mesh,
  //    one draw call, eight (plus four) sweeps of brass.
  const tiers = [
    { n: arms, r: radius, y: chainBottom - 0.86, s: 1.0, phase: 0 },
    { n: Math.max(3, arms >> 1), r: radius * 0.56, y: chainBottom - 0.34, s: 0.62, phase: Math.PI / arms },
  ];
  const total = tiers.reduce((a, b) => a + b.n, 0);

  // An arm: an S-curve that leaves the column, dips, and lifts to a candle tip.
  // Built once in local space (+x out, y up) and instanced around each tier.
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.06, 0),
    new THREE.Vector3(0.22, -0.09, 0),
    new THREE.Vector3(0.55, -0.11, 0),
    new THREE.Vector3(0.86, 0.04, 0),
    new THREE.Vector3(1.0, 0.2, 0),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 16, 0.019, 5, false);
  const armMesh = new THREE.InstancedMesh(armGeo, m.brass, total);
  const cupGeo = new THREE.CylinderGeometry(0.075, 0.03, 0.03, 12);
  const cups = new THREE.InstancedMesh(cupGeo, m.brass, total);
  const candleGeo = new THREE.CylinderGeometry(0.021, 0.024, 0.17, 8);
  const candles = new THREE.InstancedMesh(candleGeo, m.wax, total);
  const flameGeo = new THREE.ConeGeometry(0.016, 0.055, 6);
  const flames = new THREE.InstancedMesh(flameGeo, m.flame, total);

  const drops = []; // crystal drop positions, gathered as we go
  let i = 0;
  for (const tier of tiers) {
    for (let k = 0; k < tier.n; k++) {
      const a = tier.phase + (k / tier.n) * Math.PI * 2;
      const cx = Math.sin(a);
      const cz = Math.cos(a);

      // arm: rooted at the column, curving out to the tier radius
      t.position.set(0, tier.y, 0);
      t.rotation.set(0, a - Math.PI / 2, 0); // +x of the curve points along (cx, cz)
      t.scale.set(tier.r, tier.r, tier.r);
      t.updateMatrix();
      armMesh.setMatrixAt(i, t.matrix);

      // candle cup where the arm ends
      const tipY = tier.y + 0.2 * tier.r;
      t.rotation.set(0, 0, 0);
      t.scale.set(tier.s, tier.s, tier.s);
      t.position.set(cx * tier.r, tipY + 0.012, cz * tier.r);
      t.updateMatrix();
      cups.setMatrixAt(i, t.matrix);

      t.position.y = tipY + 0.11 * tier.s;
      t.updateMatrix();
      candles.setMatrixAt(i, t.matrix);

      const fy = tipY + 0.222 * tier.s;
      t.position.y = fy;
      t.updateMatrix();
      flames.setMatrixAt(i, t.matrix);

      // a sprite halo per candle: this is what makes it read as lit from 10m
      const h = halo('#ffcf8a', 64, 0.22 * tier.s);
      h.material.opacity = 0.7;
      h.position.set(cx * tier.r, fy + 0.005, cz * tier.r);
      g.add(h);

      // crystal swags: a drop hung under each arm tip
      drops.push([cx * tier.r, tipY - 0.09, cz * tier.r, 0.05 * tier.s]);
      i++;
    }
  }
  g.add(armMesh, cups, candles, flames);

  // 4. crystal. Low-poly octahedra: cheap, and the facets catch the key light.
  //    A skirt hanging from the hoop, a few strands from the crown, one big
  //    finial drop at the bottom.
  const skirt = 22;
  for (let k = 0; k < skirt; k++) {
    const a = (k / skirt) * Math.PI * 2;
    const r = radius * 0.92;
    const len = 0.1 + rnd() * 0.16;
    drops.push([Math.sin(a) * r, chainBottom - 0.9 - 0.04 - len / 2, Math.cos(a) * r, 0.05 + rnd() * 0.02]);
  }
  const strands = 10;
  for (let k = 0; k < strands; k++) {
    const a = (k / strands) * Math.PI * 2 + 0.3;
    const r = radius * (0.34 + rnd() * 0.14);
    drops.push([Math.sin(a) * r, chainBottom - 0.5 - rnd() * 0.22, Math.cos(a) * r, 0.045 + rnd() * 0.025]);
  }

  const dropGeo = new THREE.OctahedronGeometry(1, 0);
  const crystals = new THREE.InstancedMesh(dropGeo, m.crystal, drops.length);
  drops.forEach(([x, y, z, s], k) => {
    t.position.set(x, y, z);
    t.rotation.set(0, rnd() * Math.PI, rnd() * 0.4 - 0.2);
    t.scale.set(s * 0.72, s * 1.9, s * 0.72); // elongated: a pendeloque, not a ball
    t.updateMatrix();
    crystals.setMatrixAt(k, t.matrix);
  });
  g.add(crystals);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), m.crystal);
  finial.scale.set(0.8, 1.8, 0.8);
  finial.position.y = chainBottom - 1.28;
  g.add(finial);

  // one broad soft glow at the heart of it, so the whole fitting blooms
  const core = halo('#ffd9a0', 128, 1.15);
  core.position.y = chainBottom - 0.78;
  core.material.opacity = 0.16;
  g.add(core);

  shade(g);
  crystals.castShadow = false; // 40-odd shadow casters per chandelier is not worth it
  flames.castShadow = false;

  g.userData.lamps = [
    { pos: [0, chainBottom - 0.7, 0], colour: 0xffc47a, intensity: 60, distance: 16 },
    { pos: [0, chainBottom - 0.05, 0], colour: 0xffb765, intensity: 20, distance: 6 },
  ];
  g.userData.kind = 'chandelier';
  return g;
}

// ---- pendant ----------------------------------------------------------------

function pendant(opts = {}) {
  const { drop = 0.28 } = opts;
  const m = materials();
  const g = new THREE.Group();

  const rodBottom = suspension(g, m.brass, { drop, radius: 0.009, rose: 0.055 });

  // brass collar and shade rim
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 14), m.brass);
  collar.position.y = rodBottom - 0.025;
  g.add(collar);

  // opal glass: a half-sphere lit from inside. MeshBasicMaterial, so it stays
  // bright whatever the room does.
  const glassY = rodBottom - 0.06;
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    m.opal
  );
  glass.position.y = glassY;
  glass.castShadow = false;
  g.add(glass);

  // brass rim exactly on the open edge of the dome
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1405, 0.009, 5, 24), m.brass);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = glassY + 0.15 * Math.cos(Math.PI * 0.62);
  g.add(rim);

  const glow = halo('#ffe6bf', 64, 0.42);
  glow.material.opacity = 0.5;
  glow.position.y = glassY - 0.05;
  g.add(glow);

  shade(g);
  glass.castShadow = false;

  g.userData.lamps = [
    { pos: [0, glassY - 0.09, 0], colour: 0xffdcaa, intensity: 14, distance: 6 },
  ];
  g.userData.kind = 'pendant';
  return g;
}

// ---- lantern ----------------------------------------------------------------

function lantern(opts = {}) {
  const { drop = 0.34, w = 0.15 } = opts;
  const m = materials();
  const g = new THREE.Group();

  const rodBottom = suspension(g, m.darkMetal, { drop: 0.04, radius: 0.008, rose: 0.05 });

  // a real chain, so it reads as a lantern rather than a fixed fitting
  const linkGeo = new THREE.TorusGeometry(0.02, 0.005, 4, 10);
  const n = Math.max(2, Math.round(drop / 0.032));
  const links = new THREE.InstancedMesh(linkGeo, m.darkMetal, n);
  const t = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    t.position.set(0, rodBottom - 0.02 - i * 0.032, 0);
    t.rotation.set(Math.PI / 2, (i % 2) * (Math.PI / 2), 0);
    t.updateMatrix();
    links.setMatrixAt(i, t.matrix);
  }
  g.add(links);
  const top = rodBottom - 0.02 - n * 0.032; // top of the lantern body

  // ring the lantern hangs from
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 5, 12), m.darkMetal);
  ring.position.y = top - 0.01;
  g.add(ring);

  // pyramid roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 1.55, 0.15, 4), m.darkMetal);
  roof.position.y = top - 0.085;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);

  const bodyH = 0.26;
  const bodyTop = top - 0.155;
  const bodyMid = bodyTop - bodyH / 2;

  // glowing panes: one box, MeshBasicMaterial, slightly inset from the frame
  const panes = new THREE.Mesh(new THREE.BoxGeometry(w * 1.9, bodyH * 0.94, w * 1.9), m.pane);
  panes.position.y = bodyMid;
  panes.castShadow = false;
  g.add(panes);

  // frame: four corner posts + top and bottom rails, all instanced
  const postGeo = new THREE.BoxGeometry(0.014, bodyH, 0.014);
  const posts = new THREE.InstancedMesh(postGeo, m.darkMetal, 4);
  let i = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      t.position.set(sx * w, bodyMid, sz * w);
      t.rotation.set(0, 0, 0);
      t.scale.set(1, 1, 1);
      t.updateMatrix();
      posts.setMatrixAt(i++, t.matrix);
    }
  }
  g.add(posts);

  const railGeo = new THREE.BoxGeometry(w * 2.05, 0.016, w * 2.05);
  const rails = new THREE.InstancedMesh(railGeo, m.darkMetal, 2);
  [bodyTop, bodyTop - bodyH].forEach((y, k) => {
    t.position.set(0, y, 0);
    t.updateMatrix();
    rails.setMatrixAt(k, t.matrix);
  });
  g.add(rails);

  // an inner flame, and a base with a small finial
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 6), m.flame);
  flame.position.y = bodyMid - 0.03;
  flame.castShadow = false;
  g.add(flame);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.9, w * 1.15, 0.035, 12), m.darkMetal);
  base.position.y = bodyTop - bodyH - 0.026;
  g.add(base);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), m.darkMetal);
  finial.position.y = bodyTop - bodyH - 0.052;
  g.add(finial);

  const glow = halo('#ffb066', 128, 0.7);
  glow.material.opacity = 0.55;
  glow.position.y = bodyMid;
  g.add(glow);

  shade(g);

  g.userData.lamps = [
    { pos: [0, bodyMid, 0], colour: 0xffa855, intensity: 22, distance: 8 },
  ];
  g.userData.kind = 'lantern';
  return g;
}
