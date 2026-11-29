// Canvas rendering for Tumbleworks: the sky, the ground, every material with
// a painted texture, and the dust, shards and flashes that sell the impact.

import { GROUND_Y, WORLD_WIDTH, WORLD_HEIGHT } from './world.js';

const WOOD_FILL = '#b07d42';
const WOOD_EDGE = '#7d5527';
const METAL_FILL = '#8b98a5';
const METAL_EDGE = '#5b6773';
const RUBBER_FILL = '#3a4048';
const TARGET_RED = '#d23b2e';
const TARGET_WHITE = '#f4ede1';

/** Paint the backdrop: sky, sun, far hills and the workshop floor. */
export function drawBackground(ctx, camera, time) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#8ec9ee');
  sky.addColorStop(0.55, '#cfe8f7');
  sky.addColorStop(1, '#f6e3b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun with a soft halo.
  const sunX = w * 0.82;
  const sunY = h * 0.16;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 90);
  halo.addColorStop(0, 'rgba(255, 236, 160, 0.9)');
  halo.addColorStop(1, 'rgba(255, 236, 160, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Far hills, drifting slowly with the camera for a hint of depth.
  ctx.fillStyle = '#a8c98a';
  ctx.beginPath();
  const off = (camera.x * 0.2) % 400;
  ctx.moveTo(-off, h * 0.72);
  for (let x = -off; x <= w + 400; x += 200) {
    ctx.quadraticCurveTo(x + 100, h * 0.6, x + 200, h * 0.72);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // A few lazy clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 397 + time * 6) % (w + 260)) - 130;
    const cy = 60 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 36, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The ground slab and the static segments, in world space. */
export function drawStatics(ctx, world) {
  ctx.save();
  // Ground: a dirt slab with a grass lip.
  const gy = GROUND_Y;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-100, gy, WORLD_WIDTH + 200, WORLD_HEIGHT - gy + 100);
  ctx.fillStyle = '#5d9b4a';
  ctx.fillRect(-100, gy - 6, WORLD_WIDTH + 200, 16);
  ctx.fillStyle = '#4c8339';
  for (let x = -80; x < WORLD_WIDTH + 80; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, gy - 6);
    ctx.lineTo(x + 8, gy - 20);
    ctx.lineTo(x + 16, gy - 6);
    ctx.closePath();
    ctx.fill();
  }
  // Dirt speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 0; x < WORLD_WIDTH; x += 53) {
    ctx.fillRect(x + ((x * 7) % 31), gy + 26 + ((x * 13) % 40), 5, 4);
  }
  // Platforms and ramps: planks on posts.
  for (const s of world.segments) {
    if (s.kind === 'ground') continue;
    ctx.strokeStyle = s.kind === 'ramp' ? '#8a5f31' : '#6b4a26';
    ctx.lineWidth = s.kind === 'ramp' ? 12 : 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1 - 4);
    ctx.lineTo(s.x2, s.y2 - 4);
    ctx.stroke();
  }
  // Pegs: steel bolts.
  for (const peg of world.pegs) {
    const g = ctx.createRadialGradient(peg.x - 4, peg.y - 4, 2, peg.x, peg.y, peg.r);
    g.addColorStop(0, '#c8d2dc');
    g.addColorStop(1, '#5b6773');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d454e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function woodGrain(ctx, x1, y1, x2, y2, width) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.strokeStyle = 'rgba(90, 55, 20, 0.35)';
  ctx.lineWidth = 1.5;
  for (const off of [-width * 0.22, width * 0.18]) {
    ctx.beginPath();
    ctx.moveTo(x1 + nx * off, y1 + ny * off);
    ctx.lineTo(x2 + nx * off, y2 + ny * off);
    ctx.stroke();
  }
}

/** Draw one part, by kind, in world space. */
export function drawPart(ctx, part) {
  const ps = part.particles;
  if (part.kind === 'cart') {
    // A cart is a composite: draw its body crate and its two wheels.
    drawPart(ctx, part.body);
    for (const wheel of part.wheels) drawPart(ctx, wheel);
    return;
  }
  if (part.kind === 'box' || part.kind === 'target') {
    const [a, b, c, d] = ps;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    if (part.kind === 'target') {
      ctx.fillStyle = TARGET_RED;
      ctx.fill();
      // White centre stripe so targets read at a glance.
      ctx.beginPath();
      ctx.moveTo((a.x + d.x) / 2, (a.y + d.y) / 2);
      ctx.lineTo((b.x + c.x) / 2, (b.y + c.y) / 2);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = TARGET_WHITE;
      ctx.fill();
      ctx.strokeStyle = '#7e1f16';
    } else {
      ctx.fillStyle = WOOD_FILL;
      ctx.fill();
      ctx.strokeStyle = WOOD_EDGE;
      // Grain along the diagonals.
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = 'rgba(90,55,20,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = WOOD_EDGE;
    }
    ctx.lineWidth = 3;
    ctx.stroke();
    // Corner rivets.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const p of ps) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (part.kind === 'target' && part.knocked) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', (a.x + c.x) / 2, (a.y + c.y) / 2 + 7);
    }
    return;
  }

  if (part.kind === 'beam') {
    const [a, b] = ps;
    ctx.strokeStyle = WOOD_FILL;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = WOOD_EDGE;
    ctx.lineWidth = 13;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    woodGrain(ctx, a.x, a.y, b.x, b.y, 13);
    ctx.fillStyle = '#5d3a1a';
    for (const p of ps) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (part.kind === 'ball' || part.kind === 'weight' || part.kind === 'bomb') {
    const p = ps[0];
    const r = part.radius || p.r;
    const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.15, p.x, p.y, r);
    if (part.kind === 'weight') {
      g.addColorStop(0, '#aeb8c2');
      g.addColorStop(1, '#4a545e');
    } else if (part.kind === 'bomb') {
      g.addColorStop(0, '#4a4f55');
      g.addColorStop(1, '#14171a');
    } else {
      g.addColorStop(0, '#5b6a7a');
      g.addColorStop(1, '#232a31');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Shine.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.35, p.y - r * 0.4, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();
    if (part.kind === 'bomb') {
      // Sparking fuse.
      const fuse = part.fuse || 0;
      ctx.strokeStyle = '#e8b64c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.quadraticCurveTo(p.x + 8, p.y - r - 12, p.x + 16, p.y - r - 8);
      ctx.stroke();
      ctx.fillStyle = fuse > 0.5 ? '#ffcf3d' : '#ff5a3d';
      ctx.beginPath();
      ctx.arc(p.x + 16, p.y - r - 8, 4 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fuse.toFixed(1), p.x, p.y + 4);
    }
    if (part.kind === 'weight') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('5t', p.x, p.y + 5);
    }
    return;
  }

  if (part.kind === 'wheel') {
    const hub = ps[0];
    const r = part.radius || 20;
    ctx.fillStyle = RUBBER_FILL;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d2126';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Tread marks.
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + hub.x * 0.001;
      ctx.beginPath();
      ctx.moveTo(hub.x + Math.cos(a) * (r - 3), hub.y + Math.sin(a) * (r - 3));
      ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(hub.x - 3, hub.y - 3, 1, hub.x, hub.y, 8);
    g.addColorStop(0, '#c8d2dc');
    g.addColorStop(1, '#5b6773');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (part.kind === 'spring') {
    const [a, b] = ps;
    ctx.strokeStyle = METAL_FILL;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? 1 : -1) * 9;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = METAL_EDGE;
    for (const p of ps) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (part.kind === 'rope') {
    ctx.strokeStyle = '#a8874f';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
    ctx.stroke();
    return;
  }
}

/** Dust puffs, shards and impact flashes. */
export function drawEffects(ctx, world) {
  for (const d of world.dust) {
    ctx.globalAlpha = Math.max(0, d.life / d.max) * 0.7;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const s of world.shards) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.globalAlpha = Math.max(0, s.life / s.max);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-s.len / 2, 0);
    ctx.lineTo(s.len / 2, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const f of world.flashes) {
    const t = 1 - f.life / f.max;
    ctx.globalAlpha = (1 - t) * 0.8;
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size * (0.4 + t), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The flag line for the tower challenge and the launch ruler. */
export function drawChallengeOverlay(ctx, state) {
  if (!state) return;
  if (state.id === 'tower') {
    ctx.save();
    ctx.strokeStyle = '#d23b2e';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(0, state.flagY);
    ctx.lineTo(WORLD_WIDTH, state.flagY);
    ctx.stroke();
    ctx.setLineDash([]);
    // Flag pole and waving flag at the left.
    ctx.fillStyle = '#5b6773';
    ctx.fillRect(60, state.flagY - 70, 5, 70);
    ctx.fillStyle = '#d23b2e';
    ctx.beginPath();
    ctx.moveTo(65, state.flagY - 70);
    ctx.quadraticCurveTo(95, state.flagY - 62, 65, state.flagY - 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d23b2e';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BENDERA — bangun melewati garis ini!', 120, state.flagY - 46);
    if (state.towerHold > 0 && !state.won) {
      ctx.fillStyle = 'rgba(210, 59, 46, 0.9)';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`Tahan... ${state.towerHold.toFixed(1)} / 5 dtk`, 120, state.flagY - 12);
    }
    ctx.restore();
  }
  if (state.id === 'launch' && state.cart) {
    ctx.save();
    ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Jarak: ${state.launchDistance.toFixed(1)} m   (terbaik ${state.bestDistance.toFixed(1)} m)`, 460, 120);
    // Distance ruler along the ground.
    ctx.strokeStyle = 'rgba(30,41,59,0.5)';
    ctx.lineWidth = 2;
    for (let m = 0; m <= 24; m++) {
      const x = state.launchStartX + m * 50;
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - (m % 5 === 0 ? 22 : 10));
      ctx.lineTo(x, GROUND_Y);
      ctx.stroke();
      if (m % 5 === 0) {
        ctx.fillStyle = 'rgba(30,41,59,0.7)';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${m} m`, x, GROUND_Y + 18);
      }
    }
    ctx.restore();
  }
}

/** The ghost preview while the player drags a beam, spring or rope. */
export function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = ghost.kind === 'rope' ? '#a8874f' : WOOD_FILL;
  ctx.lineWidth = ghost.kind === 'beam' ? 13 : 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(ghost.x1, ghost.y1);
  ctx.lineTo(ghost.x2, ghost.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  const len = Math.round(Math.hypot(ghost.x2 - ghost.x1, ghost.y2 - ghost.y1));
  ctx.fillText(`${len} px`, ghost.x2 + 10, ghost.y2 - 10);
  ctx.restore();
}
