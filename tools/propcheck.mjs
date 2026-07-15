// Build every prop, in every kind, and report what breaks.
import { chromium } from 'playwright';
const b = await chromium.launch({
  args: ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist'],
  env: {...process.env, GALLIUM_DRIVER:'d3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME:'NVIDIA', LD_LIBRARY_PATH:`/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH??''}`},
});
const p = await b.newPage();
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto('http://127.0.0.1:5173/prop.html?p=bench', {waitUntil:'networkidle'});
const out = await p.evaluate(async () => {
  const { props } = await import('/src/props/index.js');
  const THREE = await import('/node_modules/three/build/three.module.js');
  const rows = [];
  for (const [name, mod] of Object.entries(props)) {
    // try the default plus any kinds the module documents
    const kinds = mod.meta?.kinds ?? [undefined];
    for (const kind of kinds.length ? kinds : [undefined]) {
      try {
        const g = mod.build(kind ? { kind } : {});
        let meshes = 0, lamps = (g.userData.lamps ?? []).length;
        g.traverse(o => { if (o.isMesh) meshes++; });
        const box = new THREE.Box3().setFromObject(g);
        const s = box.getSize(new THREE.Vector3());
        rows.push({ name, kind: kind ?? '(default)', ok: true, meshes, lamps,
                    size: [s.x, s.y, s.z].map(n => +n.toFixed(2)),
                    minY: +box.min.y.toFixed(2) });
      } catch (e) {
        rows.push({ name, kind: kind ?? '(default)', ok: false, err: String(e.message) });
      }
    }
  }
  return rows;
});
for (const r of out) {
  if (!r.ok) { console.log(`FAIL  ${r.name}/${r.kind}: ${r.err}`); continue; }
  console.log(`ok    ${r.name.padEnd(12)} ${String(r.kind).padEnd(13)} ${String(r.meshes).padStart(3)} meshes  ${r.lamps} lamps  ${r.size.join(' × ')} m   minY=${r.minY}`);
}
await b.close();
