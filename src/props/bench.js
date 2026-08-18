// The gallery bench: a slab of stone on two blades. Somewhere to sit and look
// at one picture for a long time.

import * as THREE from 'three';
import { marble } from '../textures.js';

export const meta = {
  name: 'Gallery Bench',
  footprint: [2.4, 0.46, 0.62],
  solid: true,
};

export function build(opts = {}) {
  const { length = 2.4, dark = false, seed = 12 } = opts;

  const maps = marble({
    seed,
    base: dark ? [0.17, 0.17, 0.19] : [0.9, 0.89, 0.86],
    vein: dark ? [0.3, 0.31, 0.35] : [0.55, 0.55, 0.58],
    scale: 1.6,
    repeat: [2, 1],
    key: dark ? 'bench-dark' : 'bench-light',
  });
  const stone = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.38,
    metalness: 0.04,
  });

  const g = new THREE.Group();
  const seatH = 0.44;
  const seatT = 0.075;
  const depth = 0.6;

  const seat = new THREE.Mesh(new THREE.BoxGeometry(length, seatT, depth), stone);
  seat.position.y = seatH;
  g.add(seat);

  // a shallow chamfer under the slab reads as a worked edge, not a plank
  const under = new THREE.Mesh(
    new THREE.BoxGeometry(length - 0.06, 0.03, depth - 0.06),
    stone
  );
  under.position.y = seatH - seatT / 2 - 0.014;
  g.add(under);

  // two blade legs, set in from the ends
  const legGeo = new THREE.BoxGeometry(0.07, seatH - seatT / 2, depth - 0.14);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, stone);
    leg.position.set((s * length) / 2 - s * 0.34, (seatH - seatT / 2) / 2, 0);
    g.add(leg);
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
