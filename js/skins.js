/**
 * skins.js
 * The three playable birds. Skins are cosmetic only: every bird has the
 * same hitbox and physics, so the choice never changes difficulty.
 */

export const SKINS = Object.freeze([
  {
    id: 'sunny',
    name: 'Sunny',
    tagline: 'The classic flyer',
    body: ['#fff6b0', '#ffd23f', '#f59e0b'],
    belly: ['#fff8dc', '#ffe6a3'],
    wing: ['#fffbeb', '#fcd34d'],
    tail: '#f59e0b',
    beak: ['#ff8a3d', '#e8501a'],
    cheek: 'rgba(255, 105, 97, 0.45)',
    accessory: 'tuft',
    trail: 'puff',
    burst: ['#fff38a', '#ffd23f', '#ffffff', '#ffb347'],
  },
  {
    id: 'blaze',
    name: 'Blaze',
    tagline: 'Born in fire',
    body: ['#ffd9c9', '#ff5a3c', '#b4161b'],
    belly: ['#fff1e0', '#ffc59e'],
    wing: ['#ffe8b8', '#ff8a3d'],
    tail: '#b4161b',
    beak: ['#ffe066', '#f59e0b'],
    cheek: 'rgba(255, 214, 102, 0.55)',
    accessory: 'flame',
    trail: 'ember',
    burst: ['#ffe066', '#ff8a3d', '#ff5a3c', '#fff3c4'],
  },
  {
    id: 'frost',
    name: 'Frost',
    tagline: 'Too cool to fall',
    body: ['#f0fdff', '#5ccbf4', '#1e64c8'],
    belly: ['#ffffff', '#d4f4ff'],
    wing: ['#ffffff', '#a5e8ff'],
    tail: '#1e64c8',
    beak: ['#ffb347', '#f07b1d'],
    cheek: 'rgba(255, 150, 200, 0.45)',
    accessory: 'shades',
    trail: 'ice',
    burst: ['#ffffff', '#a5e8ff', '#5ccbf4', '#d4f4ff'],
  },
]);

export function skinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export function skinIndex(id) {
  return Math.max(0, SKINS.findIndex((s) => s.id === id));
}
