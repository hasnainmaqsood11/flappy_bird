/**
 * landing.js
 * Entry point of the page. On the website it shows the landing page first
 * and loads the game only when "Start the game" is pressed; "Back to home"
 * inside the game returns here. In the Android app and the installed PWA
 * (see boot.js) it loads the game straight away.
 */

import { SKINS } from './skins.js';
import { APK_URL } from './updates.js';

/*
 * Contact details for the "Want to build something like this?" section.
 * Leave a value empty ('') to show that button as "Coming soon".
 *   email:     'name@example.com'
 *   whatsapp:  full international number, digits only, e.g. '923001234567'
 *   github:    GitHub username
 *   instagram: Instagram username
 */
const CONTACT = {
  email: '',
  whatsapp: '',
  github: 'hasnainmaqsood11',
  instagram: 'harr.y_x11',
};

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let gameLoaded = null;

function loadGame() {
  if (!gameLoaded) gameLoaded = import('./game.js');
  return gameLoaded;
}

if (!root.classList.contains('has-landing')) {
  // Android app, installed PWA or ?play: no landing page.
  $('landing')?.remove();
  $('lp-curtain')?.remove();
  loadGame();
} else {
  // The landing page already credits the developer, so the website skips
  // the splash screen and goes straight from the button into the game.
  $('intro')?.remove();
  setupLanding();
}

/* ------------------------------------------------------------ building */

function birdSvg(skin, idx) {
  const id = `lp-${skin.id}-${idx}`;
  return `
<svg class="lp-bird-svg" viewBox="0 0 120 100" aria-hidden="true">
  <defs>
    <radialGradient id="${id}-b" cx="40%" cy="35%" r="70%">
      <stop offset="0" stop-color="${skin.body[0]}"/><stop offset=".55" stop-color="${skin.body[1]}"/><stop offset="1" stop-color="${skin.body[2]}"/>
    </radialGradient>
    <linearGradient id="${id}-y" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${skin.belly[0]}"/><stop offset="1" stop-color="${skin.belly[1]}"/>
    </linearGradient>
    <linearGradient id="${id}-w" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${skin.wing[0]}"/><stop offset="1" stop-color="${skin.wing[1]}"/>
    </linearGradient>
    <linearGradient id="${id}-k" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${skin.beak[0]}"/><stop offset="1" stop-color="${skin.beak[1]}"/>
    </linearGradient>
  </defs>
  <path d="M26 46 L6 34 L12 52 L4 64 L26 58 Z" fill="${skin.tail}" stroke="#2a1a0b" stroke-width="3" stroke-linejoin="round"/>
  <ellipse cx="60" cy="52" rx="38" ry="33" fill="url(#${id}-b)" stroke="#2a1a0b" stroke-width="3.5"/>
  <ellipse cx="66" cy="66" rx="22" ry="14" fill="url(#${id}-y)"/>
  <circle cx="76" cy="60" r="6" fill="${skin.cheek}"/>
  <g class="lp-wing">
    <ellipse cx="44" cy="56" rx="20" ry="12" fill="url(#${id}-w)" stroke="#2a1a0b" stroke-width="3"/>
  </g>
  <circle cx="78" cy="38" r="12" fill="#fff" stroke="#2a1a0b" stroke-width="3"/>
  <circle cx="82" cy="39" r="5.5" fill="#2a1a0b"/>
  <circle cx="84" cy="36.5" r="1.8" fill="#fff"/>
  <path d="M92 50 Q112 50 116 56 Q106 60 92 58 Z" fill="url(#${id}-k)" stroke="#2a1a0b" stroke-width="3" stroke-linejoin="round"/>
  <path d="M92 58 Q104 60 110 62 Q100 68 90 64 Z" fill="${skin.beak[1]}" stroke="#2a1a0b" stroke-width="3" stroke-linejoin="round"/>
</svg>`;
}

function buildSky() {
  const stars = $('lp-stars');
  const sparse = window.innerWidth < 600;
  for (let i = 0; i < (sparse ? 28 : 46); i++) {
    const s = document.createElement('i');
    s.style.left = `${Math.random() * 100}%`;
    s.style.top = `${Math.random() * 55}%`;
    const size = 1 + Math.random() * 2.2;
    s.style.width = `${size}px`;
    s.style.height = `${size}px`;
    s.style.setProperty('--d', `${2.4 + Math.random() * 3.5}s`);
    s.style.setProperty('--delay', `${-Math.random() * 6}s`);
    stars.appendChild(s);
  }

  const particles = $('lp-particles');
  for (let i = 0; i < (sparse ? 10 : 16); i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    const size = 3 + Math.random() * 5;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.setProperty('--d', `${9 + Math.random() * 9}s`);
    p.style.setProperty('--delay', `${-Math.random() * 18}s`);
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
    particles.appendChild(p);
  }

  // Three birds gliding across the sky, one of each skin.
  const flyers = $('lp-flyers');
  SKINS.forEach((skin, i) => {
    const f = document.createElement('div');
    f.className = `lp-flyer lp-flyer-${i + 1}`;
    f.innerHTML = `<div class="lp-bob">${birdSvg(skin, `f${i}`)}</div>`;
    flyers.appendChild(f);
  });
}

function buildFlock() {
  const wrap = $('lp-flock-cards');
  SKINS.forEach((skin, i) => {
    const card = document.createElement('article');
    card.className = `lp-card lp-glass lp-bird-card lp-reveal lp-bird-${skin.id}`;
    card.innerHTML = `
      <div class="lp-bird-stage"><div class="lp-bob">${birdSvg(skin, `c${i}`)}</div></div>
      <h3>${skin.name}</h3>
      <p>${skin.tagline}</p>`;
    wrap.appendChild(card);
  });
}

function splitTitle() {
  document.querySelectorAll('.lp-word').forEach((word, w) => {
    const text = word.dataset.text || '';
    word.textContent = '';
    [...text].forEach((ch, i) => {
      const span = document.createElement('span');
      span.className = 'lp-ch';
      span.textContent = ch;
      span.style.setProperty('--i', String(i + w * 6));
      word.appendChild(span);
    });
  });
}

function setupLinks() {
  for (const a of document.querySelectorAll('.landing [data-apk-link]')) a.href = APK_URL;

  const urls = {
    email: CONTACT.email && `mailto:${CONTACT.email}`,
    whatsapp: CONTACT.whatsapp && `https://wa.me/${CONTACT.whatsapp.replace(/\D/g, '')}`,
    github: CONTACT.github && `https://github.com/${CONTACT.github}`,
    instagram: CONTACT.instagram && `https://instagram.com/${CONTACT.instagram}`,
  };
  for (const a of document.querySelectorAll('[data-contact]')) {
    const url = urls[a.dataset.contact];
    if (url) {
      a.href = url;
      if (!url.startsWith('mailto:')) a.target = '_blank';
    } else {
      // No detail yet: show it as "Coming soon" instead of a dead link.
      a.removeAttribute('href');
      a.classList.add('is-soon');
      a.setAttribute('aria-disabled', 'true');
      a.title = 'Coming soon';
      const badge = document.createElement('small');
      badge.textContent = 'Coming soon';
      a.appendChild(badge);
    }
  }
}

/* ----------------------------------------------------------- behaviour */

function setupReveal(landing) {
  const items = landing.querySelectorAll('.lp-reveal');
  if (!('IntersectionObserver' in window) || reducedMotion.matches) {
    items.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { root: landing, threshold: 0.15, rootMargin: '0px 0px -5% 0px' },
  );
  items.forEach((el, i) => {
    el.style.setProperty('--stagger', `${(i % 4) * 90}ms`);
    io.observe(el);
  });
}

/** Moves the sky layers with the pointer (desktop) and the scroll position. */
function setupParallax(landing) {
  if (reducedMotion.matches) return;
  const layers = [...landing.querySelectorAll('.lp-layer')].map((el) => ({
    el,
    depth: Number(el.dataset.depth) || 0,
  }));
  let px = 0;
  let py = 0;
  let tx = 0;
  let ty = 0;
  let frame = 0;
  let running = false;

  const step = () => {
    tx += (px - tx) * 0.08;
    ty += (py - ty) * 0.08;
    const scroll = landing.scrollTop;
    for (const { el, depth } of layers) {
      el.style.transform = `translate3d(${(tx * depth * 30).toFixed(2)}px, ${(ty * depth * 20 - scroll * depth * 0.35).toFixed(2)}px, 0)`;
    }
    if (Math.abs(px - tx) > 0.001 || Math.abs(py - ty) > 0.001) {
      frame = requestAnimationFrame(step);
    } else {
      running = false;
    }
  };
  const kick = () => {
    if (!running && !landing.hidden) {
      running = true;
      frame = requestAnimationFrame(step);
    }
  };

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    landing.addEventListener('pointermove', (e) => {
      px = (e.clientX / window.innerWidth - 0.5) * -2;
      py = (e.clientY / window.innerHeight - 0.5) * -2;
      kick();
    });
  }
  landing.addEventListener('scroll', () => {
    cancelAnimationFrame(frame);
    running = false;
    kick();
  }, { passive: true });
}

/* ------------------------------------------------------------ transitions */

const CURTAIN_IN = 650;
const CURTAIN_OUT = 520;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Grows the sky-coloured circle from (x, y) until it covers the screen. */
async function closeCurtain(x, y) {
  const curtain = $('lp-curtain');
  const w = window.innerWidth;
  const h = window.innerHeight;
  const radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
  curtain.style.setProperty('--x', `${x}px`);
  curtain.style.setProperty('--y', `${y}px`);
  curtain.style.setProperty('--r', `${radius}px`);
  curtain.classList.remove('is-open', 'is-fading');
  void curtain.offsetWidth;
  curtain.classList.add('is-closing');
  await wait(reducedMotion.matches ? 60 : CURTAIN_IN);
}

async function openCurtain() {
  const curtain = $('lp-curtain');
  curtain.classList.add('is-fading');
  await wait(reducedMotion.matches ? 60 : CURTAIN_OUT);
  curtain.classList.remove('is-closing', 'is-fading');
}

function centerOf(el) {
  const r = el?.getBoundingClientRect();
  return r ? [r.left + r.width / 2, r.top + r.height / 2] : [window.innerWidth / 2, window.innerHeight / 2];
}

function setupLanding() {
  const landing = $('landing');
  const start = $('lp-start');
  let busy = false;

  buildSky();
  buildFlock();
  splitTitle();
  setupLinks();
  setupReveal(landing);
  setupParallax(landing);
  requestAnimationFrame(() => landing.classList.add('is-ready'));

  // A #play left in the address bar from an earlier visit is cleared, so
  // the landing page shows first.
  if (location.hash === '#play') history.replaceState(null, '', location.pathname + location.search);

  // Warm the game files while the visitor looks around (download only:
  // nothing runs until the button is pressed).
  const warm = () => {
    for (const f of ['game.js', 'config.js', 'storage.js', 'audio.js', 'player.js', 'obstacles.js', 'background.js', 'effects.js', 'ui.js', 'pwa.js', 'intro.js']) {
      const l = document.createElement('link');
      l.rel = 'modulepreload';
      l.href = `js/${f}`;
      document.head.appendChild(l);
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 });
  else setTimeout(warm, 1500);

  async function enterGame() {
    if (busy) return;
    busy = true;
    start.classList.add('is-pressed');
    const [x, y] = centerOf(start);
    landing.classList.add('is-leaving');
    const loading = loadGame();
    await closeCurtain(x, y);
    try {
      await loading;
    } catch (err) {
      console.error('[flappy] Could not load the game:', err);
    }
    landing.hidden = true;
    landing.classList.remove('is-leaving');
    start.classList.remove('is-pressed');
    root.classList.add('game-on');
    window.dispatchEvent(new CustomEvent('flappy:resume'));
    if (location.hash !== '#play') history.pushState({ flappy: 'game' }, '', '#play');
    await openCurtain();
    busy = false;
  }

  async function leaveGame() {
    if (busy || !landing.hidden) return;
    busy = true;
    await closeCurtain(...centerOf($('btn-home')));
    root.classList.remove('game-on');
    landing.hidden = false;
    landing.scrollTop = 0;
    if (location.hash === '#play') history.replaceState(null, '', location.pathname + location.search);
    await openCurtain();
    start.focus({ preventScroll: true });
    busy = false;
  }

  start.addEventListener('click', enterGame);
  // The game suspends itself and asks to go home (Home button).
  window.addEventListener('flappy:home', leaveGame);
  // Browser Back while playing returns to the landing page.
  window.addEventListener('popstate', () => {
    if (landing.hidden) window.dispatchEvent(new CustomEvent('flappy:request-home'));
  });
}
