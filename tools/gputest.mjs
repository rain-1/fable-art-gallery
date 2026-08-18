import { chromium } from 'playwright';
const sets = {
  swiftshader: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  'angle-gl':  ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist','--enable-gpu-rasterization'],
  'egl':       ['--use-gl=egl','--ignore-gpu-blocklist'],
  'angle-vulkan': ['--use-gl=angle','--use-angle=vulkan','--ignore-gpu-blocklist','--enable-features=Vulkan'],
};
for (const [name, args] of Object.entries(sets)) {
  try {
    const b = await chromium.launch({ args });
    const p = await b.newPage();
    const info = await p.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (!gl) return 'no webgl2';
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });
    console.log(`${name.padEnd(14)} -> ${info}`);
    await b.close();
  } catch (e) { console.log(`${name.padEnd(14)} -> FAILED ${e.message.split('\n')[0]}`); }
}
