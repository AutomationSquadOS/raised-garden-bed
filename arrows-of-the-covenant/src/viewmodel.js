import * as THREE from 'three';
import { MeshBuilder, MAT } from './world/builder.js';
import { arrowGeometry } from './models.js';
import { PALETTE } from './config.js';
import { damp } from './util.js';

const SKIN = PALETTE.skin;

/**
 * First-person bow and sling. Rendered in its own little scene on top of the
 * world (after a depth clear) so it never clips into walls or targets.
 */
export class Viewmodel {
  constructor(mainCamera) {
    this.mainCamera = mainCamera;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(mainCamera.fov, mainCamera.aspect, 0.01, 5);
    this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight('#cfe8ff', '#c9a86a', 1.9));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    sun.position.set(0.6, 1, 0.4);
    this.scene.add(sun);
    this.root = new THREE.Group();
    this.camera.add(this.root);
    this.weapon = 'bow';
    this.t = 0;
    this.kick = 0;
    this.lower = 0; // 0 = raised, 1 = lowered (weapon swap)
    this._buildBow();
    this._buildSling();
    this.setWeapon('bow', true);
  }

  _buildBow() {
    const g = new THREE.Group();
    const b = new MeshBuilder();
    // limbs: a curve bulging away from the player (camera looks down -Z)
    this.tipTop = new THREE.Vector3(0, 0.44, 0.04);
    this.tipBot = new THREE.Vector3(0, -0.44, 0.04);
    const curve = new THREE.QuadraticBezierCurve3(this.tipTop, new THREE.Vector3(0, 0, -0.2), this.tipBot);
    b.add(new THREE.TubeGeometry(curve, 18, 0.014, 5, false), '#8a5a32', {}, 0);
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 6), '#5e3b1f', { z: -0.08 }, 0); // grip wrap
    b.add(new THREE.SphereGeometry(0.012, 5, 4), '#f2b632', { x: 0, y: 0.44, z: 0.04 }, 0);
    b.add(new THREE.SphereGeometry(0.012, 5, 4), '#f2b632', { x: 0, y: -0.44, z: 0.04 }, 0);
    // bow hand (left) wrapped around the grip
    b.add(new THREE.BoxGeometry(0.06, 0.1, 0.06), SKIN, { x: 0.01, z: -0.075 }, 0);
    b.add(new THREE.BoxGeometry(0.05, 0.05, 0.1), SKIN, { x: 0.02, y: -0.02, z: -0.0, rx: 0.2 }, 0); // wrist
    const bow = b.build(MAT.lit);
    g.add(bow);

    // string: top tip -> nock -> bottom tip
    this.stringGeo = new THREE.BufferGeometry().setFromPoints([this.tipTop, new THREE.Vector3(0, 0, 0.04), this.tipBot]);
    g.add(new THREE.Line(this.stringGeo, new THREE.LineBasicMaterial({ color: '#f7f1e3' })));

    // nocked arrow (points -Z) + draw hand
    this.nocked = new THREE.Mesh(arrowGeometry(), MAT.lit);
    this.nocked.rotation.y = Math.PI; // our arrow model points +Z
    g.add(this.nocked);
    const hb = new MeshBuilder();
    hb.add(new THREE.BoxGeometry(0.05, 0.06, 0.07), SKIN, {}, 0);
    this.drawHand = hb.build(MAT.lit);
    g.add(this.drawHand);

    g.rotation.set(0.04, 0.02, -0.32);
    g.scale.setScalar(0.8);
    this.bow = g;
    this.root.add(g);
    this.nockZ = 0.04;
  }

  _buildSling() {
    const g = new THREE.Group();
    const hb = new MeshBuilder();
    hb.add(new THREE.BoxGeometry(0.06, 0.07, 0.07), SKIN, {}, 0);
    hb.add(new THREE.BoxGeometry(0.05, 0.05, 0.1), SKIN, { y: -0.02, z: 0.07, rx: 0.15 }, 0);
    g.add(hb.build(MAT.lit));
    this.pivot = new THREE.Group();
    g.add(this.pivot);
    const pb = new MeshBuilder();
    pb.add(new THREE.BoxGeometry(0.06, 0.025, 0.05), '#7a4b28', {}, 0);
    this.pouch = pb.build(MAT.lit);
    this.pouch.position.set(0, -0.3, 0);
    this.pivot.add(this.pouch);
    const sb = new MeshBuilder();
    sb.add(new THREE.IcosahedronGeometry(0.035, 0), '#b8ad98', {}, 0);
    this.slingStone = sb.build(MAT.lit);
    this.slingStone.position.set(0, 0.02, 0);
    this.pouch.add(this.slingStone);
    this.cordGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.01, 0, 0), new THREE.Vector3(0, -0.3, 0.02), new THREE.Vector3(-0.01, 0, 0)]);
    this.pivot.add(new THREE.Line(this.cordGeo, new THREE.LineBasicMaterial({ color: '#5e3b1f' })));
    this.sling = g;
    this.root.add(g);
    this.angle = 0;
    this.lastRev = 0;
  }

  setWeapon(w, instant = false) {
    this.weapon = w;
    if (instant) { this.bow.visible = w === 'bow'; this.sling.visible = w === 'sling'; this.lower = 0; }
    else this.swapTo = w;
  }
  onFire() { this.kick = 1; this.reloadT = 0.25; }

  /** state: { charge, charging, moving, bob, dt, onSpin } */
  render(renderer) {
    const mc = this.mainCamera;
    if (this.camera.fov !== mc.fov || this.camera.aspect !== mc.aspect) {
      this.camera.fov = mc.fov; this.camera.aspect = mc.aspect; this.camera.updateProjectionMatrix();
    }
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  update(dt, s) {
    this.t += dt;
    this.kick *= Math.exp(-10 * dt);
    if (this.reloadT > 0) this.reloadT -= dt;
    // weapon swap: lower, switch, raise
    if (this.swapTo) {
      this.lower = Math.min(1, this.lower + dt * 6);
      if (this.lower >= 1) { this.bow.visible = this.swapTo === 'bow'; this.sling.visible = this.swapTo === 'sling'; this.swapTo = null; }
    } else this.lower = Math.max(0, this.lower - dt * 5);

    const c = s.charge;
    const bobX = Math.cos(s.bob * 0.5) * 0.012 * s.moving, bobY = Math.abs(Math.sin(s.bob * 0.5)) * 0.012 * s.moving;
    const breathe = Math.sin(this.t * 1.6) * 0.004;

    if (this.weapon === 'bow' || this.bow.visible) {
      // draw pulls the bow toward centre-screen
      const tx = 0.2 - 0.07 * c + bobX, ty = -0.2 + 0.08 * c + bobY + breathe - this.lower * 0.5, tz = -0.66 + 0.04 * c + this.kick * 0.04;
      const k = damp(14, dt);
      this.bow.position.x += (tx - this.bow.position.x) * k;
      this.bow.position.y += (ty - this.bow.position.y) * k;
      this.bow.position.z += (tz - this.bow.position.z) * k;
      this.bow.rotation.z += (-0.32 + 0.2 * c - this.bow.rotation.z) * k;
      const pull = c * 0.28;
      const nz = this.nockZ + pull - this.kick * 0.02;
      const pts = this.stringGeo.attributes.position;
      pts.setXYZ(1, 0, 0, s.charging || this.reloadT > 0 ? nz : this.nockZ + Math.sin(this.t * 60) * 0.006 * this.kick);
      pts.needsUpdate = true;
      this.nocked.visible = !(this.reloadT > 0);
      this.nocked.position.set(0.012, 0, (s.charging ? nz : this.nockZ) - 0.73 + 0.0);
      this.drawHand.position.set(0.02, -0.01, (s.charging ? nz : this.nockZ) + 0.04);
      this.drawHand.visible = this.nocked.visible;
    }
    if (this.weapon === 'sling' || this.sling.visible) {
      const tx = 0.3 + bobX, ty = -0.12 + bobY + breathe - this.lower * 0.5 + 0.05 * c, tz = -0.6;
      const k = damp(14, dt);
      this.sling.position.x += (tx - this.sling.position.x) * k;
      this.sling.position.y += (ty - this.sling.position.y) * k;
      this.sling.position.z += (tz - this.sling.position.z) * k;
      if (s.charging) {
        const w = 5 + 22 * c;
        this.angle += w * dt;
        if (this.angle - this.lastRev > Math.PI * 2) { this.lastRev = this.angle; s.onSpin?.(c); }
        this.pivot.rotation.set(-this.angle, 0, 0); // side-arm swing, stays clear of the crosshair
        this.sling.rotation.z = -0.25 * c;
      } else {
        // hang + sway
        this.angle = 0; this.lastRev = 0;
        this.pivot.rotation.x += (Math.sin(this.t * 2) * 0.15 - this.pivot.rotation.x) * damp(8, dt);
        this.pivot.rotation.z = 0;
        this.sling.rotation.z += (0 - this.sling.rotation.z) * damp(8, dt);
      }
      this.slingStone.visible = !(this.reloadT > 0);
    }
  }
}
