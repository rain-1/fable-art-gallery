// The telephone nook. Three kinds of the same sad little corner of an old
// institution: a panelled wooden booth you can shut yourself into, a bakelite
// wall set with a coiled cord, and a hall table with a phone and a directory.
//
//   build({ kind: 'booth' })      2.3m tall, ~1m square, floor-standing
//   build({ kind: 'wallphone' })  hangs on a wall: origin AT THE WALL, body in +z
//   build({ kind: 'table' })      floor-standing hall table

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wood, brushed, glowSprite } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Telephone Nook',
  // default kind: the booth. See footprints[] below for the others; the built
  // group also carries g.userData.footprint for the kind you actually asked for.
  footprint: [1.12, 2.37, 1.3],
  solid: true,
  kinds: ['booth', 'wallphone', 'table'],
  footprints: {
    // measured off tools/propshot.mjs, not guessed. The booth's depth includes
    // the folding door standing ajar.
    booth: [1.12, 2.37, 1.3],
    // WALL-MOUNTED: origin sits on the wall surface at the phone's centre, and
    // y is NOT the floor — the set hangs about y +0.06 to -0.5 around it, more
    // when the handset is off the hook. The body extends in +z, into the room.
    wallphone: [0.31, 0.78, 0.15],
    table: [0.6, 0.88, 0.38],
  },
  note: 'wallphone hangs from a wall: origin on the wall plane, extends +z, does not touch the floor',
};

// ---------------------------------------------------------------- materials

function materials(dark, seed) {
  const w = wood({
    seed,
    light: dark ? [0.26, 0.15, 0.08] : [0.4, 0.24, 0.12],
    dark: dark ? [0.11, 0.06, 0.03] : [0.16, 0.09, 0.04],
    rings: 30,
    repeat: [1, 2],
    key: dark ? 'tel-wood-dark' : 'tel-wood',
  });
  const timber = new THREE.MeshStandardMaterial({
    map: w.map,
    normalMap: w.normalMap,
    roughness: 0.62,
    metalness: 0.02,
  });
  const timberDeep = new THREE.MeshStandardMaterial({
    map: w.map,
    normalMap: w.normalMap,
    color: 0x9a7f68,
    roughness: 0.7,
  });

  const br = brushed({ seed: seed + 3, colour: [0.5, 0.42, 0.26], key: 'tel-brass' });
  const brass = new THREE.MeshStandardMaterial({
    map: br.map,
    normalMap: br.normalMap,
    roughness: 0.35,
    metalness: 0.85,
  });

  // bakelite: near-black, hard shine, faintly warm
  const bakelite = new THREE.MeshStandardMaterial({
    color: 0x14100f,
    roughness: 0.28,
    metalness: 0.05,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcdd8d6,
    roughness: 0.12,
    metalness: 0,
    transmission: 0.9,
    transparent: true,
    opacity: 0.32,
    thickness: 0.01,
    side: THREE.DoubleSide,
  });
  return { timber, timberDeep, brass, bakelite, glass };
}

// ------------------------------------------------------------------- pieces

/** A helix from a to b, drooping under its own weight in the middle. */
class CordCurve extends THREE.Curve {
  constructor(a, b, turns = 11, radius = 0.02, sag = 0.055) {
    super();
    this.a = a;
    this.b = b;
    this.turns = turns;
    this.radius = radius;
    this.sag = sag;
    this.axis = new THREE.Vector3().subVectors(b, a);
    // a stable frame perpendicular to the run of the cord
    const up = new THREE.Vector3(0, 1, 0);
    const dir = this.axis.clone().normalize();
    this.u = new THREE.Vector3().crossVectors(dir, up);
    if (this.u.lengthSq() < 1e-4) this.u.set(1, 0, 0);
    this.u.normalize();
    this.v = new THREE.Vector3().crossVectors(dir, this.u).normalize();
  }
  getPoint(t, target = new THREE.Vector3()) {
    // the last tenth at each end straightens out, as a real cord does where it
    // is moulded into its plug
    const ease = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.06) / 0.88)));
    const r = this.radius * Math.max(0.12, ease);
    const ang = t * this.turns * Math.PI * 2;
    target.copy(this.a).addScaledVector(this.axis, t);
    target.addScaledVector(this.u, Math.cos(ang) * r);
    target.addScaledVector(this.v, Math.sin(ang) * r);
    // gravity: a catenary-ish droop, deepest at the middle
    target.y -= this.sag * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(Math.PI * t));
    return target;
  }
}

function cord(a, b, mat, opts = {}) {
  const { turns = 11, radius = 0.021, sag = 0.06, tube = 0.006 } = opts;
  const curve = new CordCurve(a, b, turns, radius, sag);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 220, tube, 6, false), mat);
}

/**
 * The handset: an ear cap and a mouth cap on a tapered bar. Returned as a group
 * so callers can lay it in a cradle or leave it hanging off the hook.
 */
function handset(bakelite, len = 0.24) {
  const h = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, len - 0.08, 3, 10), bakelite);
  bar.rotation.z = Math.PI / 2;
  h.add(bar);
  const capGeo = new THREE.CylinderGeometry(0.036, 0.028, 0.032, 16);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(capGeo, bakelite);
    cap.position.set((s * len) / 2, -0.012, 0);
    cap.rotation.z = s * 0.22;
    h.add(cap);
  }
  return h;
}

/** The rotary dial: a plate, a fingerwheel, ten holes, a finger stop. */
function dial(bakelite, brass, r = 0.048) {
  const d = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 24), bakelite);
  plate.rotation.x = Math.PI / 2;
  d.add(plate);
  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.72, 0.0075, 6, 22),
    brass
  );
  wheel.position.z = 0.008;
  d.add(wheel);
  // ten finger holes, merged conceptually into one geometry reused ten times
  const holeGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 8);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.9 });
  for (let i = 0; i < 10; i++) {
    const a = (-0.62 + (i / 9) * 4.6) - Math.PI / 2;
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 0.008);
    d.add(hole);
  }
  const stop = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01, 0.02), brass);
  stop.position.set(r * 0.86, -r * 0.4, 0.012);
  stop.rotation.z = -0.6;
  d.add(stop);
  return d;
}

/**
 * The bakelite wall set, built at the origin with the backboard in the z=0 plane
 * and everything growing in +z. Used both on its own and inside the booth.
 */
function wallSet(M, hooked = true) {
  const g = new THREE.Group();

  // backboard, then the body: a rounded case with a sloped face
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.02), M.timberDeep);
  back.position.z = 0.01;
  g.add(back);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.3, 0.1), M.bakelite);
  body.position.set(0, 0.06, 0.07);
  g.add(body);
  // a rounded crown over the case: a cylinder laid on its side, axis along x, so
  // the top of the case is a barrel roll rather than a hard edge
  const crownGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.19, 16);
  crownGeo.rotateZ(Math.PI / 2);
  const crown = new THREE.Mesh(crownGeo, M.bakelite);
  crown.position.set(0, 0.2, 0.07);
  g.add(crown);
  // the bells live under the crown; two brass gongs peeping out at the sides
  const gongGeo = new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  for (const s of [-1, 1]) {
    const gong = new THREE.Mesh(gongGeo, M.brass);
    gong.position.set(s * 0.06, 0.235, 0.07);
    gong.rotation.z = s * 0.35;
    g.add(gong);
  }

  const face = dial(M.bakelite, M.brass, 0.048);
  face.position.set(0, 0.06, 0.121);
  g.add(face);

  // the cradle: two horns on a bracket, below the dial
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.028, 0.06), M.bakelite);
  bracket.position.set(0, -0.12, 0.05);
  g.add(bracket);
  const hornGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.055, 10);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, M.bakelite);
    horn.position.set(s * 0.055, -0.115, 0.095);
    horn.rotation.x = 0.2;
    g.add(horn);
  }

  // the handset: in the cradle, or dangling
  const hs = handset(M.bakelite, 0.24);
  let cordEnd;
  if (hooked) {
    // lying across the horns, caps down, the way it waits between calls
    hs.position.set(0, -0.085, 0.115);
    hs.rotation.set(Math.PI, 0, 0);
    cordEnd = new THREE.Vector3(0.115, -0.095, 0.11);
  } else {
    // off the hook, hanging by the ear cap — the melancholy version
    hs.position.set(0.13, -0.36, 0.09);
    hs.rotation.z = Math.PI / 2 - 0.25;
    cordEnd = new THREE.Vector3(0.13, -0.25, 0.09);
  }
  g.add(hs);

  // the cord: out of the bottom of the case, coiling down to the handset
  const start = new THREE.Vector3(-0.055, -0.17, 0.06);
  g.add(cord(start, cordEnd, M.bakelite, { turns: 12, radius: 0.023, sag: hooked ? 0.07 : 0.05 }));

  // the line cord: a plain drop into the wall
  const lineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, -0.18, 0.05),
    new THREE.Vector3(0.07, -0.24, 0.03),
    new THREE.Vector3(0.06, -0.3, 0.012),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(lineCurve, 20, 0.005, 5, false), M.bakelite));

  return g;
}

// -------------------------------------------------------------------- kinds

function buildBooth(M, rnd) {
  const g = new THREE.Group();
  const W = 1.0;      // outer width / depth
  const H = 2.3;      // total height
  const T = 0.05;     // panel thickness

  const postGeo = new THREE.BoxGeometry(0.08, H - 0.1, 0.08);
  const corners = [
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];
  for (const [sx, sz] of corners) {
    const p = new THREE.Mesh(postGeo, M.timber);
    p.position.set((sx * (W - 0.08)) / 2, (H - 0.1) / 2, (sz * (W - 0.08)) / 2);
    g.add(p);
  }

  // three solid walls: back (+z... no, -z), left, right. The door faces +z.
  // Each wall is a lower panelled skirt and an upper glazed light.
  const skirtH = 0.95;
  const railH = 0.09;
  const skirtGeo = new THREE.BoxGeometry(W - 0.14, skirtH, T);
  const panelGeo = new THREE.BoxGeometry((W - 0.3) / 2 - 0.03, skirtH - 0.24, 0.018);
  const upperGeo = new THREE.BoxGeometry(W - 0.14, H - skirtH - 0.3, T * 0.5);
  const railGeo = new THREE.BoxGeometry(W - 0.14, railH, T + 0.02);

  const walls = [
    { rot: 0, z: -(W - T) / 2, x: 0, glazed: false },           // back: solid, so the
    { rot: Math.PI / 2, z: 0, x: -(W - T) / 2, glazed: true },  // phone reads against
    { rot: Math.PI / 2, z: 0, x: (W - T) / 2, glazed: true },   // timber, not daylight
  ];
  for (const w of walls) {
    const wall = new THREE.Group();
    wall.position.set(w.x, 0, w.z);
    wall.rotation.y = w.rot;

    const skirt = new THREE.Mesh(skirtGeo, M.timber);
    skirt.position.y = skirtH / 2;
    wall.add(skirt);

    // two raised-and-fielded panels per skirt: this is what says "old joinery"
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(panelGeo, M.timberDeep);
      p.position.set((s * (W - 0.3)) / 4 + s * 0.015, skirtH / 2, T / 2 + 0.005);
      wall.add(p);
    }

    const rail = new THREE.Mesh(railGeo, M.timber);
    rail.position.y = skirtH + railH / 2;
    wall.add(rail);

    const upperY = skirtH + railH + (H - skirtH - 0.3) / 2;
    if (w.glazed) {
      const glassPane = new THREE.Mesh(upperGeo, M.glass);
      glassPane.position.y = upperY;
      wall.add(glassPane);
    } else {
      const boards = new THREE.Mesh(
        new THREE.BoxGeometry(W - 0.14, H - skirtH - 0.3, T),
        M.timber
      );
      boards.position.y = upperY;
      wall.add(boards);
    }

    const head = new THREE.Mesh(railGeo, M.timber);
    head.position.y = H - 0.16;
    wall.add(head);

    g.add(wall);
  }

  // roof: a slab with a small cornice, and a vent above it
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.06, W + 0.06), M.timber);
  roof.position.y = H - 0.03;
  g.add(roof);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.05, W + 0.12), M.timberDeep);
  cornice.position.y = H - 0.09;
  g.add(cornice);

  // the folding door: two leaves hinged on the right jamb, standing ajar.
  // Each leaf is a stile frame with a big pane of glass.
  const door = new THREE.Group();
  door.position.set((W - 0.1) / 2, 0, (W - T) / 2);
  door.rotation.y = 0.62; // ajar, swinging out — the whole silhouette hinges on this
  const leafW = 0.42;
  const leafGeo = new THREE.BoxGeometry(leafW, H - 0.28, 0.035);
  const leafGlass = new THREE.BoxGeometry(leafW - 0.11, H - 0.28 - 1.1, 0.012);
  const railBotGeo = new THREE.BoxGeometry(leafW, 0.9, 0.038);

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.Group();
    // leaf 0 hinges at the jamb, leaf 1 folds back off leaf 0
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.038), M.timber);
    frameTop.position.y = H - 0.19;
    leaf.add(frameTop);
    const stileGeo = new THREE.BoxGeometry(0.05, H - 0.28, 0.038);
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(stileGeo, M.timber);
      st.position.set((s * leafW) / 2 - s * 0.025, (H - 0.28) / 2 + 0.14, 0);
      leaf.add(st);
    }
    const lower = new THREE.Mesh(railBotGeo, M.timberDeep);
    lower.position.y = 0.59;
    leaf.add(lower);
    // a fielded panel on the door too, so it matches the walls
    const field = new THREE.Mesh(
      new THREE.BoxGeometry(leafW - 0.13, 0.7, 0.016),
      M.timber
    );
    field.position.set(0, 0.59, 0.026);
    leaf.add(field);
    const pane = new THREE.Mesh(leafGlass, M.glass);
    pane.position.y = 1.06 + (H - 1.38) / 2 - 0.06;
    leaf.add(pane);

    if (i === 0) {
      leaf.position.set(-leafW / 2, 0, 0);
      door.add(leaf);
    } else {
      // the knob lives on the free edge of the outer leaf, at hand height
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.brass);
      knob.position.set(-leafW / 2 + 0.035, 1.02, 0.035);
      leaf.add(knob);

      const fold = new THREE.Group();
      fold.position.set(-leafW, 0, 0);
      fold.rotation.y = -1.0; // the second leaf breaks back on itself
      leaf.position.set(-leafW / 2, 0, 0);
      fold.add(leaf);
      door.add(fold);
    }
    void leafGeo;
  }
  g.add(door);

  // inside: a shelf, a seat, the phone, a directory
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.035, 0.24), M.timber);
  shelf.position.set(0, 0.98, -(W / 2) + 0.14);
  g.add(shelf);
  const bracketGeo = new THREE.BoxGeometry(0.03, 0.16, 0.16);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(bracketGeo, M.timberDeep);
    b.position.set(s * 0.3, 0.9, -(W / 2) + 0.16);
    g.add(b);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.04, 0.26), M.timberDeep);
  seat.position.set(0, 0.46, -(W / 2) + 0.16);
  g.add(seat);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.46, 8), M.timber);
    leg.position.set(s * 0.3, 0.23, -(W / 2) + 0.24);
    g.add(leg);
  }

  // the set itself, on the back wall above the shelf, handset off the hook
  const set = wallSet(M, rnd() > 0.45);
  set.position.set(0, 1.45, -(W - T) / 2 + T / 2);
  g.add(set);

  // a directory, splayed open on the shelf
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.14), M.timberDeep);
  book.material = new THREE.MeshStandardMaterial({ color: 0xb8a888, roughness: 0.95 });
  book.position.set(0.26, 1.015, -(W / 2) + 0.15);
  book.rotation.y = 0.3;
  g.add(book);

  // the ceiling light: a small opal shade under the roof. No THREE.Light —
  // the pool lights this from g.userData.lamps.
  const shade = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
  );
  shade.position.set(0, H - 0.14, 0);
  g.add(shade);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite('#ffcf92'),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.scale.set(0.45, 0.45, 0.45);
  glow.position.set(0, H - 0.16, 0);
  g.add(glow);

  g.userData.lamps = [
    { pos: [0, H - 0.2, 0], colour: 0xffc98a, intensity: 6, distance: 3.2 },
  ];
  return g;
}

function buildTable(M, rnd) {
  const g = new THREE.Group();
  const W = 0.6;
  const D = 0.38;
  const H = 0.72;

  const top = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, D), M.timber);
  top.position.y = H;
  g.add(top);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.06, D - 0.08), M.timberDeep);
  apron.position.y = H - 0.045;
  g.add(apron);

  // turned legs: a taper plus a collar reads as a lathe-turned leg from 3m away
  const legGeo = new THREE.CylinderGeometry(0.022, 0.014, H - 0.03, 8);
  const collarGeo = new THREE.TorusGeometry(0.022, 0.006, 5, 10);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = (sx * (W - 0.1)) / 2;
      const z = (sz * (D - 0.09)) / 2;
      const leg = new THREE.Mesh(legGeo, M.timber);
      leg.position.set(x, (H - 0.03) / 2, z);
      g.add(leg);
      const c = new THREE.Mesh(collarGeo, M.timber);
      c.rotation.x = Math.PI / 2;
      c.position.set(x, H * 0.62, z);
      g.add(c);
    }
  }
  // a lower shelf, where the directories live
  const under = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.02, D - 0.1), M.timberDeep);
  under.position.y = 0.18;
  g.add(under);

  // the desk set: a pyramid base, dial on the slope, handset across the cradle
  const phone = new THREE.Group();
  phone.position.set(-0.09, H + 0.015, 0.0);
  phone.rotation.y = 0.35;

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.16), M.bakelite);
  base.position.y = 0.028;
  phone.add(base);
  const slope = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.1), M.bakelite);
  slope.position.set(0, 0.07, 0.03);
  slope.rotation.x = -0.5;
  phone.add(slope);
  const face = dial(M.bakelite, M.brass, 0.042);
  face.rotation.x = -1.06;
  face.position.set(0, 0.095, 0.045);
  phone.add(face);
  // cradle horns
  const hornGeo = new THREE.CylinderGeometry(0.011, 0.014, 0.045, 8);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(hornGeo, M.bakelite);
    h.position.set(s * 0.07, 0.075, -0.03);
    phone.add(h);
  }
  const hs = handset(M.bakelite, 0.2);
  hs.position.set(0, 0.105, -0.03);
  hs.rotation.y = Math.PI / 2 + 0.0;
  hs.rotation.set(Math.PI, Math.PI / 2, 0); // face down in the cradle
  hs.position.set(0, 0.108, -0.03);
  hs.rotation.set(Math.PI, 0, 0);
  phone.add(hs);

  // coiled cord: from the back of the base up to the handset
  phone.add(
    cord(
      new THREE.Vector3(0.075, 0.03, -0.07),
      new THREE.Vector3(0.085, 0.1, -0.028),
      M.bakelite,
      { turns: 7, radius: 0.016, sag: 0.015, tube: 0.005 }
    )
  );
  g.add(phone);

  // the directory, lying open-ish on the table, and one more on the shelf below
  const paper = new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.95 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x5c3a30, roughness: 0.9 });
  // a directory reads as a book only if the page block shows: a cream slab
  // sandwiched between two thin cloth boards
  function directory(x, y, z, rot, w = 0.2, d = 0.15) {
    const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.012, 0.038, d - 0.012), paper);
    pages.position.set(x, y + 0.028, z);
    pages.rotation.y = rot;
    g.add(pages);
    for (const s of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, d), cloth);
      board.position.set(x, y + 0.028 + s * 0.023, z);
      board.rotation.y = rot;
      g.add(board);
    }
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.054, d), cloth);
    spine.position.set(x - Math.cos(rot) * (w / 2), y + 0.028, z + Math.sin(rot) * (w / 2));
    spine.rotation.y = rot;
    g.add(spine);
  }
  directory(0.16, H + 0.015, -0.02, -0.22 + rnd() * 0.2);
  directory(0.02, 0.19, 0, 0.12, 0.24, 0.17);

  return g;
}

// -------------------------------------------------------------- consolidate

/**
 * Nothing here moves, so every mesh that shares a material can be baked into a
 * single draw call. The booth models as ~60 little boxes and ships as 6 meshes.
 */
function consolidate(g) {
  g.updateMatrixWorld(true);
  const buckets = new Map();
  const doomed = [];
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [] });
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    // primitives carry position/normal/uv; drop anything else so the merge is safe
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    }
    buckets.get(key).geos.push(geo);
    doomed.push(o);
  });
  for (const o of doomed) o.parent.remove(o);
  for (const { mat, geos } of buckets.values()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) {
      // a merge that fails (mismatched attributes) is worth knowing about, but
      // is never worth losing the geometry over
      for (const geo of geos) g.add(new THREE.Mesh(geo, mat));
      continue;
    }
    g.add(new THREE.Mesh(merged, mat));
  }
  return g;
}

// -------------------------------------------------------------------- build

/**
 * @param {object} opts { kind: 'booth'|'wallphone'|'table', seed, dark, hooked }
 * @returns {THREE.Group} booth/table: origin centred on the footprint, on the
 *   floor. wallphone: origin ON THE WALL at the phone's centre, body in +z.
 */
export function build(opts = {}) {
  const { kind = 'booth', seed = 7, dark = false } = opts;
  const rnd = mulberry32(seed);
  const M = materials(dark, seed);

  let g;
  if (kind === 'wallphone') {
    g = wallSet(M, opts.hooked ?? rnd() > 0.35);
  } else if (kind === 'table') {
    g = buildTable(M, rnd);
  } else {
    g = buildBooth(M, rnd);
  }

  consolidate(g);

  g.userData.kind = kind;
  g.userData.footprint = meta.footprints[kind] ?? meta.footprint;
  if (kind === 'wallphone') g.userData.wallMounted = true;

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
