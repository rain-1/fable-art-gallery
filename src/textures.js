// Every surface in the gallery is generated here at load time — no image files,
// no downloads. Each material returns a colour map plus a normal map derived
// from the same height field, so the light has something to catch.

import * as THREE from 'three';
import { makeNoise2, fbm, warp, clamp, smoothstep, mulberry32 } from './noise.js';

const cache = new Map();

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

/** Sobel the height field into a tangent-space normal map. */
function normalFromHeight(height, size, strength = 2.0) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) -
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1));
      const dy =
        at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1) -
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1));

      // /8 normalises the Sobel kernel; without it the surface comes out
      // looking like crumpled foil rather than stone.
      let nx = (dx / 8) * strength;
      let ny = (dy / 8) * strength;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;

      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 127;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function finish(colourCanvas, heightField, size, repeat, normalStrength) {
  const map = new THREE.CanvasTexture(colourCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.repeat.set(repeat[0], repeat[1]);

  const normalMap = new THREE.CanvasTexture(
    normalFromHeight(heightField, size, normalStrength)
  );
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;
  if (repeat) normalMap.repeat.set(repeat[0], repeat[1]);

  return { map, normalMap };
}

/**
 * Marble. Domain-warped fbm gives the wandering veins; a second, sharper warp
 * threads the fine capillary veins through them.
 */
export function marble(opts = {}) {
  const {
    size = 1024,
    seed = 7,
    base = [0.93, 0.92, 0.89],
    vein = [0.42, 0.44, 0.48],
    veinSharp = 14,
    scale = 2.2,
    warpAmount = 2.6,
    repeat = null,
    normalStrength = 0.25,
    key = null,
  } = opts;
  const ck = key || `marble${JSON.stringify(opts)}`;
  if (cache.has(ck)) return cache.get(ck);

  const noise = makeNoise2(seed);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * scale;
      const v = (y / size) * scale;

      // primary vein system — a few broad, wandering veins
      const w = warp(noise, u, v, warpAmount, 5);
      let veins = Math.abs(Math.sin((u + w * 2.2) * 3.1));
      veins = Math.pow(1 - veins, veinSharp) * 0.7;

      // fine capillaries branching off them
      const w2 = warp(noise, u * 2.7 + 11, v * 2.7 - 4, 2.0, 4);
      let hair = Math.abs(Math.sin((v * 2.2 + w2 * 3.4) * 5.5));
      hair = Math.pow(1 - hair, 30) * 0.35;

      const grain = fbm(noise, u * 24, v * 24, 3) * 0.02;
      const m = clamp(veins + hair, 0, 1);

      const r = (base[0] * (1 - m) + vein[0] * m + grain) * 255;
      const g = (base[1] * (1 - m) + vein[1] * m + grain) * 255;
      const b = (base[2] * (1 - m) + vein[2] * m + grain) * 255;

      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
      height[y * size + x] = m * 0.6 + grain * 4;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = finish(c, height, size, repeat, normalStrength);
  cache.set(ck, out);
  return out;
}

/** Flat lime plaster — the quiet default for gallery walls. */
export function plaster(opts = {}) {
  const {
    size = 512,
    seed = 3,
    colour = [0.95, 0.94, 0.91],
    mottle = 0.035,
    repeat = null,
    normalStrength = 0.35,
    key = null,
  } = opts;
  const ck = key || `plaster${JSON.stringify(opts)}`;
  if (cache.has(ck)) return cache.get(ck);

  const noise = makeNoise2(seed);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 6;
      const v = (y / size) * 6;
      const broad = fbm(noise, u, v, 4) * mottle;
      const tooth = fbm(noise, u * 30, v * 30, 3) * 0.02;
      const n = broad + tooth;
      const i = (y * size + x) * 4;
      img.data[i] = clamp(colour[0] + n, 0, 1) * 255;
      img.data[i + 1] = clamp(colour[1] + n, 0, 1) * 255;
      img.data[i + 2] = clamp(colour[2] + n, 0, 1) * 255;
      img.data[i + 3] = 255;
      height[y * size + x] = tooth * 8 + broad;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = finish(c, height, size, repeat, normalStrength);
  cache.set(ck, out);
  return out;
}

/** Quarter-sawn timber: rings warped along the grain, plus ray fleck. */
export function wood(opts = {}) {
  const {
    size = 1024,
    seed = 11,
    light = [0.42, 0.28, 0.16],
    dark = [0.19, 0.11, 0.06],
    rings = 26,
    repeat = null,
    normalStrength = 0.5,
    key = null,
  } = opts;
  const ck = key || `wood${JSON.stringify(opts)}`;
  if (cache.has(ck)) return cache.get(ck);

  const noise = makeNoise2(seed);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Rings run along the plank; they wobble, but only slightly. A big wobble
      // reads as marbled swirl — psychedelic, not timber. The grain should
      // wander a little and otherwise run straight.
      const wob = fbm(noise, u * 1.5, v * 4, 3) * 0.5;
      const r = (v * rings + wob * 0.7) % 1;
      let ring = Math.pow(Math.abs(Math.sin(r * Math.PI)), 2.2);
      const fibre = fbm(noise, u * 180, v * 4, 3) * 0.09;
      const fleck = Math.pow(Math.max(0, fbm(noise, u * 60, v * 220, 2)), 3) * 0.18;
      const m = clamp(ring * 0.55 + fibre + fleck, 0, 1);

      const i = (y * size + x) * 4;
      img.data[i] = (dark[0] * m + light[0] * (1 - m)) * 255;
      img.data[i + 1] = (dark[1] * m + light[1] * (1 - m)) * 255;
      img.data[i + 2] = (dark[2] * m + light[2] * (1 - m)) * 255;
      img.data[i + 3] = 255;
      height[y * size + x] = m * 0.5 + fibre * 3;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = finish(c, height, size, repeat, normalStrength);
  cache.set(ck, out);
  return out;
}

/**
 * A tiled stone floor: each tile gets its own marble sample and its own slight
 * tint, separated by grout. This is what sells "you are standing in a building".
 */
export function stoneFloor(opts = {}) {
  const {
    size = 1024,
    seed = 21,
    tiles = 4,
    base = [0.86, 0.85, 0.82],
    vein = [0.55, 0.55, 0.58],
    grout = [0.55, 0.54, 0.52],
    groutWidth = 0.012,
    checker = null, // optional second colour, for a chequerboard
    repeat = [6, 6],
    normalStrength = 0.8,
    key = null,
  } = opts;
  const ck = key || `floor${JSON.stringify(opts)}`;
  if (cache.has(ck)) return cache.get(ck);

  const noise = makeNoise2(seed);
  const rand = mulberry32(seed * 31 + 5);
  const jitter = [];
  for (let i = 0; i < tiles * tiles; i++) jitter.push(rand() * 100);

  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tiles;
      const v = (y / size) * tiles;
      const ti = Math.floor(u);
      const tj = Math.floor(v);
      const fu = u - ti;
      const fv = v - tj;
      const off = jitter[(tj * tiles + ti) % jitter.length];

      // per-tile marble, offset so no two tiles repeat
      const w = warp(noise, fu * 1.6 + off, fv * 1.6 + off * 0.7, 3.0, 4);
      let m = Math.abs(Math.sin((fu + w * 2) * 2.6));
      m = Math.pow(1 - m, 7) * 0.85;

      let col = base;
      if (checker && (ti + tj) % 2 === 1) col = checker;

      const edge =
        smoothstep(0, groutWidth, Math.min(fu, 1 - fu)) *
        smoothstep(0, groutWidth, Math.min(fv, 1 - fv));

      const shade = 1 + (off % 1) * 0.05 - 0.025; // each slab cut slightly different
      let r = (col[0] * (1 - m) + vein[0] * m) * shade;
      let g = (col[1] * (1 - m) + vein[1] * m) * shade;
      let b = (col[2] * (1 - m) + vein[2] * m) * shade;

      r = r * edge + grout[0] * (1 - edge);
      g = g * edge + grout[1] * (1 - edge);
      b = b * edge + grout[2] * (1 - edge);

      const i = (y * size + x) * 4;
      img.data[i] = clamp(r, 0, 1) * 255;
      img.data[i + 1] = clamp(g, 0, 1) * 255;
      img.data[i + 2] = clamp(b, 0, 1) * 255;
      img.data[i + 3] = 255;
      height[y * size + x] = edge * 0.7 + m * 0.1;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = finish(c, height, size, repeat, normalStrength);
  cache.set(ck, out);
  return out;
}

/** Brushed metal, for frames and fittings. */
export function brushed(opts = {}) {
  const { size = 256, seed = 5, colour = [0.72, 0.6, 0.38], key = null } = opts;
  const ck = key || `brushed${JSON.stringify(opts)}`;
  if (cache.has(ck)) return cache.get(ck);
  const noise = makeNoise2(seed);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(noise, (x / size) * 300, (y / size) * 3, 2) * 0.08;
      const i = (y * size + x) * 4;
      img.data[i] = clamp(colour[0] + n, 0, 1) * 255;
      img.data[i + 1] = clamp(colour[1] + n, 0, 1) * 255;
      img.data[i + 2] = clamp(colour[2] + n, 0, 1) * 255;
      img.data[i + 3] = 255;
      height[y * size + x] = n * 4;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = finish(c, height, size, null, 0.4);
  cache.set(ck, out);
  return out;
}

/** A soft round falloff, used as the sprite for lamp glows and dust motes. */
export function glowSprite(colour = '#ffd9a0', size = 128) {
  const ck = `glow${colour}${size}`;
  if (cache.has(ck)) return cache.get(ck);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, colour);
  g.addColorStop(0.35, colour.length === 7 ? colour + 'aa' : colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(ck, t);
  return t;
}
