/**
 * intro.js
 * "Powered by Harry" splash: black screen, animated white type.
 * Resolves when the splash has finished (or the player taps to skip).
 */

const PLAY_TIME = 3300;
const LEAVE_TIME = 560;
const SKIP_AFTER = 600;

export function playIntro() {
  const el = document.getElementById('intro');
  if (!el) return Promise.resolve();

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return new Promise((resolve) => {
    let done = false;
    let started = 0;
    let timer = 0;

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.classList.add('is-leaving');
      window.removeEventListener('keydown', onKey, true);
      setTimeout(() => {
        el.remove();
        resolve();
      }, LEAVE_TIME);
    };

    const skip = () => {
      if (started && performance.now() - started > SKIP_AFTER) finish();
    };
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      skip();
    };
    el.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', onKey, true);

    // Start only once the display font is ready, so the type never swaps mid-animation.
    const fontsReady = document.fonts
      ? Promise.race([
          Promise.all([
            document.fonts.load('800 64px "Poppins"'),
            document.fonts.load('300 16px "Poppins"'),
          ]),
          new Promise((r) => setTimeout(r, 900)),
        ])
      : Promise.resolve();

    fontsReady.catch(() => {}).then(() => {
      started = performance.now();
      el.classList.add('is-playing');
      timer = setTimeout(finish, reduced ? 1200 : PLAY_TIME);
    });
  });
}
