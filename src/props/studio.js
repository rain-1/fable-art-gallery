// The studio props: the furniture of making, not of showing. An easel with a
// canvas turned back-to-front (the stretcher and the staples are the good side),
// an architect's plan chest full of thin drawers, and a worktable with the
// day's tools left where they fell.
//
//   build({ kind: 'easel', canvas: true })
//   build({ kind: 'plancabinet' })
//   build({ kind: 'worktable' })

import * as THREE from 'three';
import { wood, brushed } from '../textures.js';
import { mulberry32 } from '../noise.js';

export const meta = {
  name: 'Studio',
  // the easel, the default kind; the other kinds set their own on userData
  footprint: [0.78, 1.72, 0.66],
  solid: true,
};

const FOOTPRINTS = {
  easel: [0.78, 1.72, 0.66],
  plancabinet: [1.4, 0.9, 0.78],
  worktable: [2.1, 0.78, 0.86],
};

// The preview harness calls build({}) with no options, so let the module's own
// URL choose the default kind: /src/props/studio.js?kind=plancabinet
const URL_OPTS = (() => {
  try {
    const q = new URL(import.meta.url).searchParams;
    const k = q.get('kind');
    return { kind: FOOTPRINTS[k] ? k : null, canvas: q.get('canvas') === '1' };
  } catch {
    return { kind: null, canvas: false };
  }
})();

// ---------------------------------------------------------------- materials

let cache = null;

function materials() {
  if (cache) return cache;

  // Pine: knocked about, paint-flecked, the colour of a workshop.
  const pine = wood({
    seed: 31,
    light: [0.62, 0.47, 0.3],
    dark: [0.36, 0.25, 0.14],
    rings: 16,
    repeat: [1, 3],
    key: 'studio-pine',
  });
  // Mahogany, for the plan chest: darker, tighter, a piece of proper furniture.
  const mahog = wood({
    seed: 9,
    light: [0.34, 0.17, 0.1],
    dark: [0.16, 0.07, 0.04],
    rings: 34,
    repeat: [2, 1],
    key: 'studio-mahogany',
  });
  const brassMaps = brushed({ seed: 17, colour: [0.75, 0.6, 0.26], key: 'studio-brass' });

  cache = {
    pine: new THREE.MeshStandardMaterial({
      map: pine.map,
      normalMap: pine.normalMap,
      roughness: 0.78,
      metalness: 0.02,
    }),
    mahogany: new THREE.MeshStandardMaterial({
      map: mahog.map,
      normalMap: mahog.normalMap,
      roughness: 0.42,
      metalness: 0.03,
    }),
    brass: new THREE.MeshStandardMaterial({
      map: brassMaps.map,
      normalMap: brassMaps.normalMap,
      color: 0xffe6ad,
      roughness: 0.34,
      metalness: 0.92,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0xb9bec6,
      roughness: 0.28,
      metalness: 0.95,
    }),
    linen: new THREE.MeshStandardMaterial({
      map: linenTexture(),
      color: 0xd9cfb6,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    paper: new THREE.MeshStandardMaterial({
      map: paperTexture(),
      // cartridge paper, not printer paper: knocking the white back is what lets
      // the pencil lines survive the gallery's key light
      color: 0xc9c2ae,
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    label: new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.9 }),
  };
  return cache;
}

/** Raw canvas duck: a woven tooth, so the back of a stretched canvas reads as cloth. */
function linenTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfc3a6';
  ctx.fillRect(0, 0, size, size);
  const rand = mulberry32(4);
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = `rgba(90,74,48,${0.05 + rand() * 0.06})`;
    ctx.fillRect(i, 0, 1, size);
    ctx.fillRect(0, i, size, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(10, 10);
  return t;
}

/**
 * A loose sheet: cartridge paper with a few faint pencil lines on it — a ruled
 * margin, a half-drawn box, some construction lines that went nowhere.
 */
function paperTexture() {
  const w = 256;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rand = mulberry32(88);

  ctx.fillStyle = '#efe9dc';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(150,140,120,${rand() * 0.09})`;
    ctx.fillRect(rand() * w, rand() * h, 1, 1);
  }

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(48,48,60,0.8)';
  ctx.beginPath(); // margin
  ctx.moveTo(26, 12);
  ctx.lineTo(26, h - 12);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(48,48,60,0.7)';
  ctx.strokeRect(52, 40, 120, 84); // the box that is the drawing

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(48,48,60,0.45)'; // construction lines, ruled past the corners
  ctx.beginPath();
  for (const y of [40, 124]) {
    ctx.moveTo(36, y);
    ctx.lineTo(w - 20, y);
  }
  for (const x of [52, 172]) {
    ctx.moveTo(x, 24);
    ctx.lineTo(x, h - 24);
  }
  ctx.moveTo(52, 40);
  ctx.lineTo(172, 124);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58,58,70,0.36)'; // a scribbled note in the corner
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const y = h - 46 + i * 7;
    ctx.moveTo(196, y);
    ctx.lineTo(196 + 34 * (0.4 + rand() * 0.6), y);
  }
  ctx.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const finish = (g) =>
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

// ------------------------------------------------------------------- easel

function buildEasel(opts, M, rand) {
  const { canvas: withCanvas = URL_OPTS.canvas } = opts;
  const g = new THREE.Group();

  const H = 1.72; // upright length
  const rake = 0.1; // radians the front frame leans back
  const frame = new THREE.Group();
  frame.rotation.x = -rake;
  g.add(frame);

  // two uprights, splayed a little so the thing can't be pushed over
  const upright = new THREE.BoxGeometry(0.05, H, 0.038);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(upright, M.pine);
    leg.position.set(s * 0.26, H / 2, 0.06);
    leg.rotation.z = -s * 0.055;
    frame.add(leg);
  }

  // crossbars: one low behind the tray, one up under the clamp
  const barGeo = new THREE.BoxGeometry(0.62, 0.05, 0.03);
  for (const y of [0.5, 1.34]) {
    const bar = new THREE.Mesh(barGeo, M.pine);
    bar.position.set(0, y, 0.045);
    frame.add(bar);
  }

  // the tray: a shelf on two brackets, raised and lowered a thousand times, and
  // currently sitting a little off-square
  const tray = new THREE.Group();
  tray.position.set(0, 0.6 + rand() * 0.02, 0.1);
  tray.rotation.z = (rand() - 0.5) * 0.018;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.022, 0.12), M.pine);
  shelf.position.z = 0.05;
  tray.add(shelf);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.045, 0.016), M.pine);
  lip.position.set(0, 0.03, 0.105);
  tray.add(lip);
  const bracketGeo = new THREE.BoxGeometry(0.03, 0.11, 0.028);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(bracketGeo, M.pine);
    b.position.set(s * 0.28, -0.05, -0.005);
    tray.add(b);
  }
  frame.add(tray);

  // wing screws that lock the tray and the clamp to the uprights
  const screwGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10);
  const wingGeo = new THREE.BoxGeometry(0.042, 0.012, 0.006);
  const screws = [
    [-0.29, 0.6, 0.13],
    [0.29, 0.6, 0.13],
    [0, 1.5, 0.13],
  ];
  for (const [x, y, z] of screws) {
    const s = new THREE.Mesh(screwGeo, M.brass);
    s.rotation.x = Math.PI / 2;
    s.position.set(x, y, z);
    frame.add(s);
    const w = new THREE.Mesh(wingGeo, M.brass);
    w.position.set(x, y, z + 0.02);
    w.rotation.z = rand() * 1.2;
    frame.add(w);
  }

  // top clamp bar, slid down to hold a small canvas
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.026), M.pine);
  clamp.position.set(0, 1.5, 0.1);
  frame.add(clamp);

  // the third leg, raked back, hinged off the top
  // the third leg: raked back, hinged just under the top of the frame, so the
  // whole thing stands as an A and the silhouette is unmistakably an easel
  const topY = H - 0.08;
  const topZ = 0.06 - Math.sin(rake) * (H - 0.08); // where the frame's top is, after the rake
  const tilt = 0.34;
  const bl = topY / Math.cos(tilt) + 0.02; // long enough that its foot reaches the floor
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, bl, 0.04), M.pine);
  back.rotation.x = tilt;
  back.position.set(0, topY - (Math.cos(tilt) * bl) / 2, topZ - (Math.sin(tilt) * bl) / 2 + 0.01);
  g.add(back);
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 10), M.brass);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, topY, topZ + 0.005);
  g.add(hinge);

  if (withCanvas) {
    // Turned to the wall: what you see is the stretcher, the cross-brace, the
    // slack of the duck between the bars, and the staples.
    const cw = 0.62;
    const ch = 0.78;
    const bar = 0.042; // stretcher bar width
    const deep = 0.022;
    const c = new THREE.Group();
    c.position.set(0, 0.62 + ch / 2, 0.135);
    c.rotation.x = -rake + 0.01;
    c.rotation.z = (rand() - 0.5) * 0.012;
    frame.add(c);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), M.linen);
    cloth.position.z = -deep / 2;
    c.add(cloth);

    const railH = new THREE.BoxGeometry(cw, bar, deep);
    const railV = new THREE.BoxGeometry(bar, ch - bar * 2, deep);
    for (const y of [(ch - bar) / 2, -(ch - bar) / 2]) {
      const m = new THREE.Mesh(railH, M.pine);
      m.position.set(0, y, 0);
      c.add(m);
    }
    for (const x of [(cw - bar) / 2, -(cw - bar) / 2]) {
      const m = new THREE.Mesh(railV, M.pine);
      m.position.set(x, 0, 0);
      c.add(m);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(cw - bar * 2, 0.03, deep * 0.7), M.pine);
    brace.position.set(0, 0.02, -0.003);
    c.add(brace);

    // staples: one instanced mesh, hammered in at slightly wrong angles
    const n = 26;
    const staples = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.016, 0.005, 0.003),
      M.steel,
      n
    );
    const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const side = i % 4;
      const t = (Math.floor(i / 4) + 0.5) / 7;
      const jx = (rand() - 0.5) * 0.012;
      if (side < 2) {
        const x = -cw / 2 + bar / 2 + (cw - bar) * t + jx;
        d.position.set(x, side === 0 ? (ch - bar) / 2 : -(ch - bar) / 2, deep / 2 + 0.001);
        d.rotation.set(0, 0, Math.PI / 2 + (rand() - 0.5) * 0.35);
      } else {
        const y = -ch / 2 + bar / 2 + (ch - bar) * t + jx;
        d.position.set(side === 2 ? (cw - bar) / 2 : -(cw - bar) / 2, y, deep / 2 + 0.001);
        d.rotation.set(0, 0, (rand() - 0.5) * 0.35);
      }
      d.updateMatrix();
      staples.setMatrixAt(i, d.matrix);
    }
    staples.castShadow = true;
    c.add(staples);
  }

  return g;
}

// ------------------------------------------------------------- plan cabinet

function buildPlanChest(opts, M, rand) {
  const g = new THREE.Group();
  const W = 1.4;
  const D = 0.78;
  const H = 0.9;
  const plinth = 0.08;
  const wall = 0.024;

  // carcass: sides, top, back — no front, the drawers are the front
  const sideGeo = new THREE.BoxGeometry(wall, H - plinth, D);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(sideGeo, M.mahogany);
    side.position.set((s * (W - wall)) / 2, plinth + (H - plinth) / 2, 0);
    g.add(side);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(W - wall * 2, H - plinth, wall), M.mahogany);
  back.position.set(0, plinth + (H - plinth) / 2, -(D - wall) / 2);
  g.add(back);

  // a top with an overhang and a lip: this is where you unroll the drawing
  const top = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.03, D + 0.04), M.mahogany);
  top.position.y = H - 0.015;
  g.add(top);
  const bead = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.014, 0.012), M.mahogany);
  bead.position.set(0, H - 0.036, (D + 0.04) / 2 - 0.006);
  g.add(bead);

  // plinth, set back so the chest looks heavy and floats a shadow under itself
  const base = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, plinth, D - 0.05), M.mahogany);
  base.position.y = plinth / 2;
  g.add(base);

  // --- the drawers. One geometry, one material, eight instances.
  const N = 8;
  const gap = 0.006;
  const stack = H - plinth - 0.05;
  const dh = stack / N - gap; // drawer front height: thin, as a plan chest's are
  const fw = W - 0.012;
  const fz = (D - wall) / 2 + 0.008;
  const y0 = plinth + dh / 2 + 0.008;

  const fronts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(fw, dh, 0.02),
    M.mahogany,
    N
  );
  const handles = new THREE.InstancedMesh(
    // a cup handle: a half-torus, sunk into the front
    new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI),
    M.brass,
    N * 2
  );
  const plates = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.15, 0.038, 0.004),
    M.brass,
    N
  );
  const labels = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.132, 0.024),
    M.label,
    N
  );

  const OPEN = N - 2; // this one is standing open, so the closed set skips it
  const d = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const y = y0 + i * (dh + gap);
    // every drawer is pushed home by a different hand: a millimetre or two proud
    const proud = rand() * 0.006;
    const tilt = (rand() - 0.5) * 0.004;

    if (i === OPEN) {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0, 0);
      d.scale.set(0, 0, 0);
      d.updateMatrix();
      d.scale.set(1, 1, 1);
      fronts.setMatrixAt(i, d.matrix);
      handles.setMatrixAt(i * 2, d.matrix);
      handles.setMatrixAt(i * 2 + 1, d.matrix);
      plates.setMatrixAt(i, d.matrix);
      labels.setMatrixAt(i, d.matrix);
      continue;
    }

    d.position.set(0, y, fz + proud);
    d.rotation.set(0, 0, tilt);
    d.updateMatrix();
    fronts.setMatrixAt(i, d.matrix);

    for (let s = 0; s < 2; s++) {
      const x = s === 0 ? -0.42 : 0.42;
      d.position.set(x, y - 0.004 + tilt * x, fz + proud + 0.012);
      d.rotation.set(0, 0, Math.PI); // cup opening upward
      d.updateMatrix();
      handles.setMatrixAt(i * 2 + s, d.matrix);
    }

    d.rotation.set(0, 0, tilt);
    d.position.set(0, y + tilt * 0, fz + proud + 0.011);
    d.updateMatrix();
    plates.setMatrixAt(i, d.matrix);
    d.position.z = fz + proud + 0.0135;
    d.updateMatrix();
    labels.setMatrixAt(i, d.matrix);
  }
  for (const im of [fronts, handles, plates, labels]) {
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }

  // one drawer left open a hand's width — nobody ever closes the top one
  const open = new THREE.Group();
  const oy = y0 + (N - 2) * (dh + gap);
  open.position.set(0, oy, fz + 0.09);
  g.add(open);
  const of_ = new THREE.Mesh(new THREE.BoxGeometry(fw, dh, 0.02), M.mahogany);
  open.add(of_);
  const sides = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.03, dh * 0.75, 0.24), M.mahogany);
  sides.position.set(0, -0.002, -0.13);
  open.add(sides);
  for (let s = 0; s < 2; s++) {
    const cup = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI), M.brass);
    cup.rotation.z = Math.PI;
    cup.position.set(s === 0 ? -0.42 : 0.42, -0.004, 0.012);
    open.add(cup);
  }
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), M.paper);
  sheet.rotation.x = -Math.PI / 2;
  sheet.rotation.z = (rand() - 0.5) * 0.06;
  sheet.position.set(0.02, dh * 0.34, -0.12);
  open.add(sheet);

  return g;
}

// --------------------------------------------------------------- worktable

function buildWorktable(opts, M, rand) {
  const g = new THREE.Group();
  const W = 2.1;
  const D = 0.86;
  const H = 0.78;
  const t = 0.045;

  const top = new THREE.Mesh(new THREE.BoxGeometry(W, t, D), M.pine);
  top.position.y = H - t / 2;
  g.add(top);
  // an apron under the top, and the whole thing stops looking like a plank
  const apronL = new THREE.BoxGeometry(W - 0.16, 0.08, 0.02);
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(apronL, M.pine);
    a.position.set(0, H - t - 0.05, (s * (D - 0.16)) / 2);
    g.add(a);
  }

  const legGeo = new THREE.BoxGeometry(0.07, H - t, 0.07);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, M.pine);
      leg.position.set(sx * (W / 2 - 0.09), (H - t) / 2, sz * (D / 2 - 0.09));
      g.add(leg);
    }
  }
  // an H of stretchers: one across each pair of legs, one long rail joining them
  const endGeo = new THREE.BoxGeometry(0.045, 0.05, D - 0.18);
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(endGeo, M.pine);
    s.position.set(sx * (W / 2 - 0.09), 0.2, 0);
    g.add(s);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, 0.05, 0.04), M.pine);
  rail.position.set(0, 0.2, 0);
  g.add(rail);

  const y = H + 0.002; // everything below lies ON the top

  // three sheets: one squared up under the rule, two shoved aside as they were
  // finished with. A0 paper on a big table, so they read from across the room.
  const sheetGeo = new THREE.PlaneGeometry(0.5, 0.375);
  const sheets = [
    [-0.5, 0.03, 0.03],
    [-0.16, 0.13, -0.38],
    [0.24, -0.06, 0.62],
  ];
  sheets.forEach(([sx, sz, rz], i) => {
    const s = new THREE.Mesh(sheetGeo, M.paper);
    s.rotation.x = -Math.PI / 2;
    s.rotation.z = rz + (rand() - 0.5) * 0.08;
    s.position.set(sx, y + i * 0.0012, sz);
    g.add(s);
  });

  // a long steel rule laid across the sheet, and a short boxwood one beside it
  const rule = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.005, 0.038), M.steel);
  rule.position.set(-0.46, y + 0.005, -0.06);
  rule.rotation.y = 0.13;
  g.add(rule);
  const rule2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.007, 0.032), M.pine);
  rule2.position.set(0.1, y + 0.006, -0.24);
  rule2.rotation.y = -0.5;
  g.add(rule2);

  // scalpel: steel handle, and a blade set at a right angle so it catches light
  const knife = new THREE.Group();
  knife.position.set(0.42, y + 0.007, 0.26);
  knife.rotation.y = 0.75;
  g.add(knife);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0075, 0.006, 0.13, 8),
    M.steel
  );
  handle.rotation.z = Math.PI / 2;
  knife.add(handle);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.0012), M.steel);
  blade.position.set(0.088, 0.003, 0);
  blade.rotation.z = 0.1;
  knife.add(blade);

  // a pot of pencils, sharpened to different lengths
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.038, 0.11, 16, 1, true),
    M.brass
  );
  pot.material = M.brass;
  pot.position.set(0.78, y + 0.055, -0.16);
  g.add(pot);
  const potBase = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 16), M.brass);
  potBase.position.set(0.78, y + 0.004, -0.16);
  g.add(potBase);

  const n = 7;
  const pencils = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.19, 6),
    M.pine,
    n
  );
  const d = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.4;
    const r = 0.012 + rand() * 0.02;
    const lean = 0.1 + rand() * 0.22;
    d.position.set(
      0.78 + Math.cos(a) * r,
      y + 0.115 + rand() * 0.02,
      -0.16 + Math.sin(a) * r
    );
    d.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    d.updateMatrix();
    pencils.setMatrixAt(i, d.matrix);
  }
  pencils.castShadow = true;
  g.add(pencils);

  // and the pencil that rolled off the drawing and stopped against the rule
  const stray = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.17, 6),
    M.pine
  );
  stray.rotation.set(0, 0.25, Math.PI / 2);
  stray.position.set(-0.72, y + 0.005, 0.28);
  g.add(stray);

  return g;
}

// ------------------------------------------------------------------- build

/**
 * @param {object} opts - { kind: 'easel'|'plancabinet'|'worktable', canvas, seed }
 * @returns {THREE.Group} origin at the centre of the footprint, standing on y = 0
 */
export function build(opts = {}) {
  const { kind = URL_OPTS.kind ?? 'easel', seed = 7 } = opts;
  const M = materials();
  const rand = mulberry32(seed * 977 + 13);

  const g =
    kind === 'plancabinet'
      ? buildPlanChest(opts, M, rand)
      : kind === 'worktable'
        ? buildWorktable(opts, M, rand)
        : buildEasel(opts, M, rand);

  g.userData.footprint = FOOTPRINTS[kind] ?? FOOTPRINTS.easel;
  finish(g);
  return g;
}
