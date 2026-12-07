// Offline asset loader for illustrated PNG textures/sprites and deterministic seeded PRNG.

const ASSET_MANIFEST = {
  'turf-tile': './assets/turf-tile.png',
  'crowd-stand': './assets/crowd-stand.png',
  'ball-sprite': './assets/ball-sprite.png',
  'crest-sol': './assets/crest-sol.png',
  'crest-hbr': './assets/crest-hbr.png',
  'crest-amb': './assets/crest-amb.png',
  'crest-vlt': './assets/crest-vlt.png',
  'player-sol': './assets/player-sol.png',
  'player-hbr': './assets/player-hbr.png',
  'player-amb': './assets/player-amb.png',
  'player-vlt': './assets/player-vlt.png',
  'player-gk': './assets/player-gk.png',
};

const loadedImages = new Map();

export function loadAssets() {
  const entries = Object.entries(ASSET_MANIFEST);
  return Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            loadedImages.set(key, img);
            resolve(img);
          };
          img.onerror = () => resolve(null);
          img.src = src;
        }),
    ),
  );
}

export function getAsset(key) {
  return loadedImages.get(key) ?? null;
}

// Mulberry32 deterministic PRNG so seeded shots and replays are reproducible.
export function createRng(seed = 1) {
  let state = (Number(seed) || 1) >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
