// A turntable for looking at one prop on its own, lit roughly the way the
// gallery lights things. Drives tools/propshot.mjs.
//
//   /prop.html?p=bench          light room
//   /prop.html?p=bench&dark=1   the Long Room's near-black walls
//   /prop.html?p=bench&wire=1   wireframe

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { stoneFloor, plaster } from '../textures.js';

const params = new URLSearchParams(location.search);
const name = params.get('p');
const dark = params.get('dark') === '1';
const wire = params.get('wire') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(dark ? 0x121216 : 0x9a968c);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.25;

scene.add(new THREE.AmbientLight(0xb9c4d4, dark ? 0.12 : 0.22));
scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x24242a, dark ? 0.2 : 0.35));

const key = new THREE.DirectionalLight(0xfff2dc, 2.6);
key.position.set(4, 7, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -5;
key.shadow.camera.right = 5;
key.shadow.camera.top = 5;
key.shadow.camera.bottom = -5;
key.shadow.bias = -0.0006;
scene.add(key);

const rim = new THREE.PointLight(0xbfd0e6, 26, 20, 2);
rim.position.set(-5, 3.5, -4);
scene.add(rim);

// the floor it stands on, and a back wall for the silhouette to read against
const floorMaps = stoneFloor(
  dark
    ? { seed: 55, tiles: 3, base: [0.11, 0.11, 0.12], vein: [0.2, 0.21, 0.24], grout: [0.07, 0.07, 0.08], repeat: [4, 4], key: 'pv-dark' }
    : { seed: 4, tiles: 3, base: [0.86, 0.85, 0.82], vein: [0.6, 0.6, 0.63], grout: [0.6, 0.59, 0.57], repeat: [4, 4], key: 'pv-light' }
);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.MeshStandardMaterial({ map: floorMaps.map, normalMap: floorMaps.normalMap, roughness: 0.4 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const wallMaps = plaster({
  seed: 2,
  colour: dark ? [0.13, 0.13, 0.14] : [0.855, 0.845, 0.825],
  repeat: [2, 1],
  key: dark ? 'pv-wall-d' : 'pv-wall-l',
});
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 10),
  new THREE.MeshStandardMaterial({ map: wallMaps.map, normalMap: wallMaps.normalMap, roughness: 0.95 })
);
wall.position.set(0, 5, -5);
wall.receiveShadow = true;
scene.add(wall);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);

async function main() {
  const mod = await import(`./${name}.js`);
  const meta = mod.meta ?? {};
  const group = mod.build({});

  if (wire) {
    group.traverse((o) => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, wireframe: true });
      }
    });
  }
  scene.add(group);

  // lamps the prop declared: show them, since the real scene's pool would light them
  for (const lamp of group.userData.lamps ?? []) {
    const l = new THREE.PointLight(lamp.colour ?? 0xffb765, lamp.intensity ?? 20, lamp.distance ?? 12, 2);
    l.position.set(...lamp.pos);
    group.add(l);
  }

  // frame the camera on whatever size the prop turned out to be
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.4);

  let meshes = 0;
  group.traverse((o) => {
    if (o.isMesh) meshes++;
  });

  document.querySelector('#label').textContent =
    `${meta.name ?? name} — ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m · ${meshes} meshes`;

  window.__prop = {
    scene, camera, renderer, group, meta, meshes,
    size: size.toArray(),
    box: [box.min.toArray(), box.max.toArray()],
    /** Point the camera at the prop from a given compass angle. */
    view(angleDeg, elevDeg = 14, zoom = 2.6) {
      const a = (angleDeg * Math.PI) / 180;
      const e = (elevDeg * Math.PI) / 180;
      const dist = radius * zoom;
      camera.position.set(
        centre.x + Math.sin(a) * Math.cos(e) * dist,
        centre.y + Math.sin(e) * dist + size.y * 0.12,
        centre.z + Math.cos(a) * Math.cos(e) * dist
      );
      camera.lookAt(centre);
    },
  };

  window.__prop.view(35);
  renderer.setAnimationLoop(() => renderer.render(scene, camera));
  window.__ready = true;
}

main().catch((e) => {
  document.querySelector('#label').textContent = `FAILED: ${e.message}`;
  window.__error = String(e.stack || e);
  window.__ready = true;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
