// The cartographer's instruments. Three things she keeps in the atelier:
//
//   'globe'    a floor globe of nowhere — the chart on it is invented, and it
//              admits, in ink, the parts she never saw.
//   'orrery'   brass, for the sky, which at least holds still.
//   'sextant'  brass, for the sea, which does not. Lives on a table.
//
// Everything is drawn or turned here; no assets, no lights.

import * as THREE from 'three';
import { wood, brushed } from '../textures.js';
import { mulberry32, makeNoise2, fbm, clamp } from '../noise.js';

export const meta = {
  name: "Cartographer's Instruments",
  footprint: [0.6, 1.1, 0.6], // the globe; the other kinds are smaller (see below)
  solid: true,
  kinds: {
    globe: { footprint: [0.6, 1.1, 0.6], solid: true },
    orrery: { footprint: [0.46, 0.6, 0.46], solid: true },
    // A tabletop object. Origin is still at floor level per the contract, but the
    // sextant lies flat at y≈0 — place it ON a table (translate it up to the top).
    sextant: { footprint: [0.3, 0.12, 0.3], solid: false, tabletop: true },
  },
};

/* ------------------------------------------------------------------ palette */

const DARKBRASS = 0x7d6229;

function brassMat(seed = 7, tone = [0.72, 0.58, 0.3]) {
  const maps = brushed({ seed, colour: tone, key: `instr-brass-${tone.join()}` });
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    color: 0xffffff,
    metalness: 0.95,
    roughness: 0.34,
  });
}

function walnutMat(seed = 31) {
  const maps = wood({
    seed,
    light: [0.34, 0.21, 0.12],
    dark: [0.14, 0.075, 0.04],
    rings: 30,
    repeat: [1, 2],
    key: 'instr-walnut',
  });
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.42,
    metalness: 0.02,
  });
}

/* ------------------------------------------------------- the invented chart */

const chartCache = new Map();

/**
 * An equirectangular chart of a place that does not exist: an unmeasured sea,
 * some coastlines the cartographer is only fairly sure of, a compass rose,
 * dragons at the margins, and one honest blank where she did not know.
 */
function chartTexture(seed = 3) {
  const ck = `chart${seed}`;
  if (chartCache.has(ck)) return chartCache.get(ck);

  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  const n2 = makeNoise2(seed * 7 + 1);

  const INK = '54,34,18';
  const PALE = '#e4d2a8';

  // --- 1. parchment ground, mottled and foxed -----------------------------
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const m = fbm(n2, u * 9, v * 5, 5) * 0.5 + 0.5;
      const fine = fbm(n2, u * 90, v * 60, 3) * 0.06;
      // poles get darker: the sheet is handled most at the edges
      const edge = Math.pow(Math.abs(v - 0.5) * 2, 3) * 0.14;
      const t = clamp(m * 0.22 + fine - edge + 0.62, 0, 1);
      const i = (y * W + x) * 4;
      img.data[i] = 236 * t + 120 * (1 - t);
      img.data[i + 1] = 216 * t + 96 * (1 - t);
      img.data[i + 2] = 178 * t + 66 * (1 - t);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // foxing — old brown spots
  for (let i = 0; i < 260; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 2 + rand() * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(140,98,52,${0.05 + rand() * 0.11})`);
    g.addColorStop(1, 'rgba(140,98,52,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- 2. the sea ---------------------------------------------------------
  ctx.fillStyle = 'rgba(86,110,96,0.26)'; // sea-green wash, the room's colour
  ctx.fillRect(0, 0, W, H);

  // graticule
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(${INK},0.3)`;
  for (let lon = 0; lon < 24; lon++) {
    const x = (lon / 24) * W;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let lat = 1; lat < 12; lat++) {
    const y = (lat / 12) * H;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = `rgba(${INK},0.5)`;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();

  // --- 3. rhumb lines, from two hidden centres ----------------------------
  const rhumbCentres = [
    [W * 0.30, H * 0.52],
    [W * 0.615, H * 0.53], // the rose itself
  ];
  ctx.lineWidth = 1.6;
  for (const [cx, cy] of rhumbCentres) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      ctx.strokeStyle = `rgba(${INK},${k % 4 === 0 ? 0.3 : 0.16})`;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * 1600, cy - Math.sin(a) * 1600);
      ctx.lineTo(cx + Math.cos(a) * 1600, cy + Math.sin(a) * 1600);
      ctx.stroke();
    }
  }

  // faint engraved swell in the open water
  ctx.strokeStyle = `rgba(${INK},0.10)`;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const y0 = rand() * H;
    const x0 = rand() * W;
    const len = 60 + rand() * 200;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) {
      const x = x0 + t * len;
      const y = y0 + Math.sin(t * 9 + x0) * 3 + fbm(n2, x / 90, y0 / 90, 2) * 6;
      t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // --- 4. coastlines ------------------------------------------------------
  // Each landmass is a closed loop whose radius wanders with noise, so the
  // coast has bays and headlands rather than being a blob.
  const lands = [
    { cx: 0.13, cy: 0.44, r: 0.13, wob: 0.34, name: 'TERRA  QVAE  NON  STAT' },
    { cx: 0.36, cy: 0.72, r: 0.09, wob: 0.4, name: 'ISLES  OF  THE  LONG  DOUBT' },
    { cx: 0.49, cy: 0.25, r: 0.08, wob: 0.36, name: 'CAPE  SURMISE' },
    { cx: 0.72, cy: 0.72, r: 0.075, wob: 0.42, name: 'A  COAST,  PERHAPS' },
    { cx: 0.24, cy: 0.62, r: 0.035, wob: 0.5, name: null },
    { cx: 0.30, cy: 0.20, r: 0.03, wob: 0.55, name: null },
  ];

  const loopPoints = (L, k) => {
    const pts = [];
    const steps = 260;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      // sample the noise on a circle, so the loop closes seamlessly
      const nx = Math.cos(a) * 1.1 + k * 4.7;
      const ny = Math.sin(a) * 1.1 + k * 4.7;
      const wob =
        fbm(n2, nx, ny, 3) * L.wob + // continental bulges
        fbm(n2, nx * 2.6 + 3, ny * 2.6 + 3, 2) * L.wob * 0.28; // bays and headlands
      const rr = L.r * (1 + wob);
      pts.push([
        (L.cx + Math.cos(a) * rr * 0.62) * W, // longitude squeeze: reads round on the sphere
        (L.cy + Math.sin(a) * rr) * H,
      ]);
    }
    return pts;
  };

  const tracePath = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };

  lands.forEach((L, k) => {
    const pts = loopPoints(L, k + 1);

    // the land itself: paler, drier parchment
    ctx.fillStyle = 'rgba(228,209,164,0.92)';
    tracePath(pts);
    ctx.fill();

    // stipple shading in the water along the coast — the engraver's trick
    for (let ring = 1; ring <= 4; ring++) {
      ctx.strokeStyle = `rgba(${INK},${0.3 / ring})`;
      ctx.lineWidth = 2;
      ctx.save();
      ctx.translate(L.cx * W, L.cy * H);
      ctx.scale(1 + ring * 0.03, 1 + ring * 0.03);
      ctx.translate(-L.cx * W, -L.cy * H);
      tracePath(pts);
      ctx.stroke();
      ctx.restore();
    }

    // the coast, drawn firmly
    ctx.strokeStyle = `rgba(${INK},0.95)`;
    ctx.lineWidth = 4.5;
    tracePath(pts);
    ctx.stroke();

    // interior: hatched hills and a river or two
    ctx.save();
    tracePath(pts);
    ctx.clip();
    ctx.strokeStyle = `rgba(${INK},0.55)`;
    ctx.lineWidth = 1.6;
    const hills = 10 + Math.floor(L.r * 90);
    for (let i = 0; i < hills; i++) {
      const hx = (L.cx + (rand() - 0.5) * L.r * 0.9) * W;
      const hy = (L.cy + (rand() - 0.5) * L.r * 1.5) * H;
      const s = 6 + rand() * 10;
      ctx.beginPath();
      ctx.moveTo(hx - s, hy + s * 0.5);
      ctx.lineTo(hx, hy - s * 0.7);
      ctx.lineTo(hx + s, hy + s * 0.5);
      ctx.stroke();
      // shade the eastern flank
      ctx.beginPath();
      for (let j = 1; j <= 3; j++) {
        ctx.moveTo(hx + (s * j) / 4, hy - s * 0.7 + (s * j) / 3);
        ctx.lineTo(hx + s * 0.9, hy + s * 0.5);
      }
      ctx.stroke();
    }
    // rivers
    ctx.strokeStyle = `rgba(${INK},0.45)`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      let x = (L.cx + (rand() - 0.5) * L.r) * W;
      let y = (L.cy + (rand() - 0.5) * L.r) * H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 26; s++) {
        const a = fbm(n2, x / 130 + k, y / 130, 3) * Math.PI * 2;
        x += Math.cos(a) * 7;
        y += Math.sin(a) * 7 + 2;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  });

  // --- 5. lettering -------------------------------------------------------
  const label = (text, x, y, size, alpha = 0.8, rot = 0, spacing = 4) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = `rgba(${INK},${alpha})`;
    ctx.font = `italic ${size}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // letter-spacing by hand
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width + spacing);
    let cx = -widths.reduce((a, b) => a + b, 0) / 2;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx + widths[i] / 2, 0);
      cx += widths[i];
    }
    ctx.restore();
  };

  lands.forEach((L, k) => {
    if (!L.name) return;
    label(L.name, L.cx * W, (L.cy + L.r * 1.35) * H, 22, 0.75, (k % 2 ? 1 : -1) * 0.04, 3);
  });
  label('MARE  INCOGNITVM', W * 0.30, H * 0.52, 34, 0.5, -0.03, 7);
  label('an unmeasured sea', W * 0.30, H * 0.52 + 34, 20, 0.4, -0.03, 2);
  label('THE  DRIFTING  SOUNDINGS', W * 0.42, H * 0.45, 26, 0.45, 0.05, 5);

  // soundings: little depth numerals that don't agree with each other
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = `rgba(${INK},0.45)`;
  ctx.textAlign = 'center';
  for (let i = 0; i < 120; i++) {
    const x = rand() * W;
    const y = H * 0.12 + rand() * H * 0.76;
    ctx.fillText(String(Math.floor(3 + rand() * 90)), x, y);
  }

  // --- 6. compass rose ----------------------------------------------------
  const roseX = W * 0.615;
  const roseY = H * 0.53;
  const R = 108;
  ctx.save();
  ctx.translate(roseX, roseY);
  ctx.strokeStyle = `rgba(${INK},0.75)`;
  ctx.lineWidth = 2;
  for (const rr of [R, R * 0.9, R * 0.34]) {
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  // degree ticks
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const inner = i % 9 === 0 ? R * 0.9 : R * 0.955;
    ctx.lineWidth = i % 9 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    ctx.stroke();
  }
  // eight points: alternate filled / hollow, the way engravers do
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const long = i % 2 === 0;
    const len = long ? R * 0.88 : R * 0.62;
    const w = long ? 0.16 : 0.11;
    const p = (ang, r) => [Math.cos(ang) * r, Math.sin(ang) * r];
    const [tx, ty] = p(a, len);
    const [lx, ly] = p(a - w, R * 0.3);
    const [rx, ry] = p(a + w, R * 0.3);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(lx, ly);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = `rgba(${INK},0.85)`;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(rx, ry);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(233,217,178,0.92)';
    ctx.fill();
    ctx.strokeStyle = `rgba(${INK},0.85)`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // fleur at north, and the cardinals
  ctx.fillStyle = `rgba(${INK},0.9)`;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const card = ['N', 'E', 'S', 'W'];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 - Math.PI / 2;
    label(card[i], roseX + Math.cos(a) * (R + 26), roseY + Math.sin(a) * (R + 26), 26, 0.85, 0, 0);
  }

  // --- 7. dragons at the margins -----------------------------------------
  // Two bands of cross-hatching at the poles, with a ragged, noisy inner edge:
  // "beyond the survey". Clip to the band, then hatch it.
  const hatchBand = (yEdge, dir, seedOff) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, yEdge - dir * H); // out past the pole
    for (let x = 0; x <= W; x += 10) {
      const d = (fbm(n2, x / 240 + seedOff, 3.3, 4) * 0.5 + 0.5) * 70;
      ctx.lineTo(x, yEdge + dir * d);
    }
    ctx.lineTo(W, yEdge - dir * H);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = `rgba(${INK},0.34)`;
    ctx.lineWidth = 1.4;
    for (let x = -H; x < W + H; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + H, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.restore();
  };
  hatchBand(H * 0.115, 1, 0);
  hatchBand(H * 0.885, -1, 40);

  // a serpent in each band, and the words
  const serpent = (x0, y0, len, amp, flip) => {
    ctx.strokeStyle = `rgba(${INK},0.85)`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.02) {
      const x = x0 + t * len;
      const y = y0 + Math.sin(t * 7.5) * amp * (1 - t * 0.55) * flip;
      t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    // scalloped fins
    ctx.lineWidth = 2;
    for (let t = 0.08; t < 0.95; t += 0.09) {
      const x = x0 + t * len;
      const y = y0 + Math.sin(t * 7.5) * amp * (1 - t * 0.55) * flip;
      ctx.beginPath();
      ctx.arc(x, y - 9 * flip, 7, Math.PI, 0);
      ctx.stroke();
    }
    // head
    const hx = x0;
    const hy = y0;
    ctx.beginPath();
    ctx.moveTo(hx, hy - 10);
    ctx.lineTo(hx - 34, hy - 2);
    ctx.lineTo(hx - 30, hy + 6);
    ctx.lineTo(hx, hy + 12);
    ctx.closePath();
    ctx.fillStyle = `rgba(${INK},0.85)`;
    ctx.fill();
    // jaw + eye
    ctx.fillStyle = PALE;
    ctx.beginPath();
    ctx.arc(hx - 12, hy - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  };
  serpent(W * 0.30, H * 0.06, 320, 22, 1);
  serpent(W * 0.74, H * 0.945, 300, 20, -1);
  label('HIC  SVNT  DRACONES', W * 0.62, H * 0.055, 30, 0.85, 0, 8);
  label('HIC  SVNT  DRACONES', W * 0.28, H * 0.95, 28, 0.8, 0, 8);

  // --- 8. the honest blank ------------------------------------------------
  // A wedge of the sheet where the survey simply stops. Everything drawn so far
  // is scrubbed back to bare parchment, with a soft, uncertain edge.
  const gL = W * 0.775;
  const gR = W * 0.945;
  const gap = new Path2D();
  const edge = (x0, off) => {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const y = H * 0.1 + t * H * 0.8;
      pts.push([x0 + fbm(n2, y / 260, off, 4) * 55, y]);
    }
    return pts;
  };
  const left = edge(gL, 8.4);
  const right = edge(gR, 2.1).reverse();
  gap.moveTo(left[0][0], left[0][1]);
  for (const [x, y] of left) gap.lineTo(x, y);
  for (const [x, y] of right) gap.lineTo(x, y);
  gap.closePath();

  // Scrub back to bare parchment, softly: the ink thins out and simply stops.
  // A gradient across the wedge dissolves both edges, so it is not a sticker.
  const wash = ctx.createLinearGradient(gL - 80, 0, gR + 80, 0);
  wash.addColorStop(0, 'rgba(228,212,174,0)');
  wash.addColorStop(0.42, 'rgba(228,212,174,0.8)');
  wash.addColorStop(0.62, 'rgba(228,212,174,0.8)');
  wash.addColorStop(1, 'rgba(228,212,174,0)');
  if ('filter' in ctx) ctx.filter = 'blur(38px)';
  ctx.fillStyle = wash;
  ctx.fill(gap);
  ctx.fill(gap);
  if ('filter' in ctx) ctx.filter = 'none';
  ctx.fill(gap);

  // the coastline entering the blank goes dotted, and then gives up
  ctx.save();
  ctx.setLineDash([10, 13]);
  ctx.strokeStyle = `rgba(${INK},0.42)`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const y0 = H * (0.3 + i * 0.19);
    ctx.beginPath();
    for (let x = gL - 90; x < gL + 150 + i * 40; x += 12) {
      const y = y0 + fbm(n2, x / 120, y0 / 90 + i, 3) * 30;
      x === gL - 90 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  const gcx = (gL + gR) / 2 + 20;
  label('HERE  THE  CHART', gcx, H * 0.45, 30, 0.68, 0, 6);
  label('SIMPLY  STOPS', gcx, H * 0.49, 30, 0.68, 0, 6);
  label('I did not go, and I will not', gcx, H * 0.55, 21, 0.5, 0, 1);
  label('pretend that I did.', gcx, H * 0.585, 21, 0.5, 0, 1);

  // --- 9. the sheet itself: a cartouche, and a crease -----------------------
  ctx.strokeStyle = `rgba(${INK},0.55)`;
  ctx.lineWidth = 2;
  ctx.strokeRect(W * 0.04, H * 0.70, 300, 118);
  ctx.strokeRect(W * 0.04 + 5, H * 0.70 + 5, 290, 108);
  label('A  CHART  OF  WHAT', W * 0.04 + 150, H * 0.70 + 38, 21, 0.8, 0, 3);
  label('RESISTS  CHARTING', W * 0.04 + 150, H * 0.70 + 66, 21, 0.8, 0, 3);
  label('drawn from doubt, 18—', W * 0.04 + 150, H * 0.70 + 96, 15, 0.5, 0, 1);

  // an ink blot, because she was tired
  ctx.fillStyle = `rgba(${INK},0.5)`;
  ctx.beginPath();
  ctx.arc(W * 0.47, H * 0.16, 9, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(W * 0.47 + (rand() - 0.5) * 46, H * 0.16 + (rand() - 0.5) * 30, 1 + rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  chartCache.set(ck, tex);
  return tex;
}

/* -------------------------------------------------------------- the globe */

function buildGlobe(opts) {
  const { seed = 3 } = opts;
  const g = new THREE.Group();
  const brass = brassMat(9);
  const brassDark = new THREE.MeshStandardMaterial({
    color: DARKBRASS,
    metalness: 0.9,
    roughness: 0.45,
  });
  const timber = walnutMat(seed + 4);

  const R = 0.19; // sphere radius
  const CY = 0.855; // centre height
  const TILT = (23.5 * Math.PI) / 180;

  // --- the sphere, on its tilted axis, inside a vertical meridian ring
  const axis = new THREE.Group();
  axis.position.y = CY;
  axis.rotation.z = -TILT;
  g.add(axis);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 48),
    new THREE.MeshStandardMaterial({
      map: chartTexture(seed),
      color: 0xc9bda2, // the chart is paper, and paper under a lamp is not white
      roughness: 0.85,
      metalness: 0.0,
    })
  );
  ball.rotation.y = -1.5; // turn the compass rose and the blank toward the viewer
  axis.add(ball);

  // polar axis rod + brass caps at the poles
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, R * 2 + 0.055, 10), brass);
  axis.add(rod);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.014, 14), brass);
    cap.position.y = s * (R + 0.006);
    axis.add(cap);
  }

  // meridian ring: vertical, contains the tilted axis
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.028, 0.007, 8, 96), brass);
  ring.position.y = CY;
  ring.rotation.y = 0.0;
  g.add(ring);
  // a flat graduated band on the inner face of the ring
  const band = new THREE.Mesh(new THREE.TorusGeometry(R + 0.028, 0.0135, 4, 96), brassDark);
  band.position.y = CY;
  band.scale.z = 0.35;
  g.add(band);

  // --- the stand: a turned walnut column on a three-legged foot
  const colTop = CY - (R + 0.028) + 0.012;
  const prof = [
    [0.0, 0.0],
    [0.052, 0.0],
    [0.052, 0.02],
    [0.036, 0.045],
    [0.03, 0.09],
    [0.046, 0.13],
    [0.03, 0.175],
    [0.021, 0.24],
    [0.026, 0.33],
    [0.019, 0.4],
    [0.032, 0.44],
    [0.021, 0.47],
    [0.017, colTop - 0.06],
    [0.03, colTop - 0.03],
    [0.038, colTop - 0.012],
    [0.02, colTop - 0.004],
    [0.0, colTop - 0.004],
  ];
  const column = new THREE.Mesh(
    new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28),
    timber
  );
  g.add(column);

  // brass collar where the ring meets the column
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.03, 16), brass);
  collar.position.y = colTop + 0.008;
  g.add(collar);

  // three splayed legs with brass feet — cabriole-ish, socketed into the column
  const TOP_R = 0.036;
  const TOP_Y = 0.2;
  const FOOT_R = 0.215;
  const FOOT_Y = 0.024;
  const span = Math.hypot(FOOT_R - TOP_R, TOP_Y - FOOT_Y);
  const legGeo = new THREE.CylinderGeometry(0.012, 0.017, span, 10);
  const footGeo = new THREE.SphereGeometry(0.021, 12, 8);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const top = new THREE.Vector3(Math.cos(a) * TOP_R, TOP_Y, Math.sin(a) * TOP_R);
    const foot = new THREE.Vector3(Math.cos(a) * FOOT_R, FOOT_Y, Math.sin(a) * FOOT_R);
    const dir = new THREE.Vector3().subVectors(top, foot).normalize();

    const leg = new THREE.Mesh(legGeo, timber);
    leg.position.copy(top).add(foot).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(up, dir);
    g.add(leg);

    const f = new THREE.Mesh(footGeo, brass);
    f.position.copy(foot);
    f.scale.y = 0.8;
    g.add(f);
  }

  // a stretcher ring low down, tying the legs together where they pass
  const sy = 0.09;
  const t = (TOP_Y - sy) / (TOP_Y - FOOT_Y);
  const stretcher = new THREE.Mesh(
    new THREE.TorusGeometry(TOP_R + t * (FOOT_R - TOP_R), 0.006, 6, 36),
    brass
  );
  stretcher.position.y = sy;
  stretcher.rotation.x = Math.PI / 2;
  g.add(stretcher);

  return g;
}

/* ------------------------------------------------------------- the orrery */

function buildOrrery(opts) {
  const { seed = 5 } = opts;
  const rand = mulberry32(seed);
  const g = new THREE.Group();
  const brass = brassMat(3, [0.75, 0.61, 0.33]);
  const brassDark = new THREE.MeshStandardMaterial({ color: DARKBRASS, metalness: 0.9, roughness: 0.5 });
  const timber = walnutMat(seed);

  // walnut plinth with a brass bead
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.225, 0.04, 32), timber);
  base.position.y = 0.02;
  g.add(base);
  const bead = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.009, 8, 44), brass);
  bead.position.y = 0.04;
  bead.rotation.x = Math.PI / 2;
  g.add(bead);

  // the graduated horizon ring, on three little posts
  const horizon = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.006, 6, 64), brass);
  horizon.position.y = 0.15;
  horizon.rotation.x = Math.PI / 2;
  g.add(horizon);
  const postGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.11, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const p = new THREE.Mesh(postGeo, brass);
    p.position.set(Math.cos(a) * 0.19, 0.095, Math.sin(a) * 0.19);
    g.add(p);
  }

  // the column, and the sun at the top of it
  const SUN_Y = 0.5;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.024, SUN_Y - 0.04, 14), brass);
  col.position.y = 0.04 + (SUN_Y - 0.04) / 2;
  g.add(col);
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xd9a83c, metalness: 1, roughness: 0.22, emissive: 0x2a1a04 })
  );
  sun.position.y = SUN_Y;
  g.add(sun);

  // planets, each on an arm swung out from the column, each on its own ring
  const armGeo = new THREE.BoxGeometry(1, 0.005, 0.011); // x-scaled per planet
  const planets = [
    { r: 0.085, size: 0.013, col: 0xc8b48a, dy: -0.01 },
    { r: 0.135, size: 0.02, col: 0x9fb0a4, dy: -0.028 },
    { r: 0.185, size: 0.016, col: 0xb98a5a, dy: -0.046 },
  ];
  for (const p of planets) {
    const y = SUN_Y + p.dy;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.0035, 6, 64), brassDark);
    ring.position.y = y;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const a = rand() * Math.PI * 2;
    const arm = new THREE.Mesh(armGeo, brass);
    arm.scale.x = p.r;
    arm.position.set((Math.cos(a) * p.r) / 2, y, (Math.sin(a) * p.r) / 2);
    arm.rotation.y = -a;
    g.add(arm);

    const bob = new THREE.Mesh(
      new THREE.SphereGeometry(p.size, 16, 12),
      new THREE.MeshStandardMaterial({ color: p.col, metalness: 0.85, roughness: 0.4 })
    );
    bob.position.set(Math.cos(a) * p.r, y + p.size + 0.006, Math.sin(a) * p.r);
    g.add(bob);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, p.size + 0.008, 6), brass);
    stem.position.set(Math.cos(a) * p.r, y + (p.size + 0.008) / 2, Math.sin(a) * p.r);
    g.add(stem);

    p.a = a;
    p.y = y;
  }

  // one moon, on a wire, around the middle planet — because she liked it
  const host = planets[1];
  const mx = Math.cos(host.a) * host.r;
  const mz = Math.sin(host.a) * host.r;
  const moonArm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.004, 0.004), brass);
  moonArm.position.set(mx + 0.021, host.y + host.size + 0.006, mz);
  g.add(moonArm);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xded3bb, metalness: 0.7, roughness: 0.5 })
  );
  moon.position.set(mx + 0.044, host.y + host.size + 0.006, mz);
  g.add(moon);

  return g;
}

/* ------------------------------------------------------------- the sextant */

function buildSextant(opts) {
  const { seed = 11 } = opts;
  const g = new THREE.Group();
  const brass = brassMat(2, [0.78, 0.63, 0.34]);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2422, metalness: 0.2, roughness: 0.65 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x1e3a34,
    metalness: 0.5,
    roughness: 0.1,
    transparent: true,
    opacity: 0.6,
  });
  const timber = walnutMat(seed);

  // It lies flat on its side, the way you put one down: the frame is drawn in
  // XY and then laid over onto the surface.
  const body = new THREE.Group();
  body.position.y = 0.02;
  body.rotation.x = -Math.PI / 2;
  body.rotation.z = 0.35; // set down askew
  g.add(body);

  const RA = 0.215; // radius from the pivot to the graduated limb
  const HALF = Math.PI / 6; // the limb is a sixth of a circle: a "sextant"
  const DOWN = -Math.PI / 2;

  // the graduated limb (arc), and the scale engraved on its face
  const limb = new THREE.Mesh(new THREE.TorusGeometry(RA, 0.008, 8, 48, 2 * HALF), brass);
  limb.rotation.z = DOWN - HALF;
  body.add(limb);
  const scale = new THREE.Mesh(new THREE.TorusGeometry(RA - 0.013, 0.011, 4, 48, 2 * HALF), brass);
  scale.rotation.z = DOWN - HALF;
  scale.scale.z = 0.28;
  body.add(scale);

  // the two frame bars, pivot to the ends of the limb, and a brace across them
  const barGeo = new THREE.BoxGeometry(0.01, RA, 0.007);
  const ends = [DOWN - HALF, DOWN + HALF];
  for (const ang of ends) {
    const bar = new THREE.Mesh(barGeo, brass);
    bar.position.set((Math.cos(ang) * RA) / 2, (Math.sin(ang) * RA) / 2, 0);
    bar.rotation.z = ang - Math.PI / 2;
    body.add(bar);
  }
  const bx = ends.map((a) => [Math.cos(a) * RA * 0.55, Math.sin(a) * RA * 0.55]);
  const brace = new THREE.Mesh(
    new THREE.BoxGeometry(Math.hypot(bx[1][0] - bx[0][0], bx[1][1] - bx[0][1]), 0.008, 0.006),
    brass
  );
  brace.position.set((bx[0][0] + bx[1][0]) / 2, (bx[0][1] + bx[1][1]) / 2, 0);
  body.add(brace);

  // the index arm, swung to a reading, with its micrometer drum on the limb
  const armAng = DOWN + 0.16;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, RA + 0.02, 0.005), brass);
  arm.position.set((Math.cos(armAng) * RA) / 2, (Math.sin(armAng) * RA) / 2, 0.008);
  arm.rotation.z = armAng - Math.PI / 2;
  body.add(arm);
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16), brass);
  pivot.rotation.x = Math.PI / 2;
  pivot.position.z = 0.01;
  body.add(pivot);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 16), brass);
  drum.position.set(Math.cos(armAng) * RA, Math.sin(armAng) * RA, 0.016);
  drum.rotation.z = Math.PI / 2;
  body.add(drum);

  // index mirror at the pivot; horizon glass out on the left-hand bar
  const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.003), glass);
  m1.position.set(0.004, -0.006, 0.02);
  m1.rotation.z = 0.55;
  body.add(m1);
  const hx = Math.cos(ends[0]) * RA * 0.6;
  const hy = Math.sin(ends[0]) * RA * 0.6;
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.003), glass);
  m2.position.set(hx, hy, 0.018);
  m2.rotation.z = -0.3;
  body.add(m2);
  // shade glasses, hinged, swung out of the use
  const shadeGeo = new THREE.BoxGeometry(0.018, 0.024, 0.002);
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Mesh(shadeGeo, glass);
    sh.position.set(-0.03 + i * 0.02, -RA * 0.34, 0.024);
    sh.rotation.z = 0.25 + i * 0.14;
    body.add(sh);
  }

  // the telescope, sighting past the horizon glass
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.085, 14), brass);
  scope.position.set(hx + 0.055, hy, 0.034);
  scope.rotation.z = Math.PI / 2;
  body.add(scope);
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), dark);
  eye.position.set(hx + 0.104, hy, 0.034);
  eye.rotation.z = Math.PI / 2;
  body.add(eye);

  // the walnut handle, underneath, where the hand goes
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.055, 14), timber);
  handle.position.set(0, -RA * 0.5, -0.03);
  handle.rotation.x = Math.PI / 2;
  body.add(handle);

  return g;
}

/* ------------------------------------------------------------------ export */

export function build(opts = {}) {
  const { kind = 'globe' } = opts;
  let g;
  if (kind === 'orrery') g = buildOrrery(opts);
  else if (kind === 'sextant') g = buildSextant(opts);
  else g = buildGlobe(opts);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.userData.kind = kind;
  return g;
}
