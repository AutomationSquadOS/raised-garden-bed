import * as THREE from 'three';
import './style.css';
import { TUNING, PALETTE } from './config.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { World } from './world/world.js';
import { Particles } from './fx/particles.js';
import { Projectiles } from './projectiles.js';
import { Player } from './player.js';
import { Hud } from './ui/hud.js';
import { createTestRange } from './levels/testRange.js';

// ---------- renderer ----------
const isTouch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.autoClear = false;
renderer.info.autoReset = false; // count draw calls across both passes
document.getElementById('app').append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.horizon);
scene.fog = new THREE.Fog(PALETTE.horizon, 70, 300);
const camera = new THREE.PerspectiveCamera(TUNING.fov, innerWidth / innerHeight, 0.05, 420);
scene.add(camera);

scene.add(new THREE.HemisphereLight('#cfe8ff', '#c9a86a', 1.9));
const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
sun.position.set(40, 70, 30);
scene.add(sun);

// ---------- systems ----------
const audio = new Sfx();
const hud = new Hud();
const input = new Input(renderer.domElement);
const world = new World(scene);
const particles = new Particles(scene);
const projectiles = new Projectiles(scene, world, audio, particles);
const player = new Player({ camera, world, projectiles, audio, hud });
const ctx = { scene, camera, renderer, world, hud, audio, input, particles, projectiles, player };

let level = null;
function loadLevel(factory) {
  level?.dispose?.();
  projectiles.clear(); particles.clear();
  world.unload();
  level = factory(ctx);
  player.spawn(level.spawn);
  player.setWeapons(level.weapons || ['bow', 'sling'], level.weapon || 'bow');
}
loadLevel(createTestRange);

// ---------- start / pause overlay ----------
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');
const hint = document.getElementById('overlayHint');
let paused = true;
function start() {
  audio.unlock();
  audio.ui();
  overlay.classList.add('hidden');
  paused = false;
  input.enable(true);
  if (input.mode !== 'touch') input.requestLock();
  if (input.mode === 'touch' && innerHeight > innerWidth && innerWidth < 600) setTimeout(() => hud.toast('📱↻ Turn your phone sideways for the best view', 3500), 4500);
  setTimeout(() => {
    if (input.mode !== 'touch' && input.lockFailed) {
      hint.textContent = '';
      hud.toast('Mouse lock is blocked here, so <b>hold the mouse button and drag</b> to aim.<br>Arrow keys also turn.', 5000);
    }
  }, 400);
}
function pause() {
  if (paused) return;
  paused = true;
  input.enable(false);
  player.cancelCharge();
  startBtn.textContent = 'Resume';
  overlay.querySelector('.sub').textContent = 'Paused';
  overlay.classList.remove('hidden');
}
input.onPause = pause;
startBtn.addEventListener('click', start);
// first touch anywhere on the overlay also starts (iOS audio unlock needs a gesture)
overlay.addEventListener('touchend', (e) => { if (e.target === startBtn) { e.preventDefault(); start(); } });

// ---------- debug ----------
const params = new URLSearchParams(location.search);
let showFps = params.has('debug');

// ---------- loop ----------
let last = performance.now(), acc = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); // projectiles sub-step, so big dt is safe
  last = now;
  if (!paused) {
    if (input.wasPressed('KeyM')) hud.toast(audio.toggleMute() ? '🔇 Sound off' : '🔊 Sound on', 1200);
    if (input.wasPressed('KeyR')) level.reset?.();
    if (input.wasPressed('KeyF')) showFps = !showFps;
    if (input.wasPressed('Escape') && input.mode === 'touch') pause();
    player.update(dt, input);
    level.update?.(dt);
    projectiles.update(dt);
    particles.update(dt);
  }
  hud.update(dt);
  input.endFrame();
  renderer.info.reset();
  renderer.clear();
  renderer.render(scene, camera);
  player.view.render(renderer); // weapon on top

  frames++; acc += dt;
  if (acc >= 0.5) {
    if (showFps) hud.setFps(`${Math.round(frames / acc)} fps · ${renderer.info.render.calls} draws · ${renderer.info.render.triangles} tris`);
    else hud.setFps('');
    frames = 0; acc = 0;
  }
}
requestAnimationFrame(frame);

// ---------- resize (incl. iOS address bar / rotation) ----------
// The canvas is sized by CSS (fills the screen); we match the drawing buffer to it.
function resize() {
  const c = renderer.domElement;
  const w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  document.body.classList.toggle('portrait', h > w);
}
resize();
new ResizeObserver(resize).observe(renderer.domElement);
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 300));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// expose for quick debugging in the console
window.__game = ctx;
