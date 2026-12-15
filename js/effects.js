/**
 * effects.js
 * Pooled particles, screen shake and flash for game feel.
 */

const MAX_PARTICLES = 360;

export class Effects {
  constructor() {
    this.particles = [];
    this.pool = [];
    this.shake = 0;
    this.flash = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  reset() {
    while (this.particles.length) this.pool.push(this.particles.pop());
    this.shake = 0;
    this.flash = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  emit(props) {
    if (this.particles.length >= MAX_PARTICLES) return;
    const p = this.pool.pop() || {};
    p.x = props.x;
    p.y = props.y;
    p.vx = props.vx ?? 0;
    p.vy = props.vy ?? 0;
    p.gravity = props.gravity ?? 0;
    p.drag = props.drag ?? 0;
    p.life = props.life;
    p.maxLife = props.life;
    p.size = props.size;
    p.color = props.color;
    p.type = props.type || 'circle';
    p.rotation = props.rotation ?? 0;
    p.spin = props.spin ?? 0;
    p.grow = props.grow ?? 0;
    p.text = props.text ?? '';
    p.stroke = props.stroke ?? null;
    this.particles.push(p);
  }

  flapPuff(x, y) {
    for (let i = 0; i < 5; i++) {
      this.emit({
        x: x - 14,
        y: y + 4,
        vx: -60 - Math.random() * 80,
        vy: 40 + Math.random() * 80,
        drag: 2.5,
        life: 0.35 + Math.random() * 0.2,
        size: 2.5 + Math.random() * 3,
        color: 'rgba(255,255,255,0.85)',
      });
    }
  }

  /** Per-skin trail behind the bird while flying. */
  trail(x, y, type) {
    if (type === 'ember') {
      this.emit({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: -40 - Math.random() * 50,
        vy: -30 - Math.random() * 50,
        drag: 1.5,
        life: 0.35 + Math.random() * 0.25,
        size: 1.8 + Math.random() * 2.6,
        color: Math.random() < 0.5 ? '#ffb020' : '#ff5a3c',
      });
    } else if (type === 'ice') {
      this.emit({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: -50 - Math.random() * 40,
        vy: (Math.random() - 0.5) * 30,
        drag: 1.2,
        life: 0.4 + Math.random() * 0.3,
        size: 1.6 + Math.random() * 2,
        color: Math.random() < 0.5 ? '#ffffff' : '#a5e8ff',
        type: 'star',
        spin: (Math.random() - 0.5) * 8,
      });
    } else {
      this.emit({
        x, y,
        vx: -60 - Math.random() * 40,
        vy: (Math.random() - 0.5) * 20,
        drag: 2,
        life: 0.3 + Math.random() * 0.2,
        size: 1.5 + Math.random() * 2,
        color: 'rgba(255,255,255,0.7)',
      });
    }
  }

  /** Colourful pop around the bird (skin pick, level up). */
  burst(x, y, colors, count = 22, speed = 220) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const v = speed * (0.5 + Math.random() * 0.6);
      this.emit({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 3.2,
        life: 0.5 + Math.random() * 0.35,
        size: 2 + Math.random() * 3,
        color: colors[i % colors.length],
        type: i % 2 ? 'star' : 'circle',
        spin: (Math.random() - 0.5) * 12,
      });
    }
  }

  ring(x, y, color, size = 18, grow = 140) {
    this.emit({ x, y, life: 0.55, size, grow, color, stroke: color, type: 'ring' });
  }

  floatText(x, y, text, color = '#ffffff') {
    this.emit({ x, y, vy: -70, drag: 1.4, life: 0.8, size: 22, text, color, type: 'text' });
  }

  confetti(width) {
    const colors = ['#ff3d5a', '#ffd23f', '#4fc23f', '#5ccbf4', '#b06cff', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      this.emit({
        x: Math.random() * width,
        y: -20 - Math.random() * 160,
        vx: (Math.random() - 0.5) * 80,
        vy: 80 + Math.random() * 120,
        gravity: 160,
        drag: 0.6,
        life: 2.2 + Math.random() * 1.2,
        size: 3 + Math.random() * 3,
        color: colors[i % colors.length],
        type: 'confetti',
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 16,
      });
    }
  }

  scoreBurst(x, y) {
    const colors = ['#fff38a', '#ffd23f', '#ffffff', '#8ef0ff'];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const speed = 90 + Math.random() * 90;
      this.emit({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 3,
        life: 0.45 + Math.random() * 0.25,
        size: 2 + Math.random() * 2.5,
        color: colors[i % colors.length],
        type: 'star',
        spin: (Math.random() - 0.5) * 10,
      });
    }
  }

  crash(x, y) {
    const colors = ['#ffd23f', '#f59e0b', '#fff6b0', '#ffffff'];
    for (let i = 0; i < 18; i++) {
      this.emit({
        x, y,
        vx: (Math.random() - 0.5) * 360,
        vy: -60 - Math.random() * 260,
        gravity: 700,
        drag: 0.8,
        life: 0.7 + Math.random() * 0.6,
        size: 4 + Math.random() * 4,
        color: colors[i % colors.length],
        type: 'feather',
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 14,
      });
    }
    this.shake = 14;
    this.flash = 1;
  }

  dust(x, y) {
    for (let i = 0; i < 10; i++) {
      this.emit({
        x: x + (Math.random() - 0.5) * 20,
        y,
        vx: (Math.random() - 0.5) * 160,
        vy: -30 - Math.random() * 70,
        gravity: 260,
        drag: 2,
        life: 0.5 + Math.random() * 0.3,
        size: 3 + Math.random() * 4,
        color: 'rgba(214, 190, 120, 0.9)',
      });
    }
    this.shake = Math.max(this.shake, 8);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool.push(p);
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
      if (p.grow) p.size += p.grow * dt;
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 40);
      this.shakeX = (Math.random() - 0.5) * this.shake;
      this.shakeY = (Math.random() - 0.5) * this.shake;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
  }

  draw(ctx) {
    for (const p of this.particles) {
      const alpha = Math.min(1, p.life / p.maxLife * 1.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.type === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'ring') {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = 4 * (p.life / p.maxLife) + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'text') {
        const t = 1 - p.life / p.maxLife;
        const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.6 : 1.2 - Math.min(0.2, (t - 0.15));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(pop, pop);
        ctx.font = `400 ${p.size}px "Lilita One", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#2a1a0b';
        ctx.strokeText(p.text, 0, 0);
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      } else if (p.type === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.abs(Math.cos(p.rotation * 1.7)) * 0.8 + 0.2);
        ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        if (p.type === 'feather') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const s = p.size;
          ctx.fillRect(-s, -s * 0.3, s * 2, s * 0.6);
          ctx.fillRect(-s * 0.3, -s, s * 0.6, s * 2);
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFlash(ctx, w, h) {
    if (this.flash <= 0) return;
    ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.75})`;
    ctx.fillRect(0, 0, w, h);
  }
}
