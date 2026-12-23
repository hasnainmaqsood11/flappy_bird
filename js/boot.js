/**
 * boot.js
 * Runs before the page is drawn (a plain, non-module script in <head>) and
 * decides which first screen to show, so nothing flashes:
 *   - Android app (user agent marker) -> straight to the game, with intro.
 *   - Installed PWA (standalone) or ?play in the URL -> straight to the game.
 *   - Everyone else on the website -> the landing page first.
 */
(function () {
  var root = document.documentElement;
  var isApp = /\bFlappySkyAndroid\b/.test(navigator.userAgent);
  var standalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  var skip = /[?&]play\b/.test(window.location.search);

  if (isApp) root.classList.add('is-app');
  if (!isApp && !standalone && !skip) root.classList.add('has-landing');
})();
