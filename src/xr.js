// VR. The gallery is a building you walk around, so in a headset it wants
// teleport locomotion (comfortable, and it respects the room you're standing in)
// plus a way to read a statement without an HTML overlay — headsets can't see
// the DOM, so the statement is drawn to a canvas and hung in the air.

import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';

const MARKER_COLOUR = 0xc9b481;

export function setupXR(renderer, scene, camera, player, hooks) {
  // The player rig: in XR we move this, not the camera (the headset owns the
  // camera's local transform).
  const rig = new THREE.Group();
  rig.add(camera);
  scene.add(rig);

  const factory = new XRControllerModelFactory();
  const controllers = [];
  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();

  // the teleport arc and its landing marker
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.3, 32),
    new THREE.MeshBasicMaterial({
      color: MARKER_COLOUR,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const arcGeo = new THREE.BufferGeometry().setFromPoints(
    new Array(24).fill(0).map(() => new THREE.Vector3())
  );
  const arc = new THREE.Line(
    arcGeo,
    new THREE.LineBasicMaterial({ color: MARKER_COLOUR, transparent: true, opacity: 0.6 })
  );
  arc.visible = false;
  scene.add(arc);

  let teleportTarget = null;

  // an invisible ground plane to aim at
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // the statement panel that floats beside a picture in VR
  const panel = makePanel();
  panel.visible = false;
  scene.add(panel);

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    controller.userData.index = i;

    // a thin aiming ray, so you can see what you are pointing at
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -1),
      ]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    );
    ray.scale.z = 5;
    controller.add(ray);

    controller.addEventListener('selectstart', () => {
      controller.userData.selecting = true;
    });

    controller.addEventListener('selectend', () => {
      controller.userData.selecting = false;

      // pointing at a picture? read it. pointing at the floor? go there.
      const art = pickArt(controller);
      if (art) {
        showPanel(panel, art, controller);
        hooks.openInspect?.(art);
        return;
      }
      if (teleportTarget) {
        rig.position.set(
          teleportTarget.x,
          rig.position.y,
          teleportTarget.z
        );
        player.position.set(teleportTarget.x, player.position.y, teleportTarget.z);
        panel.visible = false;
      }
    });

    controller.addEventListener('squeezestart', () => {
      panel.visible = false;
    });

    rig.add(controller);

    const grip = renderer.xr.getControllerGrip(i);
    grip.add(factory.createControllerModel(grip));
    rig.add(grip);

    controllers.push(controller);
  }

  function pickArt(controller) {
    tempMatrix.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
    raycaster.far = 14;

    const pickables = [];
    scene.traverse((o) => {
      if (o.isMesh && o.userData.art) pickables.push(o);
    });
    const hits = raycaster.intersectObjects(pickables, false);
    return hits.length ? hits[0].object.userData.art : null;
  }

  /** Aim a shallow arc from the controller at the floor. */
  function updateTeleport() {
    teleportTarget = null;
    marker.visible = false;
    arc.visible = false;

    for (const controller of controllers) {
      if (!controller.userData.selecting) continue;

      tempMatrix.identity().extractRotation(controller.matrixWorld);
      const origin = new THREE.Vector3().setFromMatrixPosition(controller.matrixWorld);
      const dir = new THREE.Vector3(0, 0, -1).applyMatrix4(tempMatrix).normalize();

      // simple ballistic arc
      const pts = [];
      const v = dir.clone().multiplyScalar(9);
      const p = origin.clone();
      const g = new THREE.Vector3(0, -14, 0);
      let hit = null;
      for (let i = 0; i < 24; i++) {
        pts.push(p.clone());
        p.addScaledVector(v, 0.06);
        v.addScaledVector(g, 0.06);
        if (p.y <= 0.02) {
          hit = p.clone();
          hit.y = 0.02;
          pts.push(hit);
          break;
        }
      }
      if (!hit) continue;

      arcGeo.setFromPoints(pts.concat(new Array(Math.max(0, 24 - pts.length)).fill(hit)));
      arcGeo.attributes.position.needsUpdate = true;
      arc.visible = true;
      marker.position.copy(hit).setY(0.03);
      marker.visible = true;
      teleportTarget = hit;
      return;
    }
  }

  renderer.xr.addEventListener('sessionstart', () => {
    // stand the rig where the desktop player was standing
    rig.position.set(player.position.x, 0, player.position.z);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
  });

  renderer.xr.addEventListener('sessionend', () => {
    rig.position.set(0, 0, 0);
    panel.visible = false;
  });

  // drive the arc from the render loop
  const tick = () => {
    if (renderer.xr.isPresenting) updateTeleport();
  };
  renderer.setAnimationLoop === undefined ? null : (renderer.userData = { xrTick: tick });

  // three calls the loop from main.js; hang our per-frame work off the renderer
  const original = renderer.setAnimationLoop.bind(renderer);
  renderer.setAnimationLoop = (fn) =>
    original((t, xrFrame) => {
      tick();
      fn(t, xrFrame);
    });

  return { rig, panel };
}

/** A canvas panel — the only way to show text a headset can actually read. */
function makePanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.675),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  mesh.userData = { canvas, tex };
  return mesh;
}

function showPanel(panel, art, controller) {
  const { canvas, tex } = panel.userData;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#f7f5f0';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  const work = art.work;
  ctx.fillStyle = '#1b1a17';
  ctx.textBaseline = 'top';

  ctx.font = 'italic 52px Georgia, serif';
  let y = 60;
  for (const line of wrapText(ctx, work.title, W - 120).slice(0, 2)) {
    ctx.fillText(line, 60, y);
    y += 60;
  }

  ctx.font = '30px Georgia, serif';
  ctx.fillStyle = '#8a8478';
  ctx.fillText(`${work.artist}${work.year ? `, ${String(work.year).slice(0, 10)}` : ''}`, 60, y + 8);
  y += 70;

  ctx.beginPath();
  ctx.moveTo(60, y);
  ctx.lineTo(W - 60, y);
  ctx.strokeStyle = '#ddd8cd';
  ctx.lineWidth = 2;
  ctx.stroke();
  y += 30;

  const text = (work.statement || art.group?.statement || '').trim();
  ctx.font = '26px Georgia, serif';
  ctx.fillStyle = '#34322d';
  const lines = wrapText(ctx, text || 'It was made, and kept.', W - 120);
  for (const line of lines.slice(0, 16)) {
    ctx.fillText(line, 60, y);
    y += 38;
  }
  if (lines.length > 16) {
    ctx.fillStyle = '#8a8478';
    ctx.fillText('…', 60, y);
  }

  tex.needsUpdate = true;

  // hang the panel just to the side of the picture, facing the reader
  const pos = art.anchor.clone();
  panel.position.copy(pos).add(new THREE.Vector3(0, -0.15, 0));
  const head = new THREE.Vector3();
  controller.getWorldPosition(head);
  panel.lookAt(head);
  panel.visible = true;
}

function wrapText(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text).split('\n')) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
  }
  return out;
}
