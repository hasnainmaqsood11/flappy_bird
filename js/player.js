/**
 * player.js
 * The bird: physics, animation and rendering.
 */

import { PHYSICS, BIRD } from './config.js';

export class Bird {
  constructor() {
    this.gradients = null;
    this.reset(0, 0);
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
    this.squash = 0;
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
  }

  animate(dt, wingSpeed) {
    this.wingPhase += dt * wingSpeed;
    this.flapBoost = Math.max(0, this.flapBoost - dt * 4);
    this.squash = Math.max(0, this.squash - dt * 6);
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 0.14;
      this.blinkTimer = 2.5 + Math.random() * 3;
    }
    this.blink = Math.max(0, this.blink - dt);
  }

  buildGradients(ctx) {
    const body = ctx.createRadialGradient(-6, -8, 2, 0, 0, 22);
    body.addColorStop(0, '#fff6b0');
    body.addColorStop(0.45, '#ffd23f');
    body.addColorStop(1, '#f59e0b');

    const belly = ctx.createLinearGradient(0, 2, 0, 16);
    belly.addColorStop(0, '#fff8dc');
    belly.addColorStop(1, '#ffe6a3');

    const wing = ctx.createLinearGradient(0, -8, 0, 8);
    wing.addColorStop(0, '#fffbeb');
    wing.addColorStop(1, '#fcd34d');

    const beak = ctx.createLinearGradient(0, -4, 0, 8);
    beak.addColorStop(0, '#ff8a3d');
    beak.addColorStop(1, '#e8501a');

    this.gradients = { body, belly, wing, beak };
  }

  draw(ctx, { dead = false } = {}) {
    if (!this.gradients) this.buildGradients(ctx);
    const g = this.gradients;
    const sx = 1 + this.squash * 0.08;
    const sy = 1 - this.squash * 0.08;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.scale(sx, sy);

    // Soft drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail feathers
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#3b2412';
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

    // Belly
    ctx.fillStyle = g.belly;
    ctx.beginPath();
    ctx.ellipse(2, 7, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    const eyeOpen = dead ? 0 : this.blink > 0 ? 0.15 : 1;
    ctx.fillStyle = '#ffffff';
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

    // Cheek blush
    ctx.fillStyle = 'rgba(255, 105, 97, 0.45)';
    ctx.beginPath();
    ctx.ellipse(6, 4, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Beak (two-part)
    ctx.fillStyle = g.beak;
    ctx.strokeStyle = '#3b2412';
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
}
