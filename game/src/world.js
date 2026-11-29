// World setup for Tumbleworks: the ground, the challenge scenes and the
// scorekeeping that turns free play into goals the player can finish.

import { Segment, Peg, World } from './physics.js';
import { makeBox, makeBall, makeTarget, makeWheel, makeCart, makeBeam } from './parts.js';
import { makeRng } from './random.js';

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 900;
export const GROUND_Y = 820;

/** Build a fresh empty world: ground, side walls, a platform and pegs. */
export function buildBaseWorld() {
  const world = new World(WORLD_WIDTH, WORLD_HEIGHT);
  world.segments.push(new Segment(-80, GROUND_Y, WORLD_WIDTH + 80, GROUND_Y, 'ground'));
  world.segments.push(new Segment(180, 640, 420, 640, 'platform'));
  world.segments.push(new Segment(1180, 640, 1420, 640, 'platform'));
  world.pegs.push(new Peg(800, 560, 14));
  return world;
}

export const CHALLENGES = {
  knockdown: {
    id: 'knockdown',
    name: 'Knockdown',
    hint: 'Robohkan semua 6 target merah dengan bola, bom, atau beban!',
  },
  tower: {
    id: 'tower',
    name: 'Tower to the Flag',
    hint: 'Bangun menara sampai melewati garis bendera dan tahan 5 detik!',
  },
  launch: {
    id: 'launch',
    name: 'Launch Distance',
    hint: 'Luncurkan kendaraan sejauh mungkin dari tanjakan!',
  },
};

/**
 * Fill a fresh world with one challenge's scene. Returns the challenge state
 * the HUD reads: targets, flag height, launch tracking.
 */
export function buildChallenge(world, challengeId, seed) {
  const rng = makeRng(seed || 1);
  const state = {
    id: challengeId,
    targets: [],
    targetsDown: 0,
    flagY: 300,
    towerHold: 0,
    towerWon: false,
    launchStartX: 0,
    launchDistance: 0,
    bestDistance: 0,
    cart: null,
    won: false,
    message: '',
    messageAt: 0,
  };

  if (challengeId === 'knockdown') {
    // A wooden pyramid with six red targets resting on its boxes and the
    // ground beside it. Every target sits exactly on a surface, never
    // interpenetrating a box, so the tower stands until the player hits it.
    const baseX = 760;
    // Three aligned columns (heights 2, 3, 2): boxes stack corner on
    // corner, spaced exactly one box apart so nothing drops at the start,
    // and the targets sit centred on their columns, so no torque tips
    // the stack.
    const columns = [
      { x: -56, height: 2 },
      { x: 0, height: 3 },
      { x: 56, height: 2 },
    ];
    for (const col of columns) {
      for (let r = 0; r < col.height; r++) {
        const part = makeBox(world, baseX + col.x, GROUND_Y - 24 - r * 48, 48, 0);
        part.player = false;
        world.addPart(part);
      }
    }
    const targetSpots = [
      [baseX - 17, GROUND_Y - 161],
      [baseX + 17, GROUND_Y - 161],
      [baseX - 56, GROUND_Y - 113],
      [baseX + 56, GROUND_Y - 113],
      [baseX - 150, GROUND_Y - 17],
      [baseX + 150, GROUND_Y - 17],
    ];
    for (const [x, y] of targetSpots) {
      const t = makeTarget(world, x, y, 34);
      world.addPart(t);
      state.targets.push(t);
    }
    // A few loose balls to throw, and a wheel for luck.
    const ball = makeBall(world, 300, GROUND_Y - 120, 18);
    world.addPart(ball);
    const ball2 = makeBall(world, 420, GROUND_Y - 60, 15);
    world.addPart(ball2);
    const wheel = makeWheel(world, 1240, GROUND_Y - 22, 20);
    world.addPart(wheel);
  } else if (challengeId === 'tower') {
    state.flagY = 450;
    // A low starter platform and some spare crates to build from.
    for (let i = 0; i < 3; i++) {
      const part = makeBox(world, 620 + i * 56, GROUND_Y - 24, 48, 0);
      part.player = false;
      world.addPart(part);
    }
    const ball = makeBall(world, 1080, GROUND_Y - 18, 17);
    world.addPart(ball);
    const wheel = makeWheel(world, 1180, GROUND_Y - 22, 20);
    world.addPart(wheel);
  } else if (challengeId === 'launch') {
    // A ramp on the left, a cart at its top, open ground to the right.
    world.segments.push(new Segment(120, GROUND_Y - 260, 420, GROUND_Y, 'ramp'));
    world.segments.push(new Segment(60, GROUND_Y - 260, 120, GROUND_Y - 260, 'platform'));
    const cart = makeCart(world, 200, GROUND_Y - 330);
    world.addPart(cart);
    state.cart = cart;
    state.launchStartX = 200;
    // A couple of crates to stack as a booster, and a ball to roll.
    const crate = makeBox(world, 520, GROUND_Y - 24, 48, 0);
    world.addPart(crate);
    const ball = makeBall(world, 640, GROUND_Y - 18, 17);
    world.addPart(ball);
  }

  return state;
}

/** Score one step of the active challenge; returns events for the HUD. */
export function updateChallenge(world, state, dt) {
  if (!state) return;
  if (state.id === 'knockdown') {
    let down = 0;
    for (const t of state.targets) {
      if (t.knocked) { down++; continue; }
      const c = t.particles[0];
      const moved = Math.hypot(c.x - t.homeX, c.y - t.homeY);
      // A target counts as down when it has travelled from its spot, or
      // when it has been knocked onto the ground away from home. A target
      // resting on the ground at its own spot is not down.
      const onGroundAway = c.y > GROUND_Y - 60 && Math.abs(c.x - t.homeX) > 40;
      if (moved > 70 || onGroundAway) {
        t.knocked = true;
        world.flash(c.x, c.y, '#ff5a4e', 60);
        world.puff(c.x, c.y, 8, '#ff8a7a', 90, 30);
        down++;
      }
    }
    state.targetsDown = down;
    if (down === state.targets.length && !state.won) {
      state.won = true;
      state.message = 'SEMUA TARGET ROBOH! Kerja bagus, insinyur!';
      state.messageAt = world.time;
    }
  } else if (state.id === 'tower') {
    // Highest player-built particle: has it crossed the flag line?
    let top = Infinity;
    for (const part of world.parts) {
      if (!part.player) continue;
      for (const p of part.particles) {
        if (p.y < top) top = p.y;
      }
    }
    if (top < state.flagY) {
      state.towerHold += dt;
      if (state.towerHold >= 5 && !state.won) {
        state.won = true;
        state.message = 'MENARA TAHAN 5 DETIK! Kamu mencapai bendera!';
        state.messageAt = world.time;
      }
    } else {
      state.towerHold = Math.max(0, state.towerHold - dt * 2);
    }
  } else if (state.id === 'launch') {
    if (state.cart) {
      let maxX = -Infinity;
      for (const p of state.cart.particles) {
        if (p.x > maxX) maxX = p.x;
      }
      const dist = Math.max(0, (maxX - state.launchStartX) / 50);
      state.launchDistance = dist;
      if (dist > state.bestDistance) state.bestDistance = dist;
    }
  }
}

/** Small helper: the world coordinates of the mouse, through the camera. */
export function screenToWorld(camera, sx, sy) {
  return {
    x: (sx - camera.x) / camera.zoom,
    y: (sy - camera.y) / camera.zoom,
  };
}
