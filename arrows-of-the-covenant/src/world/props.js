import * as THREE from 'three';
import { PALETTE } from '../config.js';

// Low-poly prefabs. Each one adds visuals to a MeshBuilder (merged later = cheap)
// and registers its own collision (walk blockers + projectile hit shapes).
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function oliveTree(b, world, x, z, s = 1, r = Math.random) {
  const lean = (r() - 0.5) * 0.2;
  b.group({ x, z, ry: r() * 6.28, s }, () => {
    b.add(new THREE.CylinderGeometry(0.12, 0.2, 1.7, 5), '#6e4a2c', { y: 0.85, rz: lean });
    b.add(new THREE.CylinderGeometry(0.06, 0.1, 0.9, 4), '#6e4a2c', { x: 0.3, y: 1.6, rz: -0.7 });
    const greens = ['#6b8e3a', '#7d9c47', '#5c7c33', '#8aa653'];
    const n = 3 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28;
      b.add(new THREE.IcosahedronGeometry(0.75 + r() * 0.3, 0), greens[i % greens.length],
        { x: Math.cos(a) * 0.55, y: 2.1 + r() * 0.4, z: Math.sin(a) * 0.55, sy: 0.75 }, 0.08);
    }
    b.add(new THREE.IcosahedronGeometry(0.8, 0), greens[1], { y: 2.6, sy: 0.7 }, 0.08);
    b.add(new THREE.CircleGeometry(1.3, 7), '#8f8040', { y: 0.02, rx: -Math.PI / 2 }, 0); // shadow
  });
  world.addCircle(x, z, 0.35 * s);
  world.addShape({ kind: 'box', center: V(x, 0.9 * s, z), half: V(0.2 * s, 0.9 * s, 0.2 * s), rotY: 0, tag: 'tree' });
  world.addShape({ kind: 'sphere', center: V(x, 2.3 * s, z), radius: 1.15 * s, tag: 'tree', silent: true, onHit: () => 'pass' });
}

export function rock(b, world, x, z, s = 1, r = Math.random) {
  const sy = 0.55 + r() * 0.3;
  b.add(new THREE.DodecahedronGeometry(s, 0), r() > 0.5 ? PALETTE.stone : '#bcae8f', { x, y: s * sy * 0.5, z, ry: r() * 6, sy, rx: (r() - 0.5) * 0.4 }, 0.06);
  world.addCircle(x, z, s * 0.85);
  world.addShape({ kind: 'sphere', center: V(x, s * sy * 0.4, z), radius: s * 0.85, hard: true, tag: 'rock' });
}

export function tent(b, world, x, z, rotY = 0, color = PALETTE.cloth, s = 1) {
  b.group({ x, z, ry: rotY, s }, () => {
    b.add(new THREE.ConeGeometry(2.2, 2.4, 4, 1), color, { y: 1.2, ry: Math.PI / 4, sz: 1.3 }, 0.03);
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 4), PALETTE.darkWood, { y: 1.4 });
    b.add(new THREE.PlaneGeometry(0.9, 1.3), '#5a3a22', { y: 0.65, z: 1.6, rx: -0.42 }, 0); // doorway
    b.add(new THREE.CircleGeometry(2.4, 8), '#a99257', { y: 0.02, rx: -Math.PI / 2 }, 0);
  });
  world.addBox(x, z, 1.6 * s, 2.0 * s, rotY);
  world.addShape({ kind: 'box', center: V(x, 0.9 * s, z), half: V(1.4 * s, 0.9 * s, 1.8 * s), rotY, tag: 'tent' });
}

/** Rail fence between two points. */
export function fence(b, world, x1, z1, x2, z2, block = true) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
  const n = Math.max(1, Math.round(len / 2.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.add(new THREE.CylinderGeometry(0.06, 0.07, 1.1, 5), PALETTE.darkWood, { x: x1 + dx * t, y: 0.55, z: z1 + dz * t });
  }
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  b.add(new THREE.BoxGeometry(0.06, 0.08, len), PALETTE.wood, { x: mx, y: 0.85, z: mz, ry });
  b.add(new THREE.BoxGeometry(0.06, 0.08, len), PALETTE.wood, { x: mx, y: 0.45, z: mz, ry });
  if (block) world.addBox(mx, mz, 0.1, len / 2, ry);
  world.addShape({ kind: 'box', center: V(mx, 0.55, mz), half: V(0.06, 0.55, len / 2), rotY: ry, tag: 'fence' });
}

export function banner(b, x, z, color, h = 3.2) {
  b.add(new THREE.CylinderGeometry(0.05, 0.06, h, 5), PALETTE.darkWood, { x, y: h / 2, z });
  b.add(new THREE.BoxGeometry(0.02, 0.9, 0.6), color, { x, y: h - 0.55, z: z + 0.32 }, 0);
  b.add(new THREE.ConeGeometry(0.08, 0.16, 5), PALETTE.gold, { x, y: h + 0.08, z }, 0);
}

export function campfire(b, x, z) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.28;
    b.add(new THREE.DodecahedronGeometry(0.16, 0), '#8f8574', { x: x + Math.cos(a) * 0.5, y: 0.08, z: z + Math.sin(a) * 0.5 });
  }
  b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 4), '#4a2f1a', { x, y: 0.12, z, rz: 1.4, ry: 0.5 });
  b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 4), '#4a2f1a', { x, y: 0.12, z, rz: 1.4, ry: -0.7 });
}

/** A text sign: separate small mesh (needs its own canvas texture). */
export function makeSign(text, { w = 1.1, h = 0.45, bg = '#f7ecd2', fg = '#5e3b1f' } = {}) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * (h / w));
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(4, 4, c.width - 8, c.height - 8);
  g.fillStyle = fg; g.font = `bold ${Math.round(c.height * 0.55)}px ui-rounded, "Trebuchet MS", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  return m;
}
