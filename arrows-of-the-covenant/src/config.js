// Gameplay tuning in one place. Tweak numbers here, not in the systems.
export const TUNING = {
  gravity: 10, // ~real life; arcs are gentle up close, need aiming-high at 45 m+
  bow:   { minSpeed: 22, maxSpeed: 66, chargeTime: 0.8, cooldown: 0.3 },
  sling: { minSpeed: 16, maxSpeed: 48, chargeTime: 1.0, cooldown: 0.4 },
  player: { walk: 4.6, sprint: 7.4, chargeSlow: 0.55, eye: 1.6, radius: 0.4 },
  look: { mouse: 0.0022, touch: 0.0048, touchFire: 0.003, keys: 2.0 },
  fov: 70,
};

// Used from Build 2 onward (David's AI, guards, aim assist).
export const DIFFICULTY = {
  easy:   { label: 'Easy',   davidDamage: 0.5, guardVision: 0.7, aimAssist: 0.35 },
  normal: { label: 'Normal', davidDamage: 1.0, guardVision: 1.0, aimAssist: 0.15 },
  hard:   { label: 'Hard',   davidDamage: 1.5, guardVision: 1.25, aimAssist: 0 },
};

// Bright, warm palette from the brief.
export const PALETTE = {
  sky: '#5aa9e6', horizon: '#f7e6bf',
  sand: '#e2c88f', gold: '#f2b632', grass: '#b4a457', olive: '#6b8e3a',
  wood: '#8a5a32', darkWood: '#5e3b1f', stone: '#a99a7e', cloth: '#efe3c8',
  david: '#2f6fd6', jonathan: '#c8322f', saul: '#7a3fb0', skin: '#d9a27a',
};
