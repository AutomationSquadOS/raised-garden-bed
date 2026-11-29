import * as THREE from 'three';
import { TUNING } from './config.js';
import { MAT } from './world/builder.js';
import { arrowGeometry, stoneGeometry } from './models.js';

const MAX = { arrow: 40, stone: 24 };
const Z = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _ax = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _zero = new THREE.Vector3(0, 0, 0);
const _prev = new THREE.Vector3();

/**
 * Arrows and stones. Charge -> launch speed (set by the shooter), gravity bends
 * the path, arrows stick into whatever they hit, stones bounce and roll.
 * Each type is ONE InstancedMesh, so 40 arrows cost a single draw call.
 *
 * Events: projectiles.on(fn) receives { type:'hit', p, hit, result }.
 * Shapes can react via shape.onHit(info) returning:
 *   'stick' (default for arrows) | 'bounce' (default for stones) | 'pass' | 'remove'
 */
export class Projectiles {
  constructor(scene, world, audio, particles) {
    this.world = world; this.audio = audio; this.particles = particles;
    this.types = {};
    for (const [type, geo] of [['arrow', arrowGeometry()], ['stone', stoneGeometry()]]) {
      const mesh = new THREE.InstancedMesh(geo, MAT.lit, MAX[type]);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      for (let i = 0; i < MAX[type]; i++) mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
      scene.add(mesh);
      this.types[type] = { mesh, free: Array.from({ length: MAX[type] }, (_, i) => MAX[type] - 1 - i) };
    }
    this.active = [];
    this.listeners = [];
    this.gravity = TUNING.gravity;
  }
  on(fn) { this.listeners.push(fn); return () => (this.listeners = this.listeners.filter((f) => f !== fn)); }
  _emit(e) { for (const fn of this.listeners) fn(e); }

  spawn(type, pos, vel, opts = {}) {
    const T = this.types[type];
    if (!T.free.length) {
      const old = this.active.find((p) => p.type === type && p.state !== 'fly') || this.active.find((p) => p.type === type);
      if (old) this._kill(old);
    }
    const idx = T.free.pop();
    const p = {
      type, idx, pos: pos.clone(), vel: vel.clone(), state: 'fly', age: 0, restAge: 0,
      owner: opts.owner || 'player', charge: opts.charge ?? 1, quat: new THREE.Quaternion(),
      attach: null, wobble: 0, wobbleAxis: new THREE.Vector3(1, 0, 0), resolved: false, data: {},
      spin: new THREE.Vector3(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10),
    };
    p.quat.setFromUnitVectors(Z, _v.copy(vel).normalize());
    this.active.push(p);
    return p;
  }

  _kill(p) {
    const T = this.types[p.type];
    T.mesh.setMatrixAt(p.idx, _m.makeScale(0, 0, 0));
    T.free.push(p.idx);
    const i = this.active.indexOf(p);
    if (i >= 0) this.active.splice(i, 1);
  }
  clear() { for (const p of [...this.active]) this._kill(p); this._flush(); }
  /** Remove projectiles stuck to a specific object (e.g. when it is reset). */
  clearAttachedTo(obj) { for (const p of [...this.active]) if (p.attach?.object === obj) this._kill(p); }

  update(dt) {
    const g = this.gravity;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.age += dt;
      if (p.state === 'fly') {
        // sub-step fast projectiles so they never tunnel through thin targets
        const steps = Math.max(1, Math.ceil((p.vel.length() * dt) / 1.5));
        const h = dt / steps;
        for (let s = 0; s < steps && p.state === 'fly'; s++) this._step(p, h, g);
        if (p.state === 'dead') continue;
        if (p.state === 'fly' && p.age > 10) { this._kill(p); continue; }
      } else if (p.state === 'stuck') {
        p.wobble *= Math.exp(-6 * dt);
        if (p.age > 40) { this._kill(p); continue; }
      } else if (p.state === 'rest') {
        p.restAge += dt;
        if (p.restAge > 8) { this._kill(p); continue; }
      }
      this._writeMatrix(p);
    }
    this._flush();
  }

  _step(p, h, g) {
    _prev.copy(p.pos);
    p.vel.y -= g * h;
    if (p.type === 'arrow') p.vel.multiplyScalar(1 - 0.02 * h);
    p.pos.addScaledVector(p.vel, h);
    const speed = p.vel.length();
    if (p.type === 'arrow') p.quat.setFromUnitVectors(Z, _v.copy(p.vel).divideScalar(speed || 1));
    else p.quat.multiply(_q.setFromEuler(new THREE.Euler(p.spin.x * h, p.spin.y * h, p.spin.z * h)));

    // the arrow tip leads; test from previous tip to new tip
    const hit = this.world.raycastSegment(_prev, p.pos);
    if (!hit) return;

    const info = { p, hit, speed, type: p.type, point: hit.point, normal: hit.normal, velocity: p.vel.clone() };
    let result = hit.shape?.onHit?.(info);
    if (!result) result = p.type === 'arrow' ? (hit.shape?.hard ? 'bounce' : 'stick') : 'bounce';
    this._emit({ type: 'hit', p, hit, result, speed });
    p.resolved = true;

    if (result === 'remove') { p.pos.copy(hit.point); p.state = 'dead'; this._kill(p); return; }
    if (result === 'pass') { p.vel.multiplyScalar(0.8); return; }

    if (result === 'stick' && p.type === 'arrow') {
      _v.copy(p.vel).normalize();
      p.pos.copy(hit.point).addScaledVector(_v, 0.09); // bury the tip a little
      p.state = 'stuck'; p.age = 0;
      p.wobble = hit.ground ? 0.4 : 1;
      p.wobbleAxis.crossVectors(_v, Math.abs(_v.y) > 0.9 ? Z : new THREE.Vector3(0, 1, 0)).normalize();
      if (hit.shape?.object) {
        const obj = hit.shape.object;
        obj.updateMatrixWorld();
        _m.compose(p.pos, p.quat, _one);
        p.attach = { object: obj, local: _m2.copy(obj.matrixWorld).invert().multiply(_m).clone() };
      }
      if (hit.ground) { this.audio.ground(); this.particles.burst(hit.point, { count: 6, colors: ['#d8bd84', '#c4a36b'], speed: 1.5, up: 1.5, size: 0.05 }); }
      else if (!hit.shape?.silent) this.audio.thunk();
      p.vel.set(0, 0, 0);
      return;
    }
    // bounce (stones always, arrows off hard things)
    const n = hit.normal;
    const vn = p.vel.dot(n);
    p.vel.addScaledVector(n, -vn * (p.type === 'stone' ? 1.45 : 1.3)); // reflect with energy loss
    p.vel.multiplyScalar(p.type === 'stone' ? 0.55 : 0.3);
    p.pos.copy(hit.point).addScaledVector(n, 0.07);
    if (hit.ground && p.vel.length() < 1.2) {
      p.state = 'rest'; p.restAge = 0;
      p.pos.y = this.world.heightAt(p.pos.x, p.pos.z) + 0.05;
      p.vel.set(0, 0, 0);
    }
    if (speed > 3) {
      if (hit.ground) this.audio.ground();
      else if (!hit.shape?.silent) this.audio.clack();
    }
  }

  _writeMatrix(p) {
    const mesh = this.types[p.type].mesh;
    if (p.attach) {
      _m.multiplyMatrices(p.attach.object.matrixWorld, p.attach.local);
      if (!p.attach.object.visible) _m.makeScale(0, 0, 0);
    } else {
      _q2.copy(p.quat);
      if (p.wobble > 0.01) _q2.premultiply(_q.setFromAxisAngle(p.wobbleAxis, Math.sin(p.age * 55) * p.wobble * 0.12));
      _m.compose(p.pos, _q2, _one);
    }
    mesh.setMatrixAt(p.idx, _m);
  }
  _flush() { for (const T of Object.values(this.types)) T.mesh.instanceMatrix.needsUpdate = true; }
}
