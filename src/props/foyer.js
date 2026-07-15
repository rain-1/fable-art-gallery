// The foyer: the furniture you meet before you meet any art. A faceted stone
// and timber welcome desk, an information kiosk with the gallery plan printed
// on its face, and a small stand of leaflets to scatter about the place.
//
//   build({ kind: 'desk' })      the welcome / ticket counter  (default)
//   build({ kind: 'kiosk' })     freestanding plan on a stand
//   build({ kind: 'leaflets' })  just the little brochure stand

import * as THREE from 'three';
import { marble, wood, brushed } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Foyer Furniture',
  footprint: [2.9, 1.1, 1.1], // the desk, the largest kind
  solid: true,
  kinds: ['desk', 'kiosk', 'leaflets'],
};

// ---------------------------------------------------------------- materials

const cache = new Map();
const once = (k, make) => {
  if (!cache.has(k)) cache.set(k, make());
  return cache.get(k);
};

const stoneMat = () =>
  once('stone', () => {
    const m = marble({
      seed: 31,
      base: [0.88, 0.86, 0.82],
      vein: [0.5, 0.49, 0.5],
      scale: 1.9,
      repeat: [2, 2],
      key: 'foyer-stone',
    });
    return new THREE.MeshStandardMaterial({
      map: m.map,
      normalMap: m.normalMap,
      roughness: 0.34,
      metalness: 0.04,
    });
  });

const timberMat = () =>
  once('timber', () => {
    const m = wood({
      seed: 7,
      light: [0.46, 0.33, 0.21],
      dark: [0.3, 0.19, 0.11],
      rings: 42,
      repeat: [1, 2],
      key: 'foyer-timber',
    });
    return new THREE.MeshStandardMaterial({
      map: m.map,
      normalMap: m.normalMap,
      roughness: 0.55,
      metalness: 0.02,
    });
  });

const brassMat = () =>
  once('brass', () => {
    const m = brushed({ seed: 9, colour: [0.74, 0.58, 0.3], key: 'foyer-brass' });
    return new THREE.MeshStandardMaterial({
      map: m.map,
      normalMap: m.normalMap,
      roughness: 0.3,
      metalness: 0.85,
    });
  });

const paperMats = () =>
  once('paper', () => [
    new THREE.MeshStandardMaterial({ color: 0xf0e9d8, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0xdfd6c0, roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: 0xc9b8a0, roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: 0xa8b6b2, roughness: 0.92 }),
  ]);

// -------------------------------------------------------------- the plan map

/**
 * The gallery plan, drawn to a canvas: four wings off a central rotunda,
 * thin ink lines on cream, and a red dot saying where you are standing.
 */
function planTexture() {
  return once('plan', () => {
    const W = 1024;
    const H = 720;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');

    const INK = '#2f2a24';
    const FAINT = '#b3a892';
    const CREAM = '#f4ecdb';

    // paper, with a faint mottle so it is not a flat fill
    x.fillStyle = CREAM;
    x.fillRect(0, 0, W, H);
    const rnd = mulberry32(4);
    for (let i = 0; i < 2600; i++) {
      const a = rnd() * 0.05;
      x.fillStyle = rnd() > 0.5 ? `rgba(120,105,80,${a})` : `rgba(255,255,255,${a})`;
      x.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3);
    }

    // border rules
    x.strokeStyle = INK;
    x.lineWidth = 2;
    x.strokeRect(22, 22, W - 44, H - 44);
    x.lineWidth = 0.8;
    x.strokeRect(31, 31, W - 62, H - 62);

    const CX = 512;
    const CY = 372;
    const R = 90; // rotunda outer wall
    const wallW = 2.6;

    // ---- rotunda floor: a compass rose of radial ticks + inner ring
    x.save();
    x.strokeStyle = FAINT;
    x.lineWidth = 0.7;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      x.beginPath();
      x.moveTo(CX + Math.cos(a) * 42, CY + Math.sin(a) * 42);
      x.lineTo(CX + Math.cos(a) * (R - 12), CY + Math.sin(a) * (R - 12));
      x.stroke();
    }
    for (const r of [42, R - 12]) {
      x.beginPath();
      x.arc(CX, CY, r, 0, Math.PI * 2);
      x.stroke();
    }
    x.restore();

    // ---- wings. each is [x0, y0, x1, y1] in canvas space, plus the side that
    // opens onto the rotunda.
    const wings = {
      north: [412, 118, 612, 300],
      south: [412, 444, 612, 636],
      east: [636, 296, 946, 448],
      west: [78, 296, 388, 448],
    };

    const room = (x0, y0, x1, y1) => {
      x.strokeStyle = INK;
      x.lineWidth = wallW;
      x.strokeRect(x0, y0, x1 - x0, y1 - y0);
    };

    for (const k of Object.keys(wings)) {
      const [x0, y0, x1, y1] = wings[k];
      room(x0, y0, x1, y1);
    }

    // internal partitions (thin) — a few gallery rooms per wing
    x.strokeStyle = INK;
    x.lineWidth = 1.5;
    const part = (x0, y0, x1, y1) => {
      x.beginPath();
      x.moveTo(x0, y0);
      x.lineTo(x1, y1);
      x.stroke();
    };
    // north: two rooms stacked, with a doorway gap in the divider
    part(412, 196, 480, 196);
    part(544, 196, 612, 196);
    // south: three rooms
    part(412, 508, 478, 508);
    part(546, 508, 612, 508);
    part(412, 572, 478, 572);
    part(546, 572, 612, 572);
    // east: two rooms side by side
    part(792, 296, 792, 348);
    part(792, 396, 792, 448);
    // west: two rooms side by side
    part(232, 296, 232, 348);
    part(232, 396, 232, 448);

    // ---- corridors from the rotunda into each wing (two parallel walls)
    x.lineWidth = wallW;
    const corridor = (ax, ay, bx, by, half) => {
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(ax + nx * half * s, ay + ny * half * s);
        x.lineTo(bx + nx * half * s, by + ny * half * s);
        x.stroke();
      }
    };
    corridor(CX, CY - R + 4, CX, 300, 34);
    corridor(CX, CY + R - 4, CX, 444, 34);
    corridor(CX + R - 4, CY, 636, CY, 30);
    corridor(CX - R + 4, CY, 388, CY, 30);

    // ---- rotunda wall last, with gaps where the corridors meet it
    x.strokeStyle = INK;
    x.lineWidth = wallW + 0.6;
    const gap = 0.24; // radians, half-width of each opening
    for (let q = 0; q < 4; q++) {
      const a0 = -Math.PI / 2 + q * (Math.PI / 2) + gap;
      const a1 = -Math.PI / 2 + (q + 1) * (Math.PI / 2) - gap;
      x.beginPath();
      x.arc(CX, CY, R, a0, a1);
      x.stroke();
    }

    // benches in the rotunda: four short arcs
    x.strokeStyle = FAINT;
    x.lineWidth = 4;
    for (let q = 0; q < 4; q++) {
      const mid = -Math.PI / 4 + (q * Math.PI) / 2;
      x.beginPath();
      x.arc(CX, CY, R - 22, mid - 0.3, mid + 0.3);
      x.stroke();
    }

    // ---- labels
    const label = (text, cx, cy, size = 19) => {
      x.font = `${size}px Georgia, "Times New Roman", serif`;
      x.fillStyle = INK;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(text, cx, cy);
    };

    label('Clair de Ligne', 512, 96);
    label("The Cartographer's Atelier", 791, 478);
    label('Five a Day', 233, 478);
    label('The Long Room', 512, 666);

    // title, top-left, letterspaced small caps
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    x.fillStyle = INK;
    x.font = '20px Georgia, serif';
    let tx = 56;
    for (const ch of 'GALLERY PLAN') {
      x.fillText(ch, tx, 68);
      tx += x.measureText(ch).width + 3.4;
    }
    x.strokeStyle = INK;
    x.lineWidth = 0.9;
    x.beginPath();
    x.moveTo(56, 78);
    x.lineTo(tx - 3.4, 78);
    x.stroke();
    x.font = 'italic 13px Georgia, serif';
    x.fillStyle = '#6b6152';
    x.fillText('principal floor', 56, 96);

    // compass, top-right
    const NX = 940;
    const NY = 86;
    x.strokeStyle = INK;
    x.lineWidth = 1;
    x.beginPath();
    x.arc(NX, NY, 26, 0, Math.PI * 2);
    x.stroke();
    x.beginPath();
    x.moveTo(NX, NY - 20);
    x.lineTo(NX - 7, NY + 8);
    x.lineTo(NX, NY + 2);
    x.lineTo(NX + 7, NY + 8);
    x.closePath();
    x.fillStyle = INK;
    x.fill();
    x.font = '11px Georgia, serif';
    x.textAlign = 'center';
    x.fillText('N', NX, NY + 22);

    // scale bar, bottom-right
    x.textAlign = 'left';
    x.lineWidth = 1;
    x.strokeStyle = INK;
    x.strokeRect(846, 656, 120, 6);
    x.fillStyle = INK;
    x.fillRect(846, 656, 40, 6);
    x.fillRect(926, 656, 40, 6);
    x.font = '11px Georgia, serif';
    x.fillText('0', 843, 650);
    x.fillText('20 m', 950, 650);

    // ---- YOU ARE HERE
    const HX = CX;
    const HY = CY + 62;
    x.strokeStyle = '#a8321f';
    x.fillStyle = '#a8321f';
    x.lineWidth = 1.2;
    x.beginPath();
    x.arc(HX, HY, 16, 0, Math.PI * 2);
    x.stroke();
    x.beginPath();
    x.arc(HX, HY, 7, 0, Math.PI * 2);
    x.fill();
    // leader out into the empty quarter, south-east of the rotunda
    x.beginPath();
    x.moveTo(HX + 14, HY + 8);
    x.lineTo(HX + 88, HY + 86);
    x.lineTo(HX + 188, HY + 86);
    x.stroke();
    x.font = '16px Georgia, serif';
    x.textAlign = 'left';
    x.textBaseline = 'bottom';
    let hx = HX + 194;
    for (const ch of 'YOU ARE HERE') {
      x.fillText(ch, hx, HY + 92);
      hx += x.measureText(ch).width + 2.2;
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  });
}

// ------------------------------------------------------------------ leaflets

/** A little fan of folded leaflets, standing in a shallow timber tray. */
function leafletStand(rnd, withTray = true) {
  const g = new THREE.Group();
  const timber = timberMat();
  const papers = paperMats();

  if (withTray) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.16), timber);
    tray.position.y = 0.009;
    g.add(tray);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.014), timber);
    lip.position.set(0, 0.034, -0.073);
    lip.rotation.x = -0.12;
    g.add(lip);
  }

  // four leaflets, leaning on the lip, each slightly askew
  const leafGeo = new THREE.BoxGeometry(0.105, 0.148, 0.006);
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(leafGeo, papers[i % papers.length]);
    const t = i / 3 - 0.5;
    l.position.set(t * 0.1 + (rnd() - 0.5) * 0.012, 0.09, 0.012 + i * 0.011);
    l.rotation.set(-0.34 + (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.06);
    g.add(l);
  }
  return g;
}

// ---------------------------------------------------------------- the desk

/** The faceted plan of the counter, as a THREE.Shape (shape y = -world z). */
function counterOutline(grow, backZ) {
  const halfW = 1.4 + grow;
  const R = 2.6 + grow;
  const a = Math.asin(1.4 / 2.6);
  const zOff = -Math.cos(a) * 2.6; // so the ends sit at z = 0
  const s = new THREE.Shape();
  const N = 5; // five facets across the front
  for (let i = 0; i <= N; i++) {
    const t = -a + (i / N) * 2 * a;
    const px = Math.sin(t) * R;
    const pz = Math.cos(t) * R + zOff;
    if (i === 0) s.moveTo(px, -pz);
    else s.lineTo(px, -pz);
  }
  s.lineTo(halfW, -backZ);
  s.lineTo(-halfW, -backZ);
  s.closePath();
  return s;
}

function desk(rnd) {
  const g = new THREE.Group();
  const stone = stoneMat();
  const timber = timberMat();
  const brass = brassMat();

  const H = 1.1;
  const topT = 0.055;
  const backZ = -0.32;

  const extrude = (shape, depth) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 2 });

  // plinth: recessed, so the counter reads as floating a little
  const plinth = new THREE.Mesh(extrude(counterOutline(-0.05, backZ + 0.05), 0.09), stone);
  plinth.rotation.x = -Math.PI / 2;
  g.add(plinth);

  // timber body
  const body = new THREE.Mesh(extrude(counterOutline(0, backZ), H - topT - 0.09), timber);
  body.rotation.x = -Math.PI / 2;
  body.position.y = 0.09;
  g.add(body);

  // a brass reveal line where timber meets stone
  const reveal = new THREE.Mesh(extrude(counterOutline(0.012, backZ - 0.012), 0.012), brass);
  reveal.rotation.x = -Math.PI / 2;
  reveal.position.y = H - topT - 0.012;
  g.add(reveal);

  // stone top, overhanging all round
  const top = new THREE.Mesh(extrude(counterOutline(0.05, backZ - 0.05), topT), stone);
  top.rotation.x = -Math.PI / 2;
  top.position.y = H - topT;
  g.add(top);

  // the working side: two shelves cantilevered off the back, where the staff
  // keep the tickets and the lost umbrellas
  const shelfZ = backZ - 0.15;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.035, 0.28), timber);
  shelf.position.set(0, 0.66, shelfZ);
  g.add(shelf);
  const shelf2 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.03, 0.24), timber);
  shelf2.position.set(0, 0.32, shelfZ - 0.02);
  g.add(shelf2);
  const bracketGeo = new THREE.BoxGeometry(0.035, 0.72, 0.29);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(bracketGeo, timber);
    b.position.set(s * 1.13, 0.36, shelfZ);
    g.add(b);
  }
  // a couple of boxed-up leaflet bundles on the lower shelf
  const papers2 = paperMats();
  const bundleGeo = new THREE.BoxGeometry(0.24, 0.09, 0.17);
  for (let i = 0; i < 2; i++) {
    const bx = new THREE.Mesh(bundleGeo, papers2[i + 1]);
    bx.position.set(-0.7 + i * 0.32, 0.38, shelfZ - 0.01);
    bx.rotation.y = (rnd() - 0.5) * 0.2;
    g.add(bx);
  }

  // the top of the counter, at the centre facet
  const topY = H + 0.002;
  const surfaceZ = 0.36; // roughly where the crown of the arc sits

  // stack of leaflets, squared off, plus one slipping off the pile
  const stack = new THREE.Group();
  const papers = paperMats();
  const sheetGeo = new THREE.BoxGeometry(0.17, 0.012, 0.23);
  for (let i = 0; i < 6; i++) {
    const sh = new THREE.Mesh(sheetGeo, papers[i % 2]);
    sh.position.set((rnd() - 0.5) * 0.012, 0.006 + i * 0.012, (rnd() - 0.5) * 0.012);
    sh.rotation.y = (rnd() - 0.5) * 0.07;
    stack.add(sh);
  }
  const loose = new THREE.Mesh(sheetGeo, papers[3]);
  loose.position.set(0.15, 0.078, 0.04);
  loose.rotation.set(0, 0.55, 0.03);
  stack.add(loose);
  stack.position.set(-0.5, topY, surfaceZ - 0.12);
  g.add(stack);

  // brass bell: a base disc, a dome, a stem and a button
  const bell = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.014, 20), brass);
  base.position.y = 0.007;
  bell.add(base);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    brass
  );
  dome.position.y = 0.016;
  dome.scale.y = 0.82;
  bell.add(dome);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), brass);
  stem.position.y = 0.068;
  bell.add(stem);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), brass);
  button.position.y = 0.082;
  bell.add(button);
  bell.position.set(0.52, topY, surfaceZ - 0.14);
  g.add(bell);

  // a small brass card holder — "TICKETS" without needing a word
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.002, 0.09), brass);
  card.position.set(0.05, topY + 0.001, surfaceZ - 0.06);
  card.rotation.y = 0.06;
  g.add(card);

  return g;
}

// ---------------------------------------------------------------- the kiosk

function kiosk() {
  const g = new THREE.Group();
  const stone = stoneMat();
  const timber = timberMat();
  const brass = brassMat();

  // base and column
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.05, 24), stone);
  foot.position.y = 0.025;
  g.add(foot);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.05, 20), brass);
  collar.position.y = 0.07;
  g.add(collar);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.92, 8), timber);
  post.position.y = 0.09 + 0.46;
  g.add(post);

  // the angled panel, leaning back from the vertical so you read it from above
  const panel = new THREE.Group();
  panel.position.set(0, 1.12, 0.02);
  panel.rotation.x = -0.5;
  g.add(panel);

  const PW = 0.86;
  const PH = 0.61;

  // brass backing plate, a whisker bigger than the face — reads as a frame
  const backing = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.05, PH + 0.05, 0.035), brass);
  panel.add(backing);
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(PW, PH, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.8 })
  );
  bed.position.z = 0.02;
  panel.add(bed);

  // the plan itself
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(PW - 0.03, PH - 0.03),
    new THREE.MeshStandardMaterial({
      map: planTexture(),
      roughness: 0.72,
      metalness: 0,
      emissive: 0xffffff,
      emissiveMap: planTexture(),
      emissiveIntensity: 0.16,
    })
  );
  face.position.z = 0.027;
  panel.add(face);

  // two shoulders joining panel to post
  const armGeo = new THREE.BoxGeometry(0.03, 0.16, 0.05);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, brass);
    arm.position.set(s * 0.2, -0.16, -0.05);
    panel.add(arm);
  }

  return g;
}

// -------------------------------------------------------------------- build

export function build(opts = {}) {
  const { kind = 'desk', seed = 3 } = opts;
  const rnd = mulberry32(seed);

  let g;
  if (kind === 'kiosk') g = kiosk();
  else if (kind === 'leaflets') g = leafletStand(rnd);
  else g = desk(rnd);

  g.userData.kind = kind;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
