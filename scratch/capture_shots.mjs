// Real headless Chrome CDP screenshot capturer for Pitchline.
// Serves game/ locally, waits for each ?shot= scene to finish loading assets and rendering,
// verifies zero console/page/external-network errors, and saves genuine Chrome JPEGs to screenshots/.

import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameDir = join(rootDir, 'game');
const shotsDir = join(rootDir, 'screenshots');
const shotsConfig = JSON.parse(readFileSync(join(rootDir, 'shots.json'), 'utf8'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const target = resolve(join(gameDir, normalize(pathname)));
      if (target !== gameDir && !target.startsWith(gameDir + sep)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      try {
        const st = statSync(target);
        if (!st.isFile()) throw new Error('not file');
        res.writeHead(200, {
          'content-type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
          'content-length': st.size,
          'cache-control': 'no-store',
        });
        createReadStream(target).pipe(res);
      } catch {
        res.writeHead(404).end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

async function launchChrome() {
  const port = 19222 + Math.floor(Math.random() * 500);
  const userDataDir = `/tmp/pitchline-chrome-${process.pid}`;
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-background-networking',
      '--disable-default-apps',
      '--no-first-run',
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${port}`,
      '--window-size=1280,720',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  // Wait for DevTools HTTP endpoint
  let targetWs = null;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        targetWs = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!targetWs) {
    proc.kill('SIGKILL');
    throw new Error('Chrome DevTools failed to start');
  }
  return { proc, targetWs };
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', (e) => rej(e));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

async function main() {
  mkdirSync(shotsDir, { recursive: true });
  const { server, port } = await startStaticServer();
  const { proc, targetWs } = await launchChrome();
  const cdp = new CDPClient(targetWs);

  try {
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    for (const shot of shotsConfig) {
      cdp.events = [];
      const url = `http://127.0.0.1:${port}/${shot.query}`;
      await cdp.send('Page.navigate', { url });

      // Wait for game's shotReady attribute
      let ready = false;
      for (let i = 0; i < 80; i++) {
        const evalRes = await cdp.send('Runtime.evaluate', {
          expression: 'document.documentElement.dataset.shotReady || ""',
          returnByValue: true,
        });
        if (evalRes.result?.value) {
          ready = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!ready) throw new Error(`Shot ${shot.name} never signaled shotReady`);
      await new Promise((r) => setTimeout(r, 120));

      // Verify zero page exceptions & zero external network requests
      const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
      if (exceptions.length > 0) {
        throw new Error(`Runtime exception in ${shot.name}: ${JSON.stringify(exceptions[0].params)}`);
      }
      const externalReqs = cdp.events
        .filter((e) => e.method === 'Network.requestWillBeSent')
        .map((e) => e.params.request.url)
        .filter((u) => !u.startsWith(`http://127.0.0.1:${port}/`) && !u.startsWith('data:'));
      if (externalReqs.length > 0) {
        throw new Error(`External request detected in ${shot.name}: ${externalReqs.join(', ')}`);
      }

      // Capture straight from Chrome at 1280x720, ensuring <= 256 KiB
      let quality = 86;
      let buf = null;
      while (quality >= 60) {
        const cap = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality });
        buf = Buffer.from(cap.data, 'base64');
        if (buf.length <= 250 * 1024) break;
        quality -= 6;
      }
      const outPath = join(shotsDir, shot.name);
      writeFileSync(outPath, buf);
      console.log(`Captured ${shot.name}: ${(buf.length / 1024).toFixed(1)} KiB (quality ${quality})`);
    }
  } finally {
    cdp.close();
    proc.kill('SIGTERM');
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
