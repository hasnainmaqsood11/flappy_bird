/**
 * boot.js
 * Runs before the page is drawn (a plain, non-module script in <head>) and
 * decides which first screen to show, so nothing flashes:
 *   - Android app (user agent marker) -> straight to the game, with intro.
 *   - Installed PWA (standalone) or ?play in the URL -> straight to the game.
 *   - Everyone else on the website -> the landing page first.
 */
(function () {
  // The game's home is its own domain. Pages opened on the old Vercel
  // address move there (the server redirects page loads; this covers pages
  // an older offline copy serves from the cache).
  var OLD_HOST = 'flappy-bird-flame-three.vercel.app';
  var HOME = 'https://flappybird.hasnainmaqsood.online';
  if (window.location.hostname === OLD_HOST) {
    window.location.replace(HOME + window.location.pathname + window.location.search + window.location.hash);
    return;
  }

  var root = document.documentElement;
  var isApp = /\bFlappySkyAndroid\b/.test(navigator.userAgent);
  var standalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  var skip = /[?&]play\b/.test(window.location.search);

  if (isApp) root.classList.add('is-app');
  if (!isApp && !standalone && !skip) root.classList.add('has-landing');
})();
