// Photograph one prop from four sides (plus a wireframe), so you can actually
// look at what you modelled.
//
//   node tools/propshot.mjs bench
//   node tools/propshot.mjs bench --dark      against the Long Room's black walls
//
// Writes shots/props/<name>/{front,quarter,side,back,wire}.png and prints the
// prop's real dimensions and mesh count.

import { chromium } from 'playwright';
import fs from 'node:fs';

const name = process.argv[2];
if (!name) {
  console.error('usage: node tools/propshot.mjs <prop-name> [--dark]');
  process.exit(1);
}
const dark = process.argv.includes('--dark');

const OUT = `shots/props/${name}`;
fs.mkdirSync(OUT, { recursive: true });

// Under WSL the GPU is reached through Mesa's d3d12 driver; without this
// Chromium falls back to software and every frame takes a minute.
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'],
  env: {
    ...process.env,
    GALLIUM_DRIVER: 'd3d12',
    // pin the discrete card — d3d12 otherwise grabs the AMD integrated GPU
    MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
    LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}`,
  },
});
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') console.log(`[console] ${m.text()}`);
});

const base = `http://127.0.0.1:5173/prop.html?p=${encodeURIComponent(name)}${dark ? '&dark=1' : ''}`;

async function load(url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true, { timeout: 30000 });
  const err = await page.evaluate(() => window.__error);
  if (err) {
    console.error(`\n${name} FAILED TO BUILD:\n${err}\n`);
    await browser.close();
    process.exit(1);
  }
}

await load(base);

const info = await page.evaluate(() => ({
  size: window.__prop.size,
  meshes: window.__prop.meshes,
  meta: window.__prop.meta,
}));

const views = [
  ['front', 0, 12],
  ['quarter', 40, 18],
  ['side', 90, 10],
  ['back', 170, 16],
  ['low', 25, 3], // eye level, from across the room — how it will actually be seen
];

for (const [label, angle, elev] of views) {
  await page.evaluate(([a, e]) => window.__prop.view(a, e), [angle, elev]);
  await page.waitForTimeout(220);
  await page.screenshot({ path: `${OUT}/${label}.png` });
}

await load(`${base}&wire=1`);
await page.evaluate(() => window.__prop.view(40, 18));
await page.waitForTimeout(220);
await page.screenshot({ path: `${OUT}/wire.png` });

const [w, h, d] = info.size.map((n) => n.toFixed(2));
console.log(`${info.meta.name ?? name}`);
console.log(`  size    ${w} × ${h} × ${d} m  (w × h × d)`);
console.log(`  meshes  ${info.meshes}`);
console.log(`  shots   ${OUT}/{front,quarter,side,back,low,wire}.png`);

await browser.close();
