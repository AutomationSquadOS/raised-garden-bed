import * as THREE from 'three';
import { MeshBuilder, MAT } from '../world/builder.js';
import { buildTerrain, buildSky } from '../world/terrain.js';
import { oliveTree, rock, tent, fence, banner, campfire, makeSign } from '../world/props.js';
import { noise2, rng, smoothstep } from '../util.js';
import { PALETTE } from '../config.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RING_COLORS = ['#f7f1e3', '#c8322f', '#f7f1e3', '#2f6fd6', '#f2b632'];

/**
 * Build 1 test level: a sandy archery range in the Israelite camp.
 * Teaches: moving, looking, charge = distance, arcing long shots, sling vs bow.
 */
export function createTestRange(ctx) {
  const { world, hud, audio, particles, projectiles, player, camera } = ctx;
  const r = rng(7);

  // ---------- terrain + sky ----------
  world.heightFn = (x, z) => {
    const dx = x, dz = (z + 22) * 0.8;
    const d = Math.hypot(dx, dz);
    const hills = Math.max(0, d - 58);
    return Math.pow(hills, 1.25) * 0.14 * (0.55 + 0.9 * noise2(x * 0.03, z * 0.03)) + (hills > 0 ? noise2(x * 0.1, z * 0.1) * 1.2 * smoothstep(0, 10, hills) : 0);
  };
  const inLane = (x, z) => Math.abs(x) < 12.5 && z < 7 && z > -72;
  world.own(buildTerrain({
    size: 360, seg: 90, heightFn: world.heightFn,
    colorFn: (x, y, z) => {
      if (inLane(x, z)) {
        for (const tz of [-10, -20, -32, -45, -62]) if (Math.abs(z - tz) < 0.6) return '#d4b67a';
        return noise2(x * 0.4, z * 0.4) > 0.6 ? '#dcc288' : PALETTE.sand;
      }
      if (y > 6) return noise2(x * 0.2, z * 0.2) > 0.5 ? '#b59262' : '#c4a26c';
      if (y > 1.5) return '#bfa364';
      const n = noise2(x * 0.15, z * 0.15);
      return n > 0.62 ? '#9fa04e' : n < 0.3 ? '#c6ae66' : PALETTE.grass;
    },
  }));
  const sky = world.own(buildSky({ top: '#4f9fe0', horizon: PALETTE.horizon }));
  world.bounds = { minX: -40, maxX: 40, minZ: -74, maxZ: 30 };

  // ---------- static scenery (merged into ONE mesh) ----------
  const b = new MeshBuilder();
  fence(b, world, -12.8, 2, -12.8, -70);
  fence(b, world, 12.8, 2, 12.8, -70);
  fence(b, world, -12.8, -70, 12.8, -70, true);
  // camp of Israel behind the shooting line
  const tents = [[-9, 14, 0.4, '#efe3c8'], [-3, 19, -0.1, '#e8d2a8'], [5, 17, 0.3, '#efe3c8'], [11, 12, -0.5, '#dcc39a'], [-15, 8, 0.9, '#e8d2a8'], [17, 22, -0.2, '#efe3c8']];
  for (const [x, z, ry, c] of tents) tent(b, world, x, z, ry, c);
  campfire(b, 1.5, 10);
  banner(b, -4, 3.5, PALETTE.david); banner(b, 4, 3.5, PALETTE.jonathan);
  // shooting line
  b.add(new THREE.BoxGeometry(25, 0.04, 0.25), '#f7f1e3', { y: 0.02, z: 1 }, 0);
  // trees and rocks outside the lane
  for (let i = 0; i < 70; i++) {
    const x = r.range(-80, 80), z = r.range(-110, 60);
    if (Math.abs(x) < 16 && z < 9 && z > -74) continue;
    if (Math.abs(x) < 22 && z > 4 && z < 26) continue; // camp
    if (r() < 0.7) oliveTree(b, world, x, z, r.range(0.8, 1.4), r);
    else rock(b, world, x, z, r.range(0.4, 1.2), r);
  }
  for (let i = 0; i < 12; i++) rock(b, world, r.range(-38, 38) || 20, r.range(-73, -71), r.range(0.3, 0.7), r);

  // ---------- targets ----------
  const goals = [
    { id: 'hit3', text: 'Hit 3 targets', n: 0, need: 3 },
    { id: 'bull', text: 'Get a gold bullseye' },
    { id: 'jar', text: 'Smash a clay jar' },
    { id: 'swing', text: 'Hit the swinging target' },
    { id: 'far', text: 'Hit the 60 m target (aim high!)' },
    { id: 'signal', text: 'Land an arrow in the gold circle' },
    { id: 'sling', text: 'Switch to the sling and hit something' },
  ];
  const stats = { shots: 0, hits: 0, streak: 0, best: 0, missRow: 0 };
  let finished = false;

  const goal = (id) => {
    const g = goals.find((q) => q.id === id);
    if (!g || g.done) return;
    if (g.need) { g.n++; if (g.n < g.need) { g.text = `Hit 3 targets (${g.n}/3)`; refresh(); return; } g.text = 'Hit 3 targets'; }
    g.done = true;
    audio.goal();
    hud.toast(`✔ ${g.text}`);
    hud.pulseMeter(true);
    refresh();
    if (goals.every((q) => q.done) && !finished) {
      finished = true;
      setTimeout(() => {
        audio.fanfare();
        hud.toast('🎉 <b>Range complete!</b><br>You are ready for the Valley of Elah.', 5000);
        for (let i = 0; i < 6; i++) setTimeout(() => particles.burst(V(r.range(-6, 6), 3, r.range(-12, -4)), { count: 25, colors: ['#f2b632', '#2f6fd6', '#c8322f', '#ffffff'], speed: 5, up: 5, life: 1.6, size: 0.08, gravity: 5 }), i * 200);
      }, 600);
    }
  };
  const refresh = () => {
    const done = goals.filter((g) => g.done).length;
    hud.setMeter((done / goals.length) * 100, 'Practice');
    hud.setObjective('Training Range', goals);
    hud.setStats(`Shots <b>${stats.shots}</b> · Hits <b>${stats.hits}</b> · Best streak <b>${stats.best}</b>`);
  };

  const scoreHit = (info, points, label, kind = '', tag) => {
    const { p, point } = info;
    p.data.scored = true;
    stats.hits++; stats.streak++; stats.missRow = 0;
    stats.best = Math.max(stats.best, stats.streak);
    const bonus = stats.streak >= 3 ? ` ×${stats.streak}` : '';
    hud.popupAt(point, camera, `+${points} ${label}${bonus}`, kind);
    hud.hitMarker(points >= 10);
    if (p.type === 'stone') goal('sling');
    refresh();
  };

  const addTarget = ({ x, z, R, y = 1.45, label, far = false }) => {
    b.group({ x, z }, () => {
      // stand: two legs + hay bale
      b.add(new THREE.CylinderGeometry(0.05, 0.06, y + 0.4, 5), PALETTE.darkWood, { x: -R * 0.7, y: (y + 0.4) / 2, z: -0.45, rx: 0.12 });
      b.add(new THREE.CylinderGeometry(0.05, 0.06, y + 0.4, 5), PALETTE.darkWood, { x: R * 0.7, y: (y + 0.4) / 2, z: -0.45, rx: 0.12 });
      b.add(new THREE.BoxGeometry(R * 2.3, R * 2.3, 0.45), '#d9b95e', { y, z: -0.24 }, 0.05);
      b.add(new THREE.BoxGeometry(R * 2.32, 0.05, 0.47), '#a8873d', { y: y + R * 0.55, z: -0.24 }, 0);
      b.add(new THREE.BoxGeometry(R * 2.32, 0.05, 0.47), '#a8873d', { y: y - R * 0.55, z: -0.24 }, 0);
      RING_COLORS.forEach((c, i) => {
        const rr = R * (1 - i * 0.2);
        b.add(new THREE.CylinderGeometry(rr, rr, 0.03, 22), c, { y, z: 0.0 + i * 0.006, rx: Math.PI / 2 }, 0);
      });
      b.add(new THREE.CircleGeometry(R * 1.4, 8), '#c2a46b', { y: 0.025, z: -0.2, rx: -Math.PI / 2 }, 0);
    });
    world.addBox(x, z - 0.25, R * 1.15, 0.3);
    world.addShape({ kind: 'box', center: V(x, y, z - 0.24), half: V(R * 1.15, R * 1.15, 0.22), tag: 'bale', silent: true, onHit: () => { audio.hay(); } });
    const center = V(x, y, z + 0.035);
    world.addShape({
      kind: 'disk', center, normal: V(0, 0, 1), radius: R, tag: 'target', silent: true,
      onHit: (info) => {
        const d = info.point.distanceTo(center) / R;
        const ring = Math.min(4, Math.floor(d / 0.2));
        const pts = [10, 8, 6, 4, 2][ring];
        audio.thunk();
        if (pts === 10) {
          audio.bullseye();
          particles.burst(info.point, { count: 18, colors: ['#f2b632', '#fff3c4'], speed: 3, up: 2, size: 0.05, gravity: 3, normal: V(0, 0, 1) });
          scoreHit(info, 10, 'Bullseye!', 'gold');
          goal('bull');
        } else {
          audio.ding();
          particles.burst(info.point, { count: 6, colors: ['#e9d9a6'], speed: 1.5, up: 1, size: 0.04 });
          scoreHit(info, pts, '', 'good');
        }
        goal('hit3');
        if (far) goal('far');
        return 'stick';
      },
    });
    const sign = makeSign(label);
    sign.position.set(x + R + 0.9, 0.75, z + 0.1);
    world.own(sign);
    b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 4), PALETTE.darkWood, { x: x + R + 0.9, y: 0.3, z: z + 0.05 });
  };
  addTarget({ x: -3, z: -10, R: 0.55, label: '10 m' });
  addTarget({ x: 3.5, z: -20, R: 0.6, label: '20 m' });
  addTarget({ x: -2, z: -32, R: 0.72, label: '30 m' });
  addTarget({ x: 4, z: -45, R: 0.85, label: '45 m' });
  addTarget({ x: 0, z: -62, R: 1.1, y: 1.7, label: '60 m', far: true });

  // ---------- swinging target (dynamic mesh) ----------
  const sx = 9.5, sz = -26;
  b.add(new THREE.CylinderGeometry(0.08, 0.09, 4, 5), PALETTE.darkWood, { x: sx - 1.4, y: 2, z: sz });
  b.add(new THREE.CylinderGeometry(0.08, 0.09, 4, 5), PALETTE.darkWood, { x: sx + 1.4, y: 2, z: sz });
  b.add(new THREE.BoxGeometry(3.2, 0.14, 0.14), PALETTE.wood, { x: sx, y: 3.95, z: sz });
  world.addCircle(sx - 1.4, sz, 0.2); world.addCircle(sx + 1.4, sz, 0.2);
  const pivot = new THREE.Group();
  pivot.position.set(sx, 3.9, sz);
  const swingB = new MeshBuilder();
  const SR = 0.5;
  RING_COLORS.forEach((c, i) => { const rr = SR * (1 - i * 0.2); swingB.add(new THREE.CylinderGeometry(rr, rr, 0.04, 20), c, { y: -2.2, z: i * 0.007, rx: Math.PI / 2 }, 0); });
  swingB.add(new THREE.BoxGeometry(0.02, 1.7, 0.02), '#cdb89a', { x: -0.3, y: -1.0 }, 0);
  swingB.add(new THREE.BoxGeometry(0.02, 1.7, 0.02), '#cdb89a', { x: 0.3, y: -1.0 }, 0);
  const swingMesh = swingB.build(MAT.lit);
  pivot.add(swingMesh);
  world.own(pivot);
  const swingShape = world.addShape({
    kind: 'disk', center: V(), normal: V(0, 0, 1), radius: SR, tag: 'swing', object: swingMesh, silent: true,
    onHit: (info) => {
      audio.thunk(); audio.bullseye();
      particles.burst(info.point, { count: 14, colors: ['#2f6fd6', '#ffffff'], speed: 3, up: 2, size: 0.05 });
      scoreHit(info, 12, 'Moving target!', 'blue');
      goal('swing'); goal('hit3');
      return 'stick';
    },
  });
  const swingSign = makeSign('Moving!', { w: 1.2 });
  swingSign.position.set(sx, 4.4, sz + 0.1);
  world.own(swingSign);

  // ---------- clay jars on posts (one instanced mesh) ----------
  const jarPts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; jarPts.push(new THREE.Vector2(0.06 + Math.sin(t * Math.PI) * 0.17 + (t > 0.85 ? 0.03 : 0), t * 0.45)); }
  const jarB = new MeshBuilder();
  jarB.add(new THREE.LatheGeometry(jarPts, 8), '#c56a3d', {}, 0);
  jarB.add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8), '#f2b632', { y: 0.22 }, 0);
  const JARS = [[-10, -13], [-10, -17], [-10, -21], [-10, -25], [-10, -29]];
  const jarMesh = new THREE.InstancedMesh(jarB.geometry(), MAT.lit, JARS.length);
  world.own(jarMesh);
  const jars = JARS.map(([x, z], i) => {
    b.add(new THREE.CylinderGeometry(0.07, 0.08, 1.2, 5), PALETTE.darkWood, { x, y: 0.6, z });
    b.add(new THREE.BoxGeometry(0.3, 0.04, 0.3), PALETTE.wood, { x, y: 1.21, z });
    world.addCircle(x, z, 0.15);
    const j = { i, x, z, broken: false, timer: 0, pop: 1 };
    j.shape = world.addShape({
      kind: 'sphere', center: V(x, 1.45, z), radius: 0.24, tag: 'jar', silent: true,
      onHit: (info) => {
        if (j.broken) return 'pass';
        j.broken = true; j.timer = 8; j.shape.enabled = false;
        audio.shatter();
        particles.burst(V(x, 1.45, z), { count: 22, colors: ['#c56a3d', '#a9532c', '#f2b632'], speed: 3.5, up: 3, size: 0.07, life: 1.1 });
        scoreHit(info, 5, 'Smash!', 'good');
        goal('jar');
        return 'pass';
      },
    });
    return j;
  });
  const _m = new THREE.Matrix4();
  const writeJar = (j) => {
    const s = j.broken ? 0 : j.pop;
    jarMesh.setMatrixAt(j.i, _m.compose(V(j.x, 1.23, j.z), new THREE.Quaternion(), V(s, s, s)));
    jarMesh.instanceMatrix.needsUpdate = true;
  };
  jars.forEach(writeJar);

  // ---------- signal circle (preview of Level 4) ----------
  const zone = { x: -6.5, z: -40, r: 2.0 };
  b.add(new THREE.RingGeometry(zone.r - 0.18, zone.r, 28), PALETTE.gold, { x: zone.x, y: 0.03, z: zone.z, rx: -Math.PI / 2 }, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28 + 0.4;
    banner(b, zone.x + Math.cos(a) * (zone.r + 0.4), zone.z + Math.sin(a) * (zone.r + 0.4), PALETTE.gold, 1.4);
  }
  const zoneDisc = new THREE.Mesh(new THREE.CircleGeometry(zone.r - 0.18, 28), new THREE.MeshBasicMaterial({ color: PALETTE.gold, transparent: true, opacity: 0.25, depthWrite: false }));
  zoneDisc.rotation.x = -Math.PI / 2;
  zoneDisc.position.set(zone.x, 0.035, zone.z);
  world.own(zoneDisc);
  const zoneSign = makeSign('Signal', { w: 1.1 });
  zoneSign.position.set(zone.x, 1.9, zone.z);
  world.own(zoneSign);

  // ---------- campfire flame (tiny animated mesh) ----------
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 5), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
  flame.position.set(1.5, 0.4, 10);
  world.own(flame);

  // merge all static props into one draw call
  world.own(b.build(MAT.lit));

  // ---------- events ----------
  const offHit = projectiles.on(({ p, hit }) => {
    if (p.owner !== 'player') return;
    if (hit.ground && p.type === 'arrow' && Math.hypot(hit.point.x - zone.x, hit.point.z - zone.z) < zone.r) {
      p.data.scored = true;
      audio.signal();
      particles.burst(hit.point, { count: 24, colors: ['#f2b632', '#fff3c4'], speed: 2, up: 4, size: 0.06, gravity: 4 });
      hud.popupAt(hit.point, camera, '+15 Signal shot!', 'gold');
      stats.hits++; stats.streak++; stats.best = Math.max(stats.best, stats.streak);
      goal('signal');
      refresh();
    }
    if (!p.data.first) {
      p.data.first = true;
      if (!p.data.scored) {
        stats.streak = 0; stats.missRow++;
        if (stats.missRow === 3) hud.toast('💡 Tip: hold longer to shoot farther.<br>For far targets, aim a little <b>above</b> them.', 4000);
        if (stats.missRow === 7) hud.toast('💡 Watch where your arrow lands, then adjust your aim up or down.', 4000);
        refresh();
      }
    }
  });
  player.onFire = () => { stats.shots++; refresh(); };

  refresh();
  setTimeout(() => hud.toast('Welcome to the range!<br>Hold to draw the bow, let go to shoot.', 4000), 400);

  let t = 0;
  return {
    name: 'Training Range',
    spawn: { x: 0, z: 4, yaw: 0 },
    update(dt) {
      t += dt;
      sky.position.copy(camera.position);
      // swing
      pivot.rotation.z = Math.sin(t * 1.5) * 0.55;
      pivot.updateMatrixWorld(true);
      swingShape.center.set(0, -2.2, 0.04).applyMatrix4(swingMesh.matrixWorld);
      swingShape.normal.set(0, 0, 1).transformDirection(swingMesh.matrixWorld);
      // jars respawn
      for (const j of jars) {
        if (j.broken) { j.timer -= dt; if (j.timer <= 0) { j.broken = false; j.shape.enabled = true; j.pop = 0.01; } writeJar(j); }
        else if (j.pop < 1) { j.pop = Math.min(1, j.pop + dt * 4); writeJar(j); }
      }
      zoneDisc.material.opacity = 0.18 + Math.sin(t * 3) * 0.1;
      flame.scale.set(1 + Math.sin(t * 13) * 0.1, 1 + Math.sin(t * 17) * 0.18, 1);
    },
    reset() {
      projectiles.clear();
      for (const j of jars) { j.broken = false; j.shape.enabled = true; j.pop = 1; writeJar(j); }
      hud.toast('Range reset');
    },
    dispose() { offHit(); player.onFire = null; },
  };
}
