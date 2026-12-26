# Flappy Sky — Arcade Edition

A polished, production-ready Flappy Bird game for the browser. It is built with vanilla JavaScript, HTML5 Canvas and the Web Audio API, and it installs as a PWA that **works fully offline** after the first visit.

There are no frameworks, no build step and no external requests. Every font, icon and sound ships with the project or is generated at runtime.

![Preview](assets/images/preview.png)

---

## Features

**Gameplay**
- Fixed-timestep physics (sub-stepped at 120 Hz) give the same gravity and flap feel on 60, 120 and 144 Hz screens.
- Random pipe gaps with fairness limits. The next gap is never out of reach.
- Circle-vs-rectangle collision against pipe bodies, pipe lips and the ground. The hitbox is slightly smaller than the bird, so near misses feel fair.
- Difficulty rises with your score: faster pipes, tighter gaps, closer spacing, and from 15 points some gaps start moving up and down. The level goes up every 10 points.
- Live score, personal best, medals (Bronze 10 · Silver 20 · Gold 30 · Platinum 50).
- Local top-10 leaderboard with pilot names and dates.
- Start screen, "Get Ready" screen, pause with a 3-2-1 resume countdown, animated game-over panel, and restart without reloading the page.
- The game pauses itself when the tab is hidden, the window loses focus, or the screen is rotated.

**Presentation**
- Parallax city, hills, bushes and ground, plus drifting clouds.
- A continuous day → sunset → night → dawn cycle with a sun, a moon, twinkling stars and lit windows at night. Each run starts at a random time of day.
- Squash-and-stretch bird with blinking and wing animation; particles on flap, score and crash; screen shake and an impact flash.
- Bundled display fonts (Lilita One and Fredoka), arcade buttons, animated medals and smooth screen transitions.
- Responsive layout. It fills phones of any aspect ratio, frames itself on desktop, and switches to a compact layout on short screens. It respects safe areas on notched phones.

**Audio** (Web Audio API, no files)
- Flap, score, level-up, hit, game-over, new-best, countdown and button sounds.
- A looping chiptune background track with its own on/off toggle. It plays quieter while the game is paused or on the game-over screen.
- Mute and music settings are saved.

**Platform**
- Service worker with offline-first precaching of every asset.
- Web App Manifest with regular and maskable icons, so the game can be installed. An in-game "Install app" button appears when the browser supports it.
- Fullscreen toggle where the browser supports it.
- Strict Content-Security-Policy (`'self'` only).

## Landing page (website)

On the website, visitors first see an animated landing page (`css/landing.css`, `js/landing.js`): title, floating birds, pipes, clouds and stars, the three birds, features, a contact section and the developer credit. The game files load only when **Start the game** is pressed; the house button in the game (or the browser's Back button) returns to the landing page, pausing any run in progress.

- The Android app and the installed PWA skip the landing page and open the game directly (`js/boot.js` decides before the page is drawn). Add `?play` to the URL to do the same on the website.
- **Wide view:** on a landscape screen (laptop, desktop, phone turned sideways) the game fills the whole window: the world keeps its height and grows sideways up to 21:9, so the bird, pipes and gaps stay the same size and only more sky is shown. The first pipe still arrives at the same moment. The Android app stays portrait.
- **Contact buttons:** edit `CONTACT` at the top of `js/landing.js`. An empty value shows that button as "Coming soon" instead of a dead link.

## Crash and record effects

- **Crash:** a split-second freeze on impact, then a short slow motion that eases back to normal speed; sparks fly back from the contact point, with an impact star and shockwaves; the camera punches in towards the hit; a smooth shake that follows the direction of the hit; a red glow around the screen edges; and a stronger vibration on phones.
- **New best:** a gold sparkle, rings and glow the moment you pass your record, and confetti cannons from both corners on the game-over screen.
- With *reduce motion* turned on in the system settings, there is no zoom or slow motion, and shakes and flashes are much gentler.

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Flap | `Space`, `↑`, `W` or left click | Tap anywhere |
| Pause / resume | `P` or `Esc`, or the pause button | Pause button |
| Sound on/off | `M` | Speaker button |
| Music on/off | `N` | Note button |
| Fullscreen | `F` | Fullscreen button |
| Play again | `Space` or `Enter` on the game-over screen | "Play again" |

Every button can be reached with `Tab` and shows a visible focus ring. Scrolling, pull-to-refresh, double-tap zoom and long-press menus are blocked on mobile.

## Project structure

```
flappy-bird/
├── index.html              App shell, overlays and HUD markup
├── manifest.json           PWA manifest
├── sw.js                   Offline-first service worker
├── vercel.json             Vercel redirect, headers (service worker, manifest, caching)
├── package.json            Convenience scripts (no dependencies)
├── README.md
├── .nojekyll               Lets GitHub Pages serve every file as-is
├── assets/
│   ├── fonts/              Lilita One + Fredoka (woff2, SIL OFL licence)
│   ├── icons/              Favicons, apple-touch-icon, 192/512 + maskable icons
│   └── images/             Social preview and store screenshot
├── css/
│   └── style.css           UI styling (scales with the playfield)
└── js/
    ├── game.js             Entry point: state machine, loop, input, layout
    ├── config.js           Physics, world and difficulty tuning
    ├── player.js           Bird physics, animation and drawing
    ├── obstacles.js        Pipe spawning, scoring and collision
    ├── background.js       Parallax layers and the day/night cycle
    ├── effects.js          Particles, screen shake and flash
    ├── audio.js            Synthesized sound effects and music
    ├── ui.js               Screens, HUD, leaderboard and game-over panel
    ├── storage.js          Safe localStorage wrapper (best, leaderboard, settings)
    └── pwa.js              Service worker registration and install prompt
```

## Run locally

The game uses ES modules and a service worker, so it must be served over HTTP. Opening `index.html` straight from disk (`file://`) will not work.

```bash
cd flappy-bird

# Option A: Python (nothing to install)
python3 -m http.server 8080

# Option B: Node
npx http-server . -p 8080 -c-1
# or: npm start
```

Then open <http://localhost:8080>. Browsers treat `localhost` as a secure context, so the service worker and the install prompt work there.

To play on a phone on the same Wi-Fi, open `http://<your-computer-ip>:8080`. The game runs, but browsers only enable the service worker on HTTPS or `localhost`. Deploy the game (below) to test offline play on a phone.

## Deploy to Vercel

The project is a static site. There is no build step, so Vercel's defaults work.

**With the CLI**

```bash
npm i -g vercel        # or use npx vercel
cd flappy-bird
vercel                 # first run: link or create the project, accept the defaults
vercel --prod          # deploy to production
```

When asked, choose **Framework Preset: Other**, leave the build command empty, and set the output directory to `.` (the project root).

**From GitHub**

1. Push the folder to a GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Flappy Sky"
   git branch -M main
   git remote add origin https://github.com/<you>/flappy-sky.git
   git push -u origin main
   ```
2. In Vercel, choose **Add New → Project**, import the repository, keep **Framework Preset: Other**, and click **Deploy**.

`vercel.json` makes sure `sw.js` and `manifest.json` are always revalidated, so updates reach players. It also sends the correct manifest content type and a few security headers.

**Domain:** the game lives at https://flappybird.hasnainmaqsood.online. Page loads on the old address (`flappy-bird-flame-three.vercel.app`) get a permanent redirect there from `vercel.json`. Only page loads are redirected (`sec-fetch-dest: document`); the old address still serves `sw.js` and the game files, so offline copies installed from it can update, and `js/boot.js` then moves those pages to the new domain too. Saved data (best score, name, settings) is stored per address, so it does not move with the redirect.

## Other static hosts

- **GitHub Pages:** Settings → Pages → deploy from the `main` branch, root folder. All paths are relative, so the game also works under `https://<you>.github.io/<repo>/`.
- **Netlify, Cloudflare Pages, S3 and others:** upload the folder as-is. No build step is needed.

## Test offline mode

1. Open the deployed site (or `http://localhost:8080`) once while online. After a moment a "Ready to play offline ✓" toast appears.
2. Open DevTools → **Application** → **Service Workers**. `sw.js` should show as *activated and running*. Under **Cache storage**, `flappy-sky-v1.0.0` should hold every asset (25 files).
3. Go to DevTools → **Network** and set throttling to **Offline** (or tick *Offline* in the Service Workers panel).
4. Reload the page. The game loads and plays normally with its fonts, icons and sounds.
5. On a phone, install the app ("Install app" button, or *Add to Home Screen*), turn on airplane mode and launch it from the home screen.

## Test PWA installation

- **Chrome / Edge (desktop):** use the install icon in the address bar, or the in-game "Install app" button.
- **Android Chrome:** use the menu → *Install app*, or the in-game button.
- **iOS Safari:** use Share → *Add to Home Screen*.
- DevTools → **Application** → **Manifest** should show the name, icons and no installability errors. A Lighthouse PWA audit also confirms installability.

## Releasing an update

When you change any file, bump `VERSION` in `sw.js` (for example `v1.0.1`). Returning players download the new files in the background. The old cache is deleted, and the new version is used on the next launch.

## Debugging

Add `?debug` to the URL to expose the running game as `window.__flappy` in the console, for example `__flappy.state` or `__flappy.score`.

## Saved data

Everything is stored locally under the `flappy-premium:` prefix in `localStorage`: the best score, the leaderboard, settings (mute, music, pilot name) and simple play stats. Nothing leaves the device. If storage is unavailable (for example in some private-browsing modes), the game keeps working with in-memory storage.

## Credits and licences

- Game design and code: **Hasnain Maqsood** (MIT licence).
- Fonts: [Lilita One](https://fonts.google.com/specimen/Lilita+One) and [Fredoka](https://fonts.google.com/specimen/Fredoka), SIL Open Font License 1.1 (see `assets/fonts/OFL-LICENSE.txt`).
- All artwork is drawn in code, and all sounds are synthesized at runtime.

Flappy Sky is an original homage to the "flappy" genre. It contains no assets from the original Flappy Bird.

## Android app (APK)

The `android/` folder wraps the game in a small native Android app (fullscreen WebView, fully offline, back-button support). It opens with the "Developed & Built by Hasnain Maqsood" intro.

**Automatic builds:** `.github/workflows/android-apk.yml` builds a signed APK on GitHub's servers every time you push to `main`. The APK appears under the repository's **Releases → apk-latest**, and the direct download link is:

```
https://github.com/<user>/<repo>/releases/latest/download/FlappySky.apk
```

You can also start a build by hand: **Actions → Build Android APK → Run workflow**.

**Download button and update notice:** the website's start screen shows a **Download APK** button (top-left) that links to the latest release. Inside the Android app, the game checks GitHub's `apk-latest` release as soon as it starts, whenever it comes back to the foreground, and every 90 seconds while open (this needs internet; offline it keeps the last known result). A release only counts once its APK has finished uploading. If that release is newer than the installed app, the update is required: an **Update required** banner appears, an **Update now** button stays at the top-left of the menu, and **Play** becomes **Update to play** (it opens the download), so a new run cannot start until the new APK is installed. The newest version seen is remembered, so going offline does not skip the update. Android still asks the player to tap **Install**: apps installed from an APK cannot update silently.

**In-app updates (app version 1.2.N with in-app updates and later):** the app updates itself without opening the browser.

- *Game updates:* every build also publishes the game's files as `game.zip`, with `game.json` (build number, checksum, minimum native version) and `game.sig` (signature). The app checks for them at start, when it comes back to the foreground and every 2 minutes. It verifies the signature with the public key built into `GameUpdater.java`, downloads the zip, checks its SHA-256 and unpacks it into private storage. Then an **Update ready** banner and a **Restart now** button appear, and **Play** becomes **Restart to update**. Restarting opens the new version instantly: no reinstall, no Android prompt. If a new version ever fails to start, the app goes back to the previous one on the next start.
- *App updates:* when a change needs new native code, raise `SHELL_VERSION` in `GameUpdater.java`. Older apps then show **Update required**: the APK downloads inside the app (with progress), is checked (same app, same signing key, newer version) and Android's installer opens. The very first time, Android asks to allow installs from Flappy Sky.
- *Signing key for game updates:* add the secret `GAME_SIGNING_KEY` (base64 of the ECDSA P-256 private key in PEM format) in **Settings → Secrets and variables → Actions**. Its public key is the `PUBLIC_KEY` in `GameUpdater.java`. Without the secret, builds publish only the APK. Keep the private key secret: anyone who has it can sign game updates.
- Apps installed before in-app updates still use the browser download once. After that, updates arrive inside the app.

**Keeping one signing key (optional, recommended):** without the two secrets below, each build is signed with a new one-time key, so a new APK will not install over an older one (uninstall first). To sign every build with the same key, add these in **Settings → Secrets and variables → Actions**:

- `KEYSTORE_BASE64`: your `release.jks` file, base64-encoded (alias `flappysky`)
- `KEYSTORE_PASSWORD`: its password

**Local build:** see the comments in `android/build.sh` (needs JDK 11+ and Android build-tools 34).
