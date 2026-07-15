// The building.
//
// A central rotunda with four doorways. Each doorway leads to a wing that was
// designed around the work it holds — different stone, different light,
// different ceiling height, different silence.
//
//                        Clair de Ligne  (north)
//                                |
//        Five a Day  (west) — rotunda — (east)  The Cartographer's Atelier
//                                |
//                        The Long Room  (south)
//
// Every wing sizes itself to the art it is handed. Add works and the rooms grow.

import * as THREE from 'three';
import { Builder, WALL_T } from './architecture.js';
import { marble, plaster, wood, stoneFloor, brushed, glowSprite } from './textures.js';
import { hangWorks, roomRuns, countFits } from './hang.js';
import { buildWallText } from './labels.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- materials
function std(maps, opts = {}) {
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    ...opts,
  });
}

export function makePalettes() {
  return {
    rotunda: {
      floor: std(
        stoneFloor({
          seed: 4,
          tiles: 4,
          base: [0.88, 0.87, 0.84],
          checker: [0.28, 0.28, 0.3],
          vein: [0.6, 0.6, 0.63],
          grout: [0.6, 0.59, 0.57],
          repeat: [7, 7],
          key: 'rot-floor',
        }),
        { roughness: 0.35, metalness: 0.05, normalScale: new THREE.Vector2(0.5, 0.5) }
      ),
      wall: std(
        marble({
          seed: 12,
          base: [0.93, 0.92, 0.88],
          vein: [0.55, 0.55, 0.58],
          repeat: [3, 2],
          key: 'rot-wall',
        }),
        { roughness: 0.42, metalness: 0.03 }
      ),
      stone: std(
        marble({
          seed: 19,
          base: [0.95, 0.94, 0.91],
          vein: [0.62, 0.62, 0.64],
          scale: 2,
          key: 'rot-stone',
        }),
        { roughness: 0.38 }
      ),
      trim: new THREE.MeshStandardMaterial({
        color: 0xb99a5c,
        roughness: 0.35,
        metalness: 0.85,
      }),
    },

    // Clair de Ligne — a white room for line drawings. Cold northern daylight,
    // the walls almost the colour of paper.
    line: {
      floor: std(
        stoneFloor({
          seed: 8,
          tiles: 3,
          base: [0.9, 0.89, 0.87],
          vein: [0.72, 0.72, 0.74],
          grout: [0.74, 0.73, 0.71],
          repeat: [5, 9],
          key: 'cdl-floor',
        }),
        { roughness: 0.3, metalness: 0.02, normalScale: new THREE.Vector2(0.4, 0.4) }
      ),
      // not white: a warm paper-grey, so that drawings on white paper still read
      // as objects hanging on a wall rather than holes cut into it
      wall: std(
        plaster({ seed: 2, colour: [0.855, 0.845, 0.825], repeat: [3, 2], key: 'cdl-wall' }),
        { roughness: 0.94 }
      ),
      stone: std(marble({ seed: 3, scale: 2, key: 'cdl-stone' }), { roughness: 0.4 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: 0.6 }),
    },

    // The Atelier — a chart room. Oiled walnut, brass, lamplight, a green-black
    // ceiling with the unfinished constellation on it.
    atelier: {
      // Board flooring: long straight boards, not swirling burl. `rings` is what
      // makes wood read as timber rather than as marbled fluid — keep it low and
      // let the repeat do the work.
      floor: std(
        wood({
          seed: 31,
          light: [0.34, 0.23, 0.14],
          dark: [0.20, 0.13, 0.08],
          rings: 5,
          repeat: [3, 16],
          normalStrength: 0.12,
          key: 'atl-floor',
        }),
        { roughness: 0.55, metalness: 0.02, normalScale: new THREE.Vector2(0.25, 0.25) }
      ),
      // a deep sea-green: the colour of a chart room, and of the Cartographer's sea
      wall: std(
        plaster({ seed: 6, colour: [0.24, 0.29, 0.29], mottle: 0.022, repeat: [3, 2], key: 'atl-wall' }),
        { roughness: 0.95 }
      ),
      panel: std(
        wood({ seed: 17, light: [0.26, 0.16, 0.09], dark: [0.11, 0.06, 0.035], rings: 8, repeat: [3, 1], normalStrength: 0.2, key: 'atl-panel' }),
        { roughness: 0.5, normalScale: new THREE.Vector2(0.4, 0.4) }
      ),
      stone: std(wood({ seed: 22, rings: 30, key: 'atl-stone' }), { roughness: 0.5 }),
      trim: new THREE.MeshStandardMaterial({
        color: 0xc79a48,
        roughness: 0.3,
        metalness: 0.9,
      }),
    },

    // Five a Day — a Constructivist print room. Black, white, and one red.
    eink: {
      floor: std(
        stoneFloor({
          seed: 44,
          tiles: 2,
          base: [0.16, 0.16, 0.17],
          checker: [0.13, 0.13, 0.14],
          vein: [0.24, 0.24, 0.25],
          grout: [0.1, 0.1, 0.11],
          repeat: [6, 6],
          key: 'eink-floor',
        }),
        { roughness: 0.25, metalness: 0.1, normalScale: new THREE.Vector2(0.3, 0.3) }
      ),
      wall: std(
        plaster({ seed: 9, colour: [0.97, 0.97, 0.96], mottle: 0.012, repeat: [2, 1], key: 'eink-wall' }),
        { roughness: 0.97 }
      ),
      stone: std(plaster({ seed: 10, colour: [0.9, 0.9, 0.9], key: 'eink-stone' }), {
        roughness: 0.9,
      }),
      red: new THREE.MeshStandardMaterial({ color: 0xd91d1d, roughness: 0.7 }),
      black: new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.8 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.7 }),
    },

    // The Long Room — near-black, so that luminous mathematics is the only light
    // in it. Basalt underfoot; the walls disappear.
    math: {
      floor: std(
        stoneFloor({
          seed: 55,
          tiles: 3,
          base: [0.11, 0.11, 0.12],
          vein: [0.2, 0.21, 0.24],
          grout: [0.07, 0.07, 0.08],
          repeat: [8, 8],
          key: 'math-floor',
        }),
        { roughness: 0.4, metalness: 0.15, normalScale: new THREE.Vector2(0.5, 0.5) }
      ),
      wall: std(
        plaster({ seed: 14, colour: [0.115, 0.115, 0.125], mottle: 0.02, repeat: [4, 2], key: 'math-wall' }),
        { roughness: 0.96 }
      ),
      stone: std(
        marble({
          seed: 27,
          base: [0.14, 0.14, 0.16],
          vein: [0.32, 0.33, 0.38],
          repeat: [1, 2],
          key: 'math-stone',
        }),
        { roughness: 0.45, metalness: 0.1 }
      ),
      trim: new THREE.MeshStandardMaterial({
        color: 0x8b7a4e,
        roughness: 0.35,
        metalness: 0.85,
      }),
    },
  };
}

// ------------------------------------------------------------- hanging styles
export const STYLES = {
  line: {
    height: 1.5,
    heroHeight: 1.9,
    studyHeight: 1.0,
    gap: 1.35,
    maxWidth: 3.0,
    maxHeight: 2.4,
    frameColour: 0x24231f,
    frameWidth: 0.045,
    frameDepth: 0.045,
    matWidth: 0.12,
    matColour: 0xfbfaf6,
    roughness: 0.5,
    metalness: 0.1,
    glass: true,
  },
  atelier: {
    height: 1.9,
    heroHeight: 2.4,
    studyHeight: 1.2,
    gap: 1.25,
    centreY: 1.95, // clear of the wainscot
    maxWidth: 4.6,
    maxHeight: 2.9,
    frameColour: 0x8a6a34,
    frameWidth: 0.07,
    frameDepth: 0.06,
    matWidth: 0.0,
    roughness: 0.35,
    metalness: 0.7,
    glass: true,
    darkPlaque: true,
  },
  eink: {
    // the real screens are 400x300 on a desk — hung small, and lit like relics
    height: 0.86,
    heroHeight: 0.86,
    studyHeight: 0.86,
    gap: 1.15,
    maxWidth: 1.4,
    maxHeight: 1.1,
    frameColour: 0x1a1a1c,
    frameWidth: 0.05,
    frameDepth: 0.05,
    matWidth: 0.16,
    matColour: 0xffffff,
    roughness: 0.55,
    metalness: 0.2,
    glass: true,
    centreY: 1.55,
  },
  math: {
    height: 1.75,
    heroHeight: 2.75,
    studyHeight: 1.0,
    gap: 1.1,
    maxWidth: 4.4,
    maxHeight: 3.2,
    frameColour: 0x0e0e10,
    frameWidth: 0.05,
    frameDepth: 0.05,
    matWidth: 0.0,
    roughness: 0.7,
    metalness: 0.3,
    glass: false,
    darkPlaque: true,
  },
};

// ------------------------------------------------------------------- lighting
// Real lights come from the pool (see lights.js) — here we only place the
// glowing panel you can see and register where the lamp should be.

/** A ceiling light: a glowing panel, plus a lamp anchor behind it. */
function ceilingLight(b, x, y, z, colour, intensity, size = [3, 1], distance = 22) {
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(size[0], size[1]),
    new THREE.MeshBasicMaterial({ color: colour })
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(x, y - 0.02, z);
  b.add(panel);
  b.lights.point(x, y - 0.3, z, colour, intensity, distance);
}

/** A picture light: a warm spot raking down a wall. */
function wallWash(b, x, y, z, tx, ty, tz, colour, intensity, angle = 0.7, penumbra = 0.6) {
  b.lights.spot(x, y, z, tx, ty, tz, colour, intensity, angle, penumbra);
}

// ------------------------------------------------------------------- rotunda
export function buildRotunda(b, pal, portals) {
  const R = 15; // half-width of the square rotunda
  const H = 13;
  const p = pal.rotunda;

  b.floor(R * 2, R * 2, 0, 0, p.floor);

  // walls with four doorways
  const door = { width: 4.4, height: 5.2 };
  b.wall('x', 0, -R, R * 2, H, p.wall, { ...door, at: 0 }); // north
  b.wall('x', 0, R, R * 2, H, p.wall, { ...door, at: 0 }); // south
  b.wall('z', -R, 0, R * 2, H, p.wall, { ...door, at: 0 }); // west
  b.wall('z', R, 0, R * 2, H, p.wall, { ...door, at: 0 }); // east

  // a ring of columns holding an entablature, with an open oculus above
  const ring = 9.2;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    const x = Math.cos(a) * ring;
    const z = Math.sin(a) * ring;
    // leave the four sight-lines to the doors clear
    const towardsDoor = Math.min(
      Math.abs(Math.cos(a)),
      Math.abs(Math.sin(a))
    );
    if (towardsDoor < 0.12) continue;
    b.column(x, z, 8.4, 0.52, p.stone);
  }

  // entablature ring
  const ent = new THREE.Mesh(
    new THREE.TorusGeometry(ring + 0.1, 0.42, 8, 48),
    p.stone
  );
  ent.rotation.x = Math.PI / 2;
  ent.position.y = 8.7;
  ent.castShadow = true;
  b.add(ent);

  // ceiling with an oculus: a bright disc that reads as sky
  b.ceiling(R * 2, R * 2, 0, 0, H, p.wall);
  const oculus = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 48),
    new THREE.MeshBasicMaterial({ color: 0xdfe8f2 })
  );
  oculus.rotation.x = Math.PI / 2;
  oculus.position.y = H - 0.05;
  b.add(oculus);

  // the shaft of daylight that falls from it
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.4);
  sun.position.set(6, 26, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0008;
  b.add(sun);
  b.add(sun.target);

  // the light under the oculus, and light bounced back up off the pale floor
  b.lights.point(0, 9.5, 0, 0xdce6f2, 55, 48);
  b.lights.point(0, 2.2, 0, 0xe6ecf5, 22, 34);

  // wash the four walls so the rotunda reads as a room, not a void
  for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    b.lights.point(x * (R - 4), 5.5, z * (R - 4), 0xdfe7f2, 16, 26);
  }

  // floor medallion under the oculus
  const medallion = new THREE.Mesh(
    new THREE.RingGeometry(3.0, 3.35, 64),
    new THREE.MeshStandardMaterial({ color: 0xb99a5c, roughness: 0.35, metalness: 0.9 })
  );
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.y = 0.012;
  b.add(medallion);

  b.cornice(R * 2 - 0.4, R * 2 - 0.4, 0, 0, H - 0.4, p.trim, 0.3, 0.35);
  b.skirting(R * 2 - 0.4, R * 2 - 0.4, 0, 0, p.trim, 0.2);

  // the four doorway signs
  for (const portal of portals) {
    const text = buildWallText(portal.name, portal.subtitle, 5.4, {
      align: 'center',
      accent: portal.accent,
    });
    const d = R - WALL_T / 2 - 0.02;
    const pos = {
      north: [0, 6.6, -d + 0.06],
      south: [0, 6.6, d - 0.06],
      east: [d - 0.06, 6.6, 0],
      west: [-d + 0.06, 6.6, 0],
    }[portal.side];
    text.position.set(...pos);
    text.lookAt(0, 6.6, 0);
    b.add(text);
  }

  return { spawn: V(0, 1.7, 6.5) };
}

// ------------------------------------------------- generic: a hall of chambers
/**
 * Lay out a sequence of rooms along an axis, each entered from the last (an
 * enfilade). Room sizes are computed from how much wall their works need, so
 * this works for a 5-picture day and a 47-picture triptych run alike.
 */
export function buildEnfilade(b, ctx, opts) {
  const {
    groups,
    palette,
    style,
    axis = 'z', // wing runs along -z (north) / +z (south) / ±x
    sign = -1,
    start = 15, // distance from origin where the wing begins
    height = 8,
    minW = 14,
    minD = 14,
    maxW = 26,
    corridor = 6.0,
    lightColour = 0xfff2dc,
    lightIntensity = 26,
    dark = false,
    onRoom = null,
    zoneName = '',
    zoneSub = '',
  } = opts;

  const rooms = [];
  let cursor = start + corridor; // leave a threshold corridor off the rotunda
  const doorW = 3.6;
  const doorH = 4.0;

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];

    const isFirst = i === 0;
    const isLast = i === groups.length - 1;

    // which side faces back toward the rotunda
    const backSide =
      axis === 'z' ? (sign < 0 ? 'south' : 'north') : sign < 0 ? 'east' : 'west';
    const frontSide =
      axis === 'z' ? (sign < 0 ? 'north' : 'south') : sign < 0 ? 'west' : 'east';

    const doors = { [backSide]: { at: 0, width: doorW, height: doorH } };
    if (!isLast) doors[frontSide] = { at: 0, width: doorW, height: doorH };

    // Grow the room until every one of its works actually fits on a wall —
    // measured against the real wall runs, doorways and corner insets, not an
    // estimate. This is what lets a 47-picture run and a 3-picture run share
    // one mechanism.
    let w = minW;
    let d = minD;
    for (let k = 0; k < 80; k++) {
      const runs = roomRuns({ w, d, x: 0, z: 0 }, { doors, inset: 0.9 });
      if (countFits(runs, group.works, style) >= group.works.length) break;
      if (w < maxW) w += 1.0;
      d += 1.0;
    }

    const centreAlong = cursor + d / 2;
    const cx = axis === 'x' ? sign * centreAlong : 0;
    const cz = axis === 'z' ? sign * centreAlong : 0;

    // everything from here to endRoom() belongs to this room, and can be
    // switched off in one flag when the visitor is elsewhere
    const node = b.beginRoom(group.id);

    // ---- shell
    b.floor(w, d, cx, cz, palette.floor);
    b.ceiling(w, d, cx, cz, height, palette.wall);

    const walls = [
      ['north', 'x', cx, cz - d / 2, w],
      ['south', 'x', cx, cz + d / 2, w],
      ['west', 'z', cx - w / 2, cz, d],
      ['east', 'z', cx + w / 2, cz, d],
    ];
    for (const [side, ax, wx, wz, len] of walls) {
      b.wall(ax, wx, wz, len, height, palette.wall, doors[side] || null);
    }

    b.skirting(w - 0.1, d - 0.1, cx, cz, palette.trim, 0.18);
    b.cornice(w - 0.1, d - 0.1, cx, cz, height - 0.25, palette.trim, 0.2, 0.3);

    // ---- light
    const lightsX = Math.max(2, Math.round(w / 7));
    const lightsZ = Math.max(2, Math.round(d / 7));
    for (let a = 0; a < lightsX; a++) {
      for (let c = 0; c < lightsZ; c++) {
        const lx = cx - w / 2 + ((a + 0.5) * w) / lightsX;
        const lz = cz - d / 2 + ((c + 0.5) * d) / lightsZ;
        ceilingLight(
          b, lx, height - 0.15, lz,
          lightColour, lightIntensity,
          [2.6, 0.5], 20
        );
      }
    }

    // ---- hang the work
    const runs = roomRuns({ w, d, x: cx, z: cz }, { doors, inset: 0.9 });
    const { placed, leftover } = hangWorks(b, runs, group.works, style, ctx);

    // ---- exhibition title, on the wall beside the door you came in through
    const label = buildWallText(group.title, group.date || '', 5.0, { dark });
    const lz = backSide === 'south' ? cz + d / 2 - WALL_T : cz - d / 2 + WALL_T;
    const lx = backSide === 'east' ? cx + w / 2 - WALL_T : cx - w / 2 + WALL_T;
    if (axis === 'z') {
      label.position.set(cx - w / 2 + 3.6, height - 2.2, lz + (backSide === 'south' ? -0.05 : 0.05));
      label.lookAt(label.position.clone().add(V(0, 0, backSide === 'south' ? -1 : 1)));
    } else {
      label.position.set(lx + (backSide === 'east' ? -0.05 : 0.05), height - 2.2, cz - d / 2 + 3.6);
      label.lookAt(label.position.clone().add(V(backSide === 'east' ? -1 : 1, 0, 0)));
    }
    b.add(label);

    const room = {
      id: group.id,
      title: group.title,
      group,
      node,
      centre: V(cx, 0, cz),
      w, d, height,
      placed,
      leftover,
      spawn: V(cx, 1.7, cz + (axis === 'z' ? sign * -(d / 2 - 2.5) : 0)),
    };
    if (onRoom) onRoom(b, room, palette, style, ctx, { isFirst, isLast, i });
    rooms.push(room);
    b.endRoom();

    cursor += d + WALL_T;
  }

  // ---- the threshold corridor from the rotunda to the first room
  const first = rooms[0];
  if (first) {
    const cLen = corridor + 1;
    const cCentre = start + cLen / 2 - 0.5;
    const ccx = axis === 'x' ? sign * cCentre : 0;
    const ccz = axis === 'z' ? sign * cCentre : 0;
    const cw = axis === 'z' ? corridor : cLen;
    const cd = axis === 'z' ? cLen : corridor;

    b.floor(cw, cd, ccx, ccz, palette.floor);
    b.ceiling(cw, cd, ccx, ccz, 5.4, palette.wall);
    if (axis === 'z') {
      b.wall('z', ccx - cw / 2, ccz, cd, 5.4, palette.wall);
      b.wall('z', ccx + cw / 2, ccz, cd, 5.4, palette.wall);
    } else {
      b.wall('x', ccx, ccz - cd / 2, cw, 5.4, palette.wall);
      b.wall('x', ccx, ccz + cd / 2, cw, 5.4, palette.wall);
    }
    // two lights, so the threshold is a passage rather than a dark throat
    const off = axis === 'z' ? V(0, 0, sign * 2) : V(sign * 2, 0, 0);
    ceilingLight(b, ccx - off.x, 5.25, ccz - off.z, lightColour, 18, [1.4, 1.4], 16);
    ceilingLight(b, ccx + off.x, 5.25, ccz + off.z, lightColour, 18, [1.4, 1.4], 16);
  }

  return rooms;
}

// ------------------------------------------------------------------ the wings

/** Clair de Ligne: tall, cold, papery. Clerestory light down the long walls. */
export function buildClairDeLigne(b, ctx, zone, pal) {
  const rooms = buildEnfilade(b, ctx, {
    groups: zone.groups,
    palette: pal.line,
    style: STYLES.line,
    axis: 'z',
    sign: -1,
    start: 15,
    height: 8.5,
    minW: 17,
    minD: 16,
    maxW: 22,
    lightColour: 0xf2f6ff,
    lightIntensity: 12,
    zoneName: zone.name,
    onRoom: (bb, room, palette) => {
      // clerestory: a band of daylight high on both long walls
      for (const s of [-1, 1]) {
        const x = room.centre.x + (s * room.w) / 2 - s * 0.25;
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(room.d - 2, 1.5),
          new THREE.MeshBasicMaterial({ color: 0xeaf1fb })
        );
        strip.position.set(x, room.height - 1.4, room.centre.z);
        strip.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        bb.add(strip);

        bb.lights.point(x - s * 1.5, room.height - 1.8, room.centre.z, 0xe8eefb, 12, 26);

        // rake the daylight down the facing wall, so the drawings are lit and
        // the wall has a gradient instead of a flat wash
        wallWash(
          bb,
          room.centre.x - (s * room.w) / 2 + s * 3.2, room.height - 1.2, room.centre.z,
          room.centre.x - (s * room.w) / 2, 1.6, room.centre.z,
          0xf4f7ff, 22, 0.95, 0.85
        );
      }
      // a bench in the middle to sit and look
      bb.bench(room.centre.x, room.centre.z, 0, palette.trim, 2.8);
    },
  });
  return rooms;
}

/** The Cartographer's Atelier: a lamplit chart room under a painted sky. */
export function buildAtelier(b, ctx, zone, pal) {
  const rooms = buildEnfilade(b, ctx, {
    groups: zone.groups,
    palette: pal.atelier,
    style: STYLES.atelier,
    axis: 'x',
    sign: 1,
    start: 15,
    height: 7.0,
    minW: 20,
    minD: 20,
    maxW: 30,
    lightColour: 0xffc98a,
    lightIntensity: 34,
    dark: true,
    zoneName: zone.name,
    onRoom: (bb, room, palette) => {
      const { centre: c, w, d, height } = room;

      // Picture lights. The plates are mostly night scenes — dark ink on dark
      // ground — so without a wash raking down each wall they simply vanish.
      for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        wallWash(
          bb,
          c.x + sx * (w / 2 - 3.0), height - 1.4, c.z + sz * (d / 2 - 3.0),
          c.x + sx * (w / 2), 2.0, c.z + sz * (d / 2),
          0xffd9a8, 60, 1.0, 0.75
        );
      }

      // wainscot: waist-high timber panelling all round. It must stop below the
      // pictures — panelling that reaches the frames eats the plates.
      bb.cornice(w - 0.3, d - 0.3, c.x, c.z, 0.5, palette.panel, 0.14, 1.0);
      // the dado rail capping it
      bb.cornice(w - 0.28, d - 0.28, c.x, c.z, 1.03, palette.trim, 0.18, 0.07);

      // the ceiling is a night sky with an unfinished constellation on it —
      // the Cartographer's own motif, and it never resolves
      const sky = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 1, d - 1),
        new THREE.MeshStandardMaterial({ color: 0x0d1a22, roughness: 1 })
      );
      sky.rotation.x = Math.PI / 2;
      sky.position.set(c.x, height - 0.06, c.z);
      bb.add(sky);

      const stars = [];
      const rnd = (n) => Math.sin(n * 12.9898) * 43758.5453 % 1;
      for (let i = 0; i < 90; i++) {
        const sx = c.x + (Math.abs(rnd(i + 1)) - 0.5) * (w - 3);
        const sz = c.z + (Math.abs(rnd(i + 77)) - 0.5) * (d - 3);
        const s = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite('#cfe6ff'),
            transparent: true,
            opacity: 0.35 + Math.abs(rnd(i + 5)) * 0.5,
            depthWrite: false,
          })
        );
        s.position.set(sx, height - 0.12, sz);
        const sc = 0.12 + Math.abs(rnd(i + 9)) * 0.3;
        s.scale.set(sc, sc, sc);
        bb.add(s);
        if (i < 7) stars.push(new THREE.Vector3(sx, height - 0.14, sz));
      }
      // the constellation, drawn but deliberately left open
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(stars.slice(0, 6)),
        new THREE.LineBasicMaterial({ color: 0x6fa8c8, transparent: true, opacity: 0.5 })
      );
      bb.add(line);

      // hanging lanterns, the warm working light of the room
      for (const [lx, lz] of [
        [c.x - w / 4, c.z - d / 4],
        [c.x + w / 4, c.z - d / 4],
        [c.x - w / 4, c.z + d / 4],
        [c.x + w / 4, c.z + d / 4],
      ]) {
        const cord = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.015, 1.6),
          palette.trim
        );
        cord.position.set(lx, height - 0.8, lz);
        bb.add(cord);

        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
        );
        lamp.position.set(lx, height - 1.75, lz);
        bb.add(lamp);

        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite('#ffca7a'),
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
          })
        );
        glow.position.copy(lamp.position);
        glow.scale.set(2.6, 2.6, 2.6);
        bb.add(glow);

        bb.lights.point(lx, height - 1.75, lz, 0xffb765, 30, 24);
      }

      // the chart table at the centre of the room
      const top = bb.box(
        Math.min(6, w / 3), 0.12, Math.min(3, d / 5),
        c.x, 0.92, c.z,
        palette.panel,
        { solid: true }
      );
      top.receiveShadow = true;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          bb.box(
            0.16, 0.9, 0.16,
            c.x + sx * (Math.min(6, w / 3) / 2 - 0.3),
            0.45,
            c.z + sz * (Math.min(3, d / 5) / 2 - 0.25),
            palette.panel,
            { solid: false }
          );
        }
      }
      // a brass lamp on the table, because the Cartographer works at night
      bb.lights.point(c.x, 1.5, c.z, 0xffc070, 10, 10);
    },
  });
  return rooms;
}

/** Five a Day: a Constructivist print room. Black, white, and exactly one red. */
export function buildEink(b, ctx, zone, pal) {
  const rooms = buildEnfilade(b, ctx, {
    groups: zone.groups,
    palette: pal.eink,
    style: STYLES.eink,
    axis: 'x',
    sign: -1,
    start: 15,
    height: 6.0,
    minW: 13,
    minD: 13,
    maxW: 18,
    corridor: 6,
    lightColour: 0xffffff,
    lightIntensity: 14,
    zoneName: zone.name,
    onRoom: (bb, room, palette) => {
      const { centre: c, w, d, height } = room;

      // the red wedge — Lissitzky's, and the artist's own standing debt to him
      const wedge = new THREE.Mesh(
        new THREE.CircleGeometry(2.6, 3),
        palette.red
      );
      wedge.position.set(c.x, 3.4, c.z - d / 2 + 0.06);
      wedge.rotation.z = -0.5;
      bb.add(wedge);

      // a black bar across the floor, pointing at the far wall
      const bar = new THREE.Mesh(
        new THREE.PlaneGeometry(0.5, d - 2),
        palette.black
      );
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(c.x, 0.014, c.z);
      bb.add(bar);

      // a single red line at skirting height, running the room
      for (const s of [-1, 1]) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(d - 1, 0.06), palette.red);
        line.position.set(c.x + (s * w) / 2 - s * 0.2, 0.42, c.z);
        line.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        bb.add(line);
      }

      // the works are small; light them precisely, like specimens
      wallWash(bb, c.x, height - 0.6, c.z - d / 4, c.x, 1.5, c.z - d / 2, 0xffffff, 40, 0.8, 0.7);
      wallWash(bb, c.x, height - 0.6, c.z + d / 4, c.x, 1.5, c.z + d / 2, 0xffffff, 40, 0.8, 0.7);
    },
  });
  return rooms;
}

/** The Long Room: 36 exhibitions, in the order they were made. */
export function buildLongRoom(b, ctx, zone, pal) {
  const rooms = buildEnfilade(b, ctx, {
    groups: zone.groups,
    palette: pal.math,
    style: STYLES.math,
    axis: 'z',
    sign: 1,
    start: 15,
    height: 9.0,
    minW: 18,
    minD: 17,
    maxW: 30,
    corridor: 7,
    lightColour: 0xbfd0e6,
    lightIntensity: 8,
    dark: true,
    zoneName: zone.name,
    onRoom: (bb, room, palette, style, c2, meta) => {
      const { centre: c, w, d, height } = room;

      // the room is nearly black; the pictures are the light in it. A cold wash
      // from above keeps the architecture legible without competing.
      for (const s of [-1, 1]) {
        wallWash(
          bb,
          c.x + (s * w) / 2 - s * 2.6, height - 0.8, c.z,
          c.x + (s * w) / 2, 1.7, c.z,
          0xdce8ff, 26, 0.9, 0.8
        );
      }

      // a brass numeral on the floor: which exhibition this is, in sequence
      const num = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 0.78, 32),
        palette.trim
      );
      num.rotation.x = -Math.PI / 2;
      num.position.set(c.x, 0.014, c.z);
      bb.add(num);

      const label = buildWallText(String(meta.i + 1).padStart(2, '0'), '', 1.0, {
        dark: true,
        align: 'center',
      });
      label.rotation.x = -Math.PI / 2;
      label.position.set(c.x, 0.016, c.z + 0.1);
      bb.add(label);

      bb.bench(c.x, c.z + d / 4, 0, palette.stone, 2.6);
    },
  });
  return rooms;
}
