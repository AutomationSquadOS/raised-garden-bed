import * as THREE from 'three';

const _dir = new THREE.Vector3(), _ray = new THREE.Ray(), _hit = new THREE.Vector3();
const _sph = new THREE.Sphere(), _plane = new THREE.Plane(), _box = new THREE.Box3();
const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _lray = new THREE.Ray();
const _n = new THREE.Vector3(), _tmp = new THREE.Vector3();

/**
 * The World holds everything a level is made of, as far as physics cares:
 *  - heightFn: ground height
 *  - shapes:   hit shapes for projectiles (sphere | disk | box), with onHit callbacks
 *  - circles/boxes: movement blockers for walking characters (XZ plane)
 *  - bounds:   rectangle the player can't leave
 * Visual meshes are separate (merged for speed), so you can swap art freely.
 */
export class World {
  constructor(scene) {
    this.scene = scene;
    this.reset();
  }
  reset() {
    this.heightFn = () => 0;
    this.shapes = [];
    this.circles = [];
    this.boxes = [];
    this.bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    this.objects = []; // scene objects owned by the current level
  }
  /** Add a scene object that should be removed when the level unloads. */
  own(obj) { this.scene.add(obj); this.objects.push(obj); return obj; }
  unload() {
    for (const o of this.objects) {
      this.scene.remove(o);
      o.traverse?.((c) => { c.geometry?.dispose?.(); if (c.material?.map) c.material.map.dispose(); });
    }
    this.reset();
  }

  heightAt(x, z) { return this.heightFn(x, z); }
  groundNormal(x, z, out = new THREE.Vector3()) {
    const e = 0.3;
    const hx = this.heightFn(x + e, z) - this.heightFn(x - e, z);
    const hz = this.heightFn(x, z + e) - this.heightFn(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }

  // ---------- projectile hit shapes ----------
  /**
   * shape = { kind:'sphere', center, radius }
   *       | { kind:'disk', center, normal, radius }       (two-sided target face)
   *       | { kind:'box', center, half:Vector3, rotY }     (yaw-rotated box)
   * optional: hard (projectiles bounce off), tag, onHit(info) -> 'stick'|'pass'|'remove'|'bounce'
   */
  addShape(s) {
    s.enabled ??= true;
    s.bound ??= s.kind === 'box' ? s.half.length() : s.radius;
    this.shapes.push(s);
    return s;
  }
  removeShape(s) { const i = this.shapes.indexOf(s); if (i >= 0) this.shapes.splice(i, 1); }

  /** Nearest hit along segment a→b, or null. */
  raycastSegment(a, b) {
    _dir.subVectors(b, a);
    const len = _dir.length();
    if (len < 1e-6) return null;
    _dir.divideScalar(len);
    _ray.set(a, _dir);
    let best = null, bestT = len;

    for (const s of this.shapes) {
      if (!s.enabled) continue;
      // broad phase: distance from shape centre to the segment
      const tc = _tmp.subVectors(s.center, a).dot(_dir);
      if (tc < -s.bound || tc > len + s.bound) continue;
      if (_ray.distanceSqToPoint(s.center) > s.bound * s.bound) continue;

      let t = -1;
      if (s.kind === 'sphere') {
        _sph.set(s.center, s.radius);
        if (_ray.intersectSphere(_sph, _hit)) { t = _hit.distanceTo(a); _n.subVectors(_hit, s.center).normalize(); }
      } else if (s.kind === 'disk') {
        _plane.setFromNormalAndCoplanarPoint(s.normal, s.center);
        if (_ray.intersectPlane(_plane, _hit) && _hit.distanceToSquared(s.center) <= s.radius * s.radius) {
          t = _hit.distanceTo(a);
          _n.copy(s.normal);
          if (_n.dot(_dir) > 0) _n.negate();
        }
      } else if (s.kind === 'box') {
        const c = Math.cos(-s.rotY || 0), sn = Math.sin(-s.rotY || 0);
        _lo.subVectors(a, s.center);
        _lo.set(_lo.x * c + _lo.z * sn, _lo.y, -_lo.x * sn + _lo.z * c);
        _ld.set(_dir.x * c + _dir.z * sn, _dir.y, -_dir.x * sn + _dir.z * c);
        _lray.set(_lo, _ld);
        _box.min.copy(s.half).negate(); _box.max.copy(s.half);
        if (_lray.intersectBox(_box, _hit)) {
          t = _hit.distanceTo(_lo);
          // face normal = dominant axis of the local hit point
          const ax = Math.abs(_hit.x / s.half.x), ay = Math.abs(_hit.y / s.half.y), az = Math.abs(_hit.z / s.half.z);
          if (ax >= ay && ax >= az) _n.set(Math.sign(_hit.x), 0, 0);
          else if (ay >= az) _n.set(0, Math.sign(_hit.y), 0);
          else _n.set(0, 0, Math.sign(_hit.z));
          const c2 = Math.cos(s.rotY || 0), s2 = Math.sin(s.rotY || 0);
          _n.set(_n.x * c2 + _n.z * s2, _n.y, -_n.x * s2 + _n.z * c2);
        }
      }
      if (t >= 0 && t <= bestT) {
        bestT = t;
        best = { t, point: a.clone().addScaledVector(_dir, t), normal: _n.clone(), shape: s, ground: false };
      }
    }

    // ground
    const ha = a.y - this.heightFn(a.x, a.z);
    const hb = b.y - this.heightFn(b.x, b.z);
    if (hb < 0) {
      const t = ha > 0 ? (ha / (ha - hb)) * len : 0;
      if (t <= bestT) {
        const p = a.clone().addScaledVector(_dir, t);
        p.y = this.heightFn(p.x, p.z);
        best = { t, point: p, normal: this.groundNormal(p.x, p.z), shape: null, ground: true };
      }
    }
    return best;
  }

  // ---------- walking collision ----------
  addCircle(x, z, r) { const c = { x, z, r, enabled: true }; this.circles.push(c); return c; }
  addBox(x, z, hx, hz, rotY = 0) { const b = { x, z, hx, hz, rotY, enabled: true }; this.boxes.push(b); return b; }

  /** Push a walker (feet position, radius) out of blockers and keep inside bounds. */
  resolve(pos, radius) {
    for (const c of this.circles) {
      if (!c.enabled) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z, rr = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-8) {
        const d = Math.sqrt(d2), k = (rr - d) / d;
        pos.x += dx * k; pos.z += dz * k;
      }
    }
    for (const b of this.boxes) {
      if (!b.enabled) continue;
      const c = Math.cos(-b.rotY), s = Math.sin(-b.rotY);
      const dx = pos.x - b.x, dz = pos.z - b.z;
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
      let ox = lx - cx, oz = lz - cz;
      let d2 = ox * ox + oz * oz;
      if (d2 >= radius * radius) continue;
      let nx, nz;
      if (d2 < 1e-8) { // centre inside box: push out along shallowest axis
        const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
        if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; ox = nx * (px + radius); oz = 0; }
        else { nx = 0; nz = Math.sign(lz) || 1; ox = 0; oz = nz * (pz + radius); }
        const wx = ox * Math.cos(b.rotY) + oz * Math.sin(b.rotY), wz = -ox * Math.sin(b.rotY) + oz * Math.cos(b.rotY);
        pos.x += wx; pos.z += wz;
        continue;
      }
      const d = Math.sqrt(d2), k = (radius - d) / d;
      const px = ox * k, pz = oz * k;
      pos.x += px * Math.cos(b.rotY) + pz * Math.sin(b.rotY);
      pos.z += -px * Math.sin(b.rotY) + pz * Math.cos(b.rotY);
    }
    const B = this.bounds;
    pos.x = Math.max(B.minX, Math.min(B.maxX, pos.x));
    pos.z = Math.max(B.minZ, Math.min(B.maxZ, pos.z));
  }
}
