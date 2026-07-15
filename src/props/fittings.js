// Fittings: the small municipal furniture that tells you a building is a real
// building — a cast-iron radiator under the window, a clock that has been
// telling the same room the time for eighty years, an exit sign, an
// extinguisher on its bracket. Nobody looks at them. Everybody would notice
// if they were gone.
//
//   build({ kind: 'radiator' })                 stands on the floor
//   build({ kind: 'clock', time: '3:40' })      hangs on a wall
//   build({ kind: 'exitsign' })                 hangs on a wall, glows
//   build({ kind: 'extinguisher' })             hangs on a wall
//
// WALL-MOUNTED KINDS ('clock', 'exitsign', 'extinguisher'): the origin sits ON
// the wall surface and the prop extends in +z, away from the wall. y = 0 is the
// mounting point, not the floor — hang it at whatever height the room wants.
// Each returned group carries the truth in `g.userData.meta`.

import * as THREE from 'three';
import { brushed, glowSprite } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Fittings (radiator)',
  footprint: [1.02, 0.62, 0.14],
  solid: true,
  // per-kind, since one file makes four things:
  kinds: {
    radiator: { footprint: [1.02, 0.62, 0.14], solid: true, mount: 'floor' },
    clock: { footprint: [0.46, 0.46, 0.09], solid: false, mount: 'wall' },
    exitsign: { footprint: [0.34, 0.15, 0.09], solid: false, mount: 'wall' },
    extinguisher: { footprint: [0.18, 0.56, 0.26], solid: false, mount: 'wall' },
  },
};

// ---------------------------------------------------------------- textures

const texCache = new Map();

/** Old enamel paint: gloss, a little dirt in the hollows, chips down to rust. */
function paintTexture(key, [r, g, b], chipping = 1) {
  if (texCache.has(key)) return texCache.get(key);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const rnd = mulberry32(key.length * 977 + 13);

  x.fillStyle = `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;
  x.fillRect(0, 0, S, S);

  // grime: soft dark blotches
  for (let i = 0; i < 90; i++) {
    const px = rnd() * S, py = rnd() * S, rad = 4 + rnd() * 26;
    const grad = x.createRadialGradient(px, py, 0, px, py, rad);
    grad.addColorStop(0, `rgba(40,34,26,${0.05 + rnd() * 0.06})`);
    grad.addColorStop(1, 'rgba(40,34,26,0)');
    x.fillStyle = grad;
    x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  // chips: paint flaked away to a brown-orange oxide, with a pale halo of
  // lifted paint at the edge
  const chips = Math.round(26 * chipping);
  for (let i = 0; i < chips; i++) {
    const px = rnd() * S, py = rnd() * S, rad = 1.2 + rnd() * 3.4;
    x.fillStyle = `rgba(${170 + rnd() * 40 | 0},${150 + rnd() * 30 | 0},${140 | 0},0.5)`;
    x.beginPath();
    x.arc(px, py, rad * 1.5, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = `rgb(${110 + rnd() * 45 | 0},${62 + rnd() * 30 | 0},${34 + rnd() * 18 | 0})`;
    x.beginPath();
    for (let k = 0; k <= 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = rad * (0.6 + rnd() * 0.7);
      const vx = px + Math.cos(a) * rr, vy = py + Math.sin(a) * rr;
      k ? x.lineTo(vx, vy) : x.moveTo(vx, vy);
    }
    x.closePath();
    x.fill();
  }
  // fine speckle so the gloss isn't glassy
  const img = x.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 12;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  x.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

/**
 * The dial. Drawn big (1024) because it is the one thing in this file a
 * visitor will actually walk up to and read.
 */
function clockFace(hour, minute, maker) {
  const key = `face${hour}:${minute}:${maker}`;
  if (texCache.has(key)) return texCache.get(key);

  const S = 1024, C = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');

  // paper-white enamel, very slightly warm and very slightly unevenly aged
  x.fillStyle = '#f4f1e8';
  x.fillRect(0, 0, S, S);
  const age = x.createRadialGradient(C, C * 0.92, S * 0.1, C, C, C);
  age.addColorStop(0, 'rgba(255,255,255,0.5)');
  age.addColorStop(0.72, 'rgba(232,225,206,0)');
  age.addColorStop(1, 'rgba(150,138,112,0.28)');
  x.fillStyle = age;
  x.beginPath();
  x.arc(C, C, C, 0, Math.PI * 2);
  x.fill();

  const R = C * 0.94;                 // outer edge of the printed dial

  // the minute track: two hairlines with the ticks between them
  x.strokeStyle = '#141414';
  x.lineWidth = 3;
  x.beginPath();
  x.arc(C, C, R * 0.955, 0, Math.PI * 2);
  x.stroke();
  x.lineWidth = 1.5;
  x.beginPath();
  x.arc(C, C, R * 0.845, 0, Math.PI * 2);
  x.stroke();

  x.lineCap = 'butt';
  for (let m = 0; m < 60; m++) {
    const a = (m / 60) * Math.PI * 2 - Math.PI / 2;
    const hourTick = m % 5 === 0;
    const r0 = R * 0.845;
    const r1 = R * (hourTick ? 0.955 : 0.905);
    x.lineWidth = hourTick ? 12 : 3.2;
    x.strokeStyle = '#141414';
    x.beginPath();
    x.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    x.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    x.stroke();
  }

  // Roman numerals, set radially, IIII not IV — as they always are on a dial
  const romans = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  x.fillStyle = '#141414';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;             // 0 = twelve o'clock
    const rr = R * 0.70;
    x.save();
    x.translate(C + Math.sin(a) * rr, C - Math.cos(a) * rr);
    x.rotate(a);                                   // base of the glyph inward
    x.font = `${h % 3 === 0 ? 700 : 600} ${S * 0.105}px "Times New Roman", Georgia, serif`;
    x.fillText(romans[h], 0, 0);
    x.restore();
  }

  // maker's name, and the small print underneath it
  x.fillStyle = '#2a2723';
  x.font = `600 ${S * 0.038}px Georgia, "Times New Roman", serif`;
  x.letterSpacing = '3px';
  x.fillText(maker.toUpperCase(), C, C - R * 0.36);
  x.font = `italic ${S * 0.026}px Georgia, serif`;
  x.letterSpacing = '1px';
  x.fillStyle = '#6a6155';
  x.fillText('REGULATOR', C, C + R * 0.30);
  x.letterSpacing = '0px';

  // ---- hands. 12 o'clock is straight up; angles run clockwise.
  const minAng = (minute / 60) * Math.PI * 2;
  const hrAng = ((hour % 12) / 12 + minute / 720) * Math.PI * 2;

  // a spade hand: a long tapered shaft opening into a leaf, drawn pointing up
  // and then rotated into place.
  const hand = (ang, len, w, tail) => {
    x.save();
    x.translate(C, C);
    x.rotate(ang);
    x.fillStyle = '#121212';
    x.beginPath();
    x.moveTo(0, -len);                       // tip
    x.lineTo(-w * 0.55, -len * 0.80);
    x.lineTo(-w * 0.9, -len * 0.62);
    x.lineTo(-w * 0.55, -len * 0.44);
    x.lineTo(-w * 0.32, -len * 0.30);
    x.lineTo(-w * 0.32, tail);
    x.lineTo(w * 0.32, tail);
    x.lineTo(w * 0.32, -len * 0.30);
    x.lineTo(w * 0.55, -len * 0.44);
    x.lineTo(w * 0.9, -len * 0.62);
    x.lineTo(w * 0.55, -len * 0.80);
    x.closePath();
    x.fill();
    x.restore();
  };

  // soft drop shadow under the hands — sells them as real steel over enamel
  x.save();
  x.globalAlpha = 0.16;
  x.translate(S * 0.012, S * 0.014);
  hand(hrAng, R * 0.54, S * 0.055, S * 0.045);
  hand(minAng, R * 0.86, S * 0.040, S * 0.06);
  x.restore();

  hand(hrAng, R * 0.54, S * 0.055, S * 0.045);
  hand(minAng, R * 0.86, S * 0.040, S * 0.06);

  // sweep second hand, resting a little past the minute — thin, with a
  // counterweight the other side of the boss
  const secAng = minAng + 0.16;
  x.save();
  x.translate(C, C);
  x.rotate(secAng);
  x.strokeStyle = '#8d2a1e';
  x.lineWidth = S * 0.008;
  x.beginPath();
  x.moveTo(0, R * 0.20);
  x.lineTo(0, -R * 0.90);
  x.stroke();
  x.fillStyle = '#8d2a1e';
  x.beginPath();
  x.arc(0, R * 0.16, S * 0.019, 0, Math.PI * 2);
  x.fill();
  x.restore();

  // the boss
  x.fillStyle = '#121212';
  x.beginPath();
  x.arc(C, C, S * 0.024, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#c9a24a';
  x.beginPath();
  x.arc(C, C, S * 0.009, 0, Math.PI * 2);
  x.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/** 'EXIT' with the running man's arrow, white on statutory green. */
function exitPanel() {
  const key = 'exitpanel';
  if (texCache.has(key)) return texCache.get(key);
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#0f7a45';
  x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,0.5)';
  x.lineWidth = 6;
  x.strokeRect(12, 12, W - 24, H - 24);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.letterSpacing = '8px';
  x.font = `700 ${H * 0.42}px Georgia, "Times New Roman", serif`;
  x.fillText('EXIT', W * 0.37, H * 0.53);
  x.letterSpacing = '0px';
  // a plain arrow, pointing the way out
  x.beginPath();
  x.moveTo(W * 0.90, H * 0.5);
  x.lineTo(W * 0.78, H * 0.30);
  x.lineTo(W * 0.78, H * 0.42);
  x.lineTo(W * 0.68, H * 0.42);
  x.lineTo(W * 0.68, H * 0.58);
  x.lineTo(W * 0.78, H * 0.58);
  x.lineTo(W * 0.78, H * 0.70);
  x.closePath();
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

/** The extinguisher's little printed label. */
function extLabel() {
  const key = 'extlabel';
  if (texCache.has(key)) return texCache.get(key);
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#b0161a';
  x.fillRect(0, 0, W, H);
  // one white band with the type on it, wrapping the bottle
  x.fillStyle = '#efe9dd';
  x.fillRect(0, H * 0.30, W, H * 0.30);
  x.fillStyle = '#1b1b1b';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `700 ${H * 0.13}px Georgia, serif`;
  x.letterSpacing = '4px';
  x.fillText('WATER  9 LITRE', W * 0.25, H * 0.45);
  x.fillText('WATER  9 LITRE', W * 0.75, H * 0.45);
  x.letterSpacing = '0px';
  x.fillStyle = 'rgba(255,255,255,0.75)';
  x.font = `${H * 0.075}px Georgia, serif`;
  x.fillText('TEST ANNUALLY', W * 0.25, H * 0.75);
  x.fillText('TEST ANNUALLY', W * 0.75, H * 0.75);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// ---------------------------------------------------------------- helpers

const finish = (g) => {
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
};

function parseTime(time) {
  if (typeof time === 'string') {
    const m = /^(\d{1,2})\s*[:.]\s*(\d{1,2})$/.exec(time.trim());
    if (m) return [Number(m[1]) % 12, Number(m[2]) % 60];
  }
  if (Array.isArray(time)) return [Number(time[0]) % 12, Number(time[1]) % 60];
  return [3, 40];
}

// ---------------------------------------------------------------- kinds

function radiator(opts) {
  const {
    width = 1.0,
    height = 0.6,
    sections = 13,
    colour = [0.86, 0.85, 0.80],   // the cream everything in a public building is
    seed = 7,
  } = opts;
  const g = new THREE.Group();
  const rnd = mulberry32(seed);

  const map = paintTexture(`rad-${colour.join(',')}`, colour);
  const iron = new THREE.MeshStandardMaterial({
    map, roughness: 0.42, metalness: 0.12,
  });

  const footH = 0.045;
  const colH = height - footH;

  // one column, lathed: a slim cast pillar that swells at the collars where
  // the sections bolt together
  const prof = [];
  const push = (y, r) => prof.push(new THREE.Vector2(r, y));
  push(0, 0.001);
  push(0.003, 0.028);
  push(0.026, 0.032);        // bottom collar
  push(0.048, 0.027);
  push(colH * 0.5, 0.028);   // barely any belly — these are pipes, not bones
  push(colH - 0.048, 0.027);
  push(colH - 0.026, 0.032); // top collar
  push(colH - 0.003, 0.028);
  push(colH, 0.001);
  const colGeo = new THREE.LatheGeometry(prof, 14);

  const pitch = (width - 0.06) / (sections - 1);
  for (let i = 0; i < sections; i++) {
    const col = new THREE.Mesh(colGeo, iron);
    col.position.set(-width / 2 + 0.03 + i * pitch, footH, 0);
    col.scale.z = 1.85;                       // sections are deep, not round
    col.rotation.y = rnd() * 0.4;             // hides the seam repeating
    g.add(col);
  }

  // top and bottom rails tie the sections together
  const railGeo = new THREE.BoxGeometry(width - 0.005, 0.028, 0.10);
  for (const y of [footH + 0.012, footH + colH - 0.012]) {
    const rail = new THREE.Mesh(railGeo, iron);
    rail.position.set(0, y, 0);
    g.add(rail);
  }

  // feet
  const footGeo = new THREE.BoxGeometry(0.075, footH, 0.14);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(footGeo, iron);
    f.position.set(s * (width / 2 - 0.075), footH / 2, 0);
    g.add(f);
  }

  // brass valve on the right, lockshield on the left, and the pipes down to
  // the floor — this is the half of a radiator people actually recognise
  const brassMaps = brushed({ seed: 3, colour: [0.86, 0.72, 0.42], key: 'fit-brass' });
  const brass = new THREE.MeshStandardMaterial({
    map: brassMaps.map, normalMap: brassMaps.normalMap,
    color: 0xffe6ad, roughness: 0.3, metalness: 0.8,
  });

  const pipeGeo = new THREE.CylinderGeometry(0.011, 0.011, footH + 0.10, 8);
  const bodyGeo = new THREE.CylinderGeometry(0.019, 0.024, 0.075, 10);
  const wheelGeo = new THREE.CylinderGeometry(0.030, 0.026, 0.020, 12);
  const nutGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.016, 6);

  for (const s of [-1, 1]) {
    const x = s * (width / 2 - 0.005);
    const body = new THREE.Mesh(bodyGeo, brass);
    body.position.set(x, footH + 0.075, 0);
    g.add(body);

    const nut = new THREE.Mesh(nutGeo, brass);
    nut.position.set(x, footH + 0.122, 0);
    g.add(nut);

    const wheel = new THREE.Mesh(wheelGeo, s > 0 ? brass : iron);
    wheel.position.set(x, footH + 0.142, 0);
    g.add(wheel);

    const pipe = new THREE.Mesh(pipeGeo, brass);
    pipe.position.set(x, (footH + 0.10) / 2 - 0.02, 0);
    g.add(pipe);
  }

  // the bleed nipple, top right, dribbling one rust stain nobody has cleaned
  const bleed = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6), brass);
  bleed.position.set(width / 2 - 0.055, footH + colH - 0.02, 0);
  bleed.rotation.z = Math.PI / 2;
  g.add(bleed);

  g.userData.meta = { ...meta.kinds.radiator, name: 'Cast-Iron Radiator' };
  return finish(g);
}

function clock(opts) {
  const { radius = 0.22, time = '3:40', maker = 'Synchronome', seed = 4 } = opts;
  const [h, m] = parseTime(time);
  const g = new THREE.Group();

  const brassMaps = brushed({ seed, colour: [0.88, 0.74, 0.44], key: 'fit-clockbrass' });
  const brass = new THREE.MeshStandardMaterial({
    map: brassMaps.map, normalMap: brassMaps.normalMap,
    color: 0xffdf9e, roughness: 0.28, metalness: 0.85,
  });

  const caseDepth = 0.062;

  // the drum: a plain painted case, back flat against the wall
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, caseDepth, 40, 1, true),
    new THREE.MeshStandardMaterial({
      map: paintTexture('clockcase', [0.16, 0.15, 0.14], 0.4),
      roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide,
    })
  );
  drum.rotation.x = Math.PI / 2;
  drum.position.z = caseDepth / 2;
  g.add(drum);

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.94, 32),
    new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: 0.7 })
  );
  back.rotation.y = Math.PI;               // faces the wall
  back.position.z = 0.002;
  g.add(back);

  // the dial itself, set back inside the bezel
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.90, 48),
    new THREE.MeshStandardMaterial({
      map: clockFace(h, m, maker), roughness: 0.55, metalness: 0.0,
    })
  );
  face.position.z = caseDepth - 0.016;
  g.add(face);

  // brass bezel: a torus round the rim, and a thin flange behind it so the
  // silhouette from the side is a ring, not a wire
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.955, 0.015, 8, 44), brass);
  bezel.position.z = caseDepth - 0.006;
  g.add(bezel);

  const flange = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.955, radius * 0.955, 0.016, 40, 1, true),
    brass
  );
  flange.rotation.x = Math.PI / 2;
  flange.position.z = caseDepth - 0.012;
  g.add(flange);

  // convex glass, catching the room
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 2.4, 24, 10, 0, Math.PI * 2, 0, 0.40),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.04, metalness: 0,
      transmission: 0.92, transparent: true, opacity: 0.35,
      thickness: 0.01, side: THREE.DoubleSide,
    })
  );
  glass.rotation.x = Math.PI / 2;
  glass.position.z = caseDepth - radius * 2.4 + 0.012;
  glass.castShadow = false;
  g.add(glass);

  g.userData.meta = { ...meta.kinds.clock, name: 'Institutional Wall Clock', time: `${h || 12}:${String(m).padStart(2, '0')}` };
  finish(g);
  glass.castShadow = false;
  return g;
}

function exitsign(opts) {
  const { width = 0.30, height = 0.13 } = opts;
  const g = new THREE.Group();

  const box = new THREE.MeshStandardMaterial({
    map: paintTexture('signbox', [0.20, 0.20, 0.21], 0.3),
    roughness: 0.5, metalness: 0.3,
  });

  // a shallow enamelled box on a little stem off the wall
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.035), box);
  stem.position.z = 0.018;
  g.add(stem);

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.045), box);
  body.position.z = 0.058;
  g.add(body);

  // the lit panel — MeshBasic, so it reads as lit however dark the room is
  const panelMat = new THREE.MeshBasicMaterial({ map: exitPanel() });
  const panelGeo = new THREE.PlaneGeometry(width - 0.018, height - 0.014);
  const front = new THREE.Mesh(panelGeo, panelMat);
  front.position.z = 0.0812;
  g.add(front);

  const backlit = new THREE.Mesh(panelGeo, panelMat);
  backlit.position.z = 0.0348;
  backlit.rotation.y = Math.PI;
  g.add(backlit);

  // the spill of light around the box
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite('#7fffc0'), transparent: true, opacity: 0.35,
      depthWrite: false, blending: THREE.AdditiveBlending,
    })
  );
  halo.scale.set(width * 2.4, height * 4.2, 1);
  halo.position.z = 0.09;
  g.add(halo);

  finish(g);
  front.castShadow = backlit.castShadow = false;

  // rule 3: the pool lights it when someone is near
  g.userData.lamps = [
    { pos: [0, 0, 0.12], colour: 0x54e39a, intensity: 3.5, distance: 2.6 },
  ];
  g.userData.meta = { ...meta.kinds.exitsign, name: 'Exit Sign' };
  return g;
}

function extinguisher(opts) {
  const { seed = 11 } = opts;
  const g = new THREE.Group();
  const rnd = mulberry32(seed);

  const bodyR = 0.072;
  const bodyH = 0.42;
  const cz = 0.02 + bodyR;       // bottle centre, standing off the wall

  // the bracket: a plate and a cradle strap
  const steel = new THREE.MeshStandardMaterial({
    map: paintTexture('bracket', [0.22, 0.22, 0.23], 0.5),
    roughness: 0.55, metalness: 0.5,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, 0.012), steel);
  plate.position.set(0, 0, 0.006);
  g.add(plate);

  // the cradle: a band round the bottle, open at the back where it meets the plate
  const strap = new THREE.Mesh(
    new THREE.TorusGeometry(bodyR + 0.012, 0.008, 6, 22, Math.PI * 1.45),
    steel
  );
  strap.position.set(0, -0.06, cz);
  strap.rotation.x = -Math.PI / 2;          // lies flat, encircling the bottle
  strap.rotation.z = Math.PI * 0.28;        // opening turned towards the wall
  g.add(strap);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, cz - bodyR + 0.02), steel);
  arm.position.set(0, -0.06, (cz - bodyR) / 2);
  g.add(arm);

  const red = new THREE.MeshStandardMaterial({
    map: extLabel(), roughness: 0.34, metalness: 0.25,
  });
  const redPlain = new THREE.MeshStandardMaterial({
    map: paintTexture('extred', [0.63, 0.07, 0.08], 0.7),
    roughness: 0.34, metalness: 0.25,
  });

  // the bottle: barrel, domed shoulder, domed base
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR, bodyR, bodyH, 20, 1, true), red
  );
  bottle.position.set(0, -0.10, cz);
  g.add(bottle);

  const shoulder = new THREE.Mesh(
    new THREE.SphereGeometry(bodyR, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), redPlain
  );
  shoulder.position.set(0, -0.10 + bodyH / 2, cz);
  g.add(shoulder);

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(bodyR, 20, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), redPlain
  );
  base.position.set(0, -0.10 - bodyH / 2, cz);
  base.scale.y = 0.5;
  g.add(base);

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR, bodyR * 0.96, 0.02, 20), redPlain
  );
  skirt.position.set(0, -0.10 - bodyH / 2 - 0.028, cz);
  g.add(skirt);

  // the head: valve block, squeeze lever, pin, and the hose curling round
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xb6babf, roughness: 0.3, metalness: 0.92,
  });
  const headY = -0.10 + bodyH / 2 + bodyR;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 10), chrome);
  neck.position.set(0, headY + 0.012, cz);
  g.add(neck);

  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.13), chrome);
  lever.position.set(0, headY + 0.042, cz + 0.012);
  lever.rotation.x = -0.10;
  g.add(lever);

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), chrome);
  pin.position.set(0, headY + 0.042, cz - 0.03);
  pin.rotation.z = Math.PI / 2;
  g.add(pin);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.003, 5, 12), chrome);
  ring.position.set(0.03, headY + 0.042, cz - 0.03);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);

  // hose: a black arc hanging down the face of the bottle from the head,
  // ending in a horn clipped to the side. Sits proud of the bottle so it
  // reads as hose and not as a painted stripe.
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.82 });
  const hoseR = bodyR * 0.86;
  const hose = new THREE.Mesh(
    new THREE.TorusGeometry(hoseR, 0.0075, 6, 20, Math.PI * 1.05), rubber
  );
  hose.position.set(0, headY - 0.055, cz + bodyR * 0.72);
  hose.rotation.z = Math.PI * 0.42 + rnd() * 0.05;   // starts up by the head
  g.add(hose);

  // where that arc ends, the horn
  const endA = Math.PI * 0.42 + Math.PI * 1.05;
  const hx = Math.cos(endA) * hoseR;
  const hy = Math.sin(endA) * hoseR;
  const horn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.010, 0.055, 10), rubber
  );
  horn.position.set(hx - 0.012, headY - 0.055 + hy - 0.022, cz + bodyR * 0.80);
  horn.rotation.z = 0.28;
  g.add(horn);

  g.userData.meta = { ...meta.kinds.extinguisher, name: 'Fire Extinguisher' };
  return finish(g);
}

export function build(opts = {}) {
  const kind = opts.kind ?? 'radiator';
  const fn = { radiator, clock, exitsign, extinguisher }[kind];
  if (!fn) throw new Error(`fittings: unknown kind "${kind}"`);
  return fn(opts);
}
