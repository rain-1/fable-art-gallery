import { chromium } from 'playwright';

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') console.log(`[err] ${m.text()}`);
});
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), {
  timeout: 120000,
});

const out = await page.evaluate(() => {
  const g = window.__gallery;
  const r = g.rooms;
  const byZone = {};
  for (const a of g.artMgr.items) byZone[a.zone] = (byZone[a.zone] || 0) + 1;

  return {
    totalArt: g.artMgr.items.length,
    byZone,
    rooms: r.length,
    roomSample: r.slice(0, 3).map((x) => ({
      id: x.id,
      title: x.title,
      centre: x.centre.toArray().map((n) => +n.toFixed(1)),
      w: +x.w.toFixed(1),
      d: +x.d.toFixed(1),
      placed: x.placed.length,
      leftover: x.leftover.length,
    })),
    leftoverTotal: r.reduce((n, x) => n + x.leftover.length, 0),
    placedTotal: r.reduce((n, x) => n + x.placed.length, 0),
    artSample: g.artMgr.items.slice(0, 4).map((a) => ({
      title: a.work.title,
      zone: a.zone,
      pos: a.object.position.toArray().map((n) => +n.toFixed(1)),
      w: +a.width.toFixed(2),
      h: +a.height.toFixed(2),
      visible: a.object.visible,
      inScene: !!a.object.parent,
    })),
    lastRoom: (() => {
      const x = r[r.length - 1];
      return { id: x.id, centre: x.centre.toArray().map((n) => +n.toFixed(1)), d: +x.d.toFixed(1) };
    })(),
  };
});

console.log(JSON.stringify(out, null, 2));
await browser.close();
