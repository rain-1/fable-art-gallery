// The curator. Given runs of clear wall and a list of works, decide how big
// each piece hangs and where — then measure how much wall a set of works needs,
// so rooms can be built to fit whatever they are given.

import * as THREE from 'three';
import { buildArtwork } from './artwork.js';
import { buildPlaque } from './labels.js';
import { WALL_T } from './architecture.js';

// Walls are boxes centred on the room boundary, so their inner face is half a
// thickness inside it. Art hangs on the face, not on the centre plane.
const FACE = WALL_T / 2 + 0.02;

/** How tall this piece hangs, in metres. */
export function heightOf(work, style) {
  const kind = work.kind;
  let h = style.height;
  if (kind === 'hero') h = style.heroHeight ?? style.height * 1.5;
  else if (kind === 'study' || kind === 'sheet') h = style.studyHeight ?? style.height * 0.62;

  // Wide panoramas would otherwise eat the whole wall; tall ones would hit the
  // ceiling. Clamp by width and by the room's height budget.
  const aspect = work.aspect || work.w / work.h || 1;
  const maxW = style.maxWidth ?? 4.2;
  if (h * aspect > maxW) h = maxW / aspect;
  const maxH = style.maxHeight ?? 3.0;
  if (h > maxH) h = maxH;
  return h;
}

export function widthOf(work, style) {
  const aspect = work.aspect || work.w / work.h || 1;
  return heightOf(work, style) * aspect;
}

/** Metres of wall a set of works needs, including the gaps between them. */
export function wallNeeded(works, style) {
  const gap = style.gap ?? 1.0;
  let total = 0;
  for (const w of works) total += widthOf(w, style) + gap;
  return total + gap;
}

/**
 * Hang works along the given wall runs. Works are placed in order; each run is
 * filled, then the next. Anything that doesn't fit is returned, so the caller
 * can grow the room (or open another one).
 */
/**
 * Dry run: how many of these works would fit on these runs? Used to size a room
 * before a single triangle of it is built.
 */
export function countFits(runs, works, style) {
  const gap = style.gap ?? 1.0;
  let i = 0;
  for (const run of runs) {
    let cursor = gap * 0.75;
    while (i < works.length) {
      const w = widthOf(works[i], style);
      if (cursor + w + gap * 0.75 > run.length) break;
      cursor += w + gap;
      i++;
    }
  }
  return i;
}

export function hangWorks(builder, runs, works, style, ctx) {
  const gap = style.gap ?? 1.0;
  const centreY = style.centreY ?? 1.62; // gallery standard: centre at eye height
  const placed = [];
  const leftover = [...works];

  for (const run of runs) {
    // start half a gap in from the corner
    let cursor = gap * 0.75;
    while (leftover.length) {
      const work = leftover[0];
      const w = widthOf(work, style);
      const h = heightOf(work, style);
      if (cursor + w + gap * 0.75 > run.length) break; // wall full
      leftover.shift();

      const centre = run.origin
        .clone()
        .addScaledVector(run.dir, cursor + w / 2)
        .addScaledVector(run.normal, FACE);

      // hang heroes centred on the eye line; hang small studies a little lower
      let y = centreY;
      if (h > 2.4) y = Math.max(centreY, h / 2 + 0.75);
      centre.y = y;

      const art = ctx.make(work);
      const group = buildArtwork(art, { ...style, height: h });
      group.position.copy(centre);

      // face the piece out of the wall
      const look = centre.clone().add(run.normal);
      group.lookAt(look);

      builder.add(group);
      art.anchor = centre.clone().addScaledVector(run.normal, 0.5);

      // the plaque sits to the right of the picture at reading height
      const plaque = buildPlaque(art, style.darkPlaque);
      const pPos = run.origin
        .clone()
        .addScaledVector(run.dir, cursor + w + gap * 0.28)
        .addScaledVector(run.normal, FACE);
      pPos.y = Math.max(1.15, y - h / 2 - 0.28);
      plaque.position.copy(pPos);
      plaque.lookAt(pPos.clone().add(run.normal));
      builder.add(plaque);
      art.plaque = plaque;

      ctx.register(art);
      placed.push(art);
      cursor += w + gap;
    }
  }

  return { placed, leftover };
}

/** Build the four wall runs of a rectangular room, minus the doorways. */
export function roomRuns(room, opts = {}) {
  const { w, d, x, z } = room;
  const inset = opts.inset ?? 0.2; // keep art off the corners
  const doors = opts.doors || {}; // { north: {at, width}, ... }
  const runs = [];

  // A wall with a door in it becomes two shorter runs, one either side.
  const sides = [
    // name,  along,           normal,          centre
    ['north', new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), z - d / 2, w],
    ['south', new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), z + d / 2, w],
    ['west', new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), x - w / 2, d],
    ['east', new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), x + w / 2, d],
  ];

  for (const [name, dir, normal, coord, len] of sides) {
    if (opts.skip && opts.skip.includes(name)) continue;
    const horizontal = name === 'north' || name === 'south';
    const start = new THREE.Vector3();
    if (horizontal) {
      start.set(x - (dir.x * len) / 2, 0, coord);
    } else {
      start.set(coord, 0, z - (dir.z * len) / 2);
    }

    const door = doors[name];
    if (!door) {
      runs.push({
        origin: start.clone().addScaledVector(dir, inset),
        dir,
        normal,
        length: len - inset * 2,
        side: name,
      });
      continue;
    }

    // split the wall around the opening (door.at is measured from wall centre,
    // along `dir`)
    const half = len / 2;
    const dw = (door.width ?? 3.2) + 0.5; // clearance either side of the opening
    const at = door.at ?? 0;
    const before = half + at - dw / 2;
    const after = half - at - dw / 2;
    if (before > 1.2) {
      runs.push({
        origin: start.clone().addScaledVector(dir, inset),
        dir,
        normal,
        length: before - inset,
        side: name,
      });
    }
    if (after > 1.2) {
      runs.push({
        origin: start.clone().addScaledVector(dir, half + at + dw / 2),
        dir,
        normal,
        length: after - inset,
        side: name,
      });
    }
  }
  return runs;
}
