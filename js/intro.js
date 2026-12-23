/**
 * intro.js
 * "Developed & Built by Hasnain Maqsood" splash: black screen, white type,
 * letter-by-letter reveal, light sweep and drifting dust.
 * It always plays in full: taps and keys do not skip it.
 * Calls onLeave as it starts to fade out, and resolves when it is gone.
 *
 * Every animation moves only transform and opacity, so the browser can run
 * it on the GPU without repainting; nothing animates blur, shadows or
 * letter spacing, which stuttered on phones.
 */

const PLAY_TIME = 4400;
const LEAVE_TIME = 620;
const DUST_COUNT = 22;

function splitLetters(el) {
  const text = el.dataset.text || '';
  el.replaceChildren();
  [...text].forEach((ch, i) => {
    const span = document.createElement('span');
    span.className = 'ch';
    span.textContent = ch;
    span.dataset.ch = ch;
    span.style.setProperty('--i', String(i));
    el.appendChild(span);
  });
}

function makeDust(container) {
  for (let i = 0; i < DUST_COUNT; i++) {
    const dot = document.createElement('i');
    const size = 1 + Math.random() * 2.4;
    dot.style.left = `${Math.random() * 100}%`;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.setProperty('--d', `${5 + Math.random() * 6}s`);
    dot.style.setProperty('--delay', `${-Math.random() * 8}s`);
    dot.style.setProperty('--o', String(0.25 + Math.random() * 0.55));
    dot.style.setProperty('--dx', `${(Math.random() - 0.5) * 80}px`);
    container.appendChild(dot);
  }
}

export function playIntro({ onLeave } = {}) {
  const el = document.getElementById('intro');
  if (!el) return Promise.resolve();

  el.querySelectorAll('.intro-name').forEach(splitLetters);
  const dust = document.getElementById('intro-particles');
  if (dust) makeDust(dust);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return new Promise((resolve) => {
    let done = false;
    let timer = 0;

    // Keys must not reach the game while the splash plays.
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (onLeave) onLeave();
      el.classList.add('is-leaving');
      window.removeEventListener('keydown', onKey, true);
      setTimeout(() => {
        el.remove();
        resolve();
      }, LEAVE_TIME);
    };

    window.addEventListener('keydown', onKey, true);

    // Start once the display font is ready, so letters never swap mid-animation.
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
      el.classList.add('is-playing');
      timer = setTimeout(finish, reduced ? 1400 : PLAY_TIME);
    });
  });
}
