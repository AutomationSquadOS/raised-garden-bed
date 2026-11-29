import * as THREE from 'three';
import { TUNING } from './config.js';
import { clamp, damp } from './util.js';
import { Viewmodel } from './viewmodel.js';

const _dir = new THREE.Vector3(), _org = new THREE.Vector3();

/** First-person player: camera, walking, and the bow/sling charge-and-release. */
export class Player {
  constructor({ camera, world, projectiles, audio, hud }) {
    Object.assign(this, { camera, world, projectiles, audio, hud });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.weapons = ['bow', 'sling'];
    this.weapon = 'bow';
    this.charging = false; this.charge = 0; this.heldFull = 0; this.cooldown = 0;
    this.bob = 0; this.stepAcc = 0;
    this.fov = TUNING.fov;
    this.frozen = false;     // cutscenes
    this.aimAssist = null;   // later levels: (dir) => adjusted dir
    this.onFire = null;      // level hook: (projectile, weapon) => void
    this.onSwitch = null;
    this.view = new Viewmodel(camera);
    this._stopDraw = null;
  }

  spawn({ x = 0, z = 0, yaw = 0, pitch = 0 }) {
    this.pos.set(x, this.world.heightAt(x, z), z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = pitch;
    this.cancelCharge();
    this._applyCamera(0, 0);
  }
  setWeapons(list, current = list[0]) {
    this.weapons = list;
    this.weapon = current;
    this.view.setWeapon(current, true);
    this.hud?.setWeapon(current, list.length > 1);
  }
  cancelCharge() {
    this.charging = false; this.charge = 0; this.heldFull = 0;
    this._stopDraw?.(); this._stopDraw = null;
  }

  update(dt, input) {
    // ----- look -----
    const sens = this.charging ? 1 - 0.35 * this.charge : 1;
    this.yaw -= input.lookX * sens;
    this.pitch -= input.lookY * sens;
    const kl = TUNING.look.keys * dt;
    if (input.isDown('ArrowLeft')) this.yaw += kl;
    if (input.isDown('ArrowRight')) this.yaw -= kl;
    if (input.isDown('ArrowUp')) this.pitch += kl * 0.7;
    if (input.isDown('ArrowDown')) this.pitch -= kl * 0.7;
    this.pitch = clamp(this.pitch, -1.45, 1.45);

    // ----- move -----
    const m = this.frozen ? { x: 0, y: 0 } : input.getMove();
    const P = TUNING.player;
    let speed = input.sprint && !this.charging ? P.sprint : P.walk;
    if (this.charging) speed *= P.chargeSlow;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = (cy * m.x - sy * m.y) * speed;
    const wz = (-sy * m.x - cy * m.y) * speed;
    const k = damp(12, dt);
    this.vel.x += (wx - this.vel.x) * k;
    this.vel.z += (wz - this.vel.z) * k;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.world.resolve(this.pos, P.radius);
    this.pos.y = this.world.heightAt(this.pos.x, this.pos.z);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.bob += dt * hs * 2.2;
    this.stepAcc += dt * hs;
    if (this.stepAcc > 1.7) { this.stepAcc = 0; this.audio.step(); }

    // ----- weapon switch -----
    if (input.wasPressed('KeyQ') && this.weapons.length > 1 && !this.charging) {
      const i = this.weapons.indexOf(this.weapon);
      this.weapon = this.weapons[(i + 1) % this.weapons.length];
      this.view.setWeapon(this.weapon);
      this.hud?.setWeapon(this.weapon, true);
      this.audio.ui();
      this.onSwitch?.(this.weapon);
    }

    // ----- charge & release -----
    const T = TUNING[this.weapon];
    this.cooldown -= dt;
    if (input.fireDown && !this.charging && this.cooldown <= 0 && !this.frozen && !this.view.swapTo) {
      this.charging = true; this.charge = 0; this.heldFull = 0;
      if (this.weapon === 'bow') this._stopDraw = this.audio.drawStart(T.chargeTime);
    }
    if (this.charging) {
      this.charge = Math.min(1, this.charge + dt / T.chargeTime);
      if (this.charge >= 1) this.heldFull += dt;
      if (!input.fireDown) this.fire();
    }

    // ----- camera -----
    // holding a full draw for a long time makes your arms shake a little
    const shake = Math.max(0, this.heldFull - 2.5) * 0.004;
    const t = performance.now() / 1000;
    this._applyCamera(Math.sin(t * 9) * shake, Math.sin(t * 7.3 + 1) * shake, Math.abs(Math.sin(this.bob)) * 0.035 * Math.min(1, hs / 4));

    const targetFov = TUNING.fov - (this.weapon === 'bow' ? 9 : 4) * (this.charging ? this.charge : 0);
    if (Math.abs(targetFov - this.fov) > 0.01) {
      this.fov += (targetFov - this.fov) * damp(10, dt);
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    this.view.update(dt, {
      charge: this.charging ? this.charge : 0, charging: this.charging,
      moving: Math.min(1, hs / 4), bob: this.bob,
      onSpin: (c) => this.audio.slingSpin(c),
    });
    this.hud?.setCharge(this.charging ? this.charge : 0, this.charging, this.weapon);
  }

  _applyCamera(sx = 0, sy = 0, bob = 0) {
    this.camera.position.set(this.pos.x, this.pos.y + TUNING.player.eye + bob, this.pos.z);
    this.camera.rotation.set(this.pitch + sy, this.yaw + sx, 0, 'YXZ');
  }

  fire() {
    const T = TUNING[this.weapon];
    const c = Math.max(this.charge, 0.08);
    const speed = T.minSpeed + (T.maxSpeed - T.minSpeed) * Math.pow(c, 0.85);
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(_dir);
    if (this.aimAssist) this.aimAssist(_dir, speed);
    _org.copy(this.camera.position).addScaledVector(_dir, 0.35);
    const type = this.weapon === 'bow' ? 'arrow' : 'stone';
    const p = this.projectiles.spawn(type, _org, _dir.clone().multiplyScalar(speed), { owner: 'player', charge: c });
    if (type === 'arrow') this.audio.release(c); else this.audio.slingRelease(c);
    this._stopDraw?.(); this._stopDraw = null;
    this.cooldown = T.cooldown;
    this.charging = false; this.charge = 0; this.heldFull = 0;
    this.view.onFire();
    this.onFire?.(p, this.weapon);
  }
}
