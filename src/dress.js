// Dressing the rooms.
//
// The architecture and the art are generated; this is what stops the result
// feeling like a warehouse with pictures in it. Each wing gets furniture that
// belongs to it — the Atelier gets its plan chest and its globe, the print room
// gets its vitrine, the Long Room gets a bench to sit and look from.
//
// Props declare where their lamps should be; we forward those to the light pool
// so a hanging lantern actually lights the room it hangs in.

import * as THREE from 'three';
import { Collider } from './architecture.js';

/**
 * Place a prop in the world.
 *
 * @param builder  the Builder (owns the scene group and the colliders)
 * @param prop     a module from props/ — { meta, build }
 * @param opts     { x, z, y, rot, solid, ...passed through to prop.build }
 */
export function place(builder, prop, opts = {}) {
  const { x = 0, z = 0, y = 0, rot = 0, ...buildOpts } = opts;

  const g = prop.build(buildOpts);
  g.position.set(x, y, z);
  g.rotation.y = rot;
  builder.add(g);
  g.updateMatrixWorld(true);

  // hand the prop's declared lamps to the pool, in world space
  for (const lamp of g.userData.lamps ?? []) {
    const world = new THREE.Vector3(...lamp.pos).applyMatrix4(g.matrixWorld);
    builder.lights.point(
      world.x,
      world.y,
      world.z,
      lamp.colour ?? 0xffb765,
      lamp.intensity ?? 20,
      lamp.distance ?? 12
    );
  }

  // collide with the prop's own footprint, unless it's something you walk on
  const solid = opts.solid ?? prop.meta?.solid ?? true;
  if (solid) {
    const box = new THREE.Box3().setFromObject(g);
    // a prop that hangs from the ceiling shouldn't block the floor beneath it
    if (box.min.y < 1.9) {
      builder.colliders.push(new Collider(box.min.clone(), box.max.clone()));
    }
  }
  return g;
}

/**
 * The rotunda is the first thing anyone sees, so it gets the best of everything:
 * a chandelier under the oculus, a bronze on the axis, a welcome desk, and the
 * telephone booth in the corner that makes a building feel like an institution
 * someone actually works in.
 */
export function dressRotunda(builder, props, R = 15, H = 13) {
  const has = (k) => props[k] != null;

  if (has('lighting')) {
    place(builder, props.lighting, { kind: 'chandelier', x: 0, z: 0, y: H - 0.1 });
  }

  // the bronze, off-axis so it doesn't block the sight-line to any door
  if (has('sculpture')) {
    place(builder, props.sculpture, { kind: 'torus', x: -5.6, z: -5.6, seed: 3 });
    place(builder, props.sculpture, { kind: 'marble', x: 5.6, z: -5.6, seed: 11 });
  }

  // the welcome desk, facing the way you came in
  if (has('foyer')) {
    place(builder, props.foyer, { kind: 'desk', x: 6.2, z: 7.4, rot: -0.55 });
    place(builder, props.foyer, { kind: 'kiosk', x: -6.4, z: 7.6, rot: 0.5 });
  }

  // the telephone booth, in the corner, quietly
  if (has('telephone')) {
    place(builder, props.telephone, { kind: 'booth', x: -R + 2.2, z: R - 2.4, rot: -0.8 });
  }

  if (has('seating')) {
    place(builder, props.seating, { kind: 'armchair', x: 6.8, z: -7.2, rot: 2.5 });
  }

  if (has('plants')) {
    place(builder, props.plants, { kind: 'palm', x: R - 2.4, z: R - 2.6, seed: 21 });
    place(builder, props.plants, { kind: 'fig', x: -R + 2.6, z: -R + 2.6, seed: 17 });
  }

  if (has('bench')) {
    for (const [x, z, rot] of [
      [-8.5, 2.0, Math.PI / 2],
      [8.5, 2.0, Math.PI / 2],
    ]) {
      place(builder, props.bench, { x, z, rot, length: 2.6 });
    }
  }

  if (has('fittings')) {
    // the clock, high on the wall above the door you came in by
    place(builder, props.fittings, { kind: 'clock', x: 0, z: R - 0.2, y: 8.2, rot: Math.PI });
  }
}

/** Evenly spaced points down the long axis of a room, inset from the walls. */
function alcoves(room, count, inset = 2.2, axis = 'z') {
  const out = [];
  const span = (axis === 'z' ? room.d : room.w) - inset * 2;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const off = -span / 2 + t * span;
    out.push(
      axis === 'z'
        ? { x: room.centre.x, z: room.centre.z + off }
        : { x: room.centre.x + off, z: room.centre.z }
    );
  }
  return out;
}

/**
 * Furnish one room. `props` is the registry (see props/index.js); anything
 * missing from it is simply skipped, so the gallery still stands if a prop
 * fails to load.
 */
export function dressRoom(builder, room, zone, props, rng) {
  const has = (k) => props[k] != null;
  const { centre: c, w, d, height } = room;
  const halfW = w / 2;
  const halfD = d / 2;

  // corners, pulled in off the walls — where plants and stanchions want to be
  const corners = [
    [c.x - halfW + 1.5, c.z - halfD + 1.5],
    [c.x + halfW - 1.5, c.z - halfD + 1.5],
    [c.x - halfW + 1.5, c.z + halfD - 1.5],
    [c.x + halfW - 1.5, c.z + halfD - 1.5],
  ];

  switch (zone.theme) {
    // ------------------------------------------------ Clair de Ligne: spare
    case 'line': {
      // a white room wants very little in it. A bench to sit at, a plant, and
      // a rope keeping you off the drawings.
      if (has('seating')) {
        place(builder, props.seating, {
          kind: 'sidetable',
          x: c.x + halfW - 2.0,
          z: c.z,
          rot: Math.PI / 2,
        });
      }
      if (has('plants')) {
        place(builder, props.plants, { kind: 'fig', x: corners[0][0], z: corners[0][1], seed: 3 });
        place(builder, props.plants, { kind: 'olive', x: corners[3][0], z: corners[3][1], seed: 9 });
      }
      if (has('rugs')) {
        place(builder, props.rugs, { kind: 'sisal', x: c.x, z: c.z, size: [3.4, 2.4] });
      }
      if (has('lighting')) {
        for (const p of alcoves(room, 2, 4)) {
          place(builder, props.lighting, { kind: 'pendant', x: p.x, z: p.z, y: height - 0.05 });
        }
      }
      break;
    }

    // ----------------------------------- the Atelier: a working chart room
    case 'atelier': {
      if (has('instruments')) {
        place(builder, props.instruments, {
          kind: 'globe',
          x: c.x - halfW + 2.4,
          z: c.z + halfD - 2.6,
          seed: 7,
        });
        place(builder, props.instruments, {
          kind: 'orrery',
          x: c.x + halfW - 2.4,
          z: c.z + halfD - 2.6,
        });
      }
      if (has('studio')) {
        place(builder, props.studio, {
          kind: 'plancabinet',
          x: c.x - halfW + 1.2,
          z: c.z,
          rot: Math.PI / 2,
        });
        place(builder, props.studio, {
          kind: 'easel',
          canvas: true,
          x: c.x + halfW - 2.2,
          z: c.z - halfD + 3.0,
          rot: -0.7,
        });
      }
      if (has('seating')) {
        place(builder, props.seating, {
          kind: 'armchair',
          x: c.x + 3.2,
          z: c.z + 2.4,
          rot: -2.3,
        });
        place(builder, props.seating, {
          kind: 'sidetable',
          x: c.x + 4.6,
          z: c.z + 3.4,
        });
      }
      if (has('rugs')) {
        place(builder, props.rugs, { kind: 'persian', x: c.x + 3.4, z: c.z + 2.6, seed: 4 });
      }
      if (has('lighting')) {
        // the four hanging lanterns of the chart room
        for (const [lx, lz] of [
          [c.x - w / 4, c.z - d / 4],
          [c.x + w / 4, c.z - d / 4],
          [c.x - w / 4, c.z + d / 4],
          [c.x + w / 4, c.z + d / 4],
        ]) {
          place(builder, props.lighting, { kind: 'lantern', x: lx, z: lz, y: height - 0.05 });
        }
      }
      if (has('plants')) {
        place(builder, props.plants, { kind: 'palm', x: corners[1][0], z: corners[1][1], seed: 5 });
      }
      break;
    }

    // -------------------------------- Five a Day: a hard Constructivist room
    case 'eink': {
      // the works are 400×300 devices — one of them belongs in a case, as an object
      if (has('vitrine')) {
        place(builder, props.vitrine, {
          kind: 'case',
          deviceSlot: true,
          x: c.x,
          z: c.z,
        });
      }
      if (has('barriers')) {
        place(builder, props.barriers, {
          kind: 'floorline',
          x: c.x,
          z: c.z - halfD + 1.6,
          span: w - 3,
        });
      }
      if (has('fittings')) {
        place(builder, props.fittings, {
          kind: 'clock',
          x: c.x + halfW - 0.2,
          z: c.z,
          y: 3.4,
          rot: -Math.PI / 2,
        });
      }
      break;
    }

    // ------------------------------------- the Long Room: dark, and severe
    case 'math': {
      if (has('barriers')) {
        place(builder, props.barriers, {
          kind: 'rope',
          x: c.x,
          z: c.z - halfD + 2.2,
          span: 3.0,
        });
      }
      if (has('lighting')) {
        for (const p of alcoves(room, 2, 4.5)) {
          place(builder, props.lighting, { kind: 'pendant', x: p.x, z: p.z, y: height - 0.05 });
        }
      }
      if (has('plants') && rng() > 0.6) {
        place(builder, props.plants, {
          kind: 'olive',
          x: corners[2][0],
          z: corners[2][1],
          seed: Math.floor(rng() * 1000),
        });
      }
      break;
    }
  }
}
