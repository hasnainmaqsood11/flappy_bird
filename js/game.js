/**
 * game.js
 * Entry point: game state machine, main loop, input and layout.
 */

import { IS_ANDROID_APP } from './platform.js';
import { playIntro } from './intro.js';
import { WORLD, difficultyFor, medalFor } from './config.js';

/** World height in wide view: the world is this tall and as wide as the window. */
const WIDE_HEIGHT = 700;
const WIDE_MAX_RATIO = 21 / 9;
/** Seconds of slow motion after a crash. */
const SLOW_MO_TIME = 0.55;
import { Storage } from './storage.js';
import { AudioManager } from './audio.js';
import { Bird } from './player.js';
import { SKINS, skinById, skinIndex } from './skins.js';
import { PipeManager } from './obstacles.js';
import { Background } from './background.js';
import { Effects } from './effects.js';
import { UI } from './ui.js';
import { registerServiceWorker, setupInstallPrompt } from './pwa.js';
import { setupApkDownloads, isUpdateRequired, openUpdateDownload, reportBootOk } from './updates.js';

const STATE = Object.freeze({
  MENU: 'menu',
  READY: 'ready',
  PLAYING: 'playing',
  PAUSED: 'paused',
  RESUMING: 'resuming',
  DYING: 'dying',
  OVER: 'over',
});

const FLAP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const MENU_SCROLL_SPEED = 120;
const COUNTDOWN_STEP = 0.55;
const GAME_OVER_DELAY = 0.65;

function isTextField(el) {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.ui = new UI();
    this.settings = Storage.getSettings();
    this.audio = new AudioManager(this.settings);
    this.bird = new Bird();
    this.skin = skinById(this.settings.skin);
    this.bird.setSkin(this.skin);
    this.trailTimer = 0;
    this.pipes = new PipeManager();
    this.bg = new Background();
    this.fx = new Effects();

    this.width = WORLD.WIDTH;
    this.height = 768;
    this.groundY = this.height - WORLD.GROUND_HEIGHT;
    this.renderScale = 1;

    this.state = STATE.MENU;
    this.pausedFrom = null;
    this.score = 0;
    this.best = Storage.getBest();
    this.level = 1;
    this.diff = difficultyFor(0);
    this.resumeTimer = 0;
    this.countdownShown = null;
    this.overTimer = 0;
    this.overShown = false;
    this.overData = null;
    this.bestAnnounced = false;
    this.lastRank = 0;
    this.modalReturn = 'start';
    this.lastFrame = 0;
    this.needsRender = true;
    this.menuBirdRatio = 0.42;

    this.introActive = Boolean(document.getElementById('intro'));
    // True while the website's landing page covers the game (landing.js).
    this.suspended = false;
    this.slowMo = 0;
    this.fullscreenSupported = !IS_ANDROID_APP && Boolean(
      document.fullscreenEnabled || document.webkitFullscreenEnabled,
    );

    this.bindUI();
    this.bindInput();
    this.bindLifecycle();
    this.syncSettingsUI();

    this.resize();
    this.enterMenu();

    if (new URLSearchParams(location.search).has('debug')) {
      window.__flappy = this;
    }

    // Android back button: returns true when the game handled it,
    // false to let the app close.
    window.flappyBack = () => this.handleBack();
    window.flappyAppPause = () => {
      this.autoPause();
      this.audio.suspend();
    };
    window.flappyAppResume = () => {
      this.lastFrame = 0;
      this.audio.resume();
    };

    // While the splash covers the screen, the canvas is hidden: skip drawing
    // it so the splash animations get the whole frame budget.
    this.introCovering = this.introActive;
    playIntro({ onLeave: () => { this.introCovering = false; this.lastFrame = 0; } }).then(() => {
      this.introActive = false;
      if (this.ui.current === 'start') {
        this.ui.showScreen('start');
        this.ui.animateLogo();
        this.fx.burst(this.bird.x, this.bird.y, this.skin.burst, 18, 180);
        this.bird.celebrate();
      }
    });

    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  /* ================================================================ setup */

  bindUI() {
    const ui = this.ui;
    ui.on('click', () => {
      this.audio.unlock();
      this.audio.click();
    });
    ui.on('play', () => this.startGame());
    ui.on('restart', () => this.startGame());
    ui.on('menu', () => this.enterMenu());
    ui.on('resume', () => this.resume());
    ui.on('toggle-pause', () => this.togglePause());
    ui.on('toggle-sound', () => this.toggleSound());
    ui.on('toggle-music', () => this.toggleMusic());
    ui.on('toggle-fullscreen', () => this.toggleFullscreen());
    ui.on('skin-prev', () => this.changeSkin(-1));
    ui.on('skin-next', () => this.changeSkin(1));
    ui.on('leaderboard', () => this.openModal('leaderboard'));
    ui.on('help', () => this.openModal('help'));
    ui.on('close-modal', () => this.closeModal());
    ui.on('home', () => this.goHome());
    window.addEventListener('flappy:request-home', () => this.goHome());
    window.addEventListener('flappy:resume', () => this.resumeFromHome());
    ui.on('name', (name) => {
      this.settings = Storage.saveSettings({ name });
      this.ui.setStartInfo({ best: this.best, name: this.settings.name });
    });
    ui.on('clear-leaderboard', () => {
      Storage.clearLeaderboard();
      this.lastRank = 0;
      this.ui.renderLeaderboard([], 0);
      this.ui.toast('Leaderboard cleared', { info: true });
    });

    const promptInstall = setupInstallPrompt((available) => ui.setInstallAvailable(available));
    ui.on('install', () => promptInstall());

    setupApkDownloads();

    registerServiceWorker({
      onOfflineReady: () => ui.toast('Ready to play offline ✓', { info: true, duration: 2600 }),
    });
  }

  bindInput() {
    const { canvas } = this;

    // Pointer events cover mouse, touch and pen with a single code path.
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this.handleAction();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Unlock audio on the very first gesture anywhere.
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => {
      if (FLAP_KEYS.has(e.code) && this.isFlightState() && !this.isTyping(e)) e.preventDefault();
    });

    // Stop pull-to-refresh, rubber-banding and pinch-zoom while playing.
    document.addEventListener(
      'touchmove',
      (e) => {
        // The leaderboard list and the landing page scroll; nothing else does.
        if (e.target instanceof Element && e.target.closest('.leaderboard, .landing')) return;
        e.preventDefault();
      },
      { passive: false },
    );
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  }

  bindLifecycle() {
    let resizeFrame = 0;
    const onResize = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => this.resize());
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    // The on-screen keyboard closing restores the full height; re-layout then.
    document.addEventListener('focusout', (e) => {
      if (isTextField(e.target)) setTimeout(onResize, 250);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.autoPause();
        this.audio.suspend();
      } else {
        this.audio.resume();
        this.lastFrame = 0;
      }
    });
    window.addEventListener('blur', () => this.autoPause());

    const onFullscreen = () => {
      this.ui.setFullscreen(this.isFullscreen(), this.fullscreenSupported);
      onResize();
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('webkitfullscreenchange', onFullscreen);
  }

  /** "Back to home" (website): pause a run and hand over to the landing page. */
  goHome() {
    if (this.suspended) return;
    if (this.isFlightState() || this.state === STATE.RESUMING) this.pause();
    if (this.ui.current === 'leaderboard' || this.ui.current === 'help') this.closeModal();
    this.suspended = true;
    this.audio.suspend();
    window.dispatchEvent(new CustomEvent('flappy:home'));
  }

  /** The landing page handed the screen back to the game. */
  resumeFromHome() {
    const wasSuspended = this.suspended;
    this.suspended = false;
    this.lastFrame = 0;
    this.needsRender = true;
    this.audio.resume();
    if (wasSuspended && this.state === STATE.MENU && this.ui.current === 'start') {
      this.ui.showScreen('start');
      this.ui.animateLogo();
      this.bird.celebrate();
    }
  }

  syncSettingsUI() {
    this.ui.setSound(this.settings.muted);
    this.ui.setMusic(this.settings.music);
    this.ui.setFullscreen(false, this.fullscreenSupported);
    this.ui.setStartInfo({ best: this.best, name: this.settings.name });
    this.ui.setSkin(this.skin, skinIndex(this.skin.id));
  }

  changeSkin(direction) {
    if (this.state !== STATE.MENU) return;
    const index = (skinIndex(this.skin.id) + direction + SKINS.length) % SKINS.length;
    this.skin = SKINS[index];
    this.bird.setSkin(this.skin);
    this.bird.celebrate();
    this.settings = Storage.saveSettings({ skin: this.skin.id });
    this.ui.setSkin(this.skin, index, direction);
    this.fx.burst(this.bird.x, this.bird.y, this.skin.burst, 24, 230);
    this.fx.ring(this.bird.x, this.bird.y, 'rgba(255,255,255,0.9)', 24, 120);
    this.audio.unlock();
    this.audio.flap();
  }

  /* =============================================================== layout */

  resize() {
    const vw = Math.max(1, window.innerWidth);
    // Typing a pilot name opens the on-screen keyboard, which shrinks the
    // viewport height. Re-fitting the game to that space made the whole
    // window tiny, so keep the current layout while a text field is focused
    // and only the height went down. The keyboard just covers the bottom.
    if (
      this.layoutSize &&
      isTextField(document.activeElement) &&
      vw === this.layoutSize.w &&
      window.innerHeight < this.layoutSize.h
    ) {
      return;
    }
    this.layoutSize = { w: vw, h: window.innerHeight };
    const landscape = vw > window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const prevGround = this.groundY;
    let cssW;
    let cssH;

    // Wide view: on a landscape screen the world grows sideways and fills
    // the whole window. The bird, pipes and gaps keep their size; only more
    // sky is shown. Very wide windows stop at 21:9.
    const wide = landscape;
    if (wide) {
      const vh = Math.max(1, window.innerHeight);
      this.height = WIDE_HEIGHT;
      this.width = Math.round(Math.min(WIDE_HEIGHT * WIDE_MAX_RATIO, WIDE_HEIGHT * (vw / vh)));
      cssH = Math.floor(vh);
      cssW = Math.min(vw, Math.floor(cssH * (this.width / this.height)));
    } else {
      const vh = Math.max(1, window.innerHeight - (landscape && !this.isFullscreen() ? 24 : 0));
      const minAspect = WORLD.MIN_HEIGHT / WORLD.WIDTH;
      const maxAspect = WORLD.MAX_HEIGHT / WORLD.WIDTH;
      const aspect = vh / vw;
      const target = Math.min(maxAspect, Math.max(minAspect, aspect));
      if (aspect > target) {
        cssW = vw;
        cssH = vw * target;
      } else {
        cssH = vh;
        cssW = vh / target;
      }
      cssW = Math.floor(cssW);
      cssH = Math.floor(cssH);
      this.width = WORLD.WIDTH;
      this.height = Math.round(WORLD.WIDTH * (cssH / cssW));
    }
    this.wide = wide;

    const scale = cssW / this.width;
    this.groundY = this.height - WORLD.GROUND_HEIGHT;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.renderScale = this.canvas.width / this.width;

    this.ui.setLayout({ width: cssW, height: cssH, scale, framed: cssW < vw - 1, compact: this.height < 740, wide });
    this.bg.setSize(this.width, this.height, this.groundY, this.renderScale);
    this.pipes.resize(this.width, this.groundY);

    if (this.state === STATE.MENU) {
      this.placeMenuBird();
    } else if (this.state === STATE.READY) {
      this.bird.baseY = this.groundY * 0.45;
    } else if (prevGround !== this.groundY) {
      // Keep a grounded bird on the ground, and pause an active run so the
      // player is never surprised by a layout change.
      if (this.state === STATE.OVER || this.state === STATE.DYING) {
        this.bird.y = Math.min(this.bird.y, this.groundY - this.bird.radius + 3);
      }
      this.autoPause();
    }
    this.needsRender = true;
  }

  placeMenuBird() {
    const ratio = this.ui.startSpacerCenter();
    if (ratio && ratio > 0.2 && ratio < 0.8) this.menuBirdRatio = ratio;
    this.bird.x = this.width / 2;
    this.bird.baseY = this.height * this.menuBirdRatio;
    this.bird.targetScale = 1.75;
  }

  /* ======================================================== state machine */

  isFlightState() {
    return this.state === STATE.READY || this.state === STATE.PLAYING;
  }

  enterMenu() {
    this.state = STATE.MENU;
    this.pausedFrom = null;
    this.score = 0;
    this.pipes.reset(this.width, this.groundY);
    this.fx.reset();
    this.slowMo = 0;
    this.bird.reset(this.width / 2, this.height * this.menuBirdRatio);
    this.bird.targetScale = 1.75;
    this.ui.setCountdown(null);
    this.ui.setHudVisible(false);
    this.ui.setPauseEnabled(false);
    this.ui.setPaused(false);
    this.ui.setStartInfo({ best: this.best, name: this.settings.name });
    this.ui.showScreen('start');
    this.audio.duck(false);
    requestAnimationFrame(() => this.placeMenuBird());
  }

  startGame() {
    // A newer APK is out: the player must install it before playing again.
    if (isUpdateRequired()) {
      if (this.state !== STATE.MENU) this.enterMenu();
      this.ui.toast('Update required to play', { info: true, duration: 2600 });
      openUpdateDownload();
      return;
    }
    const name = this.ui.getName();
    if (name !== this.settings.name) this.settings = Storage.saveSettings({ name });

    this.state = STATE.READY;
    this.pausedFrom = null;
    this.score = 0;
    this.level = 1;
    this.diff = difficultyFor(0);
    this.bestAnnounced = false;
    this.overShown = false;
    this.pipes.reset(this.width, this.groundY);
    this.fx.reset();
    this.slowMo = 0;
    this.bird.reset(this.width * WORLD.BIRD_X_RATIO, this.groundY * 0.45);
    this.bird.scale = 1.4;
    this.bird.targetScale = 1;
    this.trailTimer = 0;
    this.bg.randomizeTime();

    this.ui.setScore(0);
    this.ui.setLevel(1);
    this.ui.setCountdown(null);
    this.ui.setHudVisible(true);
    this.ui.setPauseEnabled(true);
    this.ui.setPaused(false);
    this.ui.showScreen('ready', { focus: false });
    this.audio.unlock();
    this.audio.duck(false);
  }

  beginFlight() {
    this.state = STATE.PLAYING;
    this.pipes.prime(this.diff, this.bird.x);
    this.ui.showScreen(null, { focus: false });
  }

  handleAction() {
    this.audio.unlock();
    if (this.state === STATE.READY) {
      this.beginFlight();
      this.flap();
    } else if (this.state === STATE.PLAYING) {
      this.flap();
    }
  }

  flap() {
    this.bird.flap();
    this.audio.flap();
    this.fx.flapPuff(this.bird.x, this.bird.y);
  }

  togglePause() {
    if (this.state === STATE.PAUSED) this.resume();
    else this.pause();
  }

  pause() {
    if (![STATE.PLAYING, STATE.READY, STATE.RESUMING].includes(this.state)) return;
    this.pausedFrom = this.state === STATE.READY ? STATE.READY : STATE.PLAYING;
    this.state = STATE.PAUSED;
    this.ui.setCountdown(null);
    this.ui.setPauseScore(this.score);
    this.ui.setPaused(true);
    this.ui.showScreen('pause');
    this.audio.duck(true);
    this.needsRender = true;
  }

  autoPause() {
    if ([STATE.PLAYING, STATE.RESUMING].includes(this.state)) this.pause();
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.ui.setPaused(false);
    this.audio.duck(false);
    this.lastFrame = 0;
    if (this.pausedFrom === STATE.READY) {
      this.state = STATE.READY;
      this.ui.showScreen('ready', { focus: false });
      return;
    }
    this.state = STATE.RESUMING;
    this.resumeTimer = COUNTDOWN_STEP * 3;
    this.countdownShown = null;
    this.ui.showScreen(null, { focus: false });
  }

  addScore(points) {
    this.score += points;
    this.ui.setScore(this.score, true);
    this.audio.score();
    this.fx.scoreBurst(this.bird.x + 18, this.bird.y - 10);
    this.fx.floatText(this.bird.x + 34, this.bird.y - 34, '+1');

    const next = difficultyFor(this.score);
    if (next.level > this.level) {
      this.level = next.level;
      this.ui.setLevel(this.level);
      this.ui.toast(`Level ${this.level}!`);
      this.audio.levelUp();
      this.fx.ring(this.bird.x, this.bird.y, '#fff38a', 20, 260);
      this.fx.ring(this.bird.x, this.bird.y, '#ffffff', 10, 200);
      this.fx.burst(this.bird.x, this.bird.y, this.skin.burst, 20, 260);
    }
    this.diff = next;

    if (!this.bestAnnounced && this.best > 0 && this.score === this.best + 1) {
      this.bestAnnounced = true;
      this.ui.toast('New best!');
      this.fx.record(this.bird.x, this.bird.y);
    }
  }

  crash(kind, pipe = null) {
    if (this.state !== STATE.PLAYING) return;
    this.audio.hit();
    const b = this.bird;
    let hit = { hx: b.x, hy: b.y + b.radius * 0.8, nx: 0, ny: -1 };
    if (pipe) {
      const top = pipe.center - pipe.gap / 2;
      const bottom = pipe.center + pipe.gap / 2;
      if (b.x < pipe.x) hit = { hx: pipe.x - 4, hy: b.y, nx: -1, ny: 0 };
      else if (b.y < pipe.center) hit = { hx: b.x, hy: top, nx: 0, ny: 1 };
      else hit = { hx: b.x, hy: bottom, nx: 0, ny: -1 };
    }
    this.fx.crash(b.x, b.y, { ...hit, colors: [...this.skin.burst, '#ffffff'] });
    this.slowMo = this.fx.calm ? 0 : SLOW_MO_TIME;
    if (navigator.vibrate) navigator.vibrate([45, 35, 80]);
    if (kind === 'pipe') {
      this.state = STATE.DYING;
      this.bird.vy = Math.max(this.bird.vy, 120);
      this.ui.setPauseEnabled(false);
    } else {
      this.land();
    }
  }

  land() {
    this.bird.y = this.groundY - this.bird.radius + 3;
    this.fx.dust(this.bird.x, this.groundY);
    this.gameOver();
  }

  gameOver() {
    this.state = STATE.OVER;
    this.overTimer = GAME_OVER_DELAY;
    this.overShown = false;
    this.ui.setPauseEnabled(false);

    const isNewBest = Storage.submitBest(this.score);
    this.best = Storage.getBest();
    this.lastRank = Storage.addToLeaderboard(this.settings.name, this.score);
    Storage.recordGame(this.score);
    this.overData = {
      score: this.score,
      best: this.best,
      isNewBest: isNewBest && this.score > 0,
      medal: medalFor(this.score),
      rank: this.lastRank,
    };
  }

  showGameOverPanel() {
    this.overShown = true;
    this.ui.setHudVisible(false);
    this.ui.showGameOver(this.overData);
    this.audio.gameOver();
    if (this.overData.isNewBest) {
      this.audio.newBest();
      this.fx.confetti(this.width);
      this.fx.cannons(this.width, this.height);
    }
    this.audio.duck(true);
  }

  openModal(name) {
    if (this.ui.current !== 'leaderboard' && this.ui.current !== 'help') {
      this.modalReturn = this.ui.current || 'start';
    }
    if (name === 'leaderboard') {
      const highlight = this.modalReturn === 'over' ? this.lastRank : 0;
      this.ui.renderLeaderboard(Storage.getLeaderboard(), highlight);
    }
    this.ui.showScreen(name);
  }

  closeModal() {
    this.ui.showScreen(this.modalReturn || 'start');
  }

  /* ============================================================ settings */

  toggleSound() {
    this.settings = Storage.saveSettings({ muted: !this.settings.muted });
    this.audio.setMuted(this.settings.muted);
    this.ui.setSound(this.settings.muted);
    this.ui.toast(this.settings.muted ? 'Sound off' : 'Sound on', { info: true, duration: 900 });
  }

  toggleMusic() {
    this.settings = Storage.saveSettings({ music: !this.settings.music });
    this.audio.unlock();
    this.audio.setMusic(this.settings.music);
    this.ui.setMusic(this.settings.music);
    this.ui.toast(this.settings.music ? 'Music on' : 'Music off', { info: true, duration: 900 });
  }

  isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  toggleFullscreen() {
    if (!this.fullscreenSupported) return;
    const root = document.documentElement;
    if (this.isFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) Promise.resolve(exit.call(document)).catch(() => {});
      return;
    }
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) return;
    Promise.resolve(request.call(root, { navigationUI: 'hide' }))
      .then(() => {
        if (screen.orientation && screen.orientation.lock && matchMedia('(pointer: coarse)').matches) {
          screen.orientation.lock('portrait').catch(() => {});
        }
      })
      .catch(() => this.ui.toast('Fullscreen unavailable', { info: true }));
  }

  /* ============================================================= keyboard */

  isTyping(e) {
    const t = e.target;
    return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
  }

  handleBack() {
    if (this.introActive) return false;
    if (this.ui.current === 'leaderboard' || this.ui.current === 'help') {
      this.closeModal();
      return true;
    }
    switch (this.state) {
      case STATE.PLAYING:
      case STATE.READY:
      case STATE.RESUMING:
        this.pause();
        return true;
      case STATE.PAUSED:
        this.resume();
        return true;
      case STATE.DYING:
        return true;
      case STATE.OVER:
        this.enterMenu();
        return true;
      default:
        return false;
    }
  }

  onKeyDown(e) {
    if (this.introActive || this.suspended) return;
    if (this.isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    const focused = document.activeElement;
    const buttonFocused = focused instanceof HTMLButtonElement;

    if (FLAP_KEYS.has(code)) {
      if (this.isFlightState()) {
        e.preventDefault();
        if (!e.repeat) this.handleAction();
        return;
      }
      if (this.state === STATE.RESUMING) {
        e.preventDefault();
        return;
      }
      if (!buttonFocused && !e.repeat) {
        if (this.state === STATE.MENU && this.ui.current === 'start') {
          e.preventDefault();
          this.startGame();
        } else if (this.state === STATE.OVER && this.overShown && this.ui.current === 'over') {
          e.preventDefault();
          this.startGame();
        }
      }
      return;
    }

    switch (code) {
      case 'KeyP':
      case 'Escape':
        if (this.ui.current === 'leaderboard' || this.ui.current === 'help') {
          e.preventDefault();
          this.closeModal();
        } else if (this.state === STATE.PAUSED) {
          e.preventDefault();
          this.resume();
        } else if ([STATE.PLAYING, STATE.READY, STATE.RESUMING].includes(this.state)) {
          e.preventDefault();
          this.pause();
        }
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        if (this.state === STATE.MENU && this.ui.current === 'start') {
          e.preventDefault();
          this.changeSkin(code === 'ArrowLeft' ? -1 : 1);
        }
        break;
      case 'KeyM':
        this.toggleSound();
        break;
      case 'KeyN':
        this.toggleMusic();
        break;
      case 'KeyF':
        this.toggleFullscreen();
        break;
      case 'Enter':
        if (!buttonFocused && this.state === STATE.OVER && this.overShown && this.ui.current === 'over') {
          e.preventDefault();
          this.startGame();
        }
        break;
      default:
        break;
    }
  }

  /* ================================================================ loop */

  frame(now) {
    requestAnimationFrame(this.frame);
    if (!this.lastFrame) this.lastFrame = now;
    let dt = Math.min((now - this.lastFrame) / 1000, WORLD.MAX_FRAME);
    this.lastFrame = now;

    if (this.introCovering || this.suspended) return;

    if (this.state === STATE.PAUSED) {
      if (this.needsRender) this.render();
      this.needsRender = false;
      return;
    }

    // Impact: hold the frame for a split second, then play out in slow
    // motion that eases back to normal speed.
    if (this.fx.hitStop > 0) {
      this.fx.hitStop -= dt;
      this.render();
      return;
    }
    if (this.slowMo > 0) {
      const p = 1 - this.slowMo / SLOW_MO_TIME;
      this.slowMo = Math.max(0, this.slowMo - dt);
      dt *= 0.35 + 0.65 * p * p;
    }

    // Sub-step physics so the simulation is identical at 30, 60, 120 or 144 Hz.
    const steps = Math.max(1, Math.ceil(dt / WORLD.FIXED_STEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.update(h);
    this.render();
  }

  update(dt) {
    const scrolling = this.state === STATE.MENU || this.state === STATE.READY || this.state === STATE.PLAYING;
    const speed = this.state === STATE.MENU ? MENU_SCROLL_SPEED : this.diff.speed;
    this.bg.update(dt, speed, scrolling);

    switch (this.state) {
      case STATE.MENU:
      case STATE.READY:
        this.bird.hover(dt);
        break;

      case STATE.PLAYING: {
        this.bird.update(dt, 0);
        this.trailTimer -= dt;
        if (this.trailTimer <= 0) {
          this.trailTimer = this.skin.trail === 'puff' ? 0.07 : 0.03;
          const tail = this.bird.tailPosition();
          this.fx.trail(tail.x, tail.y, this.skin.trail);
        }
        const passed = this.pipes.update(dt, this.diff, this.bird.x);
        if (passed) this.addScore(passed);
        const hitPipe = this.pipes.collides(this.bird);
        if (hitPipe) this.crash('pipe', hitPipe);
        else if (this.bird.y + this.bird.hitRadius >= this.groundY) this.crash('ground');
        break;
      }

      case STATE.RESUMING: {
        this.resumeTimer -= dt;
        const shown = Math.ceil(this.resumeTimer / COUNTDOWN_STEP);
        if (this.resumeTimer <= 0) {
          this.state = STATE.PLAYING;
          this.ui.setCountdown(null);
          this.audio.countdown(true);
        } else if (shown !== this.countdownShown) {
          this.countdownShown = shown;
          this.ui.setCountdown(shown);
          this.audio.countdown(false);
        }
        break;
      }

      case STATE.DYING:
        this.bird.fall(dt, this.groundY);
        if (this.bird.y >= this.groundY - this.bird.radius) this.land();
        break;

      case STATE.OVER:
        this.bird.fall(dt, this.groundY);
        if (!this.overShown) {
          this.overTimer -= dt;
          if (this.overTimer <= 0) this.showGameOverPanel();
        }
        break;

      default:
        break;
    }

    this.fx.update(dt);
  }

  render() {
    const { ctx, width, height } = this;
    const dead = this.state === STATE.DYING || this.state === STATE.OVER;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(this.fx.shakeX, this.fx.shakeY);
    this.fx.applyZoom(ctx);
    this.bg.drawSky(ctx);
    this.bg.drawScenery(ctx);
    this.pipes.draw(ctx, this.bg.night);
    this.bg.drawGround(ctx);
    this.fx.draw(ctx);
    this.bird.draw(ctx, { dead });
    ctx.restore();

    this.fx.drawFlash(ctx, width, height);
  }
}

function boot() {
  try {
    new Game();
    // In the app: this version started fine, so keep it (see updates.js).
    reportBootOk();
  } catch (err) {
    console.error('[flappy] Failed to start:', err);
    const app = document.getElementById('app');
    if (app) {
      const msg = document.createElement('div');
      msg.className = 'noscript';
      msg.textContent = 'Sorry, the game could not start in this browser.';
      app.appendChild(msg);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
