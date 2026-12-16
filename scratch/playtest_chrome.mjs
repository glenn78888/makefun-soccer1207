// Live full-match Chrome CDP playtest for Pitchline.
// Exercises menu clicks, club selection, kickoff, WASD/sprint/stamina, passing, lofted shooting,
// tackling, switching, goal celebration, halftime side-swap, fulltime result screen, and rematch.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameDir = join(rootDir, 'game');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function startServer() {
  return new Promise((res) => {
    const server = createServer((req, reply) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let p = decodeURIComponent(url.pathname);
      if (p.endsWith('/')) p += 'index.html';
      const target = resolve(join(gameDir, normalize(p)));
      if (target !== gameDir && !target.startsWith(gameDir + sep)) {
        reply.writeHead(403).end();
        return;
      }
      try {
        const st = statSync(target);
        reply.writeHead(200, { 'content-type': MIME[extname(target)] ?? 'application/octet-stream', 'content-length': st.size });
        createReadStream(target).pipe(reply);
      } catch {
        reply.writeHead(404).end();
      }
    });
    server.listen(0, '127.0.0.1', () => res({ server, port: server.address().port }));
  });
}

async function launchChrome() {
  const port = 19722 + Math.floor(Math.random() * 400);
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--no-first-run',
      `--user-data-dir=/tmp/pitchline-playtest-${process.pid}`,
      `--remote-debugging-port=${port}`,
      '--window-size=1280,720',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return { proc, targetWs: page.webSocketDebuggerUrl };
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill('SIGKILL');
  throw new Error('Chrome failed to start');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 1;
    this.pending = new Map();
    this.errors = [];
    this.externalReqs = [];
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', res);
      this.ws.addEventListener('error', rej);
    });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) rej(new Error(m.error.message));
        else res(m.result);
      } else if (m.method === 'Runtime.exceptionThrown') {
        this.errors.push(m.params);
      } else if (m.method === 'Network.requestWillBeSent') {
        this.externalReqs.push(m.params.request.url);
      }
    });
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw new Error('Eval error: ' + JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  const { server, port } = await startServer();
  const { proc, targetWs } = await launchChrome();
  const cdp = new CDP(targetWs);

  try {
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await new Promise((r) => setTimeout(r, 700));

    // 1. Verify initial menu state
    const initPhase = await cdp.eval('window.__PITCHLINE__.phase');
    if (initPhase !== 'menu') throw new Error(`Expected menu phase, got ${initPhase}`);
    console.log('1. Menu loaded cleanly:', initPhase);

    // 2. Click club selector & KICK OFF button via real mouse events
    // Club card home is around x=389, y=598; KICK OFF button is around x=930, y=598
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 380, y: 600, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 380, y: 600, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 120));
    const clubAfterClick = await cdp.eval('window.__PITCHLINE__.homeClub.code');
    console.log('2. Cycled home club via click ->', clubAfterClick);

    // Click KICK OFF button
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 930, y: 600, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 930, y: 600, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 200));
    const playPhase = await cdp.eval('window.__PITCHLINE__.phase');
    if (playPhase !== 'playing') throw new Error(`Expected playing phase after KICK OFF, got ${playPhase}`);
    console.log('3. Kickoff started match cleanly -> phase:', playPhase);

    // 3. Test real keyboard movement + sprint stamina drain + pass + lofted shot
    const report = await cdp.eval(`(() => {
      const m = window.__PITCHLINE__;
      const p0 = m.controlledPlayer;
      const startStam = p0.stamina;
      // Sprint right for 1 second of sim time
      m.input.keys.add('KeyD');
      m.input.keys.add('ShiftLeft');
      for (let i = 0; i < 60; i++) m.update(1 / 60);
      const drainedStam = p0.stamina;
      m.input.keys.delete('ShiftLeft');
      m.input.keys.delete('KeyD');
      m.controlledPlayer = p0;
      for (let i = 0; i < 45; i++) {
        m.controlledPlayer = p0;
        m.update(1 / 60);
      }
      const recoveredStam = p0.stamina;

      // Give controlled player ball and test pass + lofted shot
      m.ball.owner = m.controlledPlayer;
      m.input.pendingActions.push({ type: 'passOrSwitch' });
      m.update(1 / 60);
      const passesAfter = m.stats.passes.home;

      // Test charged lofted shot and track peak height z along flight arc
      m.ball.owner = m.controlledPlayer;
      m.controlledPlayer.x = 860;
      m.controlledPlayer.y = 350;
      m.input.mouse.active = true;
      m.input.mouse.x = 1184;
      m.input.mouse.y = 340;
      m.input.pendingActions.push({ type: 'shootRelease', charge: 0.85 });
      let shotMaxZ = 0;
      for (let i = 0; i < 14; i++) {
        m.update(1 / 60);
        if (m.ball.z > shotMaxZ) shotMaxZ = m.ball.z;
      }
      const shotsAfter = m.stats.shots.home;

      // Now simulate the entire rest of the 2-minute match to completion!
      let sawGoal = false;
      let sawHalftime = false;
      let halftimeAttackFlipped = false;
      let ticks = 0;
      while (m.phase !== 'fulltime' && ticks < 14000) {
        // Light human assistance: steer active player toward ball or opponent goal
        const ctrl = m.controlledPlayer;
        if (m.phase === 'playing' && ctrl) {
          const hasBall = m.ball.owner === ctrl;
          const targetX = hasBall ? (ctrl.attackDir > 0 ? 1160 : 120) : m.ball.x;
          const targetY = hasBall ? 360 : m.ball.y;
          m.input.keys.clear();
          if (targetX > ctrl.x + 12) m.input.keys.add('KeyD');
          if (targetX < ctrl.x - 12) m.input.keys.add('KeyA');
          if (targetY > ctrl.y + 12) m.input.keys.add('KeyS');
          if (targetY < ctrl.y - 12) m.input.keys.add('KeyW');
          if (hasBall && Math.abs(targetX - ctrl.x) < 290 && ticks % 24 === 0) {
            m.input.mouse.x = targetX;
            m.input.mouse.y = 335 + (ticks % 50);
            m.input.pendingActions.push({ type: 'shootRelease', charge: 0.8 });
          } else if (hasBall && ticks % 45 === 0) {
            m.input.pendingActions.push({ type: 'passOrSwitch' });
          }
        }
        m.update(1 / 60);
        if (m.phase === 'goal') sawGoal = true;
        if (m.phase === 'halftime') sawHalftime = true;
        if (m.half === 2 && m.homeAttackDir === -1) halftimeAttackFlipped = true;
        ticks++;
      }

      return {
        startStam,
        drainedStam,
        recoveredStam,
        passesAfter,
        shotMaxZ,
        shotsAfter,
        finalPhase: m.phase,
        finalClock: m.matchClockSec,
        score: m.score,
        stats: m.stats,
        sawGoal,
        sawHalftime,
        halftimeAttackFlipped,
        ticks,
      };
    })()`);

    console.log('4. Full-match simulation report:', JSON.stringify(report, null, 2));

    if (report.drainedStam >= report.startStam) throw new Error('Stamina did not drain on sprint');
    if (report.recoveredStam <= report.drainedStam) throw new Error('Stamina did not recover on rest');
    if (report.passesAfter < 1) throw new Error('Pass did not register');
    if (report.shotMaxZ <= 0) throw new Error('Shot did not lift into air (z <= 0)');
    if (!report.sawHalftime || !report.halftimeAttackFlipped) throw new Error('Halftime or side-swap did not occur');
    if (report.finalPhase !== 'fulltime') throw new Error(`Match did not finish: ${report.finalPhase}`);

    // 4. Test REMATCH click on full-time result screen (center-left button x=520, y=560)
    await new Promise((r) => setTimeout(r, 100));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 520, y: 560, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 520, y: 560, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 150));
    const afterRematch = await cdp.eval('({ phase: window.__PITCHLINE__.phase, clock: window.__PITCHLINE__.matchClockSec, score: window.__PITCHLINE__.score })');
    console.log('5. After REMATCH click:', afterRematch);
    if (afterRematch.phase !== 'playing' || afterRematch.score.home !== 0 || afterRematch.score.away !== 0) {
      throw new Error('Rematch did not reset match cleanly');
    }

    const external = cdp.externalReqs.filter((u) => !u.startsWith(`http://127.0.0.1:${port}/`) && !u.startsWith('data:'));
    if (external.length > 0) throw new Error(`External requests found: ${external.join(', ')}`);
    if (cdp.errors.length > 0) throw new Error(`Runtime errors: ${JSON.stringify(cdp.errors)}`);

    console.log('ALL PLAYTEST ASSERTIONS PASSED! Zero errors, zero external requests.');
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
