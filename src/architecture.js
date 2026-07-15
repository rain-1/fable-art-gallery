// Rooms, walls, doorways, columns. Everything is built from boxes and returns
// its own collision volumes, so the world stays walkable however it grows.

import * as THREE from 'three';

export const WALL_T = 0.35; // wall thickness

/** Axis-aligned box collider. */
export class Collider {
  constructor(min, max) {
    this.min = min;
    this.max = max;
  }
}

export class Builder {
  constructor(scene, lights) {
    this.scene = scene;
    this.lights = lights; // the LightPool: rooms register lamps, they don't own them
    this.colliders = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    // Everything built between beginRoom() and endRoom() goes into that room's
    // own node, so the whole room can be switched off in one flag when you are
    // nowhere near it. Fifty-one rooms all drawing at once is what makes this
    // CPU-bound; culling by room is the single biggest win available.
    this.current = this.group;
  }

  beginRoom(name = '') {
    const node = new THREE.Group();
    node.name = name;
    this.group.add(node);
    this.current = node;
    return node;
  }

  endRoom() {
    const node = this.current;
    this.current = this.group;
    return node;
  }

  /** Build into an existing room node (used when dressing a room after the fact). */
  into(node, fn) {
    const prev = this.current;
    this.current = node ?? this.group;
    try {
      return fn();
    } finally {
      this.current = prev;
    }
  }

  add(mesh) {
    this.current.add(mesh);
    return mesh;
  }

  /** A solid box that you cannot walk through. */
  box(w, h, d, x, y, z, material, { solid = true, receive = true, cast = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    this.add(m);
    if (solid) {
      this.colliders.push(
        new Collider(
          new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2),
          new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)
        )
      );
    }
    return m;
  }

  /**
   * A wall running along an axis, optionally with a doorway punched through it.
   * `axis` is 'x' or 'z'; the wall is centred at (cx, cz) and `len` long.
   */
  wall(axis, cx, cz, len, height, material, door = null, opts = {}) {
    const t = opts.thickness ?? WALL_T;
    const meshes = [];
    const along = axis === 'x' ? 'x' : 'z';

    if (!door) {
      const w = along === 'x' ? len : t;
      const d = along === 'x' ? t : len;
      meshes.push(this.box(w, height, d, cx, height / 2, cz, material, opts));
      return meshes;
    }

    // door = { at: offset along the wall from its centre, width, height }
    const dw = door.width ?? 3.2;
    const dh = door.height ?? 3.0;
    const at = door.at ?? 0;
    const half = len / 2;
    const leftLen = half + at - dw / 2;
    const rightLen = half - at - dw / 2;
    const centre = along === 'x' ? cx : cz;

    if (leftLen > 0.01) {
      const c = centre - half + leftLen / 2;
      const w = along === 'x' ? leftLen : t;
      const d = along === 'x' ? t : leftLen;
      meshes.push(
        this.box(
          w, height, d,
          along === 'x' ? c : cx,
          height / 2,
          along === 'x' ? cz : c,
          material, opts
        )
      );
    }
    if (rightLen > 0.01) {
      const c = centre + half - rightLen / 2;
      const w = along === 'x' ? rightLen : t;
      const d = along === 'x' ? t : rightLen;
      meshes.push(
        this.box(
          w, height, d,
          along === 'x' ? c : cx,
          height / 2,
          along === 'x' ? cz : c,
          material, opts
        )
      );
    }
    // lintel above the opening
    if (height - dh > 0.01) {
      const lw = along === 'x' ? dw : t;
      const ld = along === 'x' ? t : dw;
      meshes.push(
        this.box(
          lw, height - dh, ld,
          along === 'x' ? centre + at : cx,
          dh + (height - dh) / 2,
          along === 'x' ? cz : centre + at,
          material, opts
        )
      );
    }
    return meshes;
  }

  floor(w, d, x, z, material, y = 0) {
    const g = new THREE.PlaneGeometry(w, d, 1, 1);
    const m = new THREE.Mesh(g, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.add(m);
    return m;
  }

  ceiling(w, d, x, z, y, material) {
    const g = new THREE.PlaneGeometry(w, d, 1, 1);
    const m = new THREE.Mesh(g, material);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.add(m);
    return m;
  }

  /** Classical column: base, shaft with a subtle entasis, capital. */
  column(x, z, height, radius, material, { fluted = true, solid = true } = {}) {
    const g = new THREE.Group();

    const baseH = radius * 0.55;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.28, radius * 1.38, baseH, 24),
      material
    );
    base.position.y = baseH / 2;
    g.add(base);

    const shaftH = height - baseH * 2.2;
    // entasis: the shaft swells slightly and tapers to 82% at the neck
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius, shaftH, fluted ? 28 : 20, 1),
      material
    );
    shaft.position.y = baseH + shaftH / 2;
    g.add(shaft);

    const capH = baseH * 1.2;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.35, radius * 0.85, capH, 24),
      material
    );
    cap.position.y = baseH + shaftH + capH / 2;
    g.add(cap);

    const abacus = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.9, radius * 0.3, radius * 2.9),
      material
    );
    abacus.position.y = baseH + shaftH + capH + radius * 0.15;
    g.add(abacus);

    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    g.position.set(x, 0, z);
    this.add(g);

    if (solid) {
      const r = radius * 1.2;
      this.colliders.push(
        new Collider(
          new THREE.Vector3(x - r, 0, z - r),
          new THREE.Vector3(x + r, height, z + r)
        )
      );
    }
    return g;
  }

  /** A simple moulding / cornice band run along a rectangle's perimeter. */
  cornice(w, d, x, z, y, material, depth = 0.22, height = 0.28) {
    const mk = (bw, bd, bx, bz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, height, bd), material);
      m.position.set(bx, y, bz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.add(m);
    };
    mk(w, depth, x, z - d / 2 + depth / 2);
    mk(w, depth, x, z + d / 2 - depth / 2);
    mk(depth, d, x - w / 2 + depth / 2, z);
    mk(depth, d, x + w / 2 - depth / 2, z);
  }

  /** Skirting board / plinth line where wall meets floor. */
  skirting(w, d, x, z, material, height = 0.16) {
    this.cornice(w, d, x, z, height / 2, material, 0.08, height);
  }

  /** A bench you can sit and look from — every gallery needs somewhere to sit. */
  bench(x, z, rot, material, len = 2.4) {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.55), material);
    seat.position.y = 0.45;
    g.add(seat);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.45), material);
      leg.position.set((s * len) / 2 - s * 0.2, 0.225, 0);
      g.add(leg);
    }
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    this.add(g);
    this.colliders.push(
      new Collider(
        new THREE.Vector3(x - len / 2, 0, z - 0.4),
        new THREE.Vector3(x + len / 2, 0.5, z + 0.4)
      )
    );
    return g;
  }
}

/**
 * Where a piece of art can hang: a run of clear wall.
 *   origin  — world point at the run's start
 *   dir     — unit vector along the wall
 *   normal  — unit vector out of the wall, into the room
 *   length  — metres of usable wall
 */
export function wallRun(origin, dir, normal, length) {
  return { origin, dir, normal, length };
}
