import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shared materials: everything is vertex-coloured, so the whole static world
// can be merged into a handful of meshes (= a handful of draw calls).
// The faceted low-poly look comes from per-face normals baked into the geometry
// (see flatten()), NOT material.flatShading: that computes normals from screen
// derivatives, which breaks (renders black) on large triangles on 3x phone screens.
export const MAT = {
  lit: new THREE.MeshLambertMaterial({ vertexColors: true }),
  unlit: new THREE.MeshBasicMaterial({ vertexColors: true }),
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Non-indexed copy with one normal per face (faceted look). */
export function flatten(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('normal');
  g.computeVertexNormals(); // non-indexed -> face normals
  return g;
}

/** Build a transform matrix from a simple {x,y,z,rx,ry,rz,s,sx,sy,sz} object. */
export function trs(t = {}, out = new THREE.Matrix4()) {
  _p.set(t.x || 0, t.y || 0, t.z || 0);
  _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ'));
  const s = t.s ?? 1;
  _s.set(t.sx ?? s, t.sy ?? s, t.sz ?? s);
  return out.compose(_p, _q, _s);
}

/**
 * Collects primitive pieces (each with a colour + transform) and merges them
 * into ONE mesh. Use `group()` to place a whole prefab at once.
 *
 * Swapping in real models later: a prefab function can instead load a GLTF and
 * add it to the scene; the collision shapes it registers stay the same.
 */
export class MeshBuilder {
  constructor() {
    this.parts = [];
    this.base = new THREE.Matrix4();
    this._stack = [];
  }
  /** Run fn with an extra parent transform applied to everything it adds. */
  group(t, fn) {
    this._stack.push(this.base.clone());
    this.base.multiply(trs(t));
    fn();
    this.base.copy(this._stack.pop());
  }
  add(geometry, color, t = {}, jitter = 0.04) {
    const g = flatten(geometry);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(_m.multiplyMatrices(this.base, trs(t)));
    _c.set(color);
    if (jitter) _c.offsetHSL(0, 0, (Math.random() - 0.5) * jitter);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    geometry.dispose?.();
    return g;
  }
  /** World-space position of a local point under the current group transform. */
  point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.base); }
  geometry() {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const geo = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    geo.computeBoundingSphere();
    return geo;
  }
  build(material = MAT.lit) { return new THREE.Mesh(this.geometry(), material); }
}
