import * as THREE from 'three';
import { MAT } from './builder.js';

const _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();

/** Low-poly ground: a height function + a colour function, flat-shaded per triangle. */
export function buildTerrain({ size = 320, seg = 80, heightFn, colorFn }) {
  const base = new THREE.PlaneGeometry(size, size, seg, seg);
  base.rotateX(-Math.PI / 2);
  const p = base.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightFn(p.getX(i), p.getZ(i)));
  const geo = base.toNonIndexed();
  base.dispose();
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1); _d.fromBufferAttribute(pos, i + 2);
    const cx = (_a.x + _b.x + _d.x) / 3, cy = (_a.y + _b.y + _d.y) / 3, cz = (_a.z + _b.z + _d.z) / 3;
    _c.set(colorFn(cx, cy, cz));
    _c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.035);
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = _c.r; col[(i + k) * 3 + 1] = _c.g; col[(i + k) * 3 + 2] = _c.b; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, MAT.lit);
  mesh.name = 'terrain';
  return mesh;
}

/** One-draw-call sky: gradient dome + sun + puffy clouds, follows the camera. */
export function buildSky({ top = '#4f9fe0', horizon = '#f7e6bf', sunDir = new THREE.Vector3(0.4, 0.55, -0.7), clouds = 14, seed = 3 }) {
  const parts = [];
  const tc = new THREE.Color(top), hc = new THREE.Color(horizon);
  const dome = new THREE.SphereGeometry(380, 24, 14).toNonIndexed();
  const dp = dome.attributes.position;
  const dcol = new Float32Array(dp.count * 3);
  for (let i = 0; i < dp.count; i++) {
    const t = Math.max(0, dp.getY(i) / 380);
    _c.copy(hc).lerp(tc, Math.pow(t, 0.55));
    dcol[i * 3] = _c.r; dcol[i * 3 + 1] = _c.g; dcol[i * 3 + 2] = _c.b;
  }
  dome.setAttribute('color', new THREE.BufferAttribute(dcol, 3));
  dome.deleteAttribute('uv');
  parts.push(dome);

  const addColored = (g, fnColor) => {
    const ng = g.index ? g.toNonIndexed() : g;
    ng.deleteAttribute('uv');
    const pp = ng.attributes.position, nn = ng.attributes.normal;
    const cc = new Float32Array(pp.count * 3);
    for (let i = 0; i < pp.count; i++) {
      fnColor(_c, nn ? nn.getY(i) : 1);
      cc[i * 3] = _c.r; cc[i * 3 + 1] = _c.g; cc[i * 3 + 2] = _c.b;
    }
    ng.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    parts.push(ng);
  };

  // Sun disc + soft halo
  const sd = sunDir.clone().normalize();
  const sunPos = sd.clone().multiplyScalar(340);
  const look = new THREE.Matrix4().lookAt(sunPos, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const halo = new THREE.CircleGeometry(34, 24);
  halo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(look)));
  halo.translate(sunPos.x * 1.01, sunPos.y * 1.01, sunPos.z * 1.01);
  addColored(halo, (c) => c.set('#fbeec4'));
  const sun = new THREE.CircleGeometry(16, 24);
  sun.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(look)));
  sun.translate(sunPos.x, sunPos.y, sunPos.z);
  addColored(sun, (c) => c.set('#fff8dc'));

  // Clouds: clusters of squashed icosahedrons, shaded by normal (top white, belly warm grey)
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const white = new THREE.Color('#ffffff'), belly = new THREE.Color('#e3d9cc');
  for (let i = 0; i < clouds; i++) {
    const ang = r() * Math.PI * 2, dist = 220 + r() * 100, h = 70 + r() * 60;
    const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
    const puffs = 3 + Math.floor(r() * 3);
    for (let k = 0; k < puffs; k++) {
      const g = new THREE.IcosahedronGeometry(10 + r() * 9, 0);
      g.scale(1.4, 0.6, 1);
      g.rotateY(ang);
      g.translate(cx + (k - puffs / 2) * 12 * Math.cos(ang + 1.57), h + r() * 5, cz + (k - puffs / 2) * 12 * Math.sin(ang + 1.57));
      addColored(g, (c, ny) => c.copy(belly).lerp(white, (ny + 1) / 2));
    }
  }
  const geo = mergeGeometriesSafe(parts);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mat.side = THREE.DoubleSide;
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'sky';
  return mesh;
}

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
function mergeGeometriesSafe(parts) {
  for (const p of parts) for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'color'].includes(k)) p.deleteAttribute(k);
  for (const p of parts) if (!p.attributes.normal) p.computeVertexNormals();
  return mergeGeometries(parts, false);
}
