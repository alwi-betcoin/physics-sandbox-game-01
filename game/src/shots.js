// Deterministic screenshot scenes for Tumbleworks. Each mode builds the same
// scene from its seed, steps the physics a fixed number of frames, then
// freezes: the screenshot Chrome takes is the same on every run.
//
// Modes: ?shot=start | collapse | flight | toolbar, with &seed=N (default 1).

import { buildBaseWorld, buildChallenge, updateChallenge, GROUND_Y } from './world.js';
import { makeBox, makeBall, makeWheel, makeBeam, makeSpring, makeRope, makeBomb, makeWeight, makeCart } from './parts.js';
import { makeRng } from './random.js';

/** Build the scene for one shot mode on a fresh world. Returns { world, state, steps }. */
export function buildShotScene(mode, seed) {
  const rng = makeRng(seed);
  const world = buildBaseWorld();
  let state = null;
  let steps = 0;

  if (mode === 'start') {
    state = buildChallenge(world, 'knockdown', seed);
    // Two beams lying flat on the ground like building material, balls
    // mid-bounce, a wheel rolling in — the tower itself stays standing.
    const b1 = makeBeam(world, 250, GROUND_Y - 8, 420, GROUND_Y - 8);
    world.addPart(b1);
    const b2 = makeBeam(world, 440, GROUND_Y - 8, 580, GROUND_Y - 8);
    world.addPart(b2);
    const ball = makeBall(world, 350, 300, 18);
    world.addPart(ball);
    const ball2 = makeBall(world, 1150, 300, 15);
    world.addPart(ball2);
    const wheel = makeWheel(world, 1300, GROUND_Y - 22, 20);
    world.addPart(wheel);
    // Gentle sideways shoves so the scene reads as "in motion" without
    // smashing the tower before the screenshot is taken.
    ball.particles[0].ox -= 5;
    ball2.particles[0].ox += 5;
    wheel.particles[0].ox += 4;
    steps = 30;
  } else if (mode === 'collapse') {
    state = buildChallenge(world, 'knockdown', seed);
    // A tall stack of crates with a bomb planted at its foot, mid-blast.
    for (let row = 0; row < 4; row++) {
      for (const col of [-28, 28]) {
        const part = makeBox(world, 1050 + col, GROUND_Y - 24 - row * 48, 48, 0);
        world.addPart(part);
      }
    }
    const beam = makeBeam(world, 990, GROUND_Y - 198, 1120, GROUND_Y - 198);
    world.addPart(beam);
    const bomb = makeBomb(world, 1050, GROUND_Y - 40);
    bomb.fuse = 0.05;
    world.addPart(bomb);
    const weight = makeWeight(world, 1050, GROUND_Y - 320);
    world.addPart(weight);
    const wheel = makeWheel(world, 420, GROUND_Y - 22, 20);
    world.addPart(wheel);
    steps = 30;
  } else if (mode === 'flight') {
    state = buildChallenge(world, 'launch', seed);
    // The cart launched off the ramp, a spring stretched behind it, a ball
    // flying beside it. Fewer steps than a full landing: the cart is caught
    // mid-air over the open ground.
    const cart = state.cart;
    for (const p of cart.particles) {
      p.ox -= 11;
      p.oy -= 4;
    }
    const spring = makeSpring(world, 180, GROUND_Y - 300, 320, GROUND_Y - 320);
    world.addPart(spring);
    const ball = makeBall(world, 700, 480, 17);
    world.addPart(ball);
    ball.particles[0].ox -= 12;
    ball.particles[0].oy -= 8;
    const crate = makeBox(world, 980, 500, 48, 0.4);
    world.addPart(crate);
    crate.particles[0].ox -= 8;
    steps = 26;
  } else {
    // toolbar: a finished-looking build with the toolbar and HUD on screen.
    // The knockdown tower stands with a beam roof across its targets, a
    // rope tied to the peg, and loose parts resting on the ground.
    state = buildChallenge(world, 'knockdown', seed);
    const rope = makeRope(world, 800, 560, 800, 700);
    rope.particles[0].fixed = true; // tied to the peg
    world.addPart(rope);
    const spring = makeSpring(world, 480, GROUND_Y - 12, 640, GROUND_Y - 12);
    world.addPart(spring);
    const ball = makeBall(world, 1080, GROUND_Y - 18, 15);
    world.addPart(ball);
    const wheel = makeWheel(world, 1180, GROUND_Y - 22, 20);
    world.addPart(wheel);
    const weight = makeWeight(world, 420, GROUND_Y - 24);
    world.addPart(weight);
    steps = 55;
  }

  // Step the world a fixed number of frames so the shot is mid-action, and
  // score the challenge as it goes so the HUD shows real numbers.
  for (let i = 0; i < steps; i++) {
    tickBombs(world);
    world.step();
    updateChallenge(world, state, 1 / 60);
  }
  return { world, state, steps, rng };
}

/** Bombs tick down and detonate, even while a shot scene is stepping. */
export function tickBombs(world) {
  for (const part of [...world.parts]) {
    if (part.kind !== 'bomb') continue;
    part.fuse -= 1 / 60;
    if (part.fuse > 0) continue;
    const p = part.particles[0];
    const bx = p.x;
    const by = p.y;
    world.flash(bx, by, '#ff9a3d', 130);
    world.puff(bx, by, 22, '#8a7a66', 260, 60);
    world.shardBurst(bx, by, 14, '#3a3f45');
    world.events.push({ kind: 'pop', x: bx, y: by, power: 1 });
    for (const q of world.particles) {
      if (q === p) continue;
      const dx = q.x - bx;
      const dy = q.y - by;
      const d = Math.hypot(dx, dy);
      if (d < 320 && d > 1) {
        const force = (1 - d / 320) * 26 * q.invMass;
        q.ox -= (dx / d) * force;
        q.oy -= (dy / d) * force;
      }
    }
    world.removePart(part);
  }
}
