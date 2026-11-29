// Tools for Tumbleworks: the toolbar's definitions and the mouse play that
// places, drags, aims and erases parts on the canvas.

import { screenToWorld } from './world.js';
import { makeBox, makeBall, makeWheel, makeBeam, makeSpring, makeRope, makeBomb, makeWeight } from './parts.js';

export const TOOLS = [
  { id: 'beam', label: 'Balok', key: '1', hint: 'Drag untuk memasang balok kayu' },
  { id: 'box', label: 'Kotak', key: '2', hint: 'Klik untuk menaruh kotak kayu' },
  { id: 'ball', label: 'Bola', key: '3', hint: 'Klik untuk menaruh bola karet' },
  { id: 'wheel', label: 'Roda', key: '4', hint: 'Klik untuk menaruh roda' },
  { id: 'spring', label: 'Pegas', key: '5', hint: 'Drag untuk memasang pegas' },
  { id: 'rope', label: 'Tali', key: '6', hint: 'Drag untuk memasang tali' },
  { id: 'bomb', label: 'Bom', key: '7', hint: 'Klik: bom meledak 1,4 detik lagi' },
  { id: 'weight', label: 'Beban', key: '8', hint: 'Klik untuk menjatuhkan beban 5 ton' },
  { id: 'grab', label: 'Geser', key: '9', hint: 'Drag bagian untuk menggesernya' },
  { id: 'erase', label: 'Hapus', key: '0', hint: 'Klik bagian untuk membuangnya' },
];

/** Find the part whose nearest particle is close to a world point. */
export function partAt(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist || 40;
  for (const part of world.parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y) - p.r;
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
  }
  return best;
}

/** Mouse state machine: place on click, aim on drag, grab and erase. */
export class ToolController {
  constructor(game) {
    this.game = game;
    this.tool = 'beam';
    this.down = false;
    this.start = null; // {x, y} world coords where the drag began
    this.ghost = null;
    this.grabbed = null; // { part, particle }
  }

  setTool(id) {
    this.tool = id;
    this.ghost = null;
    this.grabbed = null;
    this.game.sound.ensure();
    this.game.sound.click();
    this.game.updateToolbar();
  }

  onDown(event) {
    const game = this.game;
    const rect = game.canvas.getBoundingClientRect();
    const w = screenToWorld(game.camera, event.clientX - rect.left, event.clientY - rect.top);
    if (event.button === 2) {
      // Right-click always erases, whatever tool is picked.
      const part = partAt(game.world, w.x, w.y);
      if (part) {
        game.world.removePart(part);
        game.world.puff(w.x, w.y, 6, '#9aa5b1', 60, 10);
        game.sound.click();
      }
      return;
    }
    if (event.button !== 0) return;
    game.sound.ensure();
    this.down = true;
    this.start = w;
    if (this.tool === 'grab') {
      const part = partAt(game.world, w.x, w.y, 60);
      if (part) {
        let nearest = part.particles[0];
        let best = Infinity;
        for (const p of part.particles) {
          const d = Math.hypot(p.x - w.x, p.y - w.y);
          if (d < best) { best = d; nearest = p; }
        }
        this.grabbed = { part, particle: nearest };
      }
      return;
    }
    if (this.tool === 'erase') {
      const part = partAt(game.world, w.x, w.y);
      if (part) {
        game.world.removePart(part);
        game.world.puff(w.x, w.y, 6, '#9aa5b1', 60, 10);
      }
      return;
    }
    if (this.tool === 'beam' || this.tool === 'spring' || this.tool === 'rope') {
      this.ghost = { kind: this.tool, x1: w.x, y1: w.y, x2: w.x, y2: w.y };
    }
  }

  onMove(event) {
    const game = this.game;
    const rect = game.canvas.getBoundingClientRect();
    const w = screenToWorld(game.camera, event.clientX - rect.left, event.clientY - rect.top);
    game.mouseWorld = w;
    if (this.grabbed) {
      const p = this.grabbed.particle;
      p.x = w.x;
      p.y = w.y;
      p.ox = w.x;
      p.oy = w.y;
      return;
    }
    if (this.down && this.ghost && this.start) {
      this.ghost.x2 = w.x;
      this.ghost.y2 = w.y;
    }
  }

  onUp(event) {
    const game = this.game;
    const rect = game.canvas.getBoundingClientRect();
    const w = screenToWorld(game.camera, event.clientX - rect.left, event.clientY - rect.top);
    if (this.grabbed) {
      this.grabbed = null;
      this.down = false;
      return;
    }
    if (!this.down || !this.start) return;
    this.down = false;
    const world = game.world;
    const s = this.start;
    const place = (part) => {
      world.addPart(part);
      world.puff(w.x, w.y, 4, '#cbb89a', 50, 10);
    };
    if (this.ghost) {
      const len = Math.hypot(w.x - s.x, w.y - s.y);
      if (len < 18) { this.ghost = null; return; }
      if (this.tool === 'beam') place(makeBeam(world, s.x, s.y, w.x, w.y));
      else if (this.tool === 'spring') place(makeSpring(world, s.x, s.y, w.x, w.y));
      else if (this.tool === 'rope') place(makeRope(world, s.x, s.y, w.x, w.y));
      this.ghost = null;
      game.sound.click();
      return;
    }
    switch (this.tool) {
      case 'box': place(makeBox(world, w.x, w.y, 48, 0)); break;
      case 'ball': place(makeBall(world, w.x, w.y, 16)); break;
      case 'wheel': place(makeWheel(world, w.x, w.y, 20)); break;
      case 'bomb': place(makeBomb(world, w.x, w.y)); break;
      case 'weight': place(makeWeight(world, w.x, w.y)); break;
      default: break;
    }
    if (this.tool !== 'grab' && this.tool !== 'erase') game.sound.click();
  }
}
