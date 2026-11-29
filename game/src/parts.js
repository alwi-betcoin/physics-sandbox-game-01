// Part factories for Tumbleworks: every thing the player can place is built
// here out of the engine's particles and constraints, with a material name
// the renderer uses for its texture. Nothing here reads the network.

import { Particle, Constraint, nextPartId } from './physics.js';

const WOOD = '#b07d42';
const WOOD_DARK = '#8a5f31';
const METAL = '#7f8a96';
const RUBBER = '#33383f';
const ROPE = '#c9a86a';
const RED = '#c0392b';

/** The record every placed thing shares. */
function makePart(kind, material, particles, constraints, extra) {
  return {
    id: nextPartId(),
    kind,
    material,
    particles,
    constraints,
    player: true,
    ...(extra || {}),
  };
}

function boxConstraints(world, pts) {
  const links = [];
  // Ring around all eight points: corners and edge midpoints in order.
  const ring = [0, 4, 1, 5, 2, 6, 3, 7];
  for (let i = 0; i < ring.length; i++) {
    const a = pts[ring[i]];
    const b = pts[ring[(i + 1) % ring.length]];
    const c = new Constraint(a, b, 'rod', Math.hypot(b.x - a.x, b.y - a.y), 1, 1.45);
    world.addConstraint(c);
    links.push(c);
  }
  // Diagonals and the cross: what keeps the box square under load. The
  // diagonals run a little soft so a hard landing compresses the crate
  // instead of kicking it into a spin.
  const inner = [[0, 2, 0.6], [1, 3, 0.6], [4, 6, 1], [5, 7, 1]];
  for (const [i, j, stiff] of inner) {
    const a = pts[i];
    const b = pts[j];
    const c = new Constraint(a, b, 'rod', Math.hypot(b.x - a.x, b.y - a.y), stiff, 1.45);
    world.addConstraint(c);
    links.push(c);
  }
  return links;
}

/**
 * A wooden crate: four corner particles plus four edge midpoints, held
 * square by a ring of links and two diagonals. The midpoints give the box
 * two contact points per edge, so stacks of crates stand instead of
 * balancing on round corners.
 */
export function makeBox(world, cx, cy, size, angle) {
  const h = size / 2;
  const cos = Math.cos(angle || 0);
  const sin = Math.sin(angle || 0);
  const local = [
    [-h, -h, 4], [h, -h, 4], [h, h, 4], [-h, h, 4],
    [0, -h, 3], [h, 0, 3], [0, h, 3], [-h, 0, 3],
  ];
  const pts = local.map(([lx, ly, r]) => {
    const p = new Particle(
      cx + lx * cos - ly * sin,
      cy + lx * sin + ly * cos,
      r, 1,
    );
    p.box = true;
    world.addParticle(p);
    return p;
  });
  const links = boxConstraints(world, pts);
  return makePart('box', 'wood', pts, links, { size, cx, cy });
}

/** A bouncy rubber ball: one particle with a generous radius. */
export function makeBall(world, x, y, radius) {
  const p = new Particle(x, y, radius || 16, 1);
  world.addParticle(p);
  return makePart('ball', 'rubber', [p], [], { radius: radius || 16 });
}

/** A heavy steel weight: a big ball that barely notices being pushed. */
export function makeWeight(world, x, y) {
  const p = new Particle(x, y, 22, 0.18);
  world.addParticle(p);
  return makePart('weight', 'metal', [p], [], { radius: 22 });
}

/**
 * A wheel: a hub with six rim particles, spokes and a rim ring. It rolls,
 * which is what the launch challenge's carts are built from.
 */
export function makeWheel(world, x, y, radius) {
  const r = radius || 20;
  const hub = new Particle(x, y, 6, 0.6);
  world.addParticle(hub);
  const rim = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new Particle(x + Math.cos(a) * r, y + Math.sin(a) * r, 5, 0.6);
    world.addParticle(p);
    rim.push(p);
  }
  const links = [];
  for (let i = 0; i < 6; i++) {
    const spoke = new Constraint(hub, rim[i], 'rod', r, 1, 0);
    world.addConstraint(spoke);
    links.push(spoke);
    const a = rim[i];
    const b = rim[(i + 1) % 6];
    const ring = new Constraint(a, b, 'rod', r, 1, 0);
    world.addConstraint(ring);
    links.push(ring);
  }
  return makePart('wheel', 'rubber', [hub, ...rim], links, { radius: r });
}

/** A beam: two particles joined by one stiff rod, placed by dragging. */
export function makeBeam(world, x1, y1, x2, y2) {
  const a = new Particle(x1, y1, 6, 1);
  const b = new Particle(x2, y2, 6, 1);
  world.addParticle(a);
  world.addParticle(b);
  const len = Math.max(24, Math.hypot(x2 - x1, y2 - y1));
  const c = new Constraint(a, b, 'rod', len, 1, 1.35);
  world.addConstraint(c);
  return makePart('beam', 'wood', [a, b], [c], { length: len });
}

/** A spring: two particles joined by a soft, stretchy link. */
export function makeSpring(world, x1, y1, x2, y2) {
  const a = new Particle(x1, y1, 6, 1);
  const b = new Particle(x2, y2, 6, 1);
  world.addParticle(a);
  world.addParticle(b);
  const len = Math.max(30, Math.hypot(x2 - x1, y2 - y1));
  const c = new Constraint(a, b, 'spring', len, 0.55, 0);
  world.addConstraint(c);
  return makePart('spring', 'metal', [a, b], [c], { length: len });
}

/** A rope: a chain of small particles, hanging loose until pulled taut. */
export function makeRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const count = Math.max(3, Math.min(10, Math.round(len / 22)));
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3.5, 1);
    world.addParticle(p);
    pts.push(p);
  }
  const links = [];
  for (let i = 0; i < count; i++) {
    const c = new Constraint(pts[i], pts[i + 1], 'rope', len / count, 1, 0);
    world.addConstraint(c);
    links.push(c);
  }
  return makePart('rope', 'rope', pts, links, { length: len });
}

/** A small bomb: a ball with a fuse. It detonates on its own timer. */
export function makeBomb(world, x, y) {
  const p = new Particle(x, y, 13, 0.8);
  world.addParticle(p);
  const part = makePart('bomb', 'metal', [p], [], { radius: 13, fuse: 1.4 });
  part.fuse = 1.4;
  return part;
}

/** A target block for the knockdown challenge: red and white, tips easily. */
export function makeTarget(world, cx, cy, size) {
  const part = makeBox(world, cx, cy, size || 34, 0);
  part.kind = 'target';
  part.material = 'target';
  part.player = false;
  part.homeX = cx;
  part.homeY = cy;
  part.knocked = false;
  return part;
}

/** A two-wheeled cart for the launch challenge, with a little plank body. */
export function makeCart(world, x, y) {
  const wheelL = makeWheel(world, x - 34, y, 18);
  const wheelR = makeWheel(world, x + 34, y, 18);
  const body = makeBox(world, x, y - 26, 64, 0);
  body.material = 'wood';
  const links = [];
  const hubL = wheelL.particles[0];
  const hubR = wheelR.particles[0];
  const bodyPts = body.particles;
  for (const [a, b] of [[hubL, bodyPts[3]], [hubL, bodyPts[2]], [hubR, bodyPts[1]], [hubR, bodyPts[2]]]) {
    const c = new Constraint(a, b, 'rod', Math.hypot(b.x - a.x, b.y - a.y), 1, 0);
    world.addConstraint(c);
    links.push(c);
  }
  const cart = {
    id: nextPartId(),
    kind: 'cart',
    material: 'wood',
    particles: [...wheelL.particles, ...wheelR.particles, ...body.particles],
    constraints: [...wheelL.constraints, ...wheelR.constraints, ...body.constraints, ...links],
    player: false,
    wheels: [wheelL, wheelR],
    body,
  };
  return cart;
}

export { WOOD, WOOD_DARK, METAL, RUBBER, ROPE, RED };
