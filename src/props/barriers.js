// Barriers: the polite distance between a visitor and a painting.
//
//   kind: 'stanchion' — one brass post on a weighted base (default)
//   kind: 'rope'      — two posts joined by a velvet rope hanging in a true catenary
//   kind: 'floorline' — a flush brass strip in the floor, for galleries too modern for rope
//
// The rope is the point: y = a·cosh(x/a) is the shape a heavy chain takes under
// gravity. A quadratic looks close but hangs wrong at the ends — too eager to
// leave the hook. So we solve for the catenary constant that gives the sag we
// want, sample it, and sweep a tube along it.

import * as THREE from 'three';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Barriers (stanchion / rope / floorline)',
  footprint: [0.36, 1.0, 0.36],
  solid: true,
};

const POST_H = 0.98; // top of the post, under the finial
const HOOK_Y = 0.86; // where the rope actually hangs from
const HOOK_R = 0.045; // hook ring radius — the rope end sits on its underside

// ---------------------------------------------------------------- materials

function materials(opts) {
  const chrome = opts.chrome === true;
  const brass = new THREE.MeshStandardMaterial({
    color: chrome ? 0xc8ccd2 : 0xb98b3c,
    roughness: chrome ? 0.16 : 0.3,
    metalness: 1.0,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: chrome ? 0x2e3136 : 0x2b2521,
    roughness: 0.55,
    metalness: 0.7,
  });
  // Velvet: rough enough that it never catches a highlight, and never metal.
  const velvet = new THREE.MeshStandardMaterial({
    color: opts.ropeColour ?? 0x59101c,
    roughness: 0.98,
    metalness: 0.0,
    // Velvet is lit by its own nap as much as by the room: a whisper of
    // self-colour keeps the shadowed side from going to flat black.
    emissive: 0x1a0409,
    emissiveIntensity: 1,
  });
  return { brass, darkMetal, velvet };
}

// ---------------------------------------------------------------- the post

// One stanchion, built about its own origin at floor level.
function stanchion(mats, rng) {
  const g = new THREE.Group();

  // Weighted base: a heavy disc with a bevelled skirt, so it doesn't look like
  // a post someone stuck in the floor.
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.18, 0.028, 28),
    mats.darkMetal
  );
  foot.position.y = 0.014;
  g.add(foot);

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.17, 0.052, 28),
    mats.brass
  );
  skirt.position.y = 0.028 + 0.026;
  g.add(skirt);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.062, 0.05, 20),
    mats.brass
  );
  collar.position.y = 0.1;
  g.add(collar);

  // The shaft: very slightly tapered. A dead-parallel tube reads as pipe.
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.026, POST_H - 0.12, 18),
    mats.brass
  );
  shaft.position.y = 0.12 + (POST_H - 0.12) / 2;
  g.add(shaft);

  // A bead partway up — the detail that makes it museum rather than airport.
  const bead = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 8, 18), mats.brass);
  bead.rotation.x = Math.PI / 2;
  bead.position.y = HOOK_Y - 0.1;
  g.add(bead);

  // Finial: ball on a small neck.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.03, 16), mats.brass);
  neck.position.y = POST_H + 0.015;
  g.add(neck);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), mats.brass);
  ball.position.y = POST_H + 0.06;
  g.add(ball);

  // Two rope hooks, facing along ±X, at HOOK_Y. Open rings: the rope end drops
  // through and rests in the bottom of the loop.
  const hookGeo = new THREE.TorusGeometry(HOOK_R, 0.006, 8, 20, Math.PI * 1.55);
  for (const s of [-1, 1]) {
    const hook = new THREE.Mesh(hookGeo, mats.brass);
    hook.position.set(s * 0.022, HOOK_Y, 0);
    hook.rotation.y = Math.PI / 2; // ring lies in the XY plane, facing sideways
    hook.rotation.z = s > 0 ? -Math.PI * 0.28 : Math.PI + Math.PI * 0.28;
    hook.scale.x = s;
    g.add(hook);
  }

  // A hair of rotation so a row of them isn't machine-perfect.
  g.rotation.y = (rng() - 0.5) * 0.05;
  return g;
}

// ---------------------------------------------------------------- catenary

// Solve a in  sag = a·(cosh(S/2a) − 1)  for a given span S and sag. Monotone
// decreasing in a, so bisect. Small a = deep sag; large a = nearly straight.
function catenaryConstant(span, sag) {
  const f = (a) => a * (Math.cosh(span / (2 * a)) - 1) - sag;
  let lo = 1e-3;
  let hi = 100;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// Points of a catenary from (−S/2, y0) to (+S/2, y0), dipping `sag` below y0.
function catenaryPoints(span, sag, y0, segments) {
  const a = catenaryConstant(span, sag);
  const top = a * Math.cosh(span / (2 * a));
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const x = -span / 2 + (span * i) / segments;
    // a·cosh(x/a) − top is 0 at the ends and −sag at the middle.
    pts.push(new THREE.Vector3(x, y0 + a * Math.cosh(x / a) - top, 0));
  }
  return pts;
}

// ---------------------------------------------------------------- kinds

function buildRope(opts, mats, rng) {
  const g = new THREE.Group();
  const span = opts.span ?? 2.4;

  for (const s of [-1, 1]) {
    const post = stanchion(mats, rng);
    post.position.x = (s * span) / 2;
    g.add(post);
  }

  // The rope hangs from the *underside* of each hook ring, and a real velvet
  // rope is slack — about a fifth of its span. Clamp so a 6m span doesn't drag.
  const y0 = HOOK_Y - HOOK_R * 0.75;
  const sag = Math.min(span * 0.2, y0 - 0.3);
  const rSpan = span - 0.05; // ends tuck just inside the hooks

  const pts = catenaryPoints(rSpan, sag, y0, 40);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const rope = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 72, 0.023, 10, false),
    mats.velvet
  );
  g.add(rope);

  // Brass ferrules where the rope is clamped into its end fittings, plus a snap
  // hook stub reaching up into the ring — this is what makes the join read.
  for (const s of [-1, 1]) {
    const end = s < 0 ? pts[0] : pts[pts.length - 1];
    const tan = curve.getTangentAt(s < 0 ? 0.02 : 0.98);

    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.022, 0.075, 14),
      mats.brass
    );
    ferrule.position.copy(end).addScaledVector(tan, s < 0 ? 0.03 : -0.03);
    ferrule.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.clone().normalize());
    g.add(ferrule);

    const clip = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.005, 6, 14),
      mats.brass
    );
    clip.position.set(end.x + s * 0.012, HOOK_Y - HOOK_R * 0.55, 0);
    clip.rotation.y = Math.PI / 2;
    g.add(clip);
  }

  return g;
}

function buildFloorline(opts, mats) {
  const g = new THREE.Group();
  const span = opts.span ?? 2.4;

  // A brass strip set into the floor: 4mm proud, with a darker recess line
  // either side so it reads as inlaid rather than glued on.
  const strip = new THREE.Mesh(new THREE.BoxGeometry(span, 0.006, 0.032), mats.brass);
  strip.position.y = 0.003;
  g.add(strip);

  const recess = new THREE.Mesh(new THREE.BoxGeometry(span, 0.002, 0.06), mats.darkMetal);
  recess.position.y = 0.001;
  g.add(recess);

  // Two flush studs mark the ends — the bit a visitor's eye actually catches.
  const studGeo = new THREE.CylinderGeometry(0.028, 0.03, 0.009, 18);
  for (const s of [-1, 1]) {
    const stud = new THREE.Mesh(studGeo, mats.brass);
    stud.position.set((s * span) / 2, 0.0045, 0);
    g.add(stud);
  }

  return g;
}

// ---------------------------------------------------------------- build

export function build(opts = {}) {
  const { kind = 'stanchion', seed = 7 } = opts;
  const rng = mulberry32(seed);
  const mats = materials(opts);

  let g;
  if (kind === 'rope') g = buildRope(opts, mats, rng);
  else if (kind === 'floorline') g = buildFloorline(opts, mats);
  else g = stanchion(mats, rng);

  g.userData.footprint =
    kind === 'rope'
      ? [(opts.span ?? 2.4) + 0.36, 1.05, 0.36]
      : kind === 'floorline'
        ? [(opts.span ?? 2.4), 0.01, 0.06]
        : [0.36, 1.05, 0.36];
  g.userData.solid = kind !== 'floorline';

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
