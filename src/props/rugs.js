// Rugs. A room without one is a plan drawing; with one it is a place to stand.
//
// The whole prop is really the canvas: the Persian is drawn the way a rug is
// woven — guard stripes, a main border of repeating rosettes, a field of
// staggered botanical sprigs, a lobed medallion, corner spandrels — and then
// aged: sun-fade in blotches, the pile walked flat along a traffic path, the
// ends abraded and fringed.

import * as THREE from 'three';
import { makeNoise2, fbm, clamp, smoothstep, mulberry32 } from '../noise.js';

export const meta = {
  name: 'Rug',
  footprint: [3.0, 0.012, 2.0],
  solid: false, // you walk on these
};

// ─── palettes ────────────────────────────────────────────────────────────────
const PERSIAN = {
  field: '#8a352a',      // madder red, already a little dusty
  fieldDark: '#6b241d',
  border: '#22314c',     // indigo
  borderIn: '#33455f',
  cream: '#d5c0a0',
  gold: '#b4894a',
  green: '#43553f',
  ink: '#2a201c',
};

// ─── drawing helpers ─────────────────────────────────────────────────────────

/** A lobed diamond / medallion outline, centred at cx,cy. */
function lobedDiamond(ctx, cx, cy, rx, ry, lobes = 8) {
  ctx.beginPath();
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    // diamond base radius, plus a scalloped ripple
    const dia = 1 / (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)));
    const r = dia * (1 + 0.09 * Math.cos(lobes * t));
    const x = cx + Math.cos(t) * rx * r;
    const y = cy + Math.sin(t) * ry * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/** An eight-petal rosette. */
function rosette(ctx, cx, cy, r, petal, centre) {
  ctx.fillStyle = petal;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58,
      r * 0.42, r * 0.24, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centre;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/** A boteh / paisley sprig — the workhorse motif of the field. */
function boteh(ctx, cx, cy, s, rot, body, trim) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(-s * 0.85, s * 0.5, -s * 0.8, -s * 0.5, -s * 0.05, -s * 0.75);
  ctx.bezierCurveTo(s * 0.5, -s * 0.95, s * 0.75, -s * 0.2, s * 0.32, s * 0.1);
  ctx.bezierCurveTo(s * 0.12, s * 0.32, s * 0.1, s * 0.7, 0, s);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.strokeStyle = trim;
  ctx.stroke();
  // a seed inside
  ctx.beginPath();
  ctx.ellipse(-s * 0.08, s * 0.05, s * 0.2, s * 0.3, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = trim;
  ctx.fill();
  ctx.restore();
}

/** A little four-leaf flower head on a stem. */
function sprig(ctx, cx, cy, s, rot, a, b) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.strokeStyle = b;
  ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.9);
  ctx.quadraticCurveTo(s * 0.25, 0, 0, -s * 0.5);
  ctx.stroke();
  ctx.fillStyle = a;
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(ang) * s * 0.34, -s * 0.5 + Math.sin(ang) * s * 0.34,
      s * 0.3, s * 0.17, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = b;
  ctx.beginPath();
  ctx.arc(0, -s * 0.5, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  // two leaves on the stem
  ctx.fillStyle = b;
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sgn * s * 0.22, s * 0.35, s * 0.24, s * 0.1, sgn * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ─── the woven canvas ────────────────────────────────────────────────────────

/**
 * Draw a Persian/Turkish rug at `w × h` pixels, then age it.
 * Returns { canvas, height } — height is a Float32Array pile height field.
 */
function drawPersian(w, h, seed, runner) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  const P = PERSIAN;

  const unit = Math.min(w, h); // the short side sets every proportion

  // ground
  ctx.fillStyle = P.field;
  ctx.fillRect(0, 0, w, h);

  // ── borders, from the outside in ──
  const bands = [
    [0.012, P.ink],       // selvedge
    [0.022, P.cream],     // outer guard
    [0.020, P.gold],
    [0.115, P.border],    // main border
    [0.020, P.gold],
    [0.022, P.cream],     // inner guard
    [0.012, P.ink],
  ];
  let inset = 0;
  const rects = [];
  for (const [frac, colour] of bands) {
    const t = frac * unit;
    ctx.fillStyle = colour;
    ctx.fillRect(inset, inset, w - inset * 2, h - inset * 2);
    rects.push({ inset, t, colour });
    inset += t;
  }
  // field re-laid inside the borders
  ctx.fillStyle = P.field;
  ctx.fillRect(inset, inset, w - inset * 2, h - inset * 2);

  const fx = inset, fy = inset, fw = w - inset * 2, fh = h - inset * 2;

  // ── main border: repeating rosettes joined by a vine ──
  const mb = rects[3];
  const mid = mb.inset + mb.t / 2;
  const rr = mb.t * 0.34;
  ctx.save();
  ctx.strokeStyle = P.gold;
  ctx.lineWidth = Math.max(1.5, mb.t * 0.06);
  // meandering vine around the border rectangle
  const path = [];
  const per = mb.t * 1.55; // motif pitch
  const rectW = w - mid * 2, rectH = h - mid * 2;
  const perim = 2 * (rectW + rectH);
  const n = Math.max(12, Math.round(perim / per));
  for (let i = 0; i < n; i++) {
    const d = (i / n) * perim;
    let x, y, tang;
    if (d < rectW) { x = mid + d; y = mid; tang = 0; }
    else if (d < rectW + rectH) { x = w - mid; y = mid + (d - rectW); tang = 1; }
    else if (d < 2 * rectW + rectH) { x = w - mid - (d - rectW - rectH); y = h - mid; tang = 0; }
    else { x = mid; y = h - mid - (d - 2 * rectW - rectH); tang = 1; }
    path.push({ x, y, tang });
  }
  // vine: a sine wobble along the band
  ctx.beginPath();
  path.forEach((p, i) => {
    const off = Math.sin((i / 2) * Math.PI) * mb.t * 0.22;
    const x = p.x + (p.tang ? off : 0);
    const y = p.y + (p.tang ? 0 : off);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  path.forEach((p, i) => {
    if (i % 2 === 0) rosette(ctx, p.x, p.y, rr, P.cream, P.field);
    else {
      const off = mb.t * 0.16;
      boteh(ctx, p.x + (p.tang ? off : 0), p.y + (p.tang ? 0 : off),
        rr * 0.62, p.tang ? Math.PI / 2 : 0, P.gold, P.cream);
    }
  });
  // corner medallions squash the repeat cleanly
  for (const cx of [mid, w - mid]) {
    for (const cy of [mid, h - mid]) {
      ctx.fillStyle = P.borderIn;
      ctx.fillRect(cx - mb.t / 2, cy - mb.t / 2, mb.t, mb.t);
      rosette(ctx, cx, cy, rr * 1.05, P.cream, P.gold);
    }
  }
  ctx.restore();

  // ── field: a dense staggered lattice of botanical motifs on a vine ──
  const pitch = unit * 0.135;             // knot-scale spacing of the repeat
  const cols = Math.max(3, Math.round(fw / pitch));
  const rows = Math.max(3, Math.round(fh / pitch));
  const sx = fw / cols, sy = fh / rows;

  // the vine lattice first, so the motifs sit on top of it
  ctx.save();
  ctx.strokeStyle = 'rgba(203,160,86,0.55)';
  ctx.lineWidth = Math.max(1, unit * 0.0035);
  for (let r = 0; r <= rows; r++) {
    for (const sgn of [1, -1]) {
      ctx.beginPath();
      for (let cI = 0; cI <= cols * 2; cI++) {
        const x = fx + (cI * sx) / 2;
        const y = fy + sy * r + sgn * (cI % 2 ? sy * 0.5 : 0);
        if (x > fx + fw) break;
        cI ? ctx.lineTo(x, clamp(y, fy, fy + fh)) : ctx.moveTo(x, clamp(y, fy, fy + fh));
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  for (let r = 0; r < rows; r++) {
    for (let cI = 0; cI < cols; cI++) {
      const x = fx + sx * (cI + 0.5) + (r % 2 ? sx * 0.5 : 0);
      const y = fy + sy * (r + 0.5);
      if (x > fx + fw - sx * 0.25) continue;
      const s = pitch * 0.42 * (0.88 + rand() * 0.24);
      const which = (r + cI) % 3;
      if (which === 0) boteh(ctx, x, y, s * 1.1, (r % 2 ? 1 : -1) * 0.22, P.borderIn, P.cream);
      else if (which === 1) sprig(ctx, x, y, s * 1.25, r % 2 ? Math.PI : 0, P.cream, P.green);
      else rosette(ctx, x, y, s * 0.85, P.gold, P.border);
      // filler diamonds pinning the lattice
      ctx.fillStyle = P.cream;
      ctx.save();
      ctx.translate(x + sx * 0.5, y + sy * 0.5);
      ctx.rotate(Math.PI / 4);
      const d = pitch * 0.075;
      ctx.fillRect(-d, -d, d * 2, d * 2);
      ctx.restore();
    }
  }

  // ── central medallion (or a chain of them, on a runner) ──
  const meds = runner ? [0.22, 0.5, 0.78] : [0.5];
  for (const t of meds) {
    const cx = w / 2;
    const cy = fy + fh * (runner ? t : 0.5);
    const rx = runner ? fw * 0.42 : fw * 0.26;
    const ry = runner ? fh * 0.13 : fh * 0.3;

    lobedDiamond(ctx, cx, cy, rx * 1.06, ry * 1.06, 10);
    ctx.fillStyle = P.cream;
    ctx.fill();
    lobedDiamond(ctx, cx, cy, rx, ry, 10);
    ctx.fillStyle = P.border;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, unit * 0.004);
    ctx.strokeStyle = P.gold;
    ctx.stroke();
    lobedDiamond(ctx, cx, cy, rx * 0.72, ry * 0.72, 10);
    ctx.fillStyle = P.borderIn;
    ctx.fill();
    ctx.stroke();

    // pendants top and bottom
    ctx.fillStyle = P.cream;
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, cy + sgn * ry * 1.16);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.13, ry * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // motifs inside the medallion
    rosette(ctx, cx, cy, Math.min(rx, ry) * 0.42, P.cream, P.field);
    const arms = runner ? 2 : 4;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2 + Math.PI / 4;
      sprig(ctx, cx + Math.cos(a) * rx * 0.44, cy + Math.sin(a) * ry * 0.44,
        Math.min(rx, ry) * 0.2, a + Math.PI / 2, P.gold, P.cream);
    }
  }

  // ── corner spandrels ──
  if (!runner) {
    const sw = fw * 0.26, sh = fh * 0.3;
    for (const [ox, sgx] of [[fx, 1], [fx + fw, -1]]) {
      for (const [oy, sgy] of [[fy, 1], [fy + fh, -1]]) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + sgx * sw, oy);
        // scalloped hypotenuse
        const steps = 24;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const scal = 0.045 * Math.sin(t * Math.PI * 5);
          const x = ox + sgx * sw * (1 - t) * (1 + scal);
          const y = oy + sgy * sh * t * (1 + scal);
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = P.border;
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, unit * 0.004);
        ctx.strokeStyle = P.cream;
        ctx.stroke();
        sprig(ctx, ox + sgx * sw * 0.32, oy + sgy * sh * 0.34,
          unit * 0.05, Math.atan2(sgy, sgx) + Math.PI / 2, P.gold, P.cream);
        ctx.restore();
      }
    }
  }

  return { canvas: c, ctx, rand };
}

/** A plain woven natural-fibre mat: chunky basket weave, no pattern. */
function drawSisal(w, h, seed) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9a884';
  ctx.fillRect(0, 0, w, h);

  const cell = Math.round(Math.min(w, h) / 34); // basket-weave block
  const rand = mulberry32(seed);
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const i = Math.round(x / cell), j = Math.round(y / cell);
      const over = (i + j) % 2 === 0; // alternating over/under blocks
      const tone = 0.86 + rand() * 0.24;
      // each block is a bundle of parallel fibres
      for (let k = 0; k < cell; k++) {
        const t = k / cell;
        const rib = 0.72 + 0.36 * Math.sin(t * Math.PI); // rounded strand
        const v = clamp(tone * rib * (over ? 1.03 : 0.9), 0, 1.4);
        ctx.fillStyle = `rgb(${Math.round(196 * v)},${Math.round(178 * v)},${Math.round(143 * v)})`;
        if (over) ctx.fillRect(x, y + k, cell, 1);
        else ctx.fillRect(x + k, y, 1, cell);
      }
    }
  }
  // dark binding tape around the edge
  const tape = Math.round(Math.min(w, h) * 0.028);
  ctx.strokeStyle = '#6b5c45';
  ctx.lineWidth = tape;
  ctx.strokeRect(tape / 2, tape / 2, w - tape, h - tape);
  return { canvas: c, ctx, rand };
}

// ─── ageing pass ─────────────────────────────────────────────────────────────

/**
 * Fade, wear and dirty the drawn canvas in place, and build a pile-height field
 * (worn areas are flatter, so the normal map goes slack where feet have been).
 */
function age(canvas, ctx, seed, opts) {
  const { wear = 1, path = null, weave = 1 } = opts;
  const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const n = makeNoise2(seed);
  const n2 = makeNoise2(seed + 91);
  const rand = mulberry32(seed + 7);
  const height = new Float32Array(w * h);
  const unit = Math.min(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w, v = y / h;

      // 1. uneven sun-fade: big soft blotches, plus a gradient across the rug
      const blotch = fbm(n, u * 3.2, v * 3.2, 4) * 0.5 + 0.5;
      let fade = 0.24 * wear * smoothstep(0.42, 0.98, blotch);
      fade += 0.08 * wear * smoothstep(0.1, 1.0, u * 0.7 + v * 0.3);

      // 2. traffic path: the pile walked flat and grey along a line
      let tread = 0;
      if (path) {
        const dist = path(u, v);
        const wobble = fbm(n2, u * 6, v * 6, 3) * 0.05;
        tread = smoothstep(0.10, 0.0, dist + wobble) * wear;
      }
      // ends and edges scuff first
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const scuff = smoothstep(0.055, 0.0, edge) * wear;

      // 3. the pile itself — knot noise, fine warp/weft ribbing
      const knot = fbm(n2, x / 3.1, y / 3.1, 2) * 0.5 + 0.5;
      const warpRib = Math.sin((x / unit) * Math.PI * 2 * 190) * 0.5 + 0.5;
      const weftRib = Math.sin((y / unit) * Math.PI * 2 * 150) * 0.5 + 0.5;
      const grain = (knot * 0.6 + warpRib * 0.22 + weftRib * 0.18);

      let r = d[i], g = d[i + 1], b = d[i + 2];

      // fade toward the sun-bleached bone the wool goes
      const bleach = [214, 198, 172];
      const f = clamp(fade + tread * 0.26 + scuff * 0.42, 0, 0.66);
      r += (bleach[0] - r) * f;
      g += (bleach[1] - g) * f;
      b += (bleach[2] - b) * f;

      // grime in the worn track: it goes grey-brown, not just pale
      const grime = tread * 0.26 + scuff * 0.16;
      const grey = (r + g + b) / 3;
      r += (grey * 0.82 - r) * grime;
      g += (grey * 0.80 - g) * grime;
      b += (grey * 0.76 - b) * grime;

      // weave modulation on the colour
      const lm = 1 + (grain - 0.5) * 0.30 * weave;
      r *= lm; g *= lm; b *= lm;

      // a few dark specks / stains
      if (rand() < 0.0006) {
        const k = 0.5 + rand() * 0.4;
        r *= k; g *= k; b *= k;
      }

      d[i] = clamp(r, 0, 255);
      d[i + 1] = clamp(g, 0, 255);
      d[i + 2] = clamp(b, 0, 255);

      // pile height: full where the wool is deep, flat in the track
      height[y * w + x] = grain * (1 - clamp(tread * 0.85 + scuff * 0.7, 0, 0.95));
    }
  }
  ctx.putImageData(img, 0, 0);
  return height;
}

/** Sobel a (possibly non-square) height field into a normal map canvas. */
function normalFromHeight(height, w, h, strength = 1.6) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const at = (x, y) =>
    height[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx =
        at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) -
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1));
      const dy =
        at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1) -
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1));
      let nx = (dx / 8) * strength;
      let ny = (dy / 8) * strength;
      const len = Math.hypot(nx, ny, 1) || 1;
      const i = (y * w + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 127;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ─── the prop ────────────────────────────────────────────────────────────────

const KINDS = {
  persian: { size: [3.0, 2.0], seed: 21, fringe: true, wear: 1.0 },
  runner: { size: [1.2, 5.0], seed: 44, fringe: true, wear: 0.8 },
  sisal: { size: [2.6, 1.8], seed: 77, fringe: false, wear: 0.35 },
};

export function build(opts = {}) {
  const kind = KINDS[opts.kind] ? opts.kind : 'persian';
  const def = KINDS[kind];
  const [W, D] = opts.size ?? def.size;
  const seed = opts.seed ?? def.seed;
  const thick = kind === 'sisal' ? 0.008 : 0.013;
  const LIFT = 0.004; // sit clear of the floor; polygonOffset does the rest

  // canvas sized to the rug's aspect, long side ~1280px
  const LONG = 1280;
  const aspect = W / D;
  const cw = Math.round(aspect >= 1 ? LONG : LONG * aspect);
  const ch = Math.round(aspect >= 1 ? LONG / aspect : LONG);

  const runner = kind === 'runner';
  const drawn = kind === 'sisal' ? drawSisal(cw, ch, seed) : drawPersian(cw, ch, seed, runner);

  // where the feet go: a diagonal walked line across the persian, straight down
  // the middle of a runner, a lazy arc over the sisal mat.
  // the track runs to one side of the medallion — nobody walks over the middle
  // of a rug they laid out to be looked at
  const rnd = mulberry32(seed + 3);
  const bias = (rnd() < 0.5 ? 0.26 : 0.74) + (rnd() - 0.5) * 0.08;
  const path = runner
    ? (u) => Math.abs(u - 0.5) * 2.2   // straight down the corridor, but narrow
    : (u, v) => Math.abs((v - bias) - (u - 0.5) * 0.45) * 1.15;

  const height = age(drawn.canvas, drawn.ctx, seed, {
    wear: opts.wear ?? def.wear,
    path: kind === 'sisal' ? null : path,
    weave: kind === 'sisal' ? 0.5 : 1,
  });

  const map = new THREE.CanvasTexture(drawn.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const normalMap = new THREE.CanvasTexture(
    normalFromHeight(height, cw, ch, kind === 'sisal' ? 2.4 : 1.5)
  );
  normalMap.anisotropy = 8;

  const face = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  // the cut edge of the pile, and the hessian back
  const edgeCol = kind === 'sisal' ? 0x6b5c45 : 0x4a2b26;
  const edge = new THREE.MeshStandardMaterial({
    color: edgeCol,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const g = new THREE.Group();

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(W, thick, D),
    [edge, edge, face, edge, edge, edge]
  );
  body.position.y = LIFT + thick / 2;
  g.add(body);

  if (def.fringe) {
    // a kilim end-web, then the knotted warp ends hanging off it
    const webGeo = new THREE.BoxGeometry(W * 0.985, thick * 0.7, 0.022);
    const webMat = new THREE.MeshStandardMaterial({
      color: 0xcbb896, roughness: 1, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    for (const s of [-1, 1]) {
      const web = new THREE.Mesh(webGeo, webMat);
      web.position.set(0, LIFT + thick * 0.35, s * (D / 2 + 0.011));
      g.add(web);
    }

    // fringe: one InstancedMesh for every strand at both ends. Uneven lengths,
    // a few missing, a few kicked sideways — a fringe that has been swept.
    const per = Math.max(24, Math.round(W / 0.018));
    const count = per * 2;
    // a unit strand lying along -z, rooted at the origin, so instance scale.z
    // is simply its length
    const strandGeo = new THREE.CylinderGeometry(0.0016, 0.0011, 1, 4, 1, true);
    strandGeo.translate(0, -0.5, 0);
    strandGeo.rotateX(Math.PI / 2);
    const strandMat = new THREE.MeshStandardMaterial({
      color: 0xd8c8a6, roughness: 1, metalness: 0, side: THREE.DoubleSide,
    });
    const fringe = new THREE.InstancedMesh(strandGeo, strandMat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const fr = mulberry32(seed + 17);
    let k = 0;
    for (const s of [-1, 1]) {
      for (let i = 0; i < per; i++) {
        const x = -W / 2 + (i + 0.5) * (W / per);
        let len = 0.05 + fr() * 0.035;
        if (fr() < 0.07) len *= 0.35;            // broken off short
        if (fr() < 0.04) len = 0.001;            // pulled out altogether
        const yaw = (fr() - 0.5) * 0.35;         // swept sideways
        const droop = 0.04 + fr() * 0.06;        // tips settling onto the floor
        pos.set(x + (fr() - 0.5) * 0.004, LIFT + 0.0016, s * (D / 2 + 0.021));
        // the strand points -z; at the +z end, spin it round to point outward
        e.set(-droop, yaw + (s > 0 ? Math.PI : 0), 0, 'YXZ');
        q.setFromEuler(e);
        scl.set(1, 1, len);
        m.compose(pos, q, scl);
        fringe.setMatrixAt(k++, m);
      }
    }
    fringe.instanceMatrix.needsUpdate = true;
    g.add(fringe);
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;   // a rug on the floor casts nothing worth having
      o.receiveShadow = true;
    }
  });

  g.userData.footprint = [W, thick + LIFT, D];
  return g;
}
