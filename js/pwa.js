/**
 * pwa.js
 * Service worker registration and the "Install app" prompt.
 */

import { IS_ANDROID_APP } from './platform.js';

export function registerServiceWorker({ onOfflineReady } = {}) {
  // The Android app ships every file inside the APK, so it needs no service worker.
  if (IS_ANDROID_APP || !('serviceWorker' in navigator)) return;
  const secure = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;

  const firstInstall = !navigator.serviceWorker.controller;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        const track = (worker) => {
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated' && firstInstall && onOfflineReady) onOfflineReady();
          });
        };
        track(registration.installing);
        registration.addEventListener('updatefound', () => track(registration.installing));
        // Check for a new version whenever the app regains focus.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      })
      .catch((err) => {
        console.warn('[flappy] Service worker registration failed:', err);
      });
  });
}

export function setupInstallPrompt(onAvailabilityChange) {
  let deferred = null;
  if (IS_ANDROID_APP) return async () => false;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    onAvailabilityChange(true);
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    onAvailabilityChange(false);
  });

  return async function promptInstall() {
    if (!deferred) return false;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    deferred = null;
    onAvailabilityChange(false);
    return choice?.outcome === 'accepted';
  };
}
