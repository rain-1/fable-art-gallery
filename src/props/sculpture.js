// Sculpture. Three abstract works for the plinths and the rotunda:
//
//   kind: 'torus'   a pierced bronze mass, cast and polished — Hepworth's hole,
//                   Moore's weight. A twisting ring whose section swells and
//                   starves as it goes round, then carved over with noise.
//   kind: 'marble'  a white marble figure abstracted almost to a column: a
//                   draped, twisting shaft rising off a rough-cut block.
//   kind: 'mobile'  a Calder mobile. HANGS: origin at the ceiling, descends -y.
//
// The whole trick here is that nothing is left as the primitive it started as.
// Every surface is a parametric sheet whose vertices are then pushed along their
// own normals by seeded fbm, so the stone swells and narrows like something a
// hand went over. Crevices (low noise) get darkened into a vertex-colour
// attribute — a baked, faked ambient occlusion, which is what actually sells the
// bronze.

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise2, fbm, warp, clamp, smoothstep, lerp } from '../noise.js';

export const meta = {
  name: 'Sculpture',
  // the default kind ('torus'); each kind's real size is on g.userData.footprint
  footprint: [1.35, 1.6, 0.9],
  solid: true,
  kinds: ['torus', 'marble', 'mobile'],
  // 'mobile' does NOT stand on the floor: it hangs from y = 0 and descends in -y.
  hangs: ['mobile'],
};

/* ---------------------------------------------------------------- noise ---- */

/** A cheap 3D field from two 2D ones. Deterministic, and that is all it owes us. */
function field(seed) {
  const a = makeNoise2(seed);
  const b = makeNoise2(seed + 977);
  return {
    /** smooth lumps — the big swellings of the mass */
    lump(x, y, z) {
      return 0.5 * (fbm(a, x + z * 0.7, y - z * 0.4, 4) + fbm(b, y + x * 0.5, z + x * 0.3, 4));
    },
    /** wandering, chisel-like detail */
    carve(x, y, z) {
      return 0.5 * (warp(a, x * 1.6 + z, y * 1.6 - z, 2.2, 4) + fbm(b, z * 2.1 + y, x * 2.1 - y, 5));
    },
  };
}

/* -------------------------------------------------------------- surfaces ---- */

/**
 * Build an indexed parametric sheet, u × v, then weld it so the wrap seams
 * disappear when we recompute normals. fn(u, v, target) with u, v in [0, 1].
 */
function sheet(nu, nv, fn) {
  const pos = [];
  const idx = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      fn(i / nu, j / nv, p);
      pos.push(p.x, p.y, p.z);
    }
  }
  const row = nv + 1;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * row + j;
      const b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // Weld BEFORE there are normals to weld by. mergeVertices hashes every
  // attribute, so a geometry that already has normals will refuse to close its
  // own seam — and the carve then tears that seam into a visible crack.
  const w = mergeVertices(g, 1e-4);
  w.computeVertexNormals();
  return w;
}

/** A closed, welded box — the honest starting point for a block of stone. */
function solidBox(w, h, d, sw, sh, sd) {
  const b = new THREE.BoxGeometry(w, h, d, sw, sh, sd);
  b.deleteAttribute('normal');
  b.deleteAttribute('uv');
  const m = mergeVertices(b, 1e-4);
  m.computeVertexNormals();
  return m;
}

/**
 * The one technique. Push every vertex along its normal by a noise field read at
 * its own position, weld, recompute — and the maths primitive becomes a carving.
 * `amount(x, y, z)` may scale the displacement locally (so a foot can stay calm
 * while a shoulder heaves).
 */
function carveGeometry(geo, n, { scale = 1.6, depth = 0.05, detail = 0.35, amount = null } = {}) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const v = new THREE.Vector3();
  const nv = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    nv.fromBufferAttribute(nor, i);
    const x = v.x * scale, y = v.y * scale, z = v.z * scale;
    const big = n.lump(x, y, z);
    const fine = n.carve(x * 2.4, y * 2.4, z * 2.4);
    const f = big + fine * detail;
    const k = amount ? amount(v.x, v.y, v.z) : 1;
    pos.setXYZ(i, v.x + nv.x * f * depth * k, v.y + nv.y * f * depth * k, v.z + nv.z * f * depth * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();   // already welded; this is what turns it to stone
  return { geo, sample: (x, y, z) => n.lump(x * scale, y * scale, z * scale) };
}

/** Bake the noise field into vertex colours: dark, warm patina in the hollows. */
function paint(geo, sample, lo, hi, { curve = 1 } = {}) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const a = new THREE.Color(...lo);
  const b = new THREE.Color(...hi);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let t = smoothstep(-0.32, 0.36, sample(v.x, v.y, v.z));
    t = Math.pow(t, curve);
    // upward faces are handled by the polisher's cloth; undersides keep the patina
    const up = clamp(geo.attributes.normal.getY(i) * 0.5 + 0.5, 0, 1);
    t = clamp(t * 0.85 + up * 0.15, 0, 1);
    c.copy(a).lerp(b, t);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

/** Drop the finished thing onto the floor, centred on its own footprint. */
function ground(mesh) {
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;
  mesh.geometry.translate(-cx, -bb.min.y, -cz);
  mesh.geometry.computeBoundingBox();
}

/* ------------------------------------------------------------ the bronze ---- */
//
// A ring standing on edge, but a ring that has been through a life: its centre
// curve wanders off the plane, its section rotates as it travels (so the mass
// turns from a blade to a boulder and back), and it grows a heavy foot where it
// meets the ground. The hole is the point of the piece.

function bronze(seed, scale) {
  const rnd = mulberry32(seed);
  const n = field(seed);

  const R = 0.52;                       // ring radius
  const twist = 1.1 + rnd() * 0.8;      // how far the cross-section rolls over
  const ph1 = rnd() * Math.PI * 2;
  const ph2 = rnd() * Math.PI * 2;
  const lean = 0.1 + rnd() * 0.1;

  const geo = sheet(220, 60, (u, w, out) => {
    const t = u * Math.PI * 2;
    const s = w * Math.PI * 2;

    // the centre curve: a circle that refuses to stay in its plane
    const rr = R * (1 + 0.17 * Math.sin(t + ph1) + 0.09 * Math.sin(3 * t + ph2));
    const cx = Math.cos(t) * rr;
    const cy = Math.sin(t) * rr * 1.2;                  // taller than wide
    const cz = 0.2 * Math.sin(2 * t + ph1) + 0.1 * Math.cos(3 * t);

    // frame: outward normal from the hole (in xy), depth across it (in z)
    const tx = -Math.sin(t), ty = Math.cos(t) * 1.2;
    const tl = Math.hypot(tx, ty);
    const nx = ty / tl, ny = -tx / tl;

    // The section: an ellipse that swells, starves and ROLLS as it travels, so
    // the mass turns from a flat blade edge-on to a boulder and back. Everything
    // here must be periodic in t or the seam tears open.
    const heavy = 1 + 0.5 * smoothstep(0.2, -1, Math.sin(t));  // weight at the floor
    const swell = 1 + 0.36 * Math.sin(2 * t + ph2) + 0.16 * Math.sin(5 * t + ph1);
    const blade = 1 - 0.55 * Math.pow(Math.abs(Math.sin(t * 1.5 + ph2)), 2); // thins to a blade
    const a = 0.155 * swell * heavy;                    // semi-axis across the ring
    const b = 0.135 * (2 - swell * 0.55) * heavy * blade; // semi-axis through it
    const roll = twist * Math.sin(t + ph1) + 0.8 * Math.sin(2 * t + ph2);

    const ca = Math.cos(s) * a;
    const sa = Math.sin(s) * b;
    // roll the section about its own tangent
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const du = ca * cr - sa * sr;
    const dz = ca * sr + sa * cr;

    out.set(cx + nx * du, cy + ny * du, cz + dz);
    // a slow lean, so it is not square to the room
    out.z += out.y * lean * 0.3;
  });

  const { geo: carved, sample } = carveGeometry(geo, n, {
    scale: 2.2,
    depth: 0.06,
    detail: 0.45,
    // calm near the floor, restless up top
    amount: (x, y) => 0.45 + 0.55 * smoothstep(-0.7, 0.3, y),
  });

  // patina in the hollows, polished bronze on the crowns
  paint(carved, sample, [0.05, 0.03, 0.022], [0.95, 0.66, 0.3], { curve: 1.5 });

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.9,
    roughness: 0.4,
    envMapIntensity: 1.2,
  });
  const mesh = new THREE.Mesh(carved, mat);
  mesh.scale.setScalar(scale);

  // a rough cast foot, welded to the work rather than bolted under it
  const footN = field(seed + 31);
  // The cast base plate every bronze of this size stands on. A closed box, so
  // the carve can never open it up and show us the inside of the casting.
  const foot = solidBox(1.05, 0.14, 0.72, 16, 4, 12).translate(0, 0.06, 0);
  const fc = carveGeometry(foot, footN, { scale: 5, depth: 0.02, detail: 0.6 });
  paint(fc.geo, fc.sample, [0.04, 0.026, 0.018], [0.55, 0.37, 0.18], { curve: 1.4 });
  const footMesh = new THREE.Mesh(fc.geo, mat);
  footMesh.scale.setScalar(scale);

  const g = new THREE.Group();
  g.add(mesh, footMesh);

  // sit the ring so its lowest point is buried a little in the foot
  const box = new THREE.Box3().setFromObject(mesh);
  mesh.position.y = -box.min.y + 0.09 * scale;         // its weight settles into the plate
  const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
  mesh.position.x -= c.x;
  mesh.position.z -= c.z;

  return g;
}

/* ------------------------------------------------------------ the marble ---- */
//
// A figure boiled down until only the turn of the body is left: a shaft that
// twists as it rises, wrapped in folds that read as drapery from across a room,
// standing on a block that was never finished.

function marbleFigure(seed, scale) {
  const rnd = mulberry32(seed);
  const n = field(seed + 5);
  const folds = 6 + Math.floor(rnd() * 4);
  const spin = 2.0 + rnd() * 1.3;                       // the contrapposto twist
  const ph = rnd() * 6.28;
  const armAng = rnd() * 6.28;                          // where the folded arm sits

  const H = 1.5;

  // 'w' runs from a rim buried under the block to a closed crown. Nothing is
  // open, so no black backfaces anywhere.
  const geo = sheet(96, 170, (u, w, out) => {
    const t = u * Math.PI * 2;
    const y = w;

    // the profile: hips, a drawn-in waist, a shoulder, and a head abstracted
    // away to almost nothing
    const hip = 0.27 * (1 - smoothstep(0.0, 0.5, y) * 0.42);
    const waist = -0.075 * Math.exp(-Math.pow((y - 0.48) / 0.12, 2));
    const shoulder = 0.07 * Math.exp(-Math.pow((y - 0.72) / 0.1, 2));
    // the crown is drawn right off — a figure that ends in nothing, not a head
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(smoothstep(0.7, 1.0, y), 1.7)));
    let r = (hip + waist + shoulder) * cap;

    // the pose turns as it rises, so the drapery winds round the body
    const a = t + spin * y + ph;

    // drapery: sharp ridges, deep grooves. Cut low and let the block eat them.
    const fold = Math.pow(Math.abs(Math.sin(a * folds * 0.5)), 0.3);
    r += 0.05 * fold * cap * smoothstep(0.05, 0.35, y);

    // one asymmetric mass: an arm folded across the chest, so it is a figure and
    // not a lathe turning
    const da = Math.atan2(Math.sin(a - armAng), Math.cos(a - armAng));
    r += 0.085 * Math.exp(-Math.pow(da / 0.8, 2) - Math.pow((y - 0.58) / 0.16, 2));

    // the axis itself leans and drifts — the weight is on one leg
    // it grows OUT of the block rather than sitting on it like a hat: draw the
    // very bottom in to a tenon that the block swallows
    r *= lerp(0.72, 1, smoothstep(0.0, 0.12, y));

    const ax = 0.11 * Math.sin(y * 2.2 + ph) - 0.035;
    const az = 0.08 * Math.sin(y * 1.6 + ph * 0.5);

    out.set(Math.cos(a) * r + ax * y, y * H - 0.06, Math.sin(a) * r * 0.86 + az * y);
  });

  const { geo: carved, sample } = carveGeometry(geo, n, {
    scale: 3.4,
    depth: 0.026,
    detail: 0.8,
    amount: (x, y) => 0.35 + 0.55 * smoothstep(0.0, 0.9, y),
  });
  // marble: barely any colour, but the hollows go cool and grey-blue
  paint(carved, sample, [0.62, 0.625, 0.65], [0.98, 0.975, 0.955], { curve: 1.1 });

  const stone = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(carved, stone);

  // the unworked block it grew out of
  // The block it stands on: a closed box, roughed over by the same carve, so it
  // reads as hewn stone that was never finished. Closed = no black backfaces.
  const bn = field(seed + 88);
  const blockGeo = solidBox(0.78, 0.46, 0.72, 16, 10, 16).translate(0, 0.22, 0);
  const bc = carveGeometry(blockGeo, bn, { scale: 4.5, depth: 0.035, detail: 1.0 });
  paint(bc.geo, bc.sample, [0.42, 0.42, 0.44], [0.84, 0.835, 0.82], { curve: 1.2 });
  const block = new THREE.Mesh(bc.geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.78, metalness: 0,
  }));

  // sunk far enough that the flare at the foot of the shaft is INSIDE the block:
  // any of it left proud reads as an overhanging lip with a hollow under it
  mesh.position.y = 0.28;
  const g = new THREE.Group();
  g.add(block, mesh);
  g.scale.setScalar(scale);
  return g;
}

/* ------------------------------------------------------------ the mobile ---- */
//
// Hangs from y = 0 and falls away below. Arms are drawn as curves, not straight
// rods — a wire under load sags — and every disc is a leaf on a balanced tree.

function mobile(seed, scale, palette) {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();

  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.5, metalness: 0.6 });
  // a plate: unit radius in x/z, thin in y, so it lies FLAT and we scale x/z
  const discGeo = new THREE.CylinderGeometry(1, 1, 0.008, 32);
  const colours = palette ?? [0xd8322c, 0xf0c020, 0x1c1c1e, 0x2a5fa8, 0xf2efe6, 0xe4702a];
  const mats = colours.map((c) => new THREE.MeshStandardMaterial({
    color: c, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide,
  }));

  // one drop-wire geometry, stretched per use
  const dropGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
  dropGeo.translate(0, -0.5, 0);           // hangs from its own origin

  const drop = (parent, x, z, len) => {
    const m = new THREE.Mesh(dropGeo, wireMat);
    m.position.set(x, 0, z);
    m.scale.y = len;
    parent.add(m);
  };

  /** A sagging arm from -left to +right, pivoting at the origin. */
  function arm(parent, left, right, sag) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = lerp(-left, right, t);
      const d = Math.abs(x) / Math.max(left, right);
      pts.push(new THREE.Vector3(x, -sag * d * d, 0));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.007, 5, false),
      wireMat
    );
    parent.add(tube);
    return { ly: -sag, ry: -sag };
  }

  function branch(parent, depth, span) {
    if (depth === 0) {
      const r = 0.07 + rnd() * 0.11;
      const d = new THREE.Mesh(discGeo, mats[Math.floor(rnd() * mats.length)]);
      d.scale.set(r, 1, r * (0.8 + rnd() * 0.4));       // some are lozenges, not coins
      d.position.y = -0.012;
      d.rotation.set(0.12 + rnd() * 0.16, rnd() * Math.PI, 0.1 + rnd() * 0.14);
      parent.add(d);
      return;
    }
    const left = span * (0.34 + rnd() * 0.3);
    const right = span - left * 0.55;
    const sag = span * 0.1;
    const ends = arm(parent, left, right, sag);

    // the two children hang at different depths and turn away from each other,
    // which is what keeps a real mobile from tangling
    let side = 0;
    for (const [x, y] of [[-left, ends.ly], [right, ends.ry]]) {
      const len = 0.14 + rnd() * 0.14 + side * 0.14;
      const m = new THREE.Mesh(dropGeo, wireMat);
      m.position.set(x, y, 0);
      m.scale.y = len;
      parent.add(m);

      const child = new THREE.Group();
      child.position.set(x, y - len, 0);
      child.rotation.y = (side ? 1 : -1) * (0.9 + rnd() * 0.9);
      parent.add(child);
      branch(child, depth - 1, span * (0.44 + rnd() * 0.16));
      side++;
    }
  }

  // the wire down from the ceiling
  const top = new THREE.Group();
  const stemLen = 0.5;
  drop(g, 0, 0, stemLen);
  top.position.y = -stemLen;
  g.add(top);
  branch(top, 3, 0.85);

  g.scale.setScalar(scale);
  return g;
}

/* --------------------------------------------------------------- exports ---- */

/**
 * @param {object} opts { kind: 'torus'|'marble'|'mobile', seed, scale, palette }
 * @returns {THREE.Group} standing kinds sit on y = 0; 'mobile' HANGS from y = 0
 *                        downward (origin at the ceiling fixing).
 */
export function build(opts = {}) {
  const kindFromUrl =
    typeof location !== 'undefined' ? new URLSearchParams(location.search).get('kind') : null;
  const { kind = kindFromUrl || 'torus', seed = 7, scale = 1, palette = null } = opts;

  let g;
  if (kind === 'mobile') {
    g = mobile(seed, scale * 1.3, palette);
    g.userData.hangs = true;                   // origin at the ceiling, hangs in -y
    g.userData.footprint = [2.3, 2.4, 1.5];
  } else if (kind === 'marble') {
    g = marbleFigure(seed, scale);
    g.userData.footprint = [0.7, 1.9, 0.7];
  } else {
    g = bronze(seed, scale * 0.92);
    g.userData.footprint = [1.35, 1.6, 0.9];
  }
  g.userData.kind = kind;

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
