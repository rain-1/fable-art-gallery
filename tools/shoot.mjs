// Walk the gallery in a headless browser and photograph it, so we can actually
// look at what we built instead of guessing.
//
//   node tools/shoot.mjs                 -- the standard tour
//   node tools/shoot.mjs 0,1.7,-30 0 0   -- one frame from x,y,z at yaw,pitch
//
// Each shot gets a fresh page. Teleporting one page across the whole building
// churns hundreds of textures through the driver and eventually takes the GPU
// process down with it; a new page per shot costs ~10s of load and never fails.

import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = process.env.SHOT_DIR || 'shots';
fs.mkdirSync(OUT, { recursive: true });

// yaw convention: forward = (-sin y, 0, -cos y).
//   0 = look north (-z)   PI = look south (+z)
//   -PI/2 = look east (+x)   PI/2 = look west (-x)
const N = 0;
const S = Math.PI;
const E = -Math.PI / 2;
const W = Math.PI / 2;

// name, position, yaw, pitch
const TOUR = [
  ['01-rotunda', [0, 1.7, 10], N, -0.02],
  ['02-rotunda-up', [0, 1.7, 5], N, 0.5],
  ['03-rotunda-desk', [2, 1.7, 0], S, 0],
  ['04-cdl-approach', [0, 1.7, -19], N, 0],
  ['05-cdl-north-wall', [0, 1.7, -30], N, 0],
  ['06-cdl-west-wall', [4, 1.7, -30], W, 0],
  ['07-cdl-frontier', [0, 1.7, -48], N, 0],
  ['08-atelier-wide', [24, 1.7, 0], E, 0.04],
  ['09-atelier-east-wall', [33, 1.7, 0], E, 0],
  ['10-atelier-north-wall', [33, 1.7, 5], N, 0],
  ['11-eink-room', [-26, 1.7, 0], W, 0],
  ['12-eink-north-wall', [-32, 1.7, 3], N, 0],
  ['13-longroom-approach', [0, 1.7, 19], S, 0],
  ['14-longroom-south-wall', [0, 1.7, 30], S, 0],
  ['15-longroom-west-wall', [4, 1.7, 32], W, 0],
  ['16-longroom-deep', [0, 1.7, 250], S, 0],
];

const single = process.argv[2];

// Real GPU. Under WSL the GPU is reached through Mesa's d3d12 gallium driver:
// it needs the Windows-side libs on the library path, and it must be told to
// take the discrete card or it quietly grabs the AMD integrated one. Without
// any of this Chromium falls back to software and a frame takes ~100 seconds.
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
  env: {
    ...process.env,
    GALLIUM_DRIVER: 'd3d12',
    MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
    LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}`,
  },
});

const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });

/** A page with the gallery loaded, entered, and the player under our control. */
async function freshPage() {
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`  [console] ${m.text().slice(0, 140)}`);
  });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelector('#enter')?.classList.contains('ready'),
    { timeout: 120000 }
  );
  await page.click('#enter', { noWaitAfter: true });
  return page;
}

async function shoot(page, name, pos, yaw, pitch = 0) {
  // put the visitor where we want them, and take the controls away so nothing
  // (a stray pointer-lock mousemove, friction, a collision push) drifts the shot
  await page.evaluate(
    ([p, y, pt]) => {
      const g = window.__gallery;
      g.player.enabled = false;
      g.player.keys.clear();
      g.player.position.set(p[0], p[1], p[2]);
      g.player.yaw = y;
      g.player.pitch = pt;
      g.player.velocity.set(0, 0, 0);
    },
    [pos, yaw, pitch]
  );

  // wait for the nearby art to be promoted from its 32px preview to wall res
  await page.waitForFunction(
    () => {
      const g = window.__gallery;
      const near = g.artMgr.items.filter((a) => a.distance < 22);
      if (!near.length) return true;
      return near.every((a) => a.level !== 'tiny' || a.level === 'failed');
    },
    { timeout: 20000 }
  ).catch(() => {});
  await page.waitForTimeout(400);

  // Read the WebGL canvas directly rather than going through page.screenshot():
  // the compositor path forces a surface readback that crashes the GPU process
  // on a scene this size.
  const dataUrl = await page.evaluate(() => {
    const g = window.__gallery;
    g.player.update(0.016);
    g.renderer.render(g.scene, g.camera);
    return g.renderer.domElement.toDataURL('image/png');
  });

  fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

if (single) {
  const page = await freshPage();
  const pos = single.split(',').map(Number);
  await shoot(page, 'single', pos, Number(process.argv[3] ?? 0), Number(process.argv[4] ?? 0));
  console.log('  single');
  await page.close();
} else {
  for (const [name, pos, yaw, pitch] of TOUR) {
    const t0 = Date.now();
    let page;
    try {
      page = await freshPage();
      await Promise.race([
        shoot(page, name, pos, yaw, pitch),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), 90000)),
      ]);
      console.log(`  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    } catch (e) {
      console.log(`  ${name}  SKIPPED — ${e.message.split('\n')[0]}`);
    } finally {
      await page?.close().catch(() => {});
    }
  }
}

await browser.close();
