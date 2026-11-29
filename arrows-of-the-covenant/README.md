# Arrows of the Covenant

A first-person Bible archery game for kids (10–11) about the covenant between
Jonathan and David (1 Samuel 17–20, 2 Samuel 9). It teaches **loyalty, humility,
and keeping your promises**. Scoring rewards protecting and giving. Nobody gets
killed: enemies are stunned or scared off. Cartoon style, no blood.

Three.js + Vite, plain JavaScript. Runs in Safari and Chrome on Mac, iPad, and iPhone.

## Run it

```bash
cd arrows-of-the-covenant
npm install
npm run dev            # open the printed URL (use the Network URL on your iPad, same Wi-Fi)
npm run build          # static site in dist/
npm run build:single   # ONE self-contained file: dist-single/index.html (works offline)
```

Add `?debug=1` to the URL to show FPS, draw calls, and triangle counts (or press **F**).

## Controls

| | Desktop | iPad / iPhone |
|---|---|---|
| Move | WASD (Shift = run) | Left thumb: virtual joystick |
| Look | Mouse (click to lock) | Right thumb: drag |
| Shoot | Hold click (or Space) to draw, release to shoot | Hold 🏹, let go to shoot (drag it to aim) |
| Bow ⇄ sling | Q | ⇄ |
| Reset range | R | ⟲ |
| Pause | Esc | Ⅱ |
| Mute | M | |

## Build progress

- [x] **Build 1: Engine, controls, bow physics, training range**
- [ ] Build 2: Level 1 (Valley of Elah), verse cards, title screen
- [ ] Build 3: Level 2 (the robe): ally AI and gear gifting
- [ ] Levels 3–5, analytics, and parent dashboard

## How it's put together

```
src/
  main.js            boot, renderer, game loop, pause overlay
  config.js          ALL tuning numbers (gravity, arrow speeds, look sensitivity, difficulty, palette)
  input.js           keyboard/mouse (pointer lock) + touch (joystick, look, fire) → one API
  player.js          camera, walking, charge-and-release shooting
  viewmodel.js       first-person bow and sling (drawn on top, so it never clips)
  projectiles.js     arrows and stones: gravity, sub-stepped hit tests, arrows stick, stones bounce
  audio.js           Web Audio synthesized sound effects (no files)
  models.js          procedural models: the place to swap in real GLTF models later
  world/world.js     collision: hit shapes (sphere/disk/box) + walk blockers + ground
  world/builder.js   merges many primitives into ONE mesh (keeps draw calls low)
  world/terrain.js   low-poly ground + one-draw-call sky
  world/props.js     trees, rocks, tents, fences, banners, signs
  fx/particles.js    one instanced mesh for every puff and sparkle
  ui/hud.js          covenant meter, objectives, crosshair charge ring, popups
  levels/testRange.js Build 1 training range
```

**Performance:** all static scenery is merged. Arrows, stones, particles, and jars
are instanced. The whole range draws in about 20 calls, which keeps an iPad at 60 fps.

**Bow physics:** charge time sets launch speed (22 → 66 m/s over 0.8 s), and
gravity bends the arc. Up to about 30 m you aim straight at the target. At 45–60 m
you aim a few degrees above it. Holding a full draw for more than 2.5 s makes
your arms shake a little.
