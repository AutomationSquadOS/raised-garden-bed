import * as THREE from 'three';
import { flatten } from '../world/builder.js';

const MAX = 300;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _e = new THREE.Euler();

/** One InstancedMesh for every puff, splinter, shard and sparkle = 1 draw call. */
export class Particles {
  constructor(scene) {
    const geo = flatten(new THREE.OctahedronGeometry(1, 0));
    const mat = new THREE.MeshLambertMaterial();
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, _c.set('#fff')); }
    scene.add(this.mesh);
    this.list = [];
    this.free = Array.from({ length: MAX }, (_, i) => MAX - 1 - i);
  }
  /** Burst of particles. colors: array of css colours. */
  burst(pos, { count = 10, colors = ['#e2c88f'], speed = 3, up = 2, life = 0.7, size = 0.06, gravity = 9, spread = 1, normal = null } = {}) {
    for (let i = 0; i < count; i++) {
      const idx = this.free.pop();
      if (idx === undefined) break;
      const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6) * spread);
      v.y += up * (0.5 + Math.random() * 0.5);
      if (normal) v.addScaledVector(normal, speed * 0.6);
      const p = { idx, pos: pos.clone(), vel: v, life: life * (0.6 + Math.random() * 0.4), age: 0, size: size * (0.6 + Math.random() * 0.8), gravity, rot: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0), spin: (Math.random() - 0.5) * 12 };
      p.max = p.life;
      this.mesh.setColorAt(idx, _c.set(colors[Math.floor(Math.random() * colors.length)]));
      this.list.push(p);
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.mesh.setMatrixAt(p.idx, _m.makeScale(0, 0, 0));
        this.free.push(p.idx);
        this.list.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(1 - 1.5 * dt);
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.02) { p.pos.y = 0.02; p.vel.set(p.vel.x * 0.5, 0, p.vel.z * 0.5); }
      p.rot.x += p.spin * dt; p.rot.y += p.spin * 0.7 * dt;
      const k = p.size * Math.min(1, (1 - p.age / p.life) * 2.5);
      _q.setFromEuler(_e.set(p.rot.x, p.rot.y, 0));
      this.mesh.setMatrixAt(p.idx, _m.compose(p.pos, _q, _s.set(k, k, k)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const p of this.list) { this.mesh.setMatrixAt(p.idx, _m.makeScale(0, 0, 0)); this.free.push(p.idx); } this.list = []; this.mesh.instanceMatrix.needsUpdate = true; }
}
