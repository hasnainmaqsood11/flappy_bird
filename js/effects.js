/**
 * effects.js
 * Pooled particles, screen shake and flash for game feel.
 */

const MAX_PARTICLES = 420;

// People who ask for less motion get gentler shake and flashes and no zoom.
const calm = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

export class Effects {
  constructor() {
    this.particles = [];
    this.pool = [];
    this.shake = 0;
    this.flash = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeDirX = 1;
    this.shakeDirY = 1;
    this.shakeTime = 0;
    // Impact feel: a short freeze, a zoom towards the hit and a coloured
    // glow around the screen edges.
    this.hitStop = 0;
    this.zoom = 0;
    this.zoomX = 0;
    this.zoomY = 0;
    this.flashColor = '255, 255, 255';
    this.vignette = 0;
    this.vignetteColor = '255, 40, 60';
  }

  get calm() {
    return calm.matches;
  }

  reset() {
    while (this.particles.length) this.pool.push(this.particles.pop());
    this.shake = 0;
    this.flash = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitStop = 0;
    this.zoom = 0;
    this.vignette = 0;
  }

  /** Starts a shake; dirX/dirY weight it sideways or up and down. */
  addShake(amount, dirX = 1, dirY = 1) {
    const a = this.calm ? amount * 0.25 : amount;
    if (a < this.shake) return;
    this.shake = a;
    this.shakeDirX = dirX;
    this.shakeDirY = dirY;
    this.shakeTime = Math.random() * 10;
  }

  punch(x, y, amount) {
    if (this.calm) return;
    this.zoom = Math.max(this.zoom, amount);
    this.zoomX = x;
    this.zoomY = y;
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

  /**
   * The bird hits a pipe or the ground. (hx, hy) is the contact point;
   * nx/ny point away from what was hit, so sparks fly back from it.
   */
  crash(x, y, { hx = x, hy = y, nx = 0, ny = -1, colors: skinColors } = {}) {
    const colors = skinColors || ['#ffd23f', '#f59e0b', '#fff6b0', '#ffffff'];
    for (let i = 0; i < 26; i++) {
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
    // Hot sparks shooting back from the contact point.
    const base = Math.atan2(ny, nx);
    for (let i = 0; i < 16; i++) {
      const a = base + (Math.random() - 0.5) * 2.2;
      const v = 260 + Math.random() * 380;
      this.emit({
        x: hx, y: hy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity: 520,
        drag: 2.4,
        life: 0.28 + Math.random() * 0.3,
        size: 1.6 + Math.random() * 1.8,
        color: i % 3 ? '#fff3a0' : '#ff9a3c',
        type: 'spark',
      });
    }
    // Impact star and a double shockwave.
    this.emit({ x: hx, y: hy, life: 0.22, size: 26, grow: 90, color: '#ffffff', type: 'impact', rotation: Math.random() * Math.PI });
    this.ring(hx, hy, 'rgba(255,255,255,0.95)', 10, 300);
    this.ring(hx, hy, 'rgba(255,150,60,0.8)', 6, 190);

    this.addShake(18, Math.abs(nx) > 0.5 ? 1.4 : 0.6, Math.abs(ny) > 0.5 ? 1.4 : 0.6);
    this.punch(hx, hy, 0.07);
    this.flash = this.calm ? 0.25 : 0.55;
    this.flashColor = '255, 255, 255';
    this.vignette = 1;
    this.vignetteColor = '255, 40, 60';
    this.hitStop = 0.09;
  }

  /** Gold sparkle and glow when the player beats their best mid-run. */
  record(x, y) {
    const colors = ['#ffd23f', '#fff3a0', '#ffffff', '#ff9a3c'];
    this.burst(x, y, colors, 30, 320);
    this.ring(x, y, 'rgba(255,215,64,0.95)', 16, 320);
    this.ring(x, y, 'rgba(255,255,255,0.9)', 8, 220);
    this.vignette = Math.max(this.vignette, 0.75);
    this.vignetteColor = '255, 200, 40';
    this.punch(x, y, 0.035);
  }

  /** Confetti cannons from both bottom corners, for a new record. */
  cannons(width, height) {
    const colors = ['#ff3d5a', '#ffd23f', '#4fc23f', '#5ccbf4', '#b06cff', '#ffffff'];
    for (let side = 0; side < 2; side++) {
      const x = side ? width + 10 : -10;
      for (let i = 0; i < 40; i++) {
        const angle = side ? Math.PI + 0.5 + Math.random() * 0.7 : -0.5 - Math.random() * 0.7;
        const v = 520 + Math.random() * 420;
        this.emit({
          x, y: height * 0.8,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          gravity: 420,
          drag: 1.1,
          life: 2 + Math.random() * 1.2,
          size: 3 + Math.random() * 3,
          color: colors[i % colors.length],
          type: 'confetti',
          rotation: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 16,
        });
      }
    }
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
    this.addShake(10, 0.5, 1.5);
    this.punch(x, y, 0.03);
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
      // Smooth, quickly fading wobble rather than random jitter.
      this.shake = Math.max(0, this.shake - dt * (16 + this.shake * 2.6));
      this.shakeTime += dt;
      const t = this.shakeTime * 38;
      this.shakeX = Math.sin(t) * this.shake * 0.5 * this.shakeDirX;
      this.shakeY = Math.cos(t * 1.31) * this.shake * 0.5 * this.shakeDirY;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    this.flash = Math.max(0, this.flash - dt * 6);
    this.vignette = Math.max(0, this.vignette - dt * 1.4);
    this.zoom = Math.max(0, this.zoom - dt * (0.05 + this.zoom * 5));
  }

  /**
   * The edge glow, drawn once per colour and screen shape into a small
   * canvas and stretched over the screen: far cheaper than a full-screen
   * gradient every frame.
   */
  vignetteImage(w, h) {
    const key = `${this.vignetteColor}|${Math.round((w / h) * 100)}`;
    this.vignetteCache = this.vignetteCache || new Map();
    let img = this.vignetteCache.get(key);
    if (!img) {
      const cw = 160;
      const ch = Math.max(1, Math.round((cw * h) / w));
      img = document.createElement('canvas');
      img.width = cw;
      img.height = ch;
      const c = img.getContext('2d');
      const g = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.32, cw / 2, ch / 2, Math.hypot(cw, ch) * 0.58);
      g.addColorStop(0, `rgba(${this.vignetteColor}, 0)`);
      g.addColorStop(1, `rgba(${this.vignetteColor}, 1)`);
      c.fillStyle = g;
      c.fillRect(0, 0, cw, ch);
      this.vignetteCache.set(key, img);
    }
    return img;
  }

  /** Zooms the world slightly towards the last impact. */
  applyZoom(ctx) {
    if (this.zoom <= 0.0005) return;
    const s = 1 + this.zoom;
    ctx.translate(this.zoomX, this.zoomY);
    ctx.scale(s, s);
    ctx.translate(-this.zoomX, -this.zoomY);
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
      } else if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else if (p.type === 'impact') {
        const t = p.life / p.maxLife;
        ctx.globalAlpha = t;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const r = k % 2 ? p.size * 0.38 : p.size;
          const a = (k / 16) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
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
    if (this.vignette > 0.01) {
      ctx.globalAlpha = Math.min(1, this.vignette) * (this.calm ? 0.35 : 0.55);
      ctx.drawImage(this.vignetteImage(w, h), 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (this.flash <= 0) return;
    ctx.fillStyle = `rgba(${this.flashColor}, ${this.flash * 0.7})`;
    ctx.fillRect(0, 0, w, h);
  }
}
