// Pitchline entry point: HiDPI canvas bootstrap, offline asset preload, fixed-step loop,
// and deterministic ?shot=... support for authentic in-engine captures.

import { VIEW } from './constants.js';
import { createRng, loadAssets } from './assets.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MatchEngine } from './match.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed') ?? 7);
const rng = createRng(seedParam);

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const availW = window.innerWidth;
  const availH = window.innerHeight;
  const scale = Math.min(availW / VIEW.width, availH / VIEW.height);
  const cssW = Math.floor(VIEW.width * scale);
  const cssH = Math.floor(VIEW.height * scale);

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(VIEW.width * dpr);
  canvas.height = Math.round(VIEW.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const sound = new SoundEngine();
const input = new InputManager(canvas);
const match = new MatchEngine({
  rng,
  sound,
  input,
  onStatus: (text) => {
    if (statusEl) statusEl.textContent = text;
  },
});

// Expose read-only handle for automated playtesting/inspection
window.__PITCHLINE__ = match;

async function boot() {
  await loadAssets();

  if (shotParam) {
    match.configureShot(shotParam);
    match.render(ctx);
    document.documentElement.dataset.shotReady = shotParam;
    return;
  }

  let lastTs = performance.now();
  let accumulator = 0;
  const FIXED_DT = 1 / 60;

  function frame(ts) {
    const rawDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    accumulator += rawDt;

    while (accumulator >= FIXED_DT) {
      match.update(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    match.render(ctx);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
