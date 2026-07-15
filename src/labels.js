// Wall labels: the little card beside each picture, and the big vinyl title
// text at the entrance to each exhibition. Both are drawn to a canvas — there
// are no font files to download, and no HTML overlay to keep in sync in VR.

import * as THREE from 'three';

const cache = new Map();

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The plaque you read standing in front of a picture: title, artist, year, and
 * a hint that there is more to read if you look closer.
 */
export function plaqueTexture({ title, artist, year, note = '', dark = false }) {
  const key = `${title}|${artist}|${year}|${dark}`;
  if (cache.has(key)) return cache.get(key);

  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const ink = dark ? '#e8e4dc' : '#20201e';
  const faint = dark ? '#8f8a80' : '#77726a';
  ctx.fillStyle = dark ? '#17171a' : '#faf9f5';
  ctx.fillRect(0, 0, W, H);

  // a hairline border, like a printed card
  ctx.strokeStyle = dark ? '#3a3833' : '#d8d4cb';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  ctx.font = 'italic 40px Georgia, "Times New Roman", serif';
  const lines = wrap(ctx, title, W - 80).slice(0, 3);
  let y = 46;
  for (const line of lines) {
    ctx.fillText(line, 40, y);
    y += 46;
  }

  ctx.fillStyle = faint;
  ctx.font = '26px Georgia, serif';
  ctx.fillText(`${artist}${year ? `, ${year}` : ''}`, 40, y + 6);

  if (note) {
    ctx.font = '22px Georgia, serif';
    ctx.fillStyle = faint;
    ctx.fillText(note, 40, H - 52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/** Build the plaque mesh (a small card, slightly proud of the wall). */
export function buildPlaque(art, dark = false) {
  const tex = plaqueTexture({
    title: art.work.title,
    artist: art.work.artist,
    year: (art.work.year || '').slice(0, 4),
    dark,
  });
  const w = 0.34;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w / 2),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
  );
  mesh.userData.art = art;
  return mesh;
}

/**
 * Exhibition title, painted large on the wall at the entrance to a room —
 * the vinyl lettering every real gallery uses.
 */
export function wallTextTexture(title, subtitle = '', opts = {}) {
  const {
    dark = false,
    accent = null,
    width = 1024,
    height = 256,
    align = 'left',
  } = opts;
  const key = `wt|${title}|${subtitle}|${dark}|${accent}|${align}`;
  if (cache.has(key)) return cache.get(key);

  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const x = align === 'center' ? width / 2 : 20;
  ctx.textAlign = align === 'center' ? 'center' : 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = dark ? '#efeae0' : '#232320';
  ctx.font = '72px Georgia, "Times New Roman", serif';
  const lines = wrap(ctx, title, width - 40).slice(0, 2);
  let y = 30;
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += 78;
  }

  if (subtitle) {
    ctx.fillStyle = accent || (dark ? '#9a9488' : '#7d7768');
    ctx.font = 'italic 34px Georgia, serif';
    for (const line of wrap(ctx, subtitle, width - 40).slice(0, 2)) {
      ctx.fillText(line, x, y + 8);
      y += 42;
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/** A transparent plane carrying wall text. */
export function buildWallText(title, subtitle, metres, opts = {}) {
  const tex = wallTextTexture(title, subtitle, opts);
  const h = metres * (tex.image.height / tex.image.width);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(metres, h),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    })
  );
  return mesh;
}
