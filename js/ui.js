/**
 * ui.js
 * DOM overlay management: screens, HUD, toasts, leaderboard, game-over panel.
 * Game logic never touches the DOM directly; it goes through this class.
 */

const SCREEN_IDS = {
  start: 'screen-start',
  ready: 'screen-ready',
  pause: 'screen-pause',
  over: 'screen-over',
  leaderboard: 'screen-leaderboard',
  help: 'screen-help',
};

const PRIMARY_ACTION = {
  start: 'btn-play',
  pause: 'btn-resume',
  over: 'btn-restart',
  leaderboard: 'btn-close-leaderboard',
  help: 'btn-close-help',
};

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.app = $('app');
    this.handlers = new Map();
    this.screens = {};
    for (const [name, id] of Object.entries(SCREEN_IDS)) this.screens[name] = $(id);
    this.current = null;
    this.toastTimer = null;
    this.countUpFrame = null;
    this.clearArmed = false;
    this.clearTimer = null;

    this.el = {
      hud: $('hud'),
      score: $('hud-score'),
      level: $('hud-level'),
      pause: $('btn-pause'),
      sound: $('btn-sound'),
      music: $('btn-music'),
      fullscreen: $('btn-fullscreen'),
      toast: $('toast'),
      countdown: $('countdown'),
      startBest: $('start-best'),
      name: $('player-name'),
      install: $('btn-install'),
      pauseScore: $('pause-score'),
      overScore: $('over-score'),
      overBest: $('over-best'),
      badgeNew: $('badge-new'),
      medal: $('medal'),
      medalLabel: $('medal-label'),
      rankLine: $('rank-line'),
      lbList: $('leaderboard-list'),
      lbEmpty: $('leaderboard-empty'),
      lbClear: $('btn-clear-leaderboard'),
      skinLabel: document.querySelector('.skin-label'),
      skinName: $('skin-name'),
      skinTagline: $('skin-tagline'),
      skinDots: $('skin-dots'),
      logo: document.querySelector('.logo-title'),
    };

    this.bindButtons();
    for (const screen of Object.values(this.screens)) this.setInert(screen, true);
  }

  /* ------------------------------------------------------------- events */

  on(event, handler) {
    this.handlers.set(event, handler);
  }

  emit(event, payload) {
    const fn = this.handlers.get(event);
    if (fn) fn(payload);
  }

  bindButtons() {
    const map = {
      'btn-play': 'play',
      'btn-open-leaderboard': 'leaderboard',
      'btn-open-help': 'help',
      'btn-install': 'install',
      'btn-resume': 'resume',
      'btn-pause-restart': 'restart',
      'btn-pause-menu': 'menu',
      'btn-restart': 'restart',
      'btn-over-menu': 'menu',
      'btn-over-leaderboard': 'leaderboard',
      'btn-close-leaderboard': 'close-modal',
      'btn-close-help': 'close-modal',
      'btn-pause': 'toggle-pause',
      'btn-sound': 'toggle-sound',
      'btn-music': 'toggle-music',
      'btn-fullscreen': 'toggle-fullscreen',
      'btn-home': 'home',
      'btn-skin-prev': 'skin-prev',
      'btn-skin-next': 'skin-next',
    };
    for (const [id, event] of Object.entries(map)) {
      const btn = $(id);
      if (!btn) continue;
      // Stop pointer events reaching the canvas so a button press never flaps.
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.emit('click');
        this.emit(event);
        // HUD buttons should not keep focus, or Space would re-trigger them.
        if (btn.classList.contains('icon-btn') && e.detail > 0) btn.blur();
      });
    }

    this.el.lbClear.addEventListener('click', () => this.handleClearClick());

    this.el.name.addEventListener('change', () => this.emit('name', this.el.name.value));
    this.el.name.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.emit('name', this.el.name.value);
        this.emit('play');
      }
    });
  }

  handleClearClick() {
    if (!this.clearArmed) {
      this.clearArmed = true;
      this.el.lbClear.textContent = 'Tap to confirm';
      this.el.lbClear.classList.add('btn-danger');
      clearTimeout(this.clearTimer);
      this.clearTimer = setTimeout(() => this.disarmClear(), 3000);
      return;
    }
    this.disarmClear();
    this.emit('clear-leaderboard');
  }

  disarmClear() {
    this.clearArmed = false;
    clearTimeout(this.clearTimer);
    this.el.lbClear.textContent = 'Clear';
    this.el.lbClear.classList.remove('btn-danger');
  }

  /* ------------------------------------------------------------ layout */

  setLayout({ width, height, scale, framed, compact, wide = false }) {
    const s = this.app.style;
    s.width = `${width}px`;
    s.height = `${height}px`;
    s.fontSize = `${16 * scale}px`;
    this.app.classList.toggle('is-framed', framed);
    this.app.classList.toggle('is-compact', compact);
    this.app.classList.toggle('is-wide', wide);
  }

  /** Returns the vertical centre of the empty area on the start screen. */
  startSpacerCenter() {
    const spacer = this.screens.start.querySelector('.skin-stage') || this.screens.start.querySelector('.start-spacer');
    if (!spacer) return null;
    const appRect = this.app.getBoundingClientRect();
    const r = spacer.getBoundingClientRect();
    if (!r.height) return null;
    return (r.top + r.height / 2 - appRect.top) / appRect.height;
  }

  /* ----------------------------------------------------------- screens */

  setInert(el, inert) {
    if (inert) {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    }
  }

  showScreen(name, { focus = true } = {}) {
    for (const [key, el] of Object.entries(this.screens)) {
      const active = key === name;
      el.classList.toggle('is-active', active);
      this.setInert(el, !active);
    }
    this.current = name;
    if (name !== 'leaderboard') this.disarmClear();

    const focusId = PRIMARY_ACTION[name];
    if (focus && focusId) {
      const target = $(focusId);
      // Wait a frame so the element is visible and focusable.
      requestAnimationFrame(() => target && target.focus({ preventScroll: true }));
    } else if (!focusId && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  /* --------------------------------------------------------------- HUD */

  setHudVisible(visible) {
    this.el.hud.classList.toggle('is-visible', visible);
  }

  setScore(score, pop = false) {
    this.el.score.textContent = String(score);
    if (pop) {
      this.el.score.classList.remove('is-pop');
      void this.el.score.offsetWidth;
      this.el.score.classList.add('is-pop');
    }
  }

  setLevel(level) {
    this.el.level.textContent = `Level ${level}`;
  }

  setPauseEnabled(enabled) {
    this.el.pause.classList.toggle('is-disabled', !enabled);
    this.el.pause.tabIndex = enabled ? 0 : -1;
  }

  setPaused(paused) {
    this.el.pause.classList.toggle('is-paused', paused);
    const label = paused ? 'Resume (P)' : 'Pause (P)';
    this.el.pause.setAttribute('aria-label', label);
    this.el.pause.title = label;
  }

  setSound(muted) {
    this.el.sound.setAttribute('aria-pressed', String(!muted));
    this.el.sound.setAttribute('aria-label', muted ? 'Unmute sound (M)' : 'Mute sound (M)');
  }

  setMusic(enabled) {
    this.el.music.setAttribute('aria-pressed', String(enabled));
    this.el.music.setAttribute('aria-label', enabled ? 'Turn music off (N)' : 'Turn music on (N)');
  }

  setFullscreen(active, supported) {
    this.el.fullscreen.hidden = !supported;
    this.el.fullscreen.setAttribute('aria-pressed', String(active));
  }

  setInstallAvailable(available) {
    this.el.install.hidden = !available;
  }

  setStartInfo({ best, name }) {
    this.el.startBest.textContent = String(best);
    if (document.activeElement !== this.el.name) this.el.name.value = name;
  }

  getName() {
    return this.el.name.value;
  }

  setPauseScore(score) {
    this.el.pauseScore.textContent = String(score);
  }

  /* ------------------------------------------------------ toast + count */

  toast(text, { info = false, duration = 1400 } = {}) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.toggle('is-info', info);
    t.classList.remove('is-visible');
    void t.offsetWidth;
    t.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('is-visible'), duration);
  }

  setCountdown(value) {
    const c = this.el.countdown;
    c.textContent = value === null ? '' : String(value);
    c.classList.remove('is-tick');
    if (value !== null) {
      void c.offsetWidth;
      c.classList.add('is-tick');
    }
  }

  /* -------------------------------------------------------------- skins */

  setSkin(skin, index, direction = 0) {
    const { skinLabel, skinName, skinTagline, skinDots } = this.el;
    skinName.textContent = skin.name;
    skinTagline.textContent = skin.tagline;
    [...skinDots.children].forEach((dot, i) => dot.classList.toggle('is-active', i === index));
    skinLabel.classList.remove('is-swap-next', 'is-swap-prev');
    if (direction) {
      void skinLabel.offsetWidth;
      skinLabel.classList.add(direction > 0 ? 'is-swap-next' : 'is-swap-prev');
    }
  }

  /** Bounces the logo in (used once after the intro). */
  animateLogo() {
    const logo = this.el.logo;
    if (!logo) return;
    logo.classList.remove('is-entering');
    void logo.offsetWidth;
    logo.classList.add('is-entering');
  }

  /* --------------------------------------------------------- game over */

  showGameOver({ score, best, isNewBest, medal, rank }) {
    const { overScore, overBest, badgeNew, medal: medalEl, medalLabel, rankLine } = this.el;
    overBest.textContent = String(best);
    badgeNew.hidden = !isNewBest;
    medalEl.dataset.medal = medal ? medal.id : 'none';
    medalEl.classList.remove('is-awarded');
    void medalEl.offsetWidth;
    if (medal) medalEl.classList.add('is-awarded');
    medalLabel.textContent = medal ? `${medal.label} medal` : 'No medal';
    medalEl.setAttribute('role', 'img');
    medalEl.setAttribute('aria-label', medal ? `${medal.label} medal` : 'No medal');

    if (rank === 1 && score > 0) rankLine.textContent = '🏆 Top of the leaderboard!';
    else if (rank > 0) rankLine.textContent = `You placed #${rank} on the leaderboard`;
    else if (!medal) rankLine.textContent = `Reach 10 points for a bronze medal`;
    else rankLine.textContent = '';

    this.showScreen('over');
    this.countUp(overScore, score);
  }

  countUp(el, target) {
    cancelAnimationFrame(this.countUpFrame);
    const duration = Math.min(900, 250 + target * 20);
    const start = performance.now() + 250;
    el.textContent = '0';
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) this.countUpFrame = requestAnimationFrame(tick);
    };
    this.countUpFrame = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------- leaderboard */

  renderLeaderboard(entries, highlightRank = 0) {
    const list = this.el.lbList;
    list.replaceChildren();
    const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
    entries.forEach((entry, i) => {
      const li = document.createElement('li');
      if (i + 1 === highlightRank) li.classList.add('is-highlight');

      const rank = document.createElement('span');
      rank.className = 'lb-rank';
      rank.textContent = String(i + 1);

      const name = document.createElement('span');
      name.className = 'lb-name';
      name.textContent = entry.name;
      const date = document.createElement('span');
      date.className = 'lb-date';
      date.textContent = fmt.format(new Date(entry.date));
      name.appendChild(date);

      const score = document.createElement('span');
      score.className = 'lb-score';
      score.textContent = String(entry.score);

      li.append(rank, name, score);
      list.appendChild(li);
    });
    this.el.lbEmpty.hidden = entries.length > 0;
    this.el.lbClear.hidden = entries.length === 0;
  }
}
