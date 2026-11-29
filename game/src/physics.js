// Tumbleworks physics: a small verlet point-and-constraint engine written for
// this game. No external physics library is used. Particles carry position and
// previous position (velocity is implicit); constraints hold shapes together
// and can snap under strain, which is what makes structures collapse.

export const GRAVITY = 1500; // px per second squared, downward
export const STEP = 1 / 60; // fixed simulation step

let nextParticleId = 1;

/** One simulated point: a circle with a radius and an inverse mass. */
export class Particle {
  constructor(x, y, radius, invMass) {
    this.id = nextParticleId++;
    this.x = x;
    this.y = y;
    this.ox = x;
    this.oy = y;
    this.r = radius;
    this.invMass = invMass;
    this.fixed = false;
    this.box = false; // true for a crate's particles: box-box contact uses SAT
  }

  /** Nudge the particle, keeping its previous position in step so velocity stays sane. */
  move(dx, dy) {
    this.x += dx;
    this.y += dy;
    this.ox += dx;
    this.oy += dy;
  }
}

/**
 * A distance link between two particles.
 * type 'rod' pulls and pushes, 'rope' only pulls, 'spring' pulls and pushes
 * softly toward its rest length. breakStrain (e.g. 1.5) snaps the link when
 * it is stretched past that multiple of its rest length; 0 means unbreakable.
 */
export class Constraint {
  constructor(a, b, type, rest, stiff, breakStrain) {
    this.a = a;
    this.b = b;
    this.type = type;
    this.rest = rest;
    this.stiff = stiff;
    this.breakStrain = breakStrain || 0;
    this.broken = false;
  }
}

/** A static line the particles collide with: ground, platforms, ramps. */
export class Segment {
  constructor(x1, y1, x2, y2, kind) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.kind = kind || 'ground';
  }
}

/** A static circle obstacle (a boulder, a peg). */
export class Peg {
  constructor(x, y, r) {
    this.x = x;
    this.y = y;
    this.r = r;
  }
}

/**
 * The world: particles, constraints, static geometry, and the transient
 * effects (dust, flashes, shards) the renderer draws. Parts group particles
 * into the things the player builds; the world does not know about tools.
 */
export class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.particles = [];
    this.constraints = [];
    this.segments = [];
    this.pegs = [];
    this.parts = [];
    this.dust = [];
    this.flashes = [];
    this.shards = [];
    this.wind = 0; // px/s^2, set by the game; 0 means calm air
    this.windOn = false;
    this.time = 0;
    this.events = []; // { kind: 'thud'|'crack'|'pop'|'land', x, y, power }
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addPart(part) {
    this.parts.push(part);
    return part;
  }

  removePart(part) {
    const dead = new Set(part.particles);
    this.particles = this.particles.filter((p) => !dead.has(p));
    this.constraints = this.constraints.filter(
      (c) => !dead.has(c.a) && !dead.has(c.b),
    );
    this.parts = this.parts.filter((p) => p !== part);
  }

  clearDynamic() {
    this.particles = [];
    this.constraints = [];
    this.parts = [];
    this.dust = [];
    this.flashes = [];
    this.shards = [];
  }

  puff(x, y, count, color, spread, up) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * (spread || 60);
      this.dust.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (up || 20),
        life: 0.5 + Math.random() * 0.5,
        max: 1,
        size: 2 + Math.random() * 4,
        color: color || '#cbb89a',
      });
    }
  }

  flash(x, y, color, size) {
    this.flashes.push({ x, y, color: color || '#ffd76a', size: size || 40, life: 0.35, max: 0.35 });
  }

  shardBurst(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 80 + Math.random() * 260;
      this.shards.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 120,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        len: 4 + Math.random() * 10,
        life: 0.7 + Math.random() * 0.4,
        max: 1.1,
        color: color || '#8a6b45',
      });
    }
  }

  /** Advance the simulation by one fixed step. */
  step() {
    this.time += STEP;
    const dt2 = STEP * STEP;
    const windAccel = this.windOn
      ? this.wind * (0.6 + 0.4 * Math.sin(this.time * 1.7))
      : 0;

    // Integrate: verlet, with gravity, wind and a touch of air drag.
    for (const p of this.particles) {
      if (p.fixed || p.invMass === 0) continue;
      const vx = (p.x - p.ox) * 0.995;
      const vy = (p.y - p.oy) * 0.995;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + windAccel * dt2 * 0.6;
      p.y += vy + GRAVITY * dt2;
    }

    // Relax constraints several times so stacks stay stiff.
    for (let iter = 0; iter < 8; iter++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        if (c.type === 'rope' && dist <= c.rest) continue;
        const diff = (dist - c.rest) / dist;
        const k = c.type === 'spring' ? c.stiff * 0.35 : c.stiff;
        const wa = c.a.invMass;
        const wb = c.b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const fa = (wa / sum) * k;
        const fb = (wb / sum) * k;
        const ox = dx * diff;
        const oy = dy * diff;
        if (!c.a.fixed) { c.a.x += ox * fa; c.a.y += oy * fa; }
        if (!c.b.fixed) { c.b.x -= ox * fb; c.b.y -= oy * fb; }
      }
    }

    // Break over-strained links, with a crack and some shards.
    for (const c of this.constraints) {
      if (c.broken || !c.breakStrain) continue;
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > c.rest * c.breakStrain) {
        c.broken = true;
        const mx = (c.a.x + c.b.x) / 2;
        const my = (c.a.y + c.b.y) / 2;
        this.shardBurst(mx, my, 5, '#7d5c33');
        this.events.push({ kind: 'crack', x: mx, y: my, power: 0.7 });
      }
    }
    if (this.constraints.some((c) => c.broken)) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }

    // Collisions: particles against static segments, pegs and each other.
    this.collideSegments();
    this.collideBoxEdges();
    this.collideBoxes();
    this.collidePegs();
    this.collideParticles();
    this.collideBounds();
    this.dampBoxSpin();

    // Age the transient effects.
    for (const d of this.dust) {
      d.life -= STEP;
      d.x += d.vx * STEP;
      d.y += d.vy * STEP;
      d.vy += 300 * STEP;
    }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const f of this.flashes) f.life -= STEP;
    this.flashes = this.flashes.filter((f) => f.life > 0);
    for (const s of this.shards) {
      s.life -= STEP;
      s.x += s.vx * STEP;
      s.y += s.vy * STEP;
      s.vy += 900 * STEP;
      s.rot += s.vr * STEP;
    }
    this.shards = this.shards.filter((s) => s.life > 0);
  }

  collideSegments() {
    for (const p of this.particles) {
      if (p.fixed || p.invMass === 0) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len = Math.hypot(dx, dy) || 0.0001;
        const len2 = dx * dx + dy * dy || 0.0001;
        const nx = -dy / len;
        const ny = dx / len;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        const px = p.x - cx;
        const py = p.y - cy;
        const dist = Math.hypot(px, py);
        if (dist < p.r && dist > 0.0001) {
          const ux = px / dist;
          const uy = py / dist;
          const push = p.r - dist;
          p.x += ux * push;
          p.y += uy * push;
          // Kill some of the velocity into the surface: a soft landing.
          // Crates get no bounce at all: a bounce under a stack is what
          // tips the bottom crate and starts a tumble.
          const vx = p.x - p.ox;
          const vy = p.y - p.oy;
          const vn = vx * ux + vy * uy;
          if (vn < 0) {
            const impact = -vn;
            const rest = p.box ? 1.0 : 1.35;
            p.ox = p.x - (vx - ux * vn * rest) * 0.92;
            p.oy = p.y - (vy - uy * vn * rest) * 0.92;
            if (impact > 260 && s.kind === 'ground') {
              this.events.push({ kind: 'thud', x: p.x, y: p.y, power: Math.min(1, impact / 900) });
              if (impact > 480) this.puff(p.x, p.y + p.r * 0.6, 4, '#cbb89a', 70, 10);
            }
          }
          continue;
        }
        if (dist <= 0.0001) {
          p.y -= p.r;
          continue;
        }
        // Swept test: a fast particle can jump clean over a thin segment in
        // one step, ending up on the far side with no contact. If its path
        // crossed the segment's line inside the segment's span, snap it back
        // to the side it came from.
        const prevSide = (p.ox - s.x1) * nx + (p.oy - s.y1) * ny;
        const nowSide = (p.x - s.x1) * nx + (p.y - s.y1) * ny;
        if (prevSide === 0 || nowSide === 0 || Math.sign(prevSide) === Math.sign(nowSide)) continue;
        const f = prevSide / (prevSide - nowSide);
        const crossX = p.ox + (p.x - p.ox) * f;
        const crossY = p.oy + (p.y - p.oy) * f;
        const span = ((crossX - s.x1) * dx + (crossY - s.y1) * dy) / len2;
        if (span < -0.05 || span > 1.05) continue;
        const side = Math.sign(prevSide);
        const vx0 = p.x - p.ox;
        const vy0 = p.y - p.oy;
        const vn0 = vx0 * nx + vy0 * ny;
        p.x = crossX + nx * side * p.r;
        p.y = crossY + ny * side * p.r;
        const tx = vx0 - nx * vn0;
        const ty = vy0 - ny * vn0;
        const vn1 = p.box ? 0 : -vn0 * 0.3;
        p.ox = p.x - (tx * 0.92 + nx * vn1);
        p.oy = p.y - (ty * 0.92 + ny * vn1);
        if (Math.abs(vn0) > 260 && s.kind === 'ground') {
          this.events.push({ kind: 'thud', x: p.x, y: p.y, power: Math.min(1, Math.abs(vn0) / 900) });
          if (Math.abs(vn0) > 480) this.puff(p.x, p.y + p.r * 0.6, 4, '#cbb89a', 70, 10);
        }
      }
    }
  }

  /**
   * Box edges against static segments: a tilted box rests on an edge, and
   * only its corners are particles, so an edge can dip under a thin segment
   * while both corners stay clear of it. Push the whole box out along the
   * segment's normal until its deepest corner sits a radius above the line.
   */
  collideBoxEdges() {
    for (const part of this.parts) {
      if (part.kind !== 'box' && part.kind !== 'target') continue;
      const corners = part.particles.slice(0, 4);
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len = Math.hypot(dx, dy) || 0.0001;
        const nx = -dy / len;
        const ny = dx / len;
        // Skip when the box does not overlap the segment's span.
        const spanOf = (p) => ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / (len * len);
        const spans = corners.map(spanOf);
        if (Math.max(...spans) < -0.05 || Math.min(...spans) > 1.05) continue;
        let deepest = -Infinity;
        for (const p of corners) {
          const d = (p.x - s.x1) * nx + (p.y - s.y1) * ny;
          if (d > deepest) deepest = d;
        }
        // Rest position: the deepest corner sits one radius above the line.
        const penetration = deepest + 4;
        if (penetration <= 0 || deepest > 60) continue;
        for (const p of part.particles) {
          p.x -= nx * penetration;
          p.y -= ny * penetration;
          p.ox -= nx * penetration * 0.5;
          p.oy -= ny * penetration * 0.5;
        }
      }
    }
  }

  /**
   * Crate against crate, by separating-axis test on the two quads: two
   * crates resting flat push straight apart along the smallest overlap,
   * which is what makes a stack stand instead of wedging itself apart on
   * round corners. Crate particles are left out of collideParticles, so
   * this pass owns every box-box contact.
   */
  collideBoxes() {
    const boxes = this.parts.filter((p) => p.kind === 'box' || p.kind === 'target');
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ca = a.particles.slice(0, 4);
        const cb = b.particles.slice(0, 4);
        const axes = [];
        for (const corners of [ca, cb]) {
          for (let e = 0; e < 2; e++) {
            const p = corners[e];
            const q = corners[(e + 1) % 4];
            const ex = q.x - p.x;
            const ey = q.y - p.y;
            const len = Math.hypot(ex, ey) || 0.0001;
            axes.push({ x: -ey / len, y: ex / len });
          }
        }
        let mtv = null;
        let mtvOverlap = Infinity;
        for (const axis of axes) {
          let minA = Infinity, maxA = -Infinity;
          let minB = Infinity, maxB = -Infinity;
          for (const p of ca) {
            const d = p.x * axis.x + p.y * axis.y;
            if (d < minA) minA = d;
            if (d > maxA) maxA = d;
          }
          for (const p of cb) {
            const d = p.x * axis.x + p.y * axis.y;
            if (d < minB) minB = d;
            if (d > maxB) maxB = d;
          }
          const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
          if (overlap < mtvOverlap) {
            mtvOverlap = overlap;
            mtv = axis;
          }
        }
        if (!mtv || mtvOverlap <= -4) continue;
        // Push apart along the smallest overlap, A one way, B the other.
        // The previous positions move by the same push, so the correction
        // adds no velocity of its own; the damping below owns the bounce.
        // When the boxes only just touch (overlap near zero) there is no
        // push, but the damping still runs: without it a stack slides on
        // frictionless point contacts and walks itself apart.
        const acx = (ca[0].x + ca[2].x) / 2;
        const acy = (ca[0].y + ca[2].y) / 2;
        const bcx = (cb[0].x + cb[2].x) / 2;
        const bcy = (cb[0].y + cb[2].y) / 2;
        const sign = (bcx - acx) * mtv.x + (bcy - acy) * mtv.y >= 0 ? 1 : -1;
        const push = mtvOverlap > 0 ? mtvOverlap / 2 : 0;
        const px = mtv.x * sign * push;
        const py = mtv.y * sign * push;
        for (const p of a.particles) {
          p.x -= px; p.y -= py;
          p.ox -= px; p.oy -= py;
        }
        for (const p of b.particles) {
          p.x += px; p.y += py;
          p.ox += px; p.oy += py;
        }
        // Damp the contact: half the approaching normal velocity goes, and
        // a quarter of the sliding (tangential) relative velocity, so a
        // stack settles instead of sliding apart.
        const ux = mtv.x * sign;
        const uy = mtv.y * sign;
        const meanVel = (corners) => {
          let vx = 0, vy = 0;
          for (const p of corners) { vx += p.x - p.ox; vy += p.y - p.oy; }
          return { x: vx / 4, y: vy / 4 };
        };
        const va = meanVel(ca);
        const vb = meanVel(cb);
        const rvx = vb.x - va.x;
        const rvy = vb.y - va.y;
        const rvn = rvx * ux + rvy * uy;
        const rtx = rvx - ux * rvn;
        const rty = rvy - uy * rvn;
        const d = rvn < 0 ? -rvn * 0.25 : 0;
        for (const p of a.particles) {
          p.ox += ux * d - rtx * 0.25;
          p.oy += uy * d - rty * 0.25;
        }
        for (const p of b.particles) {
          p.ox -= ux * d - rtx * 0.25;
          p.oy -= uy * d - rty * 0.25;
        }
      }
    }
  }

  /**
   * Settle crates: when a crate is barely travelling, pull each of its
   * particles' velocity toward the crate's mean velocity, which drains spin
   * and shudder without touching how the crate travels. A stack's worst
   * enemy is a slow spin building up from tiny contact asymmetries; this
   * keeps it from ever starting. A crate flying through the air keeps its
   * spin: the gate is on speed, not on being a crate.
   */
  dampBoxSpin() {
    for (const part of this.parts) {
      if (part.kind !== 'box' && part.kind !== 'target') continue;
      const ps = part.particles;
      let mvx = 0, mvy = 0;
      for (const p of ps) { mvx += p.x - p.ox; mvy += p.y - p.oy; }
      mvx /= ps.length;
      mvy /= ps.length;
      if (Math.hypot(mvx, mvy) > 6) continue;
      for (const p of ps) {
        const vx = p.x - p.ox;
        const vy = p.y - p.oy;
        p.ox += (vx - mvx) * 0.2;
        p.oy += (vy - mvy) * 0.2;
      }
    }
  }

  collidePegs() {
    for (const p of this.particles) {
      if (p.fixed || p.invMass === 0) continue;
      for (const peg of this.pegs) {
        const dx = p.x - peg.x;
        const dy = p.y - peg.y;
        const dist = Math.hypot(dx, dy);
        const min = p.r + peg.r;
        if (dist < min && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.x = peg.x + nx * min;
          p.y = peg.y + ny * min;
        }
      }
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        // Crate against crate is solved by collideBoxes; point contacts
        // between them would only wedge a stack apart.
        if (a.box && b.box) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (min - dist) / 2;
        const wa = a.invMass;
        const wb = b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const ka = wa / sum;
        const kb = wb / sum;
        if (!a.fixed) { a.x -= nx * overlap * 2 * ka; a.y -= ny * overlap * 2 * ka; }
        if (!b.fixed) { b.x += nx * overlap * 2 * kb; b.y += ny * overlap * 2 * kb; }
      }
    }
  }

  collideBounds() {
    for (const p of this.particles) {
      if (p.fixed || p.invMass === 0) continue;
      if (p.x < p.r) { p.x = p.r; p.ox = p.x + (p.x - p.ox) * 0.5; }
      if (p.x > this.width - p.r) { p.x = this.width - p.r; p.ox = p.x + (p.x - p.ox) * 0.5; }
      if (p.y > this.height - p.r) {
        p.y = this.height - p.r;
        p.oy = p.y + (p.y - p.oy) * 0.4;
      }
    }
  }
}

/** Fresh ids for parts the player builds. */
let nextPartIdCounter = 1;
export function nextPartId() {
  return nextPartIdCounter++;
}
