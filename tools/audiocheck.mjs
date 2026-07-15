import { chromium } from 'playwright';
const b = await chromium.launch({
  args: ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist',
         '--autoplay-policy=no-user-gesture-required'],
  env: {...process.env, GALLIUM_DRIVER:'d3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME:'NVIDIA',
        LD_LIBRARY_PATH:`/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH??''}`},
});
const p = await b.newPage({viewport:{width:800,height:500}});
p.on('pageerror', e => console.log('[pageerror]', e.message));
p.on('console', m => { if (m.type()==='error') console.log('[err]', m.text().slice(0,140)); });
await p.goto('http://127.0.0.1:5173/', {waitUntil:'networkidle'});
await p.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), {timeout:180000});
await p.click('#enter');
await p.waitForTimeout(1200);

console.log(JSON.stringify(await p.evaluate(() => {
  const a = window.__gallery.audio;
  return {
    started: !!a.ctx,
    state: a.ctx?.state,
    sampleRate: a.ctx?.sampleRate,
    acoustics: Object.keys(a.zones),
    currentZone: a.current,
    masterGain: +(a.master?.gain.value ?? -1).toFixed(2),
  };
}), null, 2));

// walk into each wing and confirm the acoustic cross-fades
for (const [name, pos] of [['Clair de Ligne',[0,1.7,-30]], ['Atelier',[33,1.7,0]],
                           ['Five a Day',[-32,1.7,0]], ['Long Room',[0,1.7,32]]]) {
  await p.evaluate((pp) => {
    const g = window.__gallery;
    g.player.position.set(pp[0], pp[1], pp[2]);
  }, pos);
  await p.waitForTimeout(700);
  const z = await p.evaluate(() => ({
    zone: window.__gallery.audio.current,
    gains: Object.fromEntries(Object.entries(window.__gallery.audio.zones)
      .map(([k,v]) => [k, +v.out.gain.value.toFixed(2)])),
  }));
  console.log(`${name.padEnd(16)} -> acoustic "${z.zone}"  ${JSON.stringify(z.gains)}`);
}
await b.close();
