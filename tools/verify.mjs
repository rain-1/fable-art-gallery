// Drive the gallery like a visitor and check it actually behaves.
//
// The screenshot tour only proves the walls render. This exercises the things a
// person actually does: look at a picture, step up to it, read the statement,
// open the directory, jump to a room, walk into a wall.
//
//   node tools/verify.mjs --url=http://127.0.0.1:5180/

import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = 'shots/verify';
fs.mkdirSync(OUT, { recursive: true });

const urlArg = process.argv.find((a) => a.startsWith('--url='));
const URL = urlArg ? urlArg.slice(6) : 'http://127.0.0.1:5173/';

const onWindows = process.platform === 'win32';
const browser = await chromium.launch({
  args: onWindows
    ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization']
    : ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'],
  env: onWindows
    ? process.env
    : {
        ...process.env,
        GALLIUM_DRIVER: 'd3d12',
        MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
        LD_LIBRARY_PATH: `/usr/lib/wsl/lib:${process.env.LD_LIBRARY_PATH ?? ''}`,
      },
});

const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  OK  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
};

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(
  () => document.querySelector('#enter')?.classList.contains('ready'),
  { timeout: 180000 }
);
await page.click('#enter', { noWaitAfter: true });
await page.waitForTimeout(600);

// ---------------------------------------------------------------- stand in front of a work
async function standAt(zone, kind = null) {
  return page.evaluate(
    ([zone, kind]) => {
      const g = window.__gallery;
      const art = g.artMgr.items.find(
        (a) => a.zone === zone && (!kind || a.work.kind === kind)
      );
      if (!art) return null;
      // stand back from the picture, along its normal, looking at it
      const n = art.anchor.clone().sub(art.object.position).normalize();
      const p = art.object.position.clone().addScaledVector(n, 2.6);
      g.player.enabled = false;
      g.player.position.set(p.x, 1.68, p.z);
      g.player.yaw = Math.atan2(-(art.object.position.x - p.x), -(art.object.position.z - p.z));
      g.player.pitch = 0;
      g.player.velocity.set(0, 0, 0);
      g.player.update(0.016);
      return { title: art.work.title, artist: art.work.artist };
    },
    [zone, kind]
  );
}

/** Move to a work and wait until the reticle has actually acquired it. */
async function walkUpTo(zone, kind = null) {
  const art = await standAt(zone, kind);
  if (!art) throw new Error(`no artwork found in zone "${zone}"`);
  // Generous: stepping into a new room can kick off dozens of texture loads,
  // and decoding them blocks the main thread — the reticle updates a beat late.
  await page.waitForFunction(
    (title) =>
      document.querySelector('#hover').classList.contains('on') &&
      document.querySelector('#hover .t').textContent === title,
    art.title,
    { timeout: 30000 }
  );
  return art;
}

// 1 — hovering a picture names it
const target = await walkUpTo('clair-de-ligne');
const hover = await page.evaluate(() => ({
  on: document.querySelector('#hover').classList.contains('on'),
  title: document.querySelector('#hover .t').textContent,
  by: document.querySelector('#hover .a').textContent,
}));
check('hover names the work under the reticle', hover.on && hover.title.length > 0,
  `"${hover.title}" — ${hover.by}`);
await page.screenshot({ path: `${OUT}/1-hover.png` });

/**
 * Open the inspect view on the work we are standing in front of, and wait for
 * its full-resolution plate to decode.
 *
 * `expect` matters: closing the view leaves the *previous* work's image in the
 * <img>, so a naive "is a .full. image loaded?" check passes instantly against
 * the last piece and you end up asserting on a stale panel.
 */
async function openInspect(expect) {
  await page.keyboard.press('KeyE');
  try {
    await page.waitForFunction(
      (title) =>
        document.querySelector('#inspect').classList.contains('on') &&
        document.querySelector('#panel h2')?.textContent === title,
      expect,
      // generous: a room full of 4096px works can stall the main thread while
      // it decodes them, and the panel repaints a beat late
      { timeout: 30000 }
    );
  } catch {
    const got = await page.evaluate(() => ({
      on: document.querySelector('#inspect').classList.contains('on'),
      h2: document.querySelector('#panel h2')?.textContent ?? '(none)',
      looking: window.__gallery.ui.current?.work.title ?? '(nothing)',
      hover: document.querySelector('#hover .t').textContent,
    }));
    throw new Error(
      `inspect never showed "${expect}" — inspect.on=${got.on}, panel="${got.h2}", ` +
        `reticle is on "${got.hover}"`
    );
  }
  await page
    .waitForFunction(
      () => {
        const img = document.querySelector('#plate img');
        return img.src.includes('.full.') && img.complete && img.naturalWidth > 0;
      },
      { timeout: 20000 }
    )
    .catch(() => {});
}

// 2 — pressing E opens the inspect view with the statement
await openInspect(target.title);
const inspect = await page.evaluate(() => {
  const open = document.querySelector('#inspect').classList.contains('on');
  const panel = document.querySelector('#panel');
  const img = document.querySelector('#plate img');
  return {
    open,
    heading: panel.querySelector('h2')?.textContent ?? '',
    by: panel.querySelector('.by')?.textContent ?? '',
    bodyLen: (panel.querySelector('.body')?.textContent ?? '').trim().length,
    links: [...panel.querySelectorAll('.links a')].map((a) => a.textContent.trim()),
    src: img?.getAttribute('src') ?? '',
    naturalWidth: img?.naturalWidth ?? 0,
    // what the manifest says this work's full render should be
    expected: (() => {
      const g = window.__gallery;
      const a = g.artMgr.items.find((x) => x.work.title === document.querySelector('#panel h2').textContent);
      return a ? Math.min(Math.max(a.work.w, a.work.h), 2560) : 0;
    })(),
  };
});
check('E opens the inspect view', inspect.open);
check('inspect shows title + artist', inspect.heading.length > 0 && inspect.by.length > 0,
  `${inspect.heading} / ${inspect.by}`);
check('inspect shows a real artist statement', inspect.bodyLen > 200,
  `${inspect.bodyLen} chars`);
check('inspect loads the full-resolution plate',
  inspect.naturalWidth > 0 && inspect.naturalWidth >= inspect.expected - 1,
  `${inspect.naturalWidth}px (expected ${inspect.expected}px) — ${inspect.src.split('/').pop()}`);
check('inspect offers the original file', inspect.links.length >= 1, inspect.links.join(' · '));
await page.screenshot({ path: `${OUT}/2-inspect-clair.png` });

// 3 — Esc returns you to the room
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
check('Esc closes the inspect view',
  !(await page.evaluate(() => document.querySelector('#inspect').classList.contains('on'))));

// 4 — an Atelier plate offers its source code
const plate = await walkUpTo('atelier');
await openInspect(plate.title);
const atelier = await page.evaluate(() => {
  const panel = document.querySelector('#panel');
  return {
    heading: panel.querySelector('h2')?.textContent ?? '',
    links: [...panel.querySelectorAll('.links a')].map((a) => a.getAttribute('href')),
  };
});
check('an Atelier plate links to the script that made it',
  atelier.links.some((h) => h && h.endsWith('.py')),
  `${atelier.heading}: ${atelier.links.join(' · ')}`);
await page.screenshot({ path: `${OUT}/3-inspect-atelier.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// 5 — a Long Room piece falls back to its exhibition statement
const hero = await walkUpTo('mathworks', 'hero');
await openInspect(hero.title);
const math = await page.evaluate(() => {
  const panel = document.querySelector('#panel');
  const bodies = [...panel.querySelectorAll('.body')]
    .map((b) => b.textContent.trim())
    .join('\n\n');
  return {
    heading: panel.querySelector('h2')?.textContent ?? '',
    room: panel.querySelector('.num')?.textContent ?? '',
    readable: bodies.length,
    hasExhibition: !!panel.querySelector('.exhibition'),
    raw: (bodies.match(/\*\*|`/g) || []).slice(0, 3).join(' '),
  };
});
check('a Long Room work gives the visitor something real to read',
  math.readable > 150 && math.room.length > 0 && math.hasExhibition,
  `${math.room} / ${math.heading} — ${math.readable} chars` +
    `${math.hasExhibition ? ' (incl. exhibition note)' : ''}`);
await page.screenshot({ path: `${OUT}/4-inspect-longroom.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

check('statements are not showing raw markdown',
  !math.raw, math.raw ? `found: ${math.raw}` : 'clean');

// 6 — the directory lists every wing and can teleport you
await page.keyboard.press('KeyM');
await page.waitForTimeout(700);
const map = await page.evaluate(() => ({
  open: document.querySelector('#map').classList.contains('on'),
  wings: [...document.querySelectorAll('.wing > h3')].map((h) => h.textContent.trim()),
  rooms: document.querySelectorAll('.rooms button').length,
}));
check('M opens the directory', map.open);
check('directory lists all four wings', map.wings.length === 4, map.wings.join(' | '));
check('directory lists every room', map.rooms >= 40, `${map.rooms} rooms`);
await page.screenshot({ path: `${OUT}/5-directory.png` });

const before = await page.evaluate(() => window.__gallery.player.position.toArray());
await page.evaluate(() => {
  const btns = document.querySelectorAll('.rooms button');
  btns[btns.length - 1].click(); // the last room in the Long Room
});
await page.waitForTimeout(1800);
const after = await page.evaluate(() => window.__gallery.player.position.toArray());
const moved = Math.hypot(after[0] - before[0], after[2] - before[2]);
check('directory teleports you to a room', moved > 20, `moved ${moved.toFixed(0)}m`);
await page.screenshot({ path: `${OUT}/6-teleported.png` });

// 7 — you cannot walk through walls
// Aim at a solid stretch of the rotunda's east wall, well clear of the doorway
// (the doors are at the wall centres — driving through one is not a bug).
const collide = await page.evaluate(async () => {
  const g = window.__gallery;
  g.player.enabled = true;
  g.player.position.set(0, 1.68, 9); // offset from the door, which sits at z=0
  g.player.velocity.set(0, 0, 0);
  for (let i = 0; i < 180; i++) {
    g.player.velocity.set(40, 0, 0); // shove east, hard, for 3 seconds
    g.player.update(1 / 60);
  }
  return g.player.position.toArray();
});
check('a solid wall stops you (rotunda is 15m half-width)', collide[0] < 15.2,
  `ended at x=${collide[0].toFixed(1)}, z=${collide[2].toFixed(1)}`);

// and the doorway does let you through
const through = await page.evaluate(async () => {
  const g = window.__gallery;
  g.player.enabled = true;
  g.player.position.set(0, 1.68, 0); // lined up with the east door
  g.player.velocity.set(0, 0, 0);
  for (let i = 0; i < 180; i++) {
    g.player.velocity.set(40, 0, 0);
    g.player.update(1 / 60);
  }
  return g.player.position.toArray();
});
check('a doorway lets you through', through[0] > 16,
  `walked out to x=${through[0].toFixed(1)}`);

// 8 — no JS errors the whole time
check('no javascript errors during the visit', errors.length === 0,
  errors.slice(0, 3).join(' | ') || 'clean');

const failed = results.filter((r) => !r.ok);
console.log(
  `\n${results.length - failed.length}/${results.length} passed` +
    (failed.length ? `  — FAILED: ${failed.map((f) => f.name).join(', ')}` : '')
);

await browser.close();
process.exit(failed.length ? 1 : 0);
