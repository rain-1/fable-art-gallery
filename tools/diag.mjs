import { chromium } from 'playwright';
const b = await chromium.launch({
  args: ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist'],
  env: {...process.env, GALLIUM_DRIVER:'d3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME:'NVIDIA', LD_LIBRARY_PATH:`/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH??''}`},
});
const p = await b.newPage({viewport:{width:1280,height:720}});
p.on('pageerror', e => console.log('[pageerror]', e.message));
p.on('console', m => { const t=m.text(); if (m.type()==='error'||t.includes('Shader')) console.log('[console]', t.slice(0,160)); });
await p.goto('http://127.0.0.1:5173/', {waitUntil:'networkidle'});
await p.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), {timeout:180000});

console.log(await p.evaluate(() => {
  const gl = window.__gallery.renderer.getContext();
  const d = gl.getExtension('WEBGL_debug_renderer_info');
  return 'GPU: ' + gl.getParameter(d.UNMASKED_RENDERER_WEBGL);
}));

await p.click('#enter');
await p.waitForTimeout(1500);

const stats = await p.evaluate(async () => {
  const g = window.__gallery;
  const r = g.renderer;
  // time 20 frames by hand
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) r.render(g.scene, g.camera);
  const ms = (performance.now() - t0) / 20;

  let meshes = 0, verts = 0, canvasTex = 0;
  const seenTex = new Set();
  g.scene.traverse(o => {
    if (!o.isMesh && !o.isLine && !o.isSprite) return;
    meshes++;
    const geo = o.geometry;
    if (geo?.attributes?.position) verts += geo.attributes.position.count;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of ['map','normalMap','emissiveMap','alphaMap']) {
        const t = m[k];
        if (t && !seenTex.has(t.uuid)) { seenTex.add(t.uuid); if (t.image?.width) canvasTex++; }
      }
    }
  });
  return {
    msPerFrame: +ms.toFixed(1),
    objectsInScene: meshes,
    millionVerts: +(verts/1e6).toFixed(2),
    uniqueTextures: seenTex.size,
    drawCalls: r.info.render.calls,
    triangles: r.info.render.triangles,
    programs: r.info.programs.length,
    gpuTextures: r.info.memory.textures,
    gpuGeometries: r.info.memory.geometries,
  };
});
console.log(JSON.stringify(stats, null, 2));
await b.close();
