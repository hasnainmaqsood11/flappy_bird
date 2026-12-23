/**
 * obstacles.js
 * Pipe generation, movement, scoring and collision detection.
 */

import { PIPES, WORLD } from './config.js';

/** Circle vs axis-aligned rectangle overlap test. */
export function circleRectOverlap(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export class PipeManager {
  constructor() {
    this.pipes = [];
    this.pool = [];
    this.styles = null;
    this.reset(432, 600);
  }

  reset(worldWidth, playHeight) {
    while (this.pipes.length) this.pool.push(this.pipes.pop());
    this.worldWidth = worldWidth;
    this.playHeight = playHeight;
    this.lastCenter = playHeight / 2;
    this.distanceToNext = 0;
    this.time = 0;
  }

  resize(worldWidth, playHeight) {
    this.worldWidth = worldWidth;
    this.playHeight = playHeight;
  }

  /**
   * Places the first pipe a comfortable distance ahead of the bird: the same
   * distance on every screen, so a wide screen doesn't mean a long wait.
   * Pipes that would already be on a wide screen are placed straight away.
   */
  prime(diff, birdX) {
    const spawnX = this.worldWidth + 10;
    const lead = WORLD.WIDTH * (1.55 - WORLD.BIRD_X_RATIO) + 10;
    let x = birdX + lead;
    if (x >= spawnX) {
      this.distanceToNext = x - spawnX;
      return;
    }
    while (x < spawnX) {
      this.spawn(diff, x);
      x += diff.spacing;
    }
    this.distanceToNext = x - spawnX;
  }

  spawn(diff, x = this.worldWidth + 10) {
    const half = diff.gap / 2;
    const min = PIPES.EDGE_MARGIN + half;
    const max = this.playHeight - PIPES.EDGE_MARGIN - half;
    const lo = Math.max(min, this.lastCenter - diff.maxShift);
    const hi = Math.min(max, this.lastCenter + diff.maxShift);
    const center = lo + Math.random() * Math.max(0, hi - lo);
    this.lastCenter = center;

    const moving = Math.random() < diff.movingChance;
    let amplitude = moving ? diff.movingAmplitude : 0;
    // Keep moving gaps inside the safe zone.
    amplitude = Math.min(amplitude, center - min, max - center);

    const pipe = this.pool.pop() || {};
    pipe.x = x;
    pipe.baseCenter = center;
    pipe.center = center;
    pipe.gap = diff.gap;
    pipe.amplitude = Math.max(0, amplitude);
    pipe.phase = Math.random() * Math.PI * 2;
    pipe.frequency = 1.6 + Math.random() * 0.8;
    pipe.scored = false;
    this.pipes.push(pipe);
  }

  /**
   * Moves pipes and spawns new ones.
   * Returns the number of pipes the bird passed this step.
   */
  update(dt, diff, birdX) {
    this.time += dt;
    const dx = diff.speed * dt;
    let passed = 0;

    for (const pipe of this.pipes) {
      pipe.x -= dx;
      if (pipe.amplitude > 0) {
        pipe.center = pipe.baseCenter + Math.sin(this.time * pipe.frequency + pipe.phase) * pipe.amplitude;
      }
      if (!pipe.scored && pipe.x + PIPES.WIDTH / 2 < birdX) {
        pipe.scored = true;
        passed += 1;
      }
    }

    while (this.pipes.length && this.pipes[0].x + PIPES.WIDTH + PIPES.LIP_OVERHANG < -10) {
      this.pool.push(this.pipes.shift());
    }

    this.distanceToNext -= dx;
    if (this.distanceToNext <= 0) {
      this.spawn(diff);
      this.distanceToNext += diff.spacing;
    }

    return passed;
  }

  /** Returns the pipe the bird collided with, or null. */
  collides(bird) {
    const r = bird.hitRadius;
    const w = PIPES.WIDTH;
    const o = PIPES.LIP_OVERHANG;
    for (const pipe of this.pipes) {
      if (pipe.x - o > bird.x + r || pipe.x + w + o < bird.x - r) continue;
      const top = pipe.center - pipe.gap / 2;
      const bottom = pipe.center + pipe.gap / 2;
      const hit =
        circleRectOverlap(bird.x, bird.y, r, pipe.x, -2000, w, top + 2000 - PIPES.LIP_HEIGHT) ||
        circleRectOverlap(bird.x, bird.y, r, pipe.x - o, top - PIPES.LIP_HEIGHT, w + o * 2, PIPES.LIP_HEIGHT) ||
        circleRectOverlap(bird.x, bird.y, r, pipe.x - o, bottom, w + o * 2, PIPES.LIP_HEIGHT) ||
        circleRectOverlap(bird.x, bird.y, r, pipe.x, bottom + PIPES.LIP_HEIGHT, w, 4000);
      if (hit) return pipe;
    }
    return null;
  }

  buildStyles(ctx) {
    const w = PIPES.WIDTH;
    const o = PIPES.LIP_OVERHANG;
    const body = ctx.createLinearGradient(0, 0, w, 0);
    body.addColorStop(0, '#3f9b2f');
    body.addColorStop(0.12, '#7bd65a');
    body.addColorStop(0.3, '#a8ef7c');
    body.addColorStop(0.55, '#6ccb4a');
    body.addColorStop(1, '#2f7d22');

    const lip = ctx.createLinearGradient(-o, 0, w + o, 0);
    lip.addColorStop(0, '#3f9b2f');
    lip.addColorStop(0.12, '#86e063');
    lip.addColorStop(0.3, '#b9f68f');
    lip.addColorStop(0.55, '#74d250');
    lip.addColorStop(1, '#2c7520');

    this.styles = { body, lip };
  }

  draw(ctx, night = 0) {
    if (!this.styles) this.buildStyles(ctx);
    const w = PIPES.WIDTH;
    const o = PIPES.LIP_OVERHANG;
    const lh = PIPES.LIP_HEIGHT;
    const bottomLimit = this.playHeight + 4;

    for (const pipe of this.pipes) {
      const top = pipe.center - pipe.gap / 2;
      const bottom = pipe.center + pipe.gap / 2;
      ctx.save();
      // Exact (sub-pixel) position: rounding made pipes step unevenly,
      // e.g. 2-1-2 px per frame on 120 Hz screens, which read as judder.
      ctx.translate(pipe.x, 0);

      ctx.strokeStyle = '#1f4d16';
      ctx.lineWidth = 3;

      // Top body + lip
      ctx.fillStyle = this.styles.body;
      ctx.fillRect(0, -4, w, top - lh + 4);
      ctx.strokeRect(0, -4, w, top - lh + 4);
      ctx.fillStyle = this.styles.lip;
      roundRect(ctx, -o, top - lh, w + o * 2, lh, 4);
      ctx.fill();
      ctx.stroke();

      // Bottom lip + body
      const bodyTop = bottom + lh;
      ctx.fillStyle = this.styles.body;
      ctx.fillRect(0, bodyTop, w, Math.max(0, bottomLimit - bodyTop));
      ctx.strokeRect(0, bodyTop, w, Math.max(0, bottomLimit - bodyTop));
      ctx.fillStyle = this.styles.lip;
      roundRect(ctx, -o, bottom, w + o * 2, lh, 4);
      ctx.fill();
      ctx.stroke();

      // Shine highlights
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(10, -4, 5, top - lh + 4);
      ctx.fillRect(10, bodyTop, 5, Math.max(0, bottomLimit - bodyTop));
      ctx.fillRect(6, top - lh + 4, 6, lh - 8);
      ctx.fillRect(6, bottom + 4, 6, lh - 8);

      // Inner shadow under the lips
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(1.5, top - lh - 8, w - 3, 8);
      ctx.fillRect(1.5, bodyTop, w - 3, 8);

      // Night shading keeps pipes consistent with the scenery.
      if (night > 0.01) {
        ctx.fillStyle = `rgba(14, 20, 66, ${0.45 * night})`;
        ctx.fillRect(-1.5, -6, w + 3, top - lh + 7.5);
        ctx.fillRect(-o - 1.5, top - lh - 1.5, w + o * 2 + 3, lh + 3);
        ctx.fillRect(-o - 1.5, bottom - 1.5, w + o * 2 + 3, lh + 3);
        ctx.fillRect(-1.5, bodyTop, w + 3, Math.max(0, bottomLimit - bodyTop));
      }

      // Moving-pipe indicator
      if (pipe.amplitude > 0) {
        ctx.fillStyle = 'rgba(255, 236, 140, 0.9)';
        ctx.beginPath();
        ctx.arc(w / 2, top - lh / 2, 4, 0, Math.PI * 2);
        ctx.moveTo(w / 2 + 4, bottom + lh / 2);
        ctx.arc(w / 2, bottom + lh / 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
