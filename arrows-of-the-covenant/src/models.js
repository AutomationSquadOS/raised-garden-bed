import * as THREE from 'three';
import { MeshBuilder } from './world/builder.js';

// Procedural "models". This file is the swap point for real art later:
// return a loaded GLTF geometry/scene instead and nothing else has to change.

/** Arrow pointing +Z, tip at the origin, shaft back to z = -0.75. */
export function arrowGeometry() {
  const b = new MeshBuilder();
  b.add(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 5), '#c99a5b', { z: -0.42, rx: Math.PI / 2 }, 0);
  b.add(new THREE.ConeGeometry(0.03, 0.1, 4), '#9aa3ad', { z: -0.05, rx: Math.PI / 2 }, 0);
  for (let i = 0; i < 3; i++) {
    b.group({ z: -0.68, rz: (i * Math.PI * 2) / 3 }, () => {
      b.add(new THREE.BoxGeometry(0.004, 0.05, 0.12), i === 0 ? '#f2b632' : '#c8322f', { y: 0.03 }, 0);
    });
  }
  return b.geometry();
}

export function stoneGeometry() {
  const b = new MeshBuilder();
  b.add(new THREE.IcosahedronGeometry(0.06, 0), '#b8ad98', { sy: 0.8 }, 0);
  return b.geometry();
}
