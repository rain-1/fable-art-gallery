// Seating for the reading nook. Where the bench is stone and says "look, then
// move on", this says "sit down, you have all afternoon".
//
//   build()                     a deep buttoned leather armchair
//   build({ kind: 'stool' })    a drafting stool
//   build({ kind: 'sidetable' }) something to put the book down on
//
// The whole trick is that upholstery has to look like it has give in it. Every
// soft part here is a rounded box (an ExtrudeGeometry with a fat bevel) or a
// squashed sphere — never a raw BoxGeometry, which reads as cardboard.

import * as THREE from 'three';
import { plaster, wood } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Reading Nook Seating',
  footprint: [1.0, 0.86, 0.98],
  solid: true,
};

/* ── a box with every edge rounded ──────────────────────────────────────────
 * Extrude a rounded rectangle (w × d) through the height, with bevelling on
 * the caps. Corners come from the shape, top/bottom edges from the bevel, so
 * the result has no hard edge anywhere. `r` is the plan-corner radius, `b` the
 * cap bevel: crank `b` up and the thing starts to look inflated.
 */
function roundedBox(w, h, d, r, b) {
  r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001);
  b = Math.min(b, h / 2 - 0.002, r - 0.001);
  const x = w / 2 - r;
  const z = d / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-x - r, -z);
  s.lineTo(-x - r, z);
  s.quadraticCurveTo(-x - r, z + r, -x, z + r);
  s.lineTo(x, z + r);
  s.quadraticCurveTo(x + r, z + r, x + r, z);
  s.lineTo(x + r, -z);
  s.quadraticCurveTo(x + r, -z - r, x, -z - r);
  s.lineTo(-x, -z - r);
  s.quadraticCurveTo(-x - r, -z - r, -x - r, -z);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: h - b * 2,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: 0,
    bevelSegments: 6,
    curveSegments: 10,
    steps: 1,
  });
  // extruded along +z through [-b, h-b]; stand it up, then centre on the origin
  g.rotateX(-Math.PI / 2);
  g.translate(0, -(h / 2 - b), 0);
  g.computeVertexNormals();
  return g;
}

/** A cushion: a rounded box that also bulges, because stuffing has to go somewhere. */
function cushion(w, h, d, r, b, bulge = 0.04) {
  const g = roundedBox(w, h, d, r, b);
  const p = g.attributes.position;
  const hx = w / 2 + b, hy = h / 2, hz = d / 2 + b;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Push every vertex outward along a smooth field that peaks at the centre
    // of each face and dies at the corners: stuffing settling into the middle.
    // Doing it smoothly matters — a piecewise swell reads as a faceted wedge.
    const u = Math.cos((x / hx) * Math.PI * 0.5);
    const v = Math.cos((y / hy) * Math.PI * 0.5);
    const t = Math.cos((z / hz) * Math.PI * 0.5);
    p.setX(i, x + Math.sign(x) * bulge * 0.55 * v * t);
    p.setY(i, y + Math.sign(y) * bulge * u * t);
    p.setZ(i, z + Math.sign(z) * bulge * 0.55 * u * v);
  }
  g.computeVertexNormals();
  return g;
}

function leatherMat(seed, colour) {
  const maps = plaster({
    size: 512,
    seed,
    colour,
    mottle: 0.05,
    normalStrength: 0.75,
    repeat: [3, 3],
    key: `leather-${colour.join(',')}`,
  });
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.52,
    metalness: 0.05,
    envMapIntensity: 0.9,
  });
}

function timberMat(seed) {
  const maps = wood({
    seed,
    light: [0.33, 0.2, 0.11],
    dark: [0.15, 0.08, 0.04],
    rings: 30,
    repeat: [1, 3],
    key: 'seating-timber',
  });
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.45,
    metalness: 0.03,
  });
}

const LEATHER = {
  oxblood: [0.29, 0.09, 0.09],
  green: [0.11, 0.19, 0.13],
  tan: [0.4, 0.24, 0.13],
};

/* ── the chair ───────────────────────────────────────────────────────────── */
function armchair(rnd, leather, timber) {
  const g = new THREE.Group();
  const legH = 0.1;
  const deck = legH + 0.22; // top of the plinth: what the seat cushion rests on

  // plinth: the upholstered body the cushions sit in
  const body = new THREE.Mesh(roundedBox(0.94, 0.22, 0.88, 0.11, 0.05), leather);
  body.position.y = legH + 0.11;
  g.add(body);

  // seat cushion — fat, sunk into the deck, tipped back so it looks sat-in
  const seat = new THREE.Mesh(cushion(0.66, 0.19, 0.76, 0.14, 0.075, 0.045), leather);
  seat.position.set(0, deck + 0.05, 0.04);
  seat.rotation.x = -0.045;
  g.add(seat);

  // back: a leaning slab, with a fat buttoned cushion in front of it
  const backSlab = new THREE.Mesh(roundedBox(0.92, 0.56, 0.14, 0.08, 0.05), leather);
  backSlab.position.set(0, deck + 0.26, -0.36);
  backSlab.rotation.x = 0.15;
  g.add(backSlab);

  const backCush = new THREE.Group();
  backCush.position.set(0, deck + 0.23, -0.26);
  backCush.rotation.x = 0.18;
  g.add(backCush);

  const bc = new THREE.Mesh(cushion(0.74, 0.5, 0.2, 0.1, 0.075, 0.05), leather);
  backCush.add(bc);

  // buttons, pulled into the face of that cushion — a child of it, so they
  // follow its lean instead of drifting off into the air
  const btnGeo = new THREE.SphereGeometry(0.03, 10, 8);
  btnGeo.scale(1, 1, 0.42);
  const buttons = new THREE.InstancedMesh(
    btnGeo,
    new THREE.MeshStandardMaterial({ color: 0x160809, roughness: 0.35 }),
    6
  );
  const m = new THREE.Matrix4();
  let i = 0;
  for (const by of [-0.13, 0.11]) {
    for (const bx of [-0.22, 0, 0.22]) {
      // the cushion face bows out (see cushion()), so the buttons have to ride
      // that bow or they sink out of sight inside the leather
      const bow = Math.cos((bx / 0.42) * Math.PI * 0.5) * Math.cos((by / 0.25) * Math.PI * 0.5);
      m.makeTranslation(bx, by, 0.1 + 0.028 * bow);
      buttons.setMatrixAt(i++, m);
    }
  }
  buttons.instanceMatrix.needsUpdate = true;
  backCush.add(buttons);

  // arms: an upholstered panel rising out of the plinth, capped by a rolled
  // scroll top. The roll is what stops the silhouette being a box with a hole.
  const panelGeo = roundedBox(0.17, 0.28, 0.84, 0.07, 0.05);
  const rollGeo = new THREE.CapsuleGeometry(0.095, 0.66, 4, 14);
  rollGeo.rotateX(Math.PI / 2);
  const scrollGeo = new THREE.SphereGeometry(0.098, 14, 12);
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, leather);
    panel.position.set(s * 0.39, deck + 0.05, -0.01);
    g.add(panel);

    const roll = new THREE.Mesh(rollGeo, leather);
    roll.position.set(s * 0.39, deck + 0.19, -0.03);
    g.add(roll);

    // the roll curls over at the front of the arm
    const scroll = new THREE.Mesh(scrollGeo, leather);
    scroll.position.set(s * 0.39, deck + 0.18, 0.3);
    scroll.scale.set(1, 1.05, 1);
    g.add(scroll);
  }

  // legs: short turned timber, splayed a touch
  const legGeo = new THREE.CylinderGeometry(0.03, 0.021, legH + 0.03, 10);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, timber);
      leg.position.set(sx * 0.37, (legH + 0.03) / 2, sz * 0.34);
      leg.rotation.z = -sx * 0.08;
      leg.rotation.x = sz * 0.08;
      g.add(leg);
    }
  }
  g.rotation.y = (rnd() - 0.5) * 0.02;
  return g;
}

/* ── the stool ───────────────────────────────────────────────────────────── */
function stool(rnd, leather, timber) {
  const g = new THREE.Group();
  const h = 0.65;

  const top = new THREE.Mesh(cushion(0.34, 0.09, 0.34, 0.16, 0.04, 0.03), leather);
  top.position.y = h - 0.045;
  g.add(top);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.05, 20), timber);
  rim.position.y = h - 0.105;
  g.add(rim);

  const legGeo = new THREE.CylinderGeometry(0.017, 0.026, h - 0.11, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(legGeo, timber);
    const r = 0.11;
    leg.position.set(Math.cos(a) * r, (h - 0.11) / 2, Math.sin(a) * r);
    leg.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16);
    g.add(leg);
  }
  // foot ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.009, 6, 22), timber);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.2;
  g.add(ring);

  g.rotation.y = rnd() * Math.PI * 2;
  return g;
}

/* ── the side table ──────────────────────────────────────────────────────── */
function sidetable(rnd, leather, timber) {
  const g = new THREE.Group();
  const h = 0.56;

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 28), timber);
  top.position.y = h;
  g.add(top);
  // a moulded lip under the top, so it isn't a disc on sticks
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.035, 28), timber);
  lip.position.y = h - 0.03;
  g.add(lip);

  // the turned pedestal the legs socket into
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.13, 14), timber);
  apron.position.y = h - 0.1;
  g.add(apron);
  const knop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), timber);
  knop.position.y = h - 0.17;
  knop.scale.set(1, 0.8, 1);
  g.add(knop);

  // Three tapered legs sprung from the pedestal. Solve the tilt from where the
  // top and the foot have to be, rather than eyeballing it — eyeballing left
  // the legs hanging in mid-air, socketed into nothing.
  const topR = 0.045; // where a leg meets the pedestal
  const footR = 0.19; // where it meets the floor
  const topY = h - 0.16;
  const L = Math.hypot(footR - topR, topY);
  const tilt = Math.atan2(footR - topR, topY);
  const legGeo = new THREE.CylinderGeometry(0.026, 0.013, L, 10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.9;
    const leg = new THREE.Mesh(legGeo, timber);
    const r = (topR + footR) / 2;
    leg.position.set(Math.cos(a) * r, topY / 2, Math.sin(a) * r);
    leg.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
    g.add(leg);
  }
  g.rotation.y = rnd() * Math.PI * 2;
  return g;
}

const FOOTPRINTS = {
  armchair: [1.0, 0.86, 0.98],
  stool: [0.36, 0.65, 0.36],
  sidetable: [0.52, 0.59, 0.52],
};

export function build(opts = {}) {
  const { kind = 'armchair', seed = 7, hide = 'oxblood' } = opts;
  const rnd = mulberry32(seed);

  const colour = LEATHER[hide] ?? LEATHER.oxblood;
  const leather = leatherMat(seed, colour);
  const timber = timberMat(seed + 3);

  const make = { armchair, stool, sidetable }[kind] ?? armchair;
  const g = make(rnd, leather, timber);

  g.userData.footprint = FOOTPRINTS[kind] ?? FOOTPRINTS.armchair;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
