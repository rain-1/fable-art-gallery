// Walk the gallery in a headless browser and photograph it, so we can actually
// look at what we built instead of guessing.
//
//   node tools/shoot.mjs                 -- the standard tour
//   node tools/shoot.mjs 12,1.7,-30 180  -- a single shot from x,y,z at yaw
//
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
  ['02-rotunda-up', [0, 1.7, 5], N, 0.55],
  ['03-rotunda-east', [-6, 1.7, 0], E, 0],
  ['04-cdl-approach', [0, 1.7, -19], N, 0],
  ['05-cdl-north-wall', [0, 1.7, -30], N, 0],
  ['06-cdl-west-wall', [4, 1.7, -30], W, 0],
  ['07-cdl-frontier', [0, 1.7, -48], N, 0],
  ['08-atelier-wide', [24, 1.7, 0], E, 0.04],
  ['09-atelier-east-wall', [33, 1.7, 0], E, 0],
  ['10-atelier-north-wall', [33, 1.7, 4], N, 0],
  ['11-eink-room', [-26, 1.7, 0], W, 0],
  ['12-eink-north-wall', [-32, 1.7, 3], N, 0],
  ['13-longroom-approach', [0, 1.7, 19], S, 0],
  ['14-longroom-south-wall', [0, 1.7, 30], S, 0],
  ['15-longroom-west-wall', [4, 1.7, 32], W, 0],
  ['16-longroom-deep', [0, 1.7, 240], S, 0],
];

const single = process.argv.slice(2).find((a) => !a.startsWith("--"));

// Getting at the real GPU differs by platform.
//
// Windows (native): ANGLE talks straight to D3D11. Nothing to configure, and —
//   the reason this project moved here — reading pixels back off the canvas is
//   a local operation rather than a round trip across a translation layer.
//
// WSL: the GPU is only reachable through Mesa's d3d12 gallium driver, which
//   needs the Windows-side libs on the library path. Without it Chromium falls
//   back to llvmpipe and a frame takes ~100 seconds. Even with it, the readback
//   for each screenshot has to cross the WSL/Windows boundary, which is what
//   made taking pictures painfully slow.
const onWindows = process.platform === 'win32';

const browser = await chromium.launch({
  args: onWindows
    ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization']
    : ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
  env: onWindows
    ? process.env
    : {
        ...process.env,
        GALLIUM_DRIVER: 'd3d12',
        // pin the discrete card — d3d12 otherwise grabs the AMD integrated GPU
        MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
        LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}`,
      },
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

page.on('console', (m) => {
  const t = m.text();
  if (m.type() === 'error' || t.includes('THREE')) console.log(`  [console] ${t}`);
});
page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));

console.log('loading…');
// Set GALLERY_URL to be explicit about which dev server you are photographing.
// This matters more than it sounds: a stale server on the default port will
// happily serve an old copy of the gallery and you will spend an hour wondering
// why your edits changed nothing.
const urlArg = process.argv.find((a) => a.startsWith('--url='));
const URL = urlArg ? urlArg.slice(6) : process.env.GALLERY_URL || 'http://127.0.0.1:5173/';
console.log(`serving from ${URL}`);
await page.goto(URL, { waitUntil: 'networkidle' });

// wait for the world to finish building
await page.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), {
  timeout: 120000,
});
console.log('world built.');

await page.click('#enter', { noWaitAfter: true });
await page.waitForTimeout(500);

const pose = ([p, y, pt]) => {
  const g = window.__gallery;
  // take the controls away from the player so nothing (a stray pointer-lock
  // mousemove, friction, a collision push) can drift the shot
  g.player.enabled = false;
  g.player.keys.clear();
  g.player.position.set(p[0], p[1], p[2]);
  g.player.yaw = y;
  g.player.pitch = pt;
  g.player.velocity.set(0, 0, 0);
};

async function shoot(name, pos, yaw, pitch = 0) {
  await page.evaluate(pose, [pos, yaw, pitch]);

  // Wait for the art in front of us to actually reach wall resolution. A fixed
  // sleep photographs the 32px previews and makes every picture look like a
  // blurred smudge — which is a property of the screenshot, not of the gallery.
  await page
    .waitForFunction(
      () => {
        const g = window.__gallery;
        const near = g.artMgr.items.filter((a) => a.distance < 16);
        return (
          near.length > 0 &&
          near.every((a) => a.level === 'wall' || a.level === 'failed')
        );
      },
      { timeout: 15000 }
    )
    .catch(() => console.log(`    (${name}: art still streaming — shooting anyway)`));

  await page.waitForTimeout(250); // let the last upload settle
  const t0 = Date.now();

  // Read the WebGL canvas directly rather than going through page.screenshot().
  // The compositor path forces a surface readback that crashes the GPU process
  // on a scene this size; rendering into the canvas and pulling the pixels out
  // in the same task is both reliable and much faster.
  const dataUrl = await page.evaluate(
    ([p, y, pt]) => {
      const g = window.__gallery;
      g.player.enabled = false;
      g.player.keys.clear();
      g.player.position.set(p[0], p[1], p[2]);
      g.player.yaw = y;
      g.player.pitch = pt;
      g.player.velocity.set(0, 0, 0);
      g.player.update(0.016); // push the pose into the camera
      g.renderer.render(g.scene, g.camera);
      return g.renderer.domElement.toDataURL('image/png');
    },
    [pos, yaw, pitch]
  );

  fs.writeFileSync(
    `${OUT}/${name}.png`,
    Buffer.from(dataUrl.split(',')[1], 'base64')
  );
  console.log(`  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

if (single) {
  const pos = single.split(',').map(Number);
  const yaw = Number(process.argv[3] ?? 0);
  const pitch = Number(process.argv[4] ?? 0);
  await shoot('single', pos, yaw, pitch);
} else {
  for (const [name, pos, yaw, pitch] of TOUR) await shoot(name, pos, yaw, pitch);
}

const stats = await page.evaluate(() => {
  const g = window.__gallery;
  return {
    works: g.artMgr.items.length,
    loaded: g.artMgr.items.filter((a) => a.level === 'wall').length,
    rooms: g.rooms.length,
    colliders: g.builder.colliders.length,
    drawCalls: g.renderer.info.render.calls,
    triangles: g.renderer.info.render.triangles,
    textures: g.renderer.info.memory.textures,
    geometries: g.renderer.info.memory.geometries,
  };
});
console.log('\nstats:', JSON.stringify(stats, null, 2));

await browser.close();
