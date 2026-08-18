// Walking. Pointer-lock look, WASD move, and a collision pass that slides you
// along walls instead of stopping you dead against them.

import * as THREE from 'three';

const RADIUS = 0.34;
const EYE = 1.68;
const SPEED = 3.4;
const RUN = 7.0;
const ACCEL = 14;
const FRICTION = 11;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.velocity = new THREE.Vector3();
    this.position = new THREE.Vector3(0, EYE, 6.5);
    this.yaw = Math.PI;
    this.pitch = 0;
    this.keys = new Set();
    this.enabled = true;
    this.locked = false;
    this.bob = 0;
    this.sensitivity = 0.0022;

    this._onKeyDown = (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.locked || !this.enabled) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch -= e.movementY * this.sensitivity;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    };
    this._onLockChange = () => {
      this.locked = document.pointerLockElement === this.dom;
      document.body.classList.toggle('locked', this.locked);
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onLockChange);
  }

  lock() {
    this.dom.requestPointerLock?.();
  }

  unlock() {
    document.exitPointerLock?.();
  }

  teleport(v, yaw = null) {
    this.position.set(v.x, EYE, v.z);
    this.velocity.set(0, 0, 0);
    if (yaw !== null) this.yaw = yaw;
  }

  /** Push the player out of any wall they have walked into. */
  _collide() {
    const p = this.position;
    for (const c of this.colliders) {
      // only walls that reach the player's body matter
      if (c.max.y < 0.4 || c.min.y > EYE + 0.3) continue;

      const cx = Math.max(c.min.x, Math.min(p.x, c.max.x));
      const cz = Math.max(c.min.z, Math.min(p.z, c.max.z));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;

      if (d2 > RADIUS * RADIUS) continue;

      if (d2 > 1e-6) {
        // outside the box, but within the player's radius: push out along the normal
        const d = Math.sqrt(d2);
        const push = RADIUS - d;
        p.x += (dx / d) * push;
        p.z += (dz / d) * push;
      } else {
        // centre is inside the box: escape along the shallowest axis
        const left = Math.abs(p.x - c.min.x);
        const right = Math.abs(c.max.x - p.x);
        const front = Math.abs(p.z - c.min.z);
        const back = Math.abs(c.max.z - p.z);
        const m = Math.min(left, right, front, back);
        if (m === left) p.x = c.min.x - RADIUS;
        else if (m === right) p.x = c.max.x + RADIUS;
        else if (m === front) p.z = c.min.z - RADIUS;
        else p.z = c.max.z + RADIUS;
      }
    }
  }

  update(dt) {
    const cam = this.camera;

    if (this.enabled) {
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      const wish = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) wish.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) wish.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) wish.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) wish.sub(right);

      const speed =
        this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? RUN : SPEED;

      if (wish.lengthSq() > 0) {
        wish.normalize().multiplyScalar(speed);
        this.velocity.lerp(wish, Math.min(1, ACCEL * dt));
      } else {
        this.velocity.multiplyScalar(Math.max(0, 1 - FRICTION * dt));
      }
    } else {
      this.velocity.multiplyScalar(Math.max(0, 1 - FRICTION * dt));
    }

    this.position.addScaledVector(this.velocity, dt);
    this._collide();

    // a whisper of head-bob — enough to feel like walking, not enough to notice
    const moving = this.velocity.length();
    this.bob += dt * moving * 1.9;
    const bobY = Math.sin(this.bob) * Math.min(0.03, moving * 0.006);

    cam.position.set(this.position.x, this.position.y + bobY, this.position.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }
}
