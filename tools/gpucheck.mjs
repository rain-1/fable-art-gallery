import { chromium } from 'playwright';

async function check(label, env) {
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
    env: { ...process.env, LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}`, ...env },
  });
  const p = await b.newPage();
  await p.goto('about:blank');
  const r = await p.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'NO WEBGL';
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(e.UNMASKED_RENDERER_WEBGL);
  });
  console.log(`${label.padEnd(28)} -> ${r}`);
  await b.close();
}

await check('tour env (pin NVIDIA)', { GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA' });
await check('no pin', { GALLIUM_DRIVER: 'd3d12' });
