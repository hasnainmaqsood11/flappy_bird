/**
 * updates.js
 * Android APK download and update notice.
 *
 * - On the website, the start screen shows a "Download APK" button for
 *   everyone.
 * - Inside the Android app, the game asks GitHub for the latest APK release
 *   when it starts. If that release is newer than the installed app, a
 *   notification banner offers the download. With no network the check
 *   fails quietly and the game plays as usual.
 *
 * The CI workflow (.github/workflows/android-apk.yml) publishes every build
 * as the "apk-latest" release, with "Version x.y.z." in its notes.
 */

import { IS_ANDROID_APP } from './platform.js';

const REPO = 'hasnainmaqsood11/flappy_bird';
export const APK_URL = `https://github.com/${REPO}/releases/download/apk-latest/FlappySky.apk`;
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/tags/apk-latest`;

const $ = (id) => document.getElementById(id);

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

async function latestRelease() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const release = await res.json();
    const version = parseVersion(/Version\s+(\d+\.\d+\.\d+)/.exec(release.body || '')?.[1]);
    return version ? { version, label: version.join('.') } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function showUpdateBanner(label) {
  const banner = $('update-banner');
  if (!banner) return;
  $('update-version').textContent = `Version ${label} is ready`;
  banner.hidden = false;
  requestAnimationFrame(() => banner.classList.add('is-visible'));
  const close = () => {
    banner.classList.remove('is-visible');
    setTimeout(() => { banner.hidden = true; }, 350);
  };
  $('btn-update-later').addEventListener('click', close, { once: true });
  // Hide the banner after the download starts; it comes back next launch
  // until the new version is installed.
  $('btn-update-download').addEventListener('click', () => setTimeout(close, 400), { once: true });
}

export function setupApkDownloads() {
  for (const link of document.querySelectorAll('[data-apk-link]')) link.href = APK_URL;
  // Keep taps on the download controls from reaching the game (a tap flaps).
  for (const el of document.querySelectorAll('#btn-get-apk, #update-banner')) {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => e.stopPropagation());
  }

  if (!IS_ANDROID_APP) {
    const button = $('btn-get-apk');
    if (button) button.hidden = false;
    return;
  }

  const current = installedVersion();
  if (!current) return;
  // Show the installed version, so the player can see an update went in.
  const versionLabel = $('app-version');
  if (versionLabel) {
    versionLabel.textContent = ` · v${current.join('.')}`;
    versionLabel.hidden = false;
  }
  if (!navigator.onLine) return;
  // Let the intro finish before checking.
  setTimeout(async () => {
    const latest = await latestRelease();
    if (latest && isNewer(latest.version, current)) showUpdateBanner(latest.label);
  }, 3500);
}
