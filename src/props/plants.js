// Potted plants. The thing that makes a gallery feel like somewhere people work
// rather than a rendering of one. Three kinds, one build():
//
//   build({ kind: 'fig' })    fiddle-leaf fig, ~1.9m, glazed ceramic pot
//   build({ kind: 'palm' })   kentia palm, ~2.2m, concrete cube planter
//   build({ kind: 'olive' })  gnarled olive, ~1.2m, terracotta pot
//
// Leaves are drawn as silhouettes on a canvas (alpha + veins baked into the
// albedo) and mapped onto planes that are bent twice: an arch along the midrib
// and a curl across it. Every leaf's angle, size and droop comes off a seeded
// RNG, then the whole canopy is merged into ONE mesh so a plant costs about
// six draw calls no matter how many leaves it has.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise2, fbm, lerp } from '../noise.js';
import { plaster } from '../textures.js';

export const meta = {
  name: 'Potted Plant',
  footprint: [0.9, 1.9, 0.9],
  solid: true,
};

const texCache = new Map();

/** Symmetric jitter in [-a, a] from an RNG. */
const jit_ = (rnd, a) => (rnd() - 0.5) * 2 * a;

/* ---------------------------------------------------------------- leaf art */

function leafCanvas(kind, seed) {
  const key = `leaf-${kind}-${seed}`;
  if (texCache.has(key)) return texCache.get(key);

  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const rnd = mulberry32(seed);
  const noise = makeNoise2(seed);

  // The leaf lives in UV space with its stalk at the bottom (v=0) and its tip
  // at the top (v=1); the geometry below is laid out to match.
  const cx = W / 2;

  const shade = (base, k) =>
    `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`;

  if (kind === 'fig') {
    const green = [46, 92, 51];
    // stalk
    x.strokeStyle = shade([120, 140, 90], 1);
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(cx, H);
    x.lineTo(cx, H * 0.86);
    x.stroke();

    // The fiddle-leaf paddle: narrow at the stalk, waisted, broad and blunt
    // at the top. Drawn as one closed bezier outline, mirrored.
    const outline = (inset) => {
      x.beginPath();
      x.moveTo(cx, H * 0.87 + inset);
      x.bezierCurveTo(cx + 58, H * 0.78, cx + 44, H * 0.60, cx + 62, H * 0.46);
      x.bezierCurveTo(cx + 86, H * 0.30, cx + 108, H * 0.16, cx + 66, H * 0.06);
      x.bezierCurveTo(cx + 40, 0, cx - 40, 0, cx - 66, H * 0.06);
      x.bezierCurveTo(cx - 108, H * 0.16, cx - 86, H * 0.30, cx - 62, H * 0.46);
      x.bezierCurveTo(cx - 44, H * 0.60, cx - 58, H * 0.78, cx, H * 0.87 + inset);
      x.closePath();
    };
    outline(0);
    x.fillStyle = shade(green, 1);
    x.fill();

    // mottled light across the blade so it isn't a flat chip of plastic
    x.save();
    outline(0);
    x.clip();
    const img = x.getImageData(0, 0, W, H);
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = (py * W + px) * 4;
        if (img.data[i + 3] < 8) continue;
        const n = fbm(noise, px / 40, py / 40, 3) * 0.22;
        // darker near the midrib channel, paler at the margins
        const rib = Math.abs(px - cx) / 110;
        const k = 0.86 + n + rib * 0.22;
        img.data[i] = Math.min(255, green[0] * k);
        img.data[i + 1] = Math.min(255, green[1] * k * 1.02);
        img.data[i + 2] = Math.min(255, green[2] * k);
      }
    }
    x.putImageData(img, 0, 0);

    // midrib + the deep sunken lateral veins that give a fig its corrugation
    x.strokeStyle = 'rgba(150,175,120,0.55)';
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(cx, H * 0.87);
    x.lineTo(cx, H * 0.04);
    x.stroke();
    x.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const t = 0.1 + (i / 8) * 0.72;
      const py = H * (0.86 - t * 0.82);
      const spread = 120 * Math.sin(t * Math.PI * 0.95);
      for (const s of [-1, 1]) {
        x.strokeStyle = `rgba(155,180,125,${0.2 + rnd() * 0.2})`;
        x.beginPath();
        x.moveTo(cx, py);
        x.quadraticCurveTo(cx + s * spread * 0.5, py - 22, cx + s * spread, py - 52);
        x.stroke();
      }
    }
    x.restore();
  } else if (kind === 'palm') {
    // A whole frond on one plane: a rachis with ~30 drooping leaflets. Cutting
    // the leaflets out of the alpha is what stops it reading as a green flag.
    const green = [56, 100, 60];

    // Leaflets: long, narrow, pointed, hanging BACK toward the base of the
    // frond and drooping at the tip. Short fat ones read as a fern; this is
    // the difference between a palm and a Christmas tree.
    const N = 22;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1); // 0 at base, 1 at tip
      const py = H * (0.99 - t * 0.95);
      const len = (58 + 62 * Math.sin(Math.pow(t, 0.6) * Math.PI * 0.95)) * (0.9 + rnd() * 0.22);
      const wide = (4.5 + 4 * Math.sin(t * Math.PI)) * (0.85 + rnd() * 0.35);
      // sweep: leaflets rake back toward the base, more so near the tip. Keep
      // this small — overlap the tips too far and the frond welds into a slab.
      const back = (0.10 + 0.22 * t) * len + rnd() * 8;
      const droop = 6 + rnd() * 10;
      for (const s of [-1, 1]) {
        const k = 0.72 + rnd() * 0.4 + (s < 0 ? 0.08 : 0);
        const ex = cx + s * len;
        const ey = py + back + droop;
        x.fillStyle = shade(green, k);
        x.beginPath();
        x.moveTo(cx, py - wide * 0.6);
        // upper edge out to the pointed tip
        x.quadraticCurveTo(cx + s * len * 0.55, py + back * 0.15, ex, ey);
        // lower edge back in, bellying a little so it's a blade not a spike
        x.quadraticCurveTo(
          cx + s * len * 0.45, py + back * 0.45 + wide * 1.5,
          cx, py + wide * 1.1
        );
        x.closePath();
        x.fill();
      }
    }

    // rachis last, over the leaflet roots
    x.strokeStyle = shade([84, 104, 64], 1);
    x.lineWidth = 7;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(cx, H);
    x.quadraticCurveTo(cx + 2, H * 0.5, cx, H * 0.035);
    x.stroke();
  } else {
    // olive: a sprig — one twig carrying a dozen small grey-green lances. Far
    // cheaper than modelling every leaf, and at three metres you cannot tell.
    const green = [116, 136, 100];
    const twig = (t) => [cx + 14 * Math.sin(t * 2.4) * (1 - t) - 6 * t, H * (1 - t)];

    x.strokeStyle = 'rgb(108,104,86)';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(cx, H);
    for (let t = 0; t <= 1; t += 0.05) {
      const [px, py] = twig(t);
      x.lineTo(px, py);
    }
    x.stroke();

    // Densely leafed: pairs at every node, plus offset fillers, so the sprig
    // reads as a tuft of foliage and not a bare stick with flags on it.
    const leaf = (px, py, len, ang, k) => {
      const ex = px + Math.cos(ang) * len;
      const ey = py + Math.sin(ang) * len;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const w = len * 0.30;
      x.fillStyle = shade(green, k);
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(px + Math.cos(ang) * len * 0.45 + nx * w, py + Math.sin(ang) * len * 0.45 + ny * w, ex, ey);
      x.quadraticCurveTo(px + Math.cos(ang) * len * 0.45 - nx * w, py + Math.sin(ang) * len * 0.45 - ny * w, px, py);
      x.closePath();
      x.fill();
      // pale midrib — olive leaves have a silver one
      x.strokeStyle = `rgba(190,198,170,${0.25 + rnd() * 0.2})`;
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(ex, ey);
      x.stroke();
    };

    const N = 11;
    for (let i = 0; i < N; i++) {
      const t = 0.04 + (i / (N - 1)) * 0.94;
      const [px, py] = twig(t);
      const fade = 1 - t * 0.3;
      for (const s of [-1, 1]) {
        const len = (66 + rnd() * 30) * fade;
        // angle measured from straight up (-y), swung out to the side
        const ang = -Math.PI / 2 + s * (0.55 + rnd() * 0.55);
        leaf(px + s * 3, py, len, ang, 0.72 + rnd() * 0.5);
      }
      if (i % 2 === 0) {
        const len = (54 + rnd() * 26) * fade;
        leaf(px, py, len, -Math.PI / 2 + jit_(rnd, 0.3), 0.66 + rnd() * 0.3);
      }
    }
    // a terminal leaf so the twig never ends bare
    leaf(...twig(1), 62, -Math.PI / 2 + 0.1, 0.95);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/* ------------------------------------------------------------- leaf geometry */

/**
 * A plane running from y=0 (stalk) to y=len (tip), bent along its length
 * (`arch`, downward) and cupped across it (`curl`). Returns a fresh geometry.
 */
function leafGeo(len, width, arch, curl, twist) {
  const g = new THREE.PlaneGeometry(width, len, 3, 7);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    const ly = p.getY(i) + len / 2; // 0..len
    const t = ly / len;
    const u = lx / (width / 2); // -1..1
    // arch: accelerating droop toward the tip
    let z = -arch * t * t;
    // curl: the blade folds up around the midrib, more strongly near the tip
    z += curl * u * u * (0.35 + 0.65 * t);
    // a slow twist so no two leaves present the same face
    const a = twist * t;
    const nx = lx * Math.cos(a) - z * Math.sin(a);
    const nz = lx * Math.sin(a) + z * Math.cos(a);
    p.setXYZ(i, nx, ly, nz);
  }
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------- pieces */

function soilMat(seed) {
  const m = plaster({
    seed: seed + 7,
    colour: [0.16, 0.12, 0.09],
    mottle: 0.12,
    normalStrength: 1.4,
    key: 'plant-soil',
  });
  return new THREE.MeshStandardMaterial({
    map: m.map,
    normalMap: m.normalMap,
    roughness: 1,
    metalness: 0,
  });
}

function potMat(style, seed) {
  if (style === 'terracotta') {
    const m = plaster({
      seed: seed + 3,
      colour: [0.62, 0.34, 0.24],
      mottle: 0.07,
      normalStrength: 0.6,
      key: 'plant-terracotta',
    });
    return new THREE.MeshStandardMaterial({
      map: m.map, normalMap: m.normalMap, roughness: 0.85, metalness: 0,
    });
  }
  if (style === 'concrete') {
    const m = plaster({
      seed: seed + 5,
      colour: [0.58, 0.57, 0.55],
      mottle: 0.05,
      normalStrength: 0.8,
      key: 'plant-concrete',
    });
    return new THREE.MeshStandardMaterial({
      map: m.map, normalMap: m.normalMap, roughness: 0.92, metalness: 0.02,
    });
  }
  // glazed ceramic: near-flat colour, hard specular
  const m = plaster({
    seed: seed + 1,
    colour: [0.82, 0.81, 0.78],
    mottle: 0.02,
    normalStrength: 0.12,
    key: 'plant-glaze',
  });
  return new THREE.MeshStandardMaterial({
    map: m.map, normalMap: m.normalMap, roughness: 0.16, metalness: 0.05,
  });
}

/** A thrown pot: lathe profile, so it has a lip and a foot. */
function pot(style, h, rTop, rFoot, seed) {
  const pts = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // belly out a little in the middle, pull in at the foot
    const r = lerp(rFoot, rTop, Math.pow(t, 0.62)) + Math.sin(t * Math.PI) * rTop * 0.05;
    pts.push(new THREE.Vector2(r, t * h));
  }
  pts.push(new THREE.Vector2(rTop * 1.045, h));       // lip, flared
  pts.push(new THREE.Vector2(rTop * 1.03, h - 0.022));
  pts.push(new THREE.Vector2(rTop * 0.96, h - 0.03)); // and turned back inside
  pts.push(new THREE.Vector2(rTop * 0.95, h - 0.10));
  const g = new THREE.LatheGeometry(pts, 28);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, potMat(style, seed));
  return mesh;
}

/** Tapered, slightly kinked stem from a to b. */
function stem(x0, y0, z0, x1, y1, z1, r0, r1, mat, bend = 0) {
  const a = new THREE.Vector3(x0, y0, z0);
  const b = new THREE.Vector3(x1, y1, z1);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.x += bend;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const g = new THREE.TubeGeometry(curve, 6, 1, 7, false);
  // taper the tube by hand — TubeGeometry has a constant radius
  const p = g.attributes.position;
  const pts = curve.getPoints(6);
  for (let i = 0; i < p.count; i++) {
    const seg = Math.min(6, Math.floor(i / 8));
    const t = seg / 6;
    const c = pts[seg];
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    v.sub(c).multiplyScalar(lerp(r0, r1, t)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

/* -------------------------------------------------------------------- build */

export function build(opts = {}) {
  const { kind = 'fig', seed = 4, scale = 1 } = opts;
  const rnd = mulberry32(seed * 977 + (kind === 'fig' ? 1 : kind === 'palm' ? 2 : 3));
  const jit = (a) => (rnd() - 0.5) * 2 * a;

  const g = new THREE.Group();
  const leafParts = [];
  // Every leaf gets its own slight tint — older ones yellower, shaded ones
  // bluer and darker. One texture, but no two leaves the same colour.
  const push = (geo, m) => {
    geo.applyMatrix4(m);
    const n = geo.attributes.position.count;
    const k = 0.74 + rnd() * 0.42;
    const warm = 1 + jit(0.07);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = k * warm;
      col[i * 3 + 1] = k;
      col[i * 3 + 2] = k * (2 - warm) * 0.95;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    leafParts.push(geo);
  };
  const M = () => new THREE.Matrix4();

  const barkMat = new THREE.MeshStandardMaterial({
    color: kind === 'olive' ? 0x7d7768 : 0x6d6455,
    roughness: 0.95,
    metalness: 0,
  });

  let leafTex;
  let potH;
  let potR;

  if (kind === 'palm') {
    // ---- concrete cube planter
    potH = 0.46;
    potR = 0.28; // half-width
    const mat = potMat('concrete', seed);
    const box = new THREE.Mesh(new THREE.BoxGeometry(potR * 2, potH, potR * 2), mat);
    box.position.y = potH / 2;
    g.add(box);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(potR * 0.93, potR * 0.93, 0.06, 16),
      soilMat(seed)
    );
    soil.position.y = potH - 0.045;
    g.add(soil);

    leafTex = leafCanvas('palm', seed);

    // ---- fronds. Each rides a bare petiole out of the clump, then arches over.
    // The inner ones stand nearly straight (they carry the height), the outer
    // ones lean far out and hang — that contrast is what makes a kentia read as
    // a kentia and not a bundle of sticks.
    const N = 11;
    for (let i = 0; i < N; i++) {
      const a = i * 2.399 + jit(0.4);                  // golden angle, no rosette
      const rank = i / (N - 1);
      const lean = lerp(0.12, 0.95, rank) + jit(0.10); // radians from vertical
      const rise = lerp(0.72, 0.30, rank) + jit(0.05); // petiole length
      const len = lerp(1.15, 0.85, rank) * (0.92 + rnd() * 0.18);
      const wide = 0.50 + rnd() * 0.12;
      // arch: the more a frond leans, the harder its tip falls
      const arch = len * (0.30 + rank * 0.40 + rnd() * 0.12);

      const r0 = 0.035;
      const px = Math.cos(a) * r0;
      const pz = Math.sin(a) * r0;
      const tipX = px + Math.sin(lean) * Math.cos(a) * rise;
      const tipY = potH - 0.04 + Math.cos(lean) * rise;
      const tipZ = pz + Math.sin(lean) * Math.sin(a) * rise;

      g.add(stem(px, potH - 0.05, pz, tipX, tipY, tipZ, 0.017, 0.011, barkMat));

      const geo = leafGeo(len, wide, arch, 0.05, jit(0.3));
      const m = M()
        .makeTranslation(tipX, tipY, tipZ)
        .multiply(M().makeRotationY(-a))
        .multiply(M().makeRotationZ(lean + 0.12 + jit(0.08)))
        .multiply(M().makeRotationY(jit(0.3)));
      push(geo, m);
    }
  } else if (kind === 'olive') {
    // ---- terracotta pot
    potH = 0.34;
    potR = 0.21;
    const p = pot('terracotta', potH, potR, potR * 0.68, seed);
    g.add(p);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(potR * 0.9, potR * 0.9, 0.05, 20),
      soilMat(seed)
    );
    soil.position.y = potH - 0.075;
    g.add(soil);

    leafTex = leafCanvas('olive', seed);

    // ---- a short, gnarled, leaning trunk that forks
    const trunkTop = potH + 0.26;
    g.add(stem(jit(0.02), potH - 0.06, jit(0.02), 0.03, trunkTop, -0.02, 0.062, 0.040, barkMat, 0.05));

    const forks = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + jit(0.4);
      const L = 0.15 + rnd() * 0.07;
      const tip = new THREE.Vector3(
        0.03 + Math.cos(a) * L, trunkTop + 0.16 + rnd() * 0.08, -0.02 + Math.sin(a) * L
      );
      g.add(stem(0.03, trunkTop - 0.03, -0.02, tip.x, tip.y, tip.z, 0.032, 0.015, barkMat, Math.cos(a) * 0.05));
      forks.push(tip);
    }

    // ---- canopy: sprigs radiating from the fork tips, a loose grey-green cloud
    for (const tip of forks) {
      // sprigs fill a small ball around each fork tip: an olive's crown is a
      // loose cloud, not a starburst
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const up = 0.55 + rnd() * 0.85;
        const len = 0.20 + rnd() * 0.10;
        const geo = leafGeo(len, len * 0.85, len * 0.20, 0.04, jit(0.8));
        const dir = new THREE.Vector3(
          Math.cos(a) * (1 - up * 0.5), up, Math.sin(a) * (1 - up * 0.5)
        ).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const r = 0.055 + rnd() * 0.11;
        const b = rnd() * Math.PI * 2;
        const e = Math.acos(1 - 2 * rnd());
        const m = M().compose(
          tip.clone().add(new THREE.Vector3(
            r * Math.sin(e) * Math.cos(b),
            r * Math.cos(e) * 0.75 - 0.03,
            r * Math.sin(e) * Math.sin(b)
          )),
          q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2)),
          new THREE.Vector3(1, 1, 1)
        );
        push(geo, m);
      }
    }
  } else {
    // ---- fiddle-leaf fig: glazed cylinder pot
    potH = 0.44;
    potR = 0.26;
    const p = pot('glaze', potH, potR, potR * 0.72, seed);
    g.add(p);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(potR * 0.92, potR * 0.92, 0.05, 22),
      soilMat(seed)
    );
    soil.position.y = potH - 0.085;
    g.add(soil);

    leafTex = leafCanvas('fig', seed);

    // ---- one woody cane, leaning, with a single side shoot
    const topY = 1.58;
    const leanX = 0.11;
    g.add(stem(jit(0.01), potH - 0.10, jit(0.01), leanX, topY, 0.03, 0.070, 0.030, barkMat, -0.06));
    const shootTip = new THREE.Vector3(-0.22, 1.42, -0.10);
    g.add(stem(
      0.03, 0.92, 0.02,
      shootTip.x, shootTip.y, shootTip.z, 0.036, 0.019, barkMat, -0.09
    ));

    // where the cane is at height y
    const caneAt = (y) => {
      const t = (y - (potH - 0.10)) / (topY - (potH - 0.10));
      return new THREE.Vector3(leanX * t * t, y, 0.03 * t);
    };

    // ---- leaves: alternate up the cane, biggest low, tipping outward and up
    const N = 18;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const y = lerp(0.66, topY + 0.04, t) + jit(0.035);
      const a = i * 2.399 + jit(0.35);           // golden-angle phyllotaxis
      const len = lerp(0.52, 0.30, t) * (0.88 + rnd() * 0.24);
      const wide = len * 0.66;
      // lower leaves hang out and down, upper ones are held up and cupped
      const out = lerp(1.05, 0.55, t) + jit(0.14);
      const geo = leafGeo(len, wide, len * (0.30 + rnd() * 0.25), 0.055 + rnd() * 0.05, jit(0.5));
      const base = caneAt(y);
      const m = M()
        .makeTranslation(base.x, base.y, base.z)
        .multiply(M().makeRotationY(-a))
        .multiply(M().makeRotationZ(out))
        .multiply(M().makeRotationY(jit(0.3)))
        .multiply(M().makeRotationX(jit(0.25)));
      push(geo, m);
    }
    // a few on the side shoot
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = lerp(1.06, shootTip.y + 0.04, t);
      const a = i * 2.399 + 1.2 + jit(0.4);
      const len = lerp(0.42, 0.26, t) * (0.9 + rnd() * 0.2);
      const geo = leafGeo(len, len * 0.66, len * 0.32, 0.06, jit(0.5));
      const base = new THREE.Vector3(
        lerp(0.02, shootTip.x, t), y, lerp(0.02, shootTip.z, t)
      );
      const m = M()
        .makeTranslation(base.x, base.y, base.z)
        .multiply(M().makeRotationY(-a))
        .multiply(M().makeRotationZ(lerp(0.9, 0.6, t) + jit(0.15)))
        .multiply(M().makeRotationY(jit(0.3)));
      push(geo, m);
    }
  }

  // ---- one merged canopy mesh
  const canopy = new THREE.Mesh(
    mergeGeometries(leafParts, false),
    new THREE.MeshStandardMaterial({
      // the canvas already carries alpha; alphaTest cuts the silhouette out
      // without paying for sorted transparency
      map: leafTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: kind === 'fig' ? 0.46 : kind === 'olive' ? 0.78 : 0.62,
      metalness: 0,
    })
  );
  g.add(canopy);
  for (const geo of leafParts) geo.dispose?.();

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  if (scale !== 1) g.scale.setScalar(scale);
  return g;
}
