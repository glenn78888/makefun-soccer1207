// Pitchline entry point (Node 22+, standard library only): copies game/ and screenshots/
// into MAKEFUN_OUTPUT_DIR (default /output) and builds the canonical dossier.json using
// the vendored makefun-game.ts library. Deterministic across repeated runs.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Scorer caps (reference/gate.json): only text_max_bytes shapes dossier.json bytes;
// the remaining caps refuse entries that would fail gate checks.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
const outGame = join(out, 'game');
const outShots = join(out, 'screenshots');
if (existsSync(outGame)) rmSync(outGame, { recursive: true, force: true });
if (existsSync(outShots)) rmSync(outShots, { recursive: true, force: true });

cpSync(join(here, 'game'), outGame, { recursive: true });
mkdirSync(outShots, { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), outShots, { recursive: true });
}

try {
  const dossierBytes = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossierBytes);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(formatRefusals(out, 'game', caps, err));
  process.exitCode = 1;
}

function collectRefusals(dir: string, root: 'game' | 'app', limits: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const getCap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (limits as unknown as Record<string, number | undefined>)[`${root}_${k}`];

  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };

  const listDir = (p: string, label: string) => {
    try {
      return readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  const treeDir = join(dir, root);
  const maxEntries = getCap('max_files') ?? Infinity;
  const maxTreeBytes = getCap('max_bytes') ?? Infinity;
  const maxPathBytes = getCap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(treeDir)) {
    issues.push(`dossier: ${root}/ is missing or not a directory`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const dirs: string[] = [];
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const cur = rel === '' ? treeDir : join(treeDir, rel);
      for (const entry of listDir(cur, rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const pathLen = Buffer.byteLength(relPath);
        if (pathLen > maxPathBytes) {
          issues.push(`dossier cap: ${root}/${relPath} path length ${fmt(pathLen)} > ${fmt(maxPathBytes)}`);
        }
        entries++;
        const st = lstatSync(join(treeDir, relPath));
        if (st.isDirectory()) {
          dirs.push(relPath);
          stack.push(relPath);
        } else if (st.isFile()) {
          files.push({ path: relPath, bytes: st.size });
        } else {
          issues.push(`dossier: ${root}/${relPath} is not a regular file or directory`);
        }
      }
    }
    if (entries > maxEntries) {
      issues.push(`dossier cap: ${root}/ has ${fmt(entries)} entries (max ${fmt(maxEntries)})`);
    }
    const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
    if (totalBytes > maxTreeBytes) {
      issues.push(`dossier cap: ${root}/ total size ${fmt(totalBytes)} bytes (max ${fmt(maxTreeBytes)})`);
    }
    const idx = files.find((f) => f.path === 'index.html');
    if (dirs.includes('index.html')) {
      issues.push(`dossier: ${root}/index.html is a directory`);
    } else if (!idx) {
      issues.push(`dossier: ${root}/index.html is missing`);
    } else if (idx.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: ${root}/index.html is ${fmt(idx.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    issues.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const names = listDir(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) issues.push('dossier: screenshots/ holds no image');
    if (names.length > maxShots) issues.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)})`);
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        issues.push(`dossier: screenshots/${name} has an invalid filename`);
      }
      const fullPath = join(shotsDir, name);
      const size = lstatSync(fullPath).size;
      if (size > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const header = Buffer.alloc(8);
      const fd = openSync(fullPath, 'r');
      try {
        readSync(fd, header, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = header.equals(pngSig);
      const isJpg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      if (!isPng && !isJpg) {
        issues.push(`dossier: screenshots/${name} is not PNG or JPEG`);
      }
    }
  }
  return issues;
}

function formatRefusals(dir: string, root: 'game' | 'app', limits: DossierCaps, err: Error): string {
  let issues: string[] = [];
  try {
    issues = collectRefusals(dir, root, limits);
  } catch {
    // Fallback to buildDossier's message below.
  }
  if (issues.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written (${issues.length} issue${issues.length === 1 ? '' : 's'}):`,
    ...issues.map((line) => `  ${line}`),
    `(first refusal: ${err.message})`,
  ].join('\n');
}
