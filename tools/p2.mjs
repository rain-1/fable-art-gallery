import { chromium } from 'playwright';
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p = await b.newPage({viewport:{width:640,height:400}});
await p.goto('http://127.0.0.1:5173/', {waitUntil:'networkidle'});
await p.waitForFunction(() => document.querySelector('#enter')?.classList.contains('ready'), {timeout:120000});
console.log(await p.evaluate(() => {
  const g = window.__gallery;
  const room = g.rooms[0];
  return JSON.stringify({
    room: {c: room.centre.toArray(), w: room.w, d: room.d,
           xr: [room.centre.x-room.w/2, room.centre.x+room.w/2],
           zr: [room.centre.z-room.d/2, room.centre.z+room.d/2]},
    works: room.placed.map(a => ({t: a.work.title.slice(0,18), p: a.object.position.toArray().map(n=>+n.toFixed(1))}))
  }, null, 1);
}));
await b.close();
