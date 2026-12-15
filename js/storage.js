/**
 * storage.js
 * Safe, namespaced persistence on top of localStorage.
 * Falls back to in-memory storage when localStorage is unavailable
 * (private mode, disabled storage, quota errors).
 */

const PREFIX = 'flappy-premium:';
const LEADERBOARD_SIZE = 10;
const NAME_MAX_LENGTH = 12;
const memory = new Map();

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return memory.has(key) ? memory.get(key) : fallback;
    return JSON.parse(raw);
  } catch {
    return memory.has(key) ? memory.get(key) : fallback;
  }
}

function write(key, value) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function toScore(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function sanitizeName(value) {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX_LENGTH);
  return cleaned || 'Player';
}

const DEFAULT_SETTINGS = Object.freeze({
  muted: false,
  music: true,
  name: 'Player',
  skin: 'sunny',
});

export const Storage = {
  NAME_MAX_LENGTH,

  getBest() {
    return toScore(read('best', 0));
  },

  /** Stores score if it beats the current best. Returns true on a new best. */
  submitBest(score) {
    const s = toScore(score);
    if (s > this.getBest()) {
      write('best', s);
      return true;
    }
    return false;
  },

  getLeaderboard() {
    const list = read('leaderboard', []);
    if (!Array.isArray(list)) return [];
    return list
      .filter((e) => e && typeof e === 'object' && toScore(e.score) > 0)
      .map((e) => ({
        name: sanitizeName(e.name),
        score: toScore(e.score),
        date: Number.isFinite(e.date) ? e.date : Date.now(),
      }))
      .sort((a, b) => b.score - a.score || a.date - b.date)
      .slice(0, LEADERBOARD_SIZE);
  },

  /**
   * Adds a run to the leaderboard.
   * Returns the 1-based rank if it made the board, otherwise 0.
   */
  addToLeaderboard(name, score) {
    const s = toScore(score);
    if (s <= 0) return 0;
    const entry = { name: sanitizeName(name), score: s, date: Date.now() };
    const list = this.getLeaderboard();
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.date - b.date);
    const trimmed = list.slice(0, LEADERBOARD_SIZE);
    const rank = trimmed.indexOf(entry) + 1;
    write('leaderboard', trimmed);
    return rank;
  },

  clearLeaderboard() {
    write('leaderboard', []);
  },

  getSettings() {
    const stored = read('settings', {});
    const merged = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
    return {
      muted: Boolean(merged.muted),
      music: Boolean(merged.music),
      name: sanitizeName(merged.name),
      skin: typeof merged.skin === 'string' ? merged.skin.slice(0, 20) : 'sunny',
    };
  },

  saveSettings(partial) {
    const next = { ...this.getSettings(), ...partial };
    next.name = sanitizeName(next.name);
    write('settings', next);
    return next;
  },

  getStats() {
    const stats = read('stats', {});
    return {
      gamesPlayed: toScore(stats?.gamesPlayed),
      totalScore: toScore(stats?.totalScore),
    };
  },

  recordGame(score) {
    const stats = this.getStats();
    stats.gamesPlayed += 1;
    stats.totalScore += toScore(score);
    write('stats', stats);
    return stats;
  },
};
