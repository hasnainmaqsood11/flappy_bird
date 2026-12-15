/**
 * player.js
 * The bird: physics, animation and rendering for every skin.
 */

import { PHYSICS, BIRD } from './config.js';
import { SKINS } from './skins.js';

const SPIN_TIME = 0.5;
const OUTLINE = '#3b2412';

export class Bird {
  constructor() {
    this.gradients = null;
    this.skin = SKINS[0];
    this.scale = 1;
    this.targetScale = 1;
    this.reset(0, 0);
  }

  setSkin(skin) {
    this.skin = skin;
    this.gradients = null;
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.baseY = y;
    this.vy = 0;
    this.rotation = 0;
    this.wingPhase = 0;
    this.flapBoost = 0;
    this.hoverTime = 0;
    this.time = 0;
    this.squash = 0;
    this.spin = 0;
    this.blinkTimer = 2 + Math.random() * 2;
    this.blink = 0;
  }

  get radius() {
    return BIRD.RADIUS;
  }

  get hitRadius() {
    return BIRD.HITBOX_RADIUS;
  }

  flap() {
    this.vy = PHYSICS.FLAP_VELOCITY;
    this.flapBoost = 1;
    this.squash = 1;
  }

  /** A quick spin and bounce, used when a bird is picked on the menu. */
  celebrate() {
    this.spin = SPIN_TIME;
    this.squash = 1;
    this.flapBoost = 1;
  }

  /** Idle bobbing used on the menu and "get ready" screens. */
  hover(dt) {
    this.hoverTime += dt;
    this.y = this.baseY + Math.sin(this.hoverTime * 4.2) * 9;
    this.vy = 0;
    this.rotation += (Math.sin(this.hoverTime * 4.2 + 1.4) * 0.08 - this.rotation) * Math.min(1, dt * 8);
    this.animate(dt, 9);
  }

  update(dt, ceiling) {
    this.vy = Math.min(this.vy + PHYSICS.GRAVITY * dt, PHYSICS.MAX_FALL_SPEED);
    this.y += this.vy * dt;

    if (this.y < ceiling + this.radius) {
      this.y = ceiling + this.radius;
      if (this.vy < 0) this.vy = 0;
    }

    const target = this.vy < 0
      ? -0.42
      : Math.min(1.5, -0.42 + (this.vy / PHYSICS.MAX_FALL_SPEED) * 2.1);
    const rate = this.vy < 0 ? 18 : 5;
    this.rotation += (target - this.rotation) * Math.min(1, dt * rate);

    const wingSpeed = this.vy < 0 ? 26 : Math.max(6, 16 - this.vy / 70);
    this.animate(dt, wingSpeed);
  }

  /** Called while the bird falls after a crash. */
  fall(dt, groundY) {
    this.vy = Math.min(this.vy + PHYSICS.GRAVITY * 1.2 * dt, PHYSICS.MAX_FALL_SPEED * 1.2);
    this.y = Math.min(this.y + this.vy * dt, groundY - this.radius + 3);
    this.rotation += (1.57 - this.rotation) * Math.min(1, dt * 9);
    this.time += dt;
  }

  animate(dt, wingSpeed) {
    this.time += dt;
    this.wingPhase += dt * wingSpeed;
    this.flapBoost = Math.max(0, this.flapBoost - dt * 4);
    this.squash = Math.max(0, this.squash - dt * 6);
    this.spin = Math.max(0, this.spin - dt);
    this.scale += (this.targetScale - this.scale) * Math.min(1, dt * 8);
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 0.14;
      this.blinkTimer = 2.5 + Math.random() * 3;
    }
    this.blink = Math.max(0, this.blink - dt);
  }

  /** World position of the tail, used to emit trail particles. */
  tailPosition() {
    const s = this.scale;
    const c = Math.cos(this.rotation);
    const n = Math.sin(this.rotation);
    return { x: this.x - 24 * c * s, y: this.y - 24 * n * s };
  }

  buildGradients(ctx) {
    const k = this.skin;
    const body = ctx.createRadialGradient(-6, -8, 2, 0, 0, 22);
    body.addColorStop(0, k.body[0]);
    body.addColorStop(0.45, k.body[1]);
    body.addColorStop(1, k.body[2]);

    const belly = ctx.createLinearGradient(0, 2, 0, 16);
    belly.addColorStop(0, k.belly[0]);
    belly.addColorStop(1, k.belly[1]);

    const wing = ctx.createLinearGradient(0, -8, 0, 8);
    wing.addColorStop(0, k.wing[0]);
    wing.addColorStop(1, k.wing[1]);

    const beak = ctx.createLinearGradient(0, -4, 0, 8);
    beak.addColorStop(0, k.beak[0]);
    beak.addColorStop(1, k.beak[1]);

    const flame = ctx.createLinearGradient(0, -18, 0, 4);
    flame.addColorStop(0, '#fff3a0');
    flame.addColorStop(0.45, '#ffb020');
    flame.addColorStop(1, '#e8361c');

    const lens = ctx.createLinearGradient(0, -12, 0, -1);
    lens.addColorStop(0, '#3a4a66');
    lens.addColorStop(1, '#0b0f1a');

    this.gradients = { body, belly, wing, beak, flame, lens };
  }

  draw(ctx, { dead = false } = {}) {
    if (!this.gradients) this.buildGradients(ctx);
    const g = this.gradients;
    const k = this.skin;
    const sx = (1 + this.squash * 0.08) * this.scale;
    const sy = (1 - this.squash * 0.08) * this.scale;
    let spinAngle = 0;
    if (this.spin > 0) {
      const p = 1 - this.spin / SPIN_TIME;
      spinAngle = (1 - Math.pow(1 - p, 3)) * Math.PI * 2;
    }

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation + spinAngle);
    ctx.scale(sx, sy);

    // Soft drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    if (k.accessory === 'flame') this.drawFlameCrest(ctx);

    // Tail feathers
    ctx.fillStyle = k.tail;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, -3);
    ctx.lineTo(-27, -9);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-28, 7);
    ctx.lineTo(-15, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Body
    ctx.fillStyle = g.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 16.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (k.accessory === 'tuft') this.drawTuft(ctx);

    // Belly
    ctx.fillStyle = g.belly;
    ctx.beginPath();
    ctx.ellipse(2, 7, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eye or shades
    if (k.accessory === 'shades') this.drawShades(ctx, dead);
    else this.drawEye(ctx, dead);

    // Cheek blush
    ctx.fillStyle = k.cheek;
    ctx.beginPath();
    ctx.ellipse(6, 4, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Beak (two-part)
    ctx.fillStyle = g.beak;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(14, -1);
    ctx.quadraticCurveTo(28, -1, 27, 3);
    ctx.lineTo(14, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, 4);
    ctx.lineTo(25, 4);
    ctx.quadraticCurveTo(22, 9, 14, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing (animated)
    const flapAngle = dead ? 0.3 : Math.sin(this.wingPhase) * (0.7 + this.flapBoost * 0.35);
    ctx.save();
    ctx.translate(-5, 2);
    ctx.rotate(-flapAngle * 0.9);
    ctx.fillStyle = g.wing;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 11, 6.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  drawEye(ctx, dead) {
    const eyeOpen = dead ? 0 : this.blink > 0 ? 0.15 : 1;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(9, -6, 7.5, 7.5 * Math.max(eyeOpen, 0.15), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    if (dead) {
      ctx.beginPath();
      ctx.moveTo(6, -9); ctx.lineTo(12, -3);
      ctx.moveTo(12, -9); ctx.lineTo(6, -3);
      ctx.stroke();
    } else if (eyeOpen > 0.5) {
      ctx.fillStyle = '#1f1306';
      ctx.beginPath();
      ctx.arc(11, -6, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12.2, -7.4, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawShades(ctx, dead) {
    const g = this.gradients;
    ctx.save();
    if (dead) {
      ctx.translate(9, -3);
      ctx.rotate(0.35);
      ctx.translate(-9, 3);
    }
    // Strap
    ctx.strokeStyle = '#0b0f1a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(1, -7);
    ctx.lineTo(-12, -9);
    ctx.stroke();
    // Lens
    ctx.fillStyle = g.lens;
    ctx.strokeStyle = '#0b0f1a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1, -11);
    ctx.lineTo(19, -11);
    ctx.quadraticCurveTo(19, -1, 11, -1.5);
    ctx.quadraticCurveTo(2, -1, 1, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glint sweeps across now and then
    const glint = (this.time * 0.6) % 1;
    if (glint < 0.35) {
      const gx = 2 + (glint / 0.35) * 17;
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx, -12);
      ctx.lineTo(gx - 5, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(4, -9.5, 6, 1.6);
    ctx.restore();
  }

  drawTuft(ctx) {
    ctx.fillStyle = this.skin.body[2];
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    const sway = Math.sin(this.time * 6) * 0.15;
    for (const [x, len, a] of [[-2, 10, -0.5], [3, 8, -0.15]]) {
      ctx.save();
      ctx.translate(x, -15);
      ctx.rotate(a + sway);
      ctx.beginPath();
      ctx.moveTo(-2.5, 0);
      ctx.quadraticCurveTo(-3, -len, 1, -len - 2);
      ctx.quadraticCurveTo(2, -len / 2, 2.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFlameCrest(ctx) {
    const t = this.time;
    ctx.fillStyle = this.gradients.flame;
    ctx.strokeStyle = '#7a1408';
    ctx.lineWidth = 1.8;
    const spikes = [[-9, 13, -0.55], [-2, 17, -0.25], [5, 13, 0.05]];
    spikes.forEach(([x, h, a], i) => {
      const flicker = 1 + Math.sin(t * 14 + i * 2.1) * 0.12;
      ctx.save();
      ctx.translate(x, -12);
      ctx.rotate(a + Math.sin(t * 9 + i) * 0.08);
      ctx.beginPath();
      ctx.moveTo(-5, 4);
      ctx.quadraticCurveTo(-5, -h * 0.5 * flicker, 1, -h * flicker);
      ctx.quadraticCurveTo(0, -h * 0.4, 5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }
}
