/**
 * background.js
 * Parallax scenery with a continuous day → sunset → night → dawn cycle.
 * Static layers are pre-rendered once (day and night versions) to offscreen
 * canvases and cross-faded, so each frame costs only a few drawImage calls.
 */

import { WORLD } from './config.js';

const SKY_KEYS = [
  { t: 0.0, top: [58, 168, 232], bottom: [191, 234, 255], night: 0 },
  { t: 0.38, top: [58, 168, 232], bottom: [191, 234, 255], night: 0 },
  { t: 0.47, top: [91, 75, 154], bottom: [255, 154, 107], night: 0.35 },
  { t: 0.56, top: [10, 15, 46], bottom: [42, 45, 107], night: 1 },
  { t: 0.86, top: [10, 15, 46], bottom: [42, 45, 107], night: 1 },
  { t: 0.94, top: [79, 111, 191], bottom: [255, 196, 154], night: 0.3 },
  { t: 1.0, top: [58, 168, 232], bottom: [191, 234, 255], night: 0 },
];

const NIGHT_TINT = 'rgba(14, 20, 66, 0.5)';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const mixColor = (a, b, t) =>
  `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Builds a day and a night canvas for one tiling layer. */
function buildLayer(tileW, h, scale, drawDay, drawNightExtras) {
  // A whole number of pixels, filled edge to edge, so the tile repeats with
  // no seam.
  const pw = Math.max(1, Math.round(tileW * scale));
  const ph = Math.max(1, Math.round(h * scale));
  const sx = pw / tileW;
  const sy = ph / h;
  const day = createCanvas(pw, ph);
  const dctx = day.getContext('2d');
  dctx.scale(sx, sy);
  drawDay(dctx);

  const night = createCanvas(pw, ph);
  const nctx = night.getContext('2d');
  nctx.drawImage(day, 0, 0);
  nctx.globalCompositeOperation = 'source-atop';
  nctx.fillStyle = NIGHT_TINT;
  nctx.fillRect(0, 0, night.width, night.height);
  nctx.globalCompositeOperation = 'source-over';
  if (drawNightExtras) {
    nctx.save();
    nctx.scale(sx, sy);
    drawNightExtras(nctx);
    nctx.restore();
  }
  return { day, night, tileW, h, pw, ph, patterns: null };
}

export class Background {
  constructor() {
    this.cycle = 0.05;
    this.time = 0;
    this.scale = 0;
    this.width = WORLD.WIDTH;
    this.height = 768;
    this.groundY = 768 - WORLD.GROUND_HEIGHT;
    this.offsets = { city: 0, hills: 0, bushes: 0, ground: 0 };
    this.layers = null;
    this.cloudSprite = null;
    this.clouds = [];
    this.stars = [];
  }

  setSize(width, height, groundY, scale) {
    const sizeChanged = width !== this.width || height !== this.height;
    this.width = width;
    this.height = height;
    this.groundY = groundY;
    const renderScale = Math.min(3, Math.max(1, scale));
    if (!this.layers || Math.abs(renderScale - this.scale) > 0.01) {
      this.scale = renderScale;
      this.buildLayers();
    }
    if (sizeChanged || !this.stars.length) this.buildSkyObjects();
  }

  /** Jumps the cycle so each run gets some day/night variety. */
  randomizeTime() {
    const starts = [0.05, 0.2, 0.42, 0.6, 0.75];
    this.cycle = starts[Math.floor(Math.random() * starts.length)];
  }

  buildSkyObjects() {
    const rand = mulberry32(1337);
    const span = Math.max(1, this.width / WORLD.WIDTH);
    this.stars = Array.from({ length: Math.round(90 * span) }, () => ({
      x: rand() * this.width,
      y: rand() * this.groundY * 0.62,
      r: 0.5 + rand() * 1.4,
      phase: rand() * Math.PI * 2,
      speed: 1 + rand() * 2.5,
    }));
    const cloudCount = Math.round(6 * span);
    this.clouds = Array.from({ length: cloudCount }, (_, i) => ({
      x: (i / cloudCount) * (this.width + 200) - 100 + rand() * 40,
      y: 40 + rand() * this.groundY * 0.4,
      s: 0.55 + rand() * 0.7,
      v: 8 + rand() * 14,
    }));
  }

  buildLayers() {
    const s = this.scale;
    const rand = mulberry32(42);

    // Cloud sprite
    const cw = 150;
    const ch = 70;
    this.cloudSprite = createCanvas(cw * s, ch * s);
    const cctx = this.cloudSprite.getContext('2d');
    cctx.scale(s, s);
    const puffs = [[38, 44, 22], [62, 32, 28], [92, 36, 25], [116, 46, 18], [76, 50, 22], [50, 52, 16], [104, 54, 14]];
    cctx.fillStyle = 'rgba(190, 215, 235, 1)';
    for (const [x, y, r] of puffs) { cctx.beginPath(); cctx.arc(x, y + 4, r, 0, Math.PI * 2); cctx.fill(); }
    cctx.fillStyle = '#ffffff';
    for (const [x, y, r] of puffs) { cctx.beginPath(); cctx.arc(x, y, r, 0, Math.PI * 2); cctx.fill(); }

    // City skyline
    const cityW = 360;
    const cityH = 190;
    const buildings = [];
    let x = 0;
    while (x < cityW) {
      const w = 26 + Math.floor(rand() * 34);
      const h = 60 + Math.floor(rand() * 120);
      buildings.push({ x, w, h, back: rand() < 0.5 });
      x += w - 4 + Math.floor(rand() * 8);
    }
    const windows = [];
    const drawCity = (ctx) => {
      const draw = (b, color, ox) => {
        ctx.fillStyle = color;
        ctx.fillRect(b.x + ox, cityH - b.h, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(b.x + ox, cityH - b.h, b.w, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        for (let wy = cityH - b.h + 10; wy < cityH - 12; wy += 14) {
          for (let wx = b.x + 6; wx < b.x + b.w - 8; wx += 10) {
            ctx.fillRect(wx + ox, wy, 4, 6);
          }
        }
      };
      for (const pass of [true, false]) {
        for (const b of buildings) {
          if (b.back !== pass) continue;
          const color = pass ? '#a9dbe6' : '#8ecbd9';
          draw(b, color, 0);
          if (b.x + b.w > cityW) draw(b, color, -cityW);
        }
      }
    };
    for (const b of buildings) {
      for (let wy = cityH - b.h + 10; wy < cityH - 12; wy += 14) {
        for (let wx = b.x + 6; wx < b.x + b.w - 8; wx += 10) {
          if (rand() < 0.38) windows.push([wx, wy]);
        }
      }
    }
    const drawCityLights = (ctx) => {
      ctx.fillStyle = '#ffd97a';
      ctx.shadowColor = 'rgba(255, 205, 90, 0.9)';
      ctx.shadowBlur = 4;
      for (const [wx, wy] of windows) {
        ctx.fillRect(wx, wy, 4, 6);
        if (wx + 4 > cityW) ctx.fillRect(wx - cityW, wy, 4, 6);
      }
      ctx.shadowBlur = 0;
    };

    // Rolling hills
    const hillsW = 432;
    const hillsH = 140;
    const hillTop = (px) => {
      const k = (Math.PI * 2 * px) / hillsW;
      return hillsH - (58 + 24 * Math.sin(k + 0.5) + 14 * Math.sin(k * 3 + 1.3) + 6 * Math.sin(k * 5 + 2.1));
    };
    const drawHills = (ctx) => {
      const grad = ctx.createLinearGradient(0, 0, 0, hillsH);
      grad.addColorStop(0, '#7fd37a');
      grad.addColorStop(1, '#4aa853');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, hillsH);
      for (let px = 0; px <= hillsW; px += 4) ctx.lineTo(px, hillTop(px));
      ctx.lineTo(hillsW, hillsH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= hillsW; px += 4) {
        const y = hillTop(px) + 2;
        if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      ctx.stroke();
    };

    // Bushes
    const bushW = 300;
    const bushH = 64;
    const puffsB = [];
    for (let bx = 0; bx < bushW; bx += 22 + rand() * 14) puffsB.push([bx, 26 + rand() * 14, 18 + rand() * 12]);
    const drawBushes = (ctx) => {
      const drawPuffs = (color, dy, shrink) => {
        ctx.fillStyle = color;
        for (const [bx, by, r] of puffsB) {
          for (const ox of [-bushW, 0, bushW]) {
            ctx.beginPath();
            ctx.arc(bx + ox, by + dy, r - shrink, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };
      drawPuffs('#3e9a3c', 0, 0);
      drawPuffs('#5cbf4c', 2, 3);
      drawPuffs('rgba(255,255,255,0.15)', -4, 10);
      ctx.fillStyle = '#5cbf4c';
      ctx.fillRect(0, 40, bushW, bushH - 40);
    };

    // Ground
    const groundW = 48;
    const gh = WORLD.GROUND_HEIGHT;
    const drawGround = (ctx) => {
      const dirt = ctx.createLinearGradient(0, 18, 0, gh);
      dirt.addColorStop(0, '#ead99a');
      dirt.addColorStop(1, '#cdb36c');
      ctx.fillStyle = dirt;
      ctx.fillRect(0, 0, groundW, gh);
      ctx.fillStyle = 'rgba(160, 128, 60, 0.25)';
      for (let i = -1; i < 2; i++) {
        ctx.beginPath();
        const ox = i * groundW;
        ctx.moveTo(ox + 0, gh);
        ctx.lineTo(ox + 24, 20);
        ctx.lineTo(ox + 40, 20);
        ctx.lineTo(ox + 16, gh);
        ctx.closePath();
        ctx.fill();
      }
      // grass
      ctx.fillStyle = '#3c8a2c';
      ctx.fillRect(0, 0, groundW, 20);
      ctx.fillStyle = '#79d651';
      ctx.fillRect(0, 2, groundW, 14);
      ctx.fillStyle = '#a6ef79';
      ctx.fillRect(0, 2, groundW, 4);
      ctx.fillStyle = '#5db83d';
      for (let gx = 0; gx < groundW; gx += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, 16);
        ctx.lineTo(gx + 6, 10);
        ctx.lineTo(gx + 12, 16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#b39a55';
      ctx.fillRect(0, 20, groundW, 3);
    };

    this.layers = {
      city: buildLayer(cityW, cityH, s, drawCity, drawCityLights),
      hills: buildLayer(hillsW, hillsH, s, drawHills),
      bushes: buildLayer(bushW, bushH, s, drawBushes),
      ground: buildLayer(groundW, gh, s, drawGround),
    };
  }

  update(dt, speed, scrolling = true) {
    this.time += dt;
    this.cycle = (this.cycle + dt / WORLD.DAY_CYCLE_SECONDS) % 1;
    for (const cloud of this.clouds) {
      cloud.x -= (cloud.v + (scrolling ? speed * 0.06 : 0)) * dt;
      if (cloud.x < -170 * cloud.s) {
        cloud.x = this.width + 20;
        cloud.y = 40 + Math.random() * this.groundY * 0.4;
      }
    }
    if (!scrolling || !this.layers) return;
    const o = this.offsets;
    o.city = (o.city + speed * 0.12 * dt) % this.layers.city.tileW;
    o.hills = (o.hills + speed * 0.28 * dt) % this.layers.hills.tileW;
    o.bushes = (o.bushes + speed * 0.55 * dt) % this.layers.bushes.tileW;
    o.ground = (o.ground + speed * dt) % this.layers.ground.tileW;
  }

  sample() {
    const t = this.cycle;
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      const a = SKY_KEYS[i];
      const b = SKY_KEYS[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t || 1);
        const e = k * k * (3 - 2 * k);
        return { top: mixColor(a.top, b.top, e), bottom: mixColor(a.bottom, b.bottom, e), night: lerp(a.night, b.night, e) };
      }
    }
    const k = SKY_KEYS[0];
    return { top: mixColor(k.top, k.top, 0), bottom: mixColor(k.bottom, k.bottom, 0), night: 0 };
  }

  get night() {
    return this.current ? this.current.night : 0;
  }

  /**
   * Draws a scrolling layer as one repeating pattern at its exact,
   * sub-pixel position: the motion stays even on 60, 90 and 120 Hz screens
   * and there are no seams between tiles.
   */
  drawTiled(ctx, layer, offset, y, night) {
    const { tileW, h, pw, ph } = layer;
    if (!layer.patterns || layer.patterns.ctx !== ctx) {
      layer.patterns = {
        ctx,
        day: ctx.createPattern(layer.day, 'repeat-x'),
        night: ctx.createPattern(layer.night, 'repeat-x'),
      };
    }
    const m = this.tileMatrix || (this.tileMatrix = new DOMMatrix());
    m.a = tileW / pw;
    m.d = h / ph;
    m.e = -offset;
    m.f = y;
    const draw = (pattern) => {
      pattern.setTransform(m);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, y, this.width, h);
    };
    if (night < 1) draw(layer.patterns.day);
    if (night > 0.01) {
      ctx.globalAlpha = night;
      draw(layer.patterns.night);
      ctx.globalAlpha = 1;
    }
  }

  /** Sun and moon glows, drawn once into small canvases instead of a new
   *  radial gradient every frame. */
  glowSprite(name, inner, outer, rgb, alpha) {
    this.glows = this.glows || {};
    const scale = Math.max(1, this.scale || 1);
    const cached = this.glows[name];
    if (cached && cached.scale === scale) return cached.canvas;
    const size = Math.ceil(outer * 2 * scale);
    const canvas = createCanvas(size, size);
    const c = canvas.getContext('2d');
    const r = size / 2;
    const g = c.createRadialGradient(r, r, (inner / outer) * r, r, r, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    this.glows[name] = { scale, canvas };
    return canvas;
  }

  drawSky(ctx) {
    const sky = this.sample();
    this.current = sky;
    // The sky colours change slowly: build the gradient only when they do.
    const skyKey = `${sky.top}|${sky.bottom}|${this.groundY}`;
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey;
      this.skyGrad = ctx.createLinearGradient(0, 0, 0, this.groundY);
      this.skyGrad.addColorStop(0, sky.top);
      this.skyGrad.addColorStop(1, sky.bottom);
    }
    ctx.fillStyle = this.skyGrad;
    ctx.fillRect(0, 0, this.width, this.groundY + 2);

    // Stars
    if (sky.night > 0.05) {
      ctx.fillStyle = '#ffffff';
      for (const s of this.stars) {
        const tw = 0.55 + 0.45 * Math.sin(this.time * s.speed + s.phase);
        ctx.globalAlpha = sky.night * tw;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Sun and moon travel on an arc.
    const arc = (p) => ({
      x: lerp(-40, this.width + 40, p),
      y: this.groundY * 0.58 - Math.sin(p * Math.PI) * this.groundY * 0.45,
    });
    const sunP = ((this.cycle + 0.08) % 1) / 0.6;
    if (sunP >= 0 && sunP <= 1) {
      const { x, y } = arc(sunP);
      ctx.drawImage(this.glowSprite('sun', 10, 80, '255, 244, 180', 0.65), x - 80, y - 80, 160, 160);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    const moonP = (this.cycle - 0.46) / 0.5;
    if (moonP >= 0 && moonP <= 1) {
      const { x, y } = arc(moonP);
      ctx.drawImage(this.glowSprite('moon', 8, 70, '200, 215, 255', 0.4), x - 70, y - 70, 140, 140);
      ctx.fillStyle = '#eef2ff';
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160, 170, 210, 0.45)';
      ctx.beginPath();
      ctx.arc(x - 6, y - 4, 4, 0, Math.PI * 2);
      ctx.arc(x + 6, y + 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clouds
    if (this.cloudSprite) {
      ctx.globalAlpha = 0.95 - sky.night * 0.7;
      for (const c of this.clouds) ctx.drawImage(this.cloudSprite, c.x, c.y, 150 * c.s, 70 * c.s);
      ctx.globalAlpha = 1;
    }
  }

  drawScenery(ctx) {
    if (!this.layers) return;
    const n = this.night;
    const { city, hills, bushes } = this.layers;
    this.drawTiled(ctx, city, this.offsets.city, this.groundY - city.h + 6, n);
    this.drawTiled(ctx, hills, this.offsets.hills, this.groundY - hills.h + 4, n);
    this.drawTiled(ctx, bushes, this.offsets.bushes, this.groundY - bushes.h + 22, n);
  }

  drawGround(ctx) {
    if (!this.layers) return;
    this.drawTiled(ctx, this.layers.ground, this.offsets.ground, this.groundY, this.night);
  }
}
