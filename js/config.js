/**
 * config.js
 * Tunable constants. World units are logical pixels; the canvas is scaled
 * to the screen, so physics behave identically on every device.
 */

export const WORLD = Object.freeze({
  WIDTH: 432,
  MIN_HEIGHT: 640,
  MAX_HEIGHT: 940,
  GROUND_HEIGHT: 112,
  BIRD_X_RATIO: 0.3,
  FIXED_STEP: 1 / 120,
  MAX_FRAME: 0.1,
  DAY_CYCLE_SECONDS: 110,
});

export const PHYSICS = Object.freeze({
  GRAVITY: 1650,
  FLAP_VELOCITY: -520,
  MAX_FALL_SPEED: 820,
});

export const BIRD = Object.freeze({
  RADIUS: 17,         // visual radius
  HITBOX_RADIUS: 13,  // forgiving collision radius
});

export const PIPES = Object.freeze({
  WIDTH: 78,
  LIP_HEIGHT: 30,
  LIP_OVERHANG: 5,
  EDGE_MARGIN: 70,
});

/** Difficulty curve, driven by score. */
export function difficultyFor(score) {
  const t = Math.min(score / 40, 1);
  const eased = t * (2 - t);
  return {
    level: 1 + Math.floor(score / 10),
    speed: 165 + 95 * eased,
    gap: 192 - 50 * eased,
    spacing: 255 - 35 * eased,
    maxShift: 150 + 40 * eased,
    movingChance: score >= 15 ? Math.min(0.15 + (score - 15) * 0.02, 0.5) : 0,
    movingAmplitude: 18 + 26 * eased,
  };
}

export const MEDALS = Object.freeze([
  { min: 50, id: 'platinum', label: 'Platinum' },
  { min: 30, id: 'gold', label: 'Gold' },
  { min: 20, id: 'silver', label: 'Silver' },
  { min: 10, id: 'bronze', label: 'Bronze' },
]);

export function medalFor(score) {
  return MEDALS.find((m) => score >= m.min) || null;
}
