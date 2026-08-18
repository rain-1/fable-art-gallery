// A hung piece of art, and the streaming system that keeps 461 of them in a
// building without melting the GPU.
//
// Every frame starts holding the 32px preview baked into the manifest, so the
// gallery is never full of grey rectangles. As you walk, the nearest works are
// promoted to their 1024px wall texture; walk away and they are demoted again.
// Only the piece you actually step up to inspect ever loads at full resolution.

import * as THREE from 'three';

const loader = new THREE.TextureLoader();

const LOADED_BUDGET = 70; // wall-res textures held at once
const LOAD_RADIUS = 34; // metres — beyond this, the preview is enough
const CONCURRENT = 4;

export class Artwork {
  constructor(work, group, zone) {
    this.work = work;
    this.group = group; // the room/exhibition it belongs to
    this.zone = zone;
    this.level = 'tiny';
    this.pending = null;
    this.lastSeen = 0;
    this.mesh = null;
    this.plaque = null;
    this.distance = Infinity;
  }

  get title() {
    return this.work.title;
  }

  /** The 32px preview from the manifest: instant, no network. */
  tinyTexture() {
    if (!this._tiny) {
      this._tiny = loader.load(this.work.img.tiny);
      this._tiny.colorSpace = THREE.SRGBColorSpace;
      this._tiny.minFilter = THREE.LinearFilter;
      this._tiny.magFilter = THREE.LinearFilter;
    }
    return this._tiny;
  }
}

/**
 * Point a frame at a texture.
 *
 * The picture is also its own emissive map. Only a small pool of real lights
 * follows the visitor (see lights.js), so a picture that relied on lamps alone
 * would drop into blackness the moment the pool moved on — which is exactly
 * what happened to the Atelier's plates and the Long Room. A modest self-glow
 * means a work is always legible, and in the Long Room, where the mathematics
 * genuinely is luminous, it is what the pieces want anyway.
 */
function setTexture(art, tex) {
  const m = art.mesh?.material;
  if (!m) return;
  m.map = tex;
  m.emissiveMap = tex;
  m.needsUpdate = true;
}

export class ArtManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.items = [];
    this.inflight = 0;
    this.queue = [];
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.frame = 0;
  }

  register(art) {
    this.items.push(art);
  }

  /** Promote one artwork to its wall texture. */
  _load(art) {
    if (art.level !== 'tiny' || art.pending) return;
    art.pending = true;
    this.inflight++;
    loader.load(
      art.work.img.wall,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = this.maxAniso;
        // The e-ink screens are pixel art: never smooth them.
        if (art.zone === 'eink') {
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
        }
        tex.needsUpdate = true;
        setTexture(art, tex);
        art._wall = tex;
        art.level = 'wall';
        art.pending = false;
        this.inflight--;
        this._pump();
      },
      undefined,
      () => {
        art.pending = false;
        art.level = 'failed';
        this.inflight--;
        this._pump();
      }
    );
  }

  /** Demote — hand the frame back its preview and free the big texture. */
  _unload(art) {
    if (art.level !== 'wall' || !art._wall) return;
    setTexture(art, art.tinyTexture());
    art._wall.dispose();
    art._wall = null;
    art.level = 'tiny';
  }

  _pump() {
    while (this.inflight < CONCURRENT && this.queue.length) {
      const art = this.queue.shift();
      if (art.level === 'tiny' && !art.pending) this._load(art);
    }
  }

  /**
   * Full resolution, for the inspect view. Returns a promise so the UI can show
   * a spinner while a 2560px render comes down.
   */
  loadFull(art) {
    if (art._full) return Promise.resolve(art._full);
    return new Promise((resolve, reject) => {
      loader.load(
        art.work.img.full,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = this.maxAniso;
          if (art.zone === 'eink') tex.magFilter = THREE.NearestFilter;
          art._full = tex;
          resolve(tex);
        },
        undefined,
        reject
      );
    });
  }

  /** Called every frame: decide who deserves to be sharp. */
  update(cameraPos) {
    this.frame++;
    if (this.frame % 6 !== 0) return; // 10Hz is plenty for this decision

    const near = [];
    for (const art of this.items) {
      art.distance = art.anchor.distanceTo(cameraPos);
      if (art.distance < LOAD_RADIUS) near.push(art);
    }
    near.sort((a, b) => a.distance - b.distance);

    const keep = new Set(near.slice(0, LOADED_BUDGET));

    // load the nearest that aren't loaded
    this.queue = near
      .slice(0, LOADED_BUDGET)
      .filter((a) => a.level === 'tiny' && !a.pending);
    this._pump();

    // evict anything loaded that has fallen out of the keep set
    for (const art of this.items) {
      if (art.level === 'wall' && !keep.has(art)) this._unload(art);
    }
  }
}

// Frames, backing boards and glass are identical within a wing, so they are
// shared. Five hundred separate materials means five hundred shader programs
// and a very unhappy driver.
const shared = new Map();
const share = (key, make) => {
  if (!shared.has(key)) shared.set(key, make());
  return shared.get(key);
};

/**
 * Build the physical object: canvas, frame, plaque anchor.
 *
 * `height` is the picture height in metres; the width follows the aspect ratio,
 * so nothing is ever stretched.
 */
export function buildArtwork(art, style) {
  const { work } = art;
  const aspect = work.aspect || work.w / work.h || 1;
  const h = style.height;
  const w = h * aspect;

  const g = new THREE.Group();

  const {
    frameColour = 0x1a1a1a,
    frameWidth = 0.055,
    frameDepth = 0.05,
    matWidth = 0.0,
    matColour = 0xf6f4ef,
    metalness = 0.1,
    roughness = 0.6,
    glass = false,
  } = style;

  const inner = w + matWidth * 2;
  const innerH = h + matWidth * 2;

  // the picture itself — lit by the room, and a little by itself (see setTexture)
  const mat = new THREE.MeshStandardMaterial({
    map: art.tinyTexture(),
    emissive: 0xffffff,
    emissiveMap: art.tinyTexture(),
    emissiveIntensity: style.glow ?? 0.3,
    roughness: 0.86,
    metalness: 0.0,
  });
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  canvasMesh.position.z = frameDepth * 0.5 + 0.002;
  canvasMesh.castShadow = false;
  canvasMesh.receiveShadow = true;
  g.add(canvasMesh);
  art.mesh = canvasMesh;

  // mount board
  if (matWidth > 0) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(inner, innerH),
      share(`mat${matColour}`, () =>
        new THREE.MeshStandardMaterial({ color: matColour, roughness: 0.95 })
      )
    );
    board.position.z = frameDepth * 0.5 + 0.001;
    board.receiveShadow = true;
    g.add(board);
  }

  // frame: four mitred-looking bars around the opening
  if (frameWidth > 0) {
    const fm = share(`frame${frameColour}${roughness}${metalness}`, () =>
      new THREE.MeshStandardMaterial({ color: frameColour, roughness, metalness })
    );
    const ow = inner + frameWidth * 2;
    const oh = innerH + frameWidth * 2;
    const bars = [
      [ow, frameWidth, 0, oh / 2 - frameWidth / 2],
      [ow, frameWidth, 0, -oh / 2 + frameWidth / 2],
      [frameWidth, oh - frameWidth * 2, -ow / 2 + frameWidth / 2, 0],
      [frameWidth, oh - frameWidth * 2, ow / 2 - frameWidth / 2, 0],
    ];
    for (const [bw, bh, bx, by] of bars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, frameDepth), fm);
      bar.position.set(bx, by, frameDepth * 0.25);
      bar.castShadow = true;
      bar.receiveShadow = true;
      g.add(bar);
    }
    // backing board, so you never see through the wall behind a picture
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(ow, oh, frameDepth * 0.5),
      share('back', () => new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 1 }))
    );
    back.position.z = 0;
    g.add(back);
  }

  // a pane of glass catches the gallery lights and reads as "framed and cared for"
  if (glass) {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(inner, innerH),
      share('glass', () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.05,
          roughness: 0.08,
          metalness: 0.9,
        })
      )
    );
    pane.position.z = frameDepth * 0.5 + 0.012;
    g.add(pane);
  }

  canvasMesh.userData.art = art;
  art.picture = canvasMesh;
  art.width = w;
  art.height = h;
  art.object = g;
  return g;
}
