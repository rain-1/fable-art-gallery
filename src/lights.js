// A light pool.
//
// Fifty-one rooms, each wanting a few lamps, means several hundred lights — and
// three.js compiles every light in the scene into every shader, so the fragment
// uniform count blows past the driver limit and the tab dies.
//
// Instead the building registers *light anchors* (where a lamp would be, and
// what it would be like), and we keep a small fixed pool of real lights that
// follow the visitor from room to room. The count never changes, so the shaders
// compile once. The glowing panels on the ceilings are just emissive geometry —
// they cost nothing and they are what you actually see.

import * as THREE from 'three';

// Enough that a room's own fittings are all lit at once, few enough that the
// shader uniform budget is never in danger. Every extra light here is compiled
// into every material in the scene, so these numbers are not free.
const POINTS = 12;
const SPOTS = 6;

export class LightPool {
  constructor(scene) {
    this.scene = scene;
    this.anchors = [];
    this.spotAnchors = [];
    this.frame = 0;

    this.points = [];
    for (let i = 0; i < POINTS; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 20, 2);
      l.position.set(0, -1000, 0);
      scene.add(l);
      this.points.push(l);
    }

    this.spots = [];
    for (let i = 0; i < SPOTS; i++) {
      const s = new THREE.SpotLight(0xffffff, 0, 26, 0.8, 0.7, 1.4);
      s.position.set(0, -1000, 0);
      s.target.position.set(0, -1001, 0);
      scene.add(s);
      scene.add(s.target);
      this.spots.push(s);
    }
  }

  /** A lamp that would live here. */
  point(x, y, z, colour, intensity, distance = 22) {
    this.anchors.push({
      pos: new THREE.Vector3(x, y, z),
      colour: new THREE.Color(colour),
      intensity,
      distance,
    });
  }

  /** A light that rakes a wall. */
  spot(x, y, z, tx, ty, tz, colour, intensity, angle = 0.8, penumbra = 0.7, distance = 26) {
    this.spotAnchors.push({
      pos: new THREE.Vector3(x, y, z),
      target: new THREE.Vector3(tx, ty, tz),
      colour: new THREE.Color(colour),
      intensity,
      angle,
      penumbra,
      distance,
    });
  }

  /** Hand the real lights to whichever anchors are nearest the visitor. */
  update(eye) {
    if (this.frame++ % 8 !== 0) return;

    const near = (list) =>
      list
        .map((a) => ({ a, d: a.pos.distanceToSquared(eye) }))
        .sort((p, q) => p.d - q.d);

    const pts = near(this.anchors);
    for (let i = 0; i < this.points.length; i++) {
      const l = this.points[i];
      const hit = pts[i];
      // don't bother lighting a lamp we are nowhere near
      if (!hit || hit.d > 60 * 60) {
        l.intensity = 0;
        l.position.set(0, -1000, 0);
        continue;
      }
      const { a } = hit;
      l.position.copy(a.pos);
      l.color.copy(a.colour);
      l.intensity = a.intensity;
      l.distance = a.distance;
    }

    const sps = near(this.spotAnchors);
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      const hit = sps[i];
      if (!hit || hit.d > 45 * 45) {
        s.intensity = 0;
        s.position.set(0, -1000, 0);
        continue;
      }
      const { a } = hit;
      s.position.copy(a.pos);
      s.target.position.copy(a.target);
      s.color.copy(a.colour);
      s.intensity = a.intensity;
      s.angle = a.angle;
      s.penumbra = a.penumbra;
      s.distance = a.distance;
    }
  }
}
