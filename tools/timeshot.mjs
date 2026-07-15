import { chromium } from 'playwright';
const t = (s) => (s / 1000).toFixed(2) + 's';
const T0 = Date.now();
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
  env: { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
         LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}` },
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
console.log('launch          ', t(Date.now() - T0));

let m = Date.now();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
console.log('goto            ', t(Date.now() - m));

m = Date.now();
await page.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), { timeout: 180000 });
console.log('world build     ', t(Date.now() - m));
await page.click('#enter', { noWaitAfter: true });

const POSES = [[0,1.7,10],[0,1.7,-30],[33,1.7,0],[-32,1.7,3],[0,1.7,30]];
for (const [i, p] of POSES.entries()) {
  const m0 = Date.now();
  const r = await page.evaluate((p) => {
    const g = window.__gallery;
    g.player.enabled = false;
    g.player.position.set(p[0], p[1], p[2]);
    g.player.update(0.016);
    const a = performance.now();
    g.renderer.render(g.scene, g.camera);
    const b = performance.now();
    const url = g.renderer.domElement.toDataURL('image/png');
    const c = performance.now();
    return { render: b - a, encode: c - b, bytes: url.length,
             calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles };
  }, p);
  console.log(`shot ${i}  total=${t(Date.now()-m0)}  render=${r.render.toFixed(0)}ms  toDataURL=${r.encode.toFixed(0)}ms  calls=${r.calls} tris=${r.tris}`);
}
console.log('TOTAL           ', t(Date.now() - T0));
await browser.close();
