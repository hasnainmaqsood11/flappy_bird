/**
 * updates.js
 * Android APK download and required updates.
 *
 * - On the website, the start screen shows a "Download APK" button for
 *   everyone.
 * - Inside the Android app, the game asks GitHub for the latest APK release
 *   as soon as it starts (while the intro plays), whenever it comes back to
 *   the foreground, and every 90 seconds while it is open. If that
 *   release is newer than the installed app, the update is required:
 *     - a notification banner offers the download,
 *     - an "Update now" button stays at the top-left of the menu,
 *     - Play turns into "Update to play": a new run cannot start until the
 *       new APK is installed.
 *   The newest version seen is remembered, so going offline does not skip
 *   the update. If the app has never seen a newer release (for example it
 *   has always been offline), it plays as usual.
 *
 * In-app updates (apps with window.FlappyNative, see GameUpdater.java):
 * the app itself downloads every new version of the game in the
 * background, checks its signature and then asks the player to restart.
 * Only when a build needs newer native code does it download the new APK,
 * still inside the app, and open Android's installer. Nothing goes through
 * the browser. Until the player restarts or installs, Play stays blocked,
 * as before.
 *
 * The CI workflow (.github/workflows/android-apk.yml) publishes every build
 * as the "apk-latest" release, with "Version x.y.z." in its notes. A release
 * only counts once its FlappySky.apk has finished uploading, so the
 * Download button never points at a file that is not there yet.
 */

import { IS_ANDROID_APP } from './platform.js';

const REPO = 'hasnainmaqsood11/flappy_bird';
export const APK_URL = `https://github.com/${REPO}/releases/download/apk-latest/FlappySky.apk`;
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/tags/apk-latest`;
const SEEN_KEY = 'flappy-sky-latest-apk';
const POLL_MS = 90 * 1000; // GitHub allows 60 unauthenticated calls an hour
const RESUME_GAP_MS = 20 * 1000;

const $ = (id) => document.getElementById(id);

const state = {
  current: null,
  required: null, // version label of the required update, or null
  lastCheck: 0,
  checking: false,
  playHtml: null,
};

/** "1.2.104" -> [1, 2, 104]; null if it is not a version. */
function parseVersion(text) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(text || '');
  return m ? m.slice(1).map(Number) : null;
}

function isNewer(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

/** Version of the installed app, from the marker MainActivity adds to the user agent. */
function installedVersion() {
  const m = /\bFlappySkyAndroid\/(\S+)/.exec(navigator.userAgent);
  return m ? parseVersion(m[1]) : null;
}

function readSeen() {
  try {
    return parseVersion(localStorage.getItem(SEEN_KEY));
  } catch {
    return null;
  }
}

function writeSeen(version) {
  try {
    if (version) localStorage.setItem(SEEN_KEY, version.join('.'));
    else localStorage.removeItem(SEEN_KEY);
  } catch {
    /* storage unavailable: the online check still works */
  }
}

async function latestRelease() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      // Revalidate every time: the browser sends the stored ETag, so an
      // unchanged release comes back as a small 304.
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const release = await res.json();
    const apkReady = (release.assets || []).some((a) => a.name === 'FlappySky.apk' && a.state === 'uploaded');
    if (!apkReady) return null;
    return parseVersion(/Version\s+(\d+\.\d+\.\d+)/.exec(release.body || '')?.[1]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ UI */

function showBanner() {
  const banner = $('update-banner');
  if (!banner) return;
  // In-app updates write their own text (renderNative).
  if (!native) $('update-version').textContent = `Version ${state.required} is out. Update to keep playing.`;
  banner.hidden = false;
  requestAnimationFrame(() => banner.classList.add('is-visible'));
}

function hideBanner() {
  const banner = $('update-banner');
  if (!banner || banner.hidden) return;
  banner.classList.remove('is-visible');
  setTimeout(() => {
    if (!banner.classList.contains('is-visible')) banner.hidden = true;
  }, 350);
}

function setPlayButton(required) {
  const play = $('btn-play');
  if (!play) return;
  if (state.playHtml === null) state.playHtml = play.innerHTML;
  play.classList.toggle('is-update', required);
  play.innerHTML = required
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M5 17v3h14v-3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Update to play'
    : state.playHtml;
}

function requireUpdate(version) {
  const label = version.join('.');
  const wasRequired = state.required === label;
  state.required = label;
  document.documentElement.classList.add('update-required');
  $('update-pill-version').textContent = `v${label}`;
  $('btn-update-pill').hidden = false;
  setPlayButton(true);
  if (!wasRequired) showBanner();
}

function clearUpdate() {
  state.required = null;
  document.documentElement.classList.remove('update-required');
  $('btn-update-pill').hidden = true;
  setPlayButton(false);
  hideBanner();
}

async function check() {
  if (state.checking) return;
  state.checking = true;
  state.lastCheck = Date.now();
  const latest = await latestRelease().finally(() => { state.checking = false; });
  if (!latest) return; // offline, GitHub unreachable or mid-upload: keep what we know
  if (isNewer(latest, state.current)) {
    writeSeen(latest);
    requireUpdate(latest);
  } else {
    writeSeen(null);
    clearUpdate();
  }
}

/* ------------------------------------------------------ in-app updates */

const native = IS_ANDROID_APP && typeof window.FlappyNative === 'object' ? window.FlappyNative : null;

const ICONS = {
  download: '<path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M5 17v3h14v-3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
};

const nativeState = { detail: { state: 'idle' }, dismissed: '' };

function callNative(method) {
  try {
    native?.[method]?.();
  } catch {
    /* the bridge is gone (app closing) */
  }
}

/** What each update state looks like, and what its button does. */
function describe(d) {
  const v = d.version ? `v${d.version}` : 'New version';
  const pct = Number.isFinite(d.progress) ? `${d.progress}%` : '';
  switch (d.state) {
    case 'game-ready':
      return {
        icon: 'restart', title: 'Update ready!', text: `${v} is downloaded. Restart to play it.`,
        button: 'Restart', action: 'restart', pill: 'Restart now', play: 'Restart to update',
      };
    case 'apk-required':
      return {
        icon: 'download', title: 'Update required!', text: `${v} needs a quick app update.`,
        button: 'Update', action: 'downloadApk', pill: 'Update now', play: 'Update to play',
      };
    case 'apk-downloading':
      return {
        icon: 'download', title: 'Downloading update…', text: `${v} · ${pct || 'starting'}`,
        button: pct || '…', action: null, pill: 'Downloading', pillSmall: pct, play: `Updating… ${pct}`,
      };
    case 'apk-ready':
      return {
        icon: 'download', title: 'Update downloaded', text: 'Tap Install, then open Flappy Sky again.',
        button: 'Install', action: 'installApk', pill: 'Install update', play: 'Install to play',
      };
    case 'apk-permission':
      return {
        icon: 'download', title: 'One more step', text: 'Allow Flappy Sky to install updates, then come back.',
        button: 'Allow', action: 'installApk', pill: 'Install update', play: 'Install to play',
      };
    case 'apk-failed':
      return {
        icon: 'download', title: 'Update failed', text: d.message || 'Check your connection and try again.',
        button: 'Retry', action: 'downloadApk', pill: 'Update now', play: 'Update to play',
      };
    default:
      return null;
  }
}

function setPlayLabel(view) {
  const play = $('btn-play');
  if (!play) return;
  if (state.playHtml === null) state.playHtml = play.innerHTML;
  play.classList.toggle('is-update', Boolean(view));
  play.innerHTML = view
    ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[view.icon]}</svg>${view.play}`
    : state.playHtml;
}

function renderNative(detail) {
  const prev = nativeState.detail;
  nativeState.detail = detail;
  const view = describe(detail);
  const pill = $('btn-update-pill');
  const banner = $('update-banner');
  const button = $('btn-update-download');

  if (!view) {
    state.required = null;
    document.documentElement.classList.remove('update-required');
    if (pill) pill.hidden = true;
    setPlayLabel(null);
    hideBanner();
    return;
  }

  state.required = detail.version || 'update';
  document.documentElement.classList.add('update-required');
  $('update-title').textContent = view.title;
  $('update-version').textContent = view.text;
  $('update-pill-title').textContent = view.pill;
  $('update-pill-version').textContent = view.pillSmall || (detail.version ? `v${detail.version}` : '');
  for (const el of [pill, banner]) {
    const svg = el?.querySelector('svg');
    if (svg) svg.innerHTML = ICONS[view.icon];
  }
  if (button) {
    button.textContent = view.button;
    button.classList.toggle('is-busy', !view.action);
    button.setAttribute('aria-disabled', view.action ? 'false' : 'true');
  }
  if (pill) pill.hidden = false;
  setPlayLabel(view);

  // Show the banner when something new happens, not on every progress tick.
  const key = `${detail.state}|${detail.version || ''}`;
  if (key !== `${prev.state}|${prev.version || ''}` && key !== nativeState.dismissed) showBanner();
}

function nativeAction() {
  const view = describe(nativeState.detail);
  if (view?.action) callNative(view.action);
}

function setupNative() {
  let info = null;
  try {
    info = JSON.parse(native.getInfo());
  } catch {
    /* keep going without the version label */
  }
  const versionLabel = $('app-version');
  if (versionLabel && info?.gameVersion) {
    versionLabel.textContent = ` · v${info.gameVersion}`;
    versionLabel.hidden = false;
  }

  // In the app every update button runs the in-app action, never a browser download.
  for (const el of [$('btn-update-pill'), $('btn-update-download')]) {
    if (!el) continue;
    el.removeAttribute('href');
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      showBanner();
      nativeAction();
    });
  }
  $('btn-update-later')?.addEventListener('click', () => {
    const d = nativeState.detail;
    nativeState.dismissed = `${d.state}|${d.version || ''}`;
    hideBanner();
  });

  window.addEventListener('flappy-native-update', (e) => renderNative(e.detail || { state: 'idle' }));
  try {
    renderNative(JSON.parse(native.getState()));
  } catch {
    /* no state yet */
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') callNative('check');
  });
  window.addEventListener('online', () => callNative('check'));
}

/** The game started on this version: tell the app to keep it. */
export function reportBootOk() {
  callNative('bootOk');
}

/* -------------------------------------------------------------- public */

/** True when an update is waiting: a new run must not start. */
export function isUpdateRequired() {
  return Boolean(state.required);
}

/** Runs the update: restart, in-app download or install; in old apps, the browser download. */
export function openUpdateDownload() {
  showBanner();
  if (native) {
    nativeAction();
    return;
  }
  $('btn-update-download')?.click();
}

export function setupApkDownloads() {
  for (const link of document.querySelectorAll('[data-apk-link]')) link.href = APK_URL;
  // Keep taps on the download controls from reaching the game (a tap flaps).
  for (const el of document.querySelectorAll('#btn-get-apk, #btn-update-pill, #update-banner')) {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => e.stopPropagation());
  }

  if (!IS_ANDROID_APP) {
    const button = $('btn-get-apk');
    if (button) button.hidden = false;
    return;
  }

  if (native) {
    setupNative();
    return;
  }

  state.current = installedVersion();
  if (!state.current) return;

  // Show the installed version, so the player can see an update went in.
  const versionLabel = $('app-version');
  if (versionLabel) {
    versionLabel.textContent = ` · v${state.current.join('.')}`;
    versionLabel.hidden = false;
  }

  $('btn-update-later')?.addEventListener('click', hideBanner);

  // A newer version seen earlier stays required, even offline.
  const seen = readSeen();
  if (seen && isNewer(seen, state.current)) requireUpdate(seen);
  else if (seen) writeSeen(null);

  // Check at once: the answer is usually back before the intro ends.
  check();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - state.lastCheck > RESUME_GAP_MS) check();
  });
  window.addEventListener('online', () => check());
  setInterval(() => {
    if (document.visibilityState === 'visible') check();
  }, POLL_MS);
}
