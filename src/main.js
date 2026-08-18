// The Fable Gallery.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';

import { Builder } from './architecture.js';
import { ArtManager, Artwork } from './artwork.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import {
  makePalettes,
  buildRotunda,
  buildClairDeLigne,
  buildAtelier,
  buildEink,
  buildLongRoom,
} from './zones.js';
import { setupXR } from './xr.js';
import { LightPool } from './lights.js';
import { props } from './props/index.js';
import { dressRoom, dressRotunda } from './dress.js';
import { mulberry32 } from './noise.js';
import { Audio } from './audio.js';

const REACH = 6.5; // how close you must be to read a piece

const status = document.querySelector('#loading .status');
const bar = document.querySelector('#bar i');
const enterBtn = document.querySelector('#enter');
const loading = document.querySelector('#loading');

const say = (msg, pct) => {
  status.textContent = msg;
  if (pct != null) bar.style.width = `${pct}%`;
};

async function boot() {
  say('reading the manifest…', 5);
  const manifest = await (await fetch('/manifest.json')).json();

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.xr.enabled = true;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a0b);
  scene.fog = new THREE.Fog(0x0a0a0b, 45, 130);

  const camera = new THREE.PerspectiveCamera(
    62,
    window.innerWidth / window.innerHeight,
    0.05,
    400
  );

  // A little image-based light so marble and brass have something to reflect.
  // RoomEnvironment ships with three — nothing is fetched.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  // Only a small fixed pool of real lights follows the visitor (see lights.js),
  // so the ambient term is doing more work here than it would in a scene where
  // every lamp is real: it is the floor below which no room may go dark. Too low
  // and the wings go black; too high and everything flattens to one grey.
  scene.add(new THREE.AmbientLight(0xb9c4d4, 0.4));
  scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x2b2b33, 0.5));

  // ----------------------------------------------------------------- world
  say('cutting the marble…', 15);
  await frame();

  const lights = new LightPool(scene);
  const builder = new Builder(scene, lights);
  const palettes = makePalettes();
  const artMgr = new ArtManager(renderer);

  const zones = manifest.zones;
  const byId = Object.fromEntries(zones.map((z) => [z.id, z]));

  const portals = [
    { side: 'north', name: byId['clair-de-ligne'].name, subtitle: byId['clair-de-ligne'].subtitle, accent: '#7d7768' },
    { side: 'east', name: byId.atelier.name, subtitle: byId.atelier.subtitle, accent: '#a5813f' },
    { side: 'west', name: byId.eink.name, subtitle: byId.eink.subtitle, accent: '#c33' },
    { side: 'south', name: byId.mathworks.name, subtitle: byId.mathworks.subtitle, accent: '#8090b0' },
  ];

  buildRotunda(builder, palettes, portals);
  dressRotunda(builder, props);

  const allRooms = [];
  const zoneOfRoom = new Map();

  const ctxFor = (zoneId, groupsById) => ({
    make: (work) => new Artwork(work, groupsById[work._gid], zoneId),
    register: (art) => artMgr.register(art),
  });

  const wings = [
    ['clair-de-ligne', buildClairDeLigne, 'hanging the drawings…', 32],
    ['atelier', buildAtelier, 'lighting the lanterns…', 48],
    ['eink', buildEink, 'opening the print room…', 60],
    ['mathworks', buildLongRoom, 'walking the Long Room…', 70],
  ];

  for (const [id, build, msg, pct] of wings) {
    say(msg, pct);
    await frame();
    const zone = byId[id];

    // let each work know which room it belongs to, so the inspect panel can
    // fall back to the exhibition's statement
    const groupsById = {};
    for (const g of zone.groups) {
      groupsById[g.id] = g;
      for (const w of g.works) w._gid = g.id;
    }

    const rooms = build(builder, ctxFor(id, groupsById), zone, palettes);
    const rng = mulberry32(id.length * 7919);
    for (const r of rooms) {
      allRooms.push(r);
      zoneOfRoom.set(r.id, zone);
      builder.into(r.node, () => dressRoom(builder, r, zone, props, rng));
    }
  }

  say('taking the dust sheets off…', 88);
  await frame();

  // ---------------------------------------------------------------- player
  const audio = new Audio();
  const player = new Player(camera, renderer.domElement, builder.colliders);
  player.teleport(new THREE.Vector3(0, 1.7, 7.5), Math.PI);

  const ui = new UI({
    art: artMgr,
    onTeleport: (room) => {
      player.teleport(room.spawn, room.spawn.z < 0 ? Math.PI : 0);
      const zone = zoneOfRoom.get(room.id);
      ui.setZone(zone.name, room.title);
      player.enabled = true;
      player.lock();
    },
    onInspectOpen: () => {
      player.enabled = false;
      player.unlock();
    },
    onInspectClose: () => {
      player.enabled = true;
      player.lock();
    },
  });
  ui.buildMap(zones, allRooms);

  // -------------------------------------------------------------- picking
  const raycaster = new THREE.Raycaster();
  const centre = new THREE.Vector2(0, 0);
  let looking = null;

  const pickables = artMgr.items.map((a) => a.picture);

  function pick() {
    raycaster.setFromCamera(centre, camera);
    raycaster.far = REACH;
    const hits = raycaster.intersectObjects(pickables, false);
    const art = hits.length ? hits[0].object.userData.art : null;
    if (art !== looking) {
      looking = art;
      ui.setHover(art);
    }
  }

  const inspect = () => {
    if (looking && !ui.open) ui.openInspect(looking);
  };

  // for tools/verify.mjs: what is actually under the reticle right now?
  window.__pickDebug = () => {
    raycaster.setFromCamera(centre, camera);
    raycaster.far = REACH;
    return {
      looking: looking?.work.title ?? null,
      hits: raycaster.intersectObjects(pickables, false).map((h) => ({
        title: h.object.userData.art?.work.title ?? '(no art)',
        distance: +h.distance.toFixed(2),
      })),
      pickables: pickables.length,
      nullPickables: pickables.filter((p) => !p).length,
    };
  };

  renderer.domElement.addEventListener('click', () => {
    if (ui.open || ui.mapOpen) return;
    if (!player.locked) player.lock();
    else inspect();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE') inspect();
  });

  // ------------------------------------------------------------------ culling
  // The whole building is one scene, but you can only ever see a room or two.
  // Switching off the rooms you are nowhere near takes the frame from ~2600
  // draw calls to a few hundred — this is what makes the Long Room walkable.
  const CULL = 46; // metres from the room's edge; generous, so a doorway view holds
  let cullTick = 0;
  function cullRooms(eye) {
    if (cullTick++ % 5 !== 0) return;
    for (const r of allRooms) {
      if (!r.node) continue;
      const dx = Math.max(0, Math.abs(eye.x - r.centre.x) - r.w / 2);
      const dz = Math.max(0, Math.abs(eye.z - r.centre.z) - r.d / 2);
      r.node.visible = dx * dx + dz * dz < CULL * CULL;
    }
  }

  // ------------------------------------------------------- which room am I in
  let currentRoom = null;
  let currentSurface = 'marble';
  function updateRoom() {
    const p = player.position;
    let found = null;
    for (const r of allRooms) {
      if (
        Math.abs(p.x - r.centre.x) < r.w / 2 &&
        Math.abs(p.z - r.centre.z) < r.d / 2
      ) {
        found = r;
        break;
      }
    }
    const id = found?.id ?? 'rotunda';
    if (id !== currentRoom) {
      currentRoom = id;
      if (found) {
        const zone = zoneOfRoom.get(found.id);
        ui.setZone(zone.name, found.title);
        audio.setZone(zone.theme);
        currentSurface = audio.surfaceOf(zone.theme);
      } else {
        audio.setZone('rotunda');
        currentSurface = 'marble';
        if (p.length() < 20) ui.setZone('The Rotunda', 'four wings — choose a door');
      }
    }
  }

  // ------------------------------------------------------------------- XR
  setupXR(renderer, scene, camera, player, {
    onSelect: () => inspect(),
    getLooking: () => looking,
    openInspect: (art) => ui.openInspect(art),
  });

  // ----------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  let roomTick = 0;

  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());

    if (!renderer.xr.isPresenting) player.update(dt);

    artMgr.update(player.position);
    lights.update(player.position);
    cullRooms(player.position);
    audio.footsteps(player.velocity.length(), dt, currentSurface);

    if (!ui.open && !ui.mapOpen) pick();
    if (++roomTick % 12 === 0) updateRoom();

    renderer.render(scene, camera);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Handle for the screenshot harness (tools/shoot.mjs) — and, honestly, for
  // anyone who wants to poke at the gallery from the console.
  window.__gallery = { scene, camera, renderer, player, ui, artMgr, builder, lights, audio, rooms: allRooms, manifest };

  // ---------------------------------------------------------------- ready
  say('the gallery is open', 100);
  const works = artMgr.items.length;
  document.querySelector('#loading .sub').textContent =
    `four artists · ${works} works · ${allRooms.length} rooms`;
  enterBtn.classList.add('ready');
  enterBtn.addEventListener('click', () => {
    loading.style.opacity = '0';
    setTimeout(() => (loading.style.display = 'none'), 800);
    player.lock();
    audio.start(); // browsers need a gesture, and a gallery shouldn't shout at you
    ui.setZone('The Rotunda', 'four wings — choose a door');
  });

  // sound on/off
  const soundBtn = document.querySelector('#sound');
  const toggleSound = () => {
    audio.mute(!audio.muted);
    soundBtn.textContent = audio.muted ? 'Sound off' : 'Sound on';
    soundBtn.classList.toggle('off', audio.muted);
  };
  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSound();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') toggleSound();
  });

  // VR button, only if the headset is actually there
  if (navigator.xr) {
    const vr = document.querySelector('#vr');
    navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
      if (!ok) return;
      vr.style.display = 'block';
      document.body.classList.add('has-vr'); // shift the sound button out of its way
      vr.addEventListener('click', () => {
        VRButton.createButton(renderer).click();
      });
    });
  }
}

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

boot().catch((err) => {
  console.error(err);
  say(`could not open the gallery: ${err.message}`, 0);
});
