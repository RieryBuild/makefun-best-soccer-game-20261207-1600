// Play-test LUMEN LEAGUE with real keyboard + mouse input in headless Chrome.
// Usage: node playtest.cjs [port] — drives the live game (?debug=1):
// title -> kickoff -> move -> sprint (stamina drains) -> pass -> shoot ->
// clock ticks -> full-time (debug clock) -> restart. Exits 1 on any failure.
const { spawn } = require('node:child_process');
const puppeteer = require('/home/hatch/workspace/garapan-wc-browser/node_modules/puppeteer');

const BUILD = __dirname;
const PORT = Number(process.argv[2] || 8907);
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(state, pred, timeoutMs = 12000, label = '') {
  const t0 = Date.now();
  let s = await state();
  while (!pred(s) && Date.now() - t0 < timeoutMs) {
    await sleep(250);
    s = await state();
  }
  if (!pred(s)) console.log(`  (waitFor timeout: ${label})`);
  return s;
}

async function main() {
  const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], {
    cwd: BUILD,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });
  try {
    for (let i = 0; i < 50 && !serverLog.includes('game/ is on'); i += 1) await sleep(100);
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720', '--force-device-scale-factor=1'],
      defaultViewport: { width: 1280, height: 720 },
    });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !(m.location() && m.location().url && m.location().url.includes('favicon'))) errors.push(`console: ${m.text()}`); });
      page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) errors.push(`reqfail: ${r.url()}`); });
      const state = () => page.evaluate(() => window.__lumen.state());
      await page.goto(`http://127.0.0.1:${PORT}/index.html?debug=1`, { waitUntil: 'networkidle0', timeout: 30000 });
      await sleep(600);
      let s = await state();
      check('title screen loads', s.screen === 'title', `screen=${s.screen}`);
      check('10 players on the pitch', s.players === 10, `players=${s.players}`);

      // Kick off with Enter.
      await page.keyboard.press('Enter');
      await sleep(400);
      s = await state();
      check('Enter kicks off (screen=play)', s.screen === 'play', `screen=${s.screen}`);
      check('Ember #10 starts with the ball', s.ball.owner === 'ember#10', `owner=${s.ball.owner}`);
      const clock0 = s.clock;
      check('clock starts at 3:00', clock0 === 180, `clock=${clock0}`);

      // Move right with D: the controlled player must travel.
      const x0 = s.controlled.x;
      await page.keyboard.down('KeyD');
      await sleep(1200);
      await page.keyboard.up('KeyD');
      s = await state();
      check('D moves the controlled player right', s.controlled.x > x0 + 40, `x ${x0} -> ${s.controlled.x}`);

      // Sprint with Shift: stamina must drain below 100.
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyD');
      await sleep(2000);
      await page.keyboard.up('KeyD');
      await page.keyboard.up('ShiftLeft');
      s = await state();
      check('sprint drains stamina', s.controlled.stamina < 95, `stamina=${s.controlled.stamina}`);

      // Pass with X: the ball must leave #10 (to a teammate, or loose).
      await page.keyboard.press('KeyX');
      s = await waitFor(state, (x) => x.ball.owner !== 'ember#10' || x.ball.speed > 60, 6000, 'pass leaves #10');
      check('X passes the ball off #10', s.ball.owner !== 'ember#10' || s.ball.speed > 60, `owner=${s.ball.owner} speed=${s.ball.speed}`);

      // Chase the ball back: actively defend — steer at the carrier with real
      // keys and tackle when close, until Ember regains it.
      let regained = false;
      {
        const t0 = Date.now();
        while (Date.now() - t0 < 15000) {
          s = await state();
          if (s.ball.owner !== null && s.ball.owner.startsWith('ember')) { regained = true; break; }
          const dx = s.ball.x - s.controlled.x;
          const dy = s.ball.y - s.controlled.y;
          const keyX = dx > 12 ? 'KeyD' : dx < -12 ? 'KeyA' : null;
          const keyY = dy > 12 ? 'KeyS' : dy < -12 ? 'KeyW' : null;
          const keys = [keyX, keyY].filter(Boolean);
          for (const k of keys) await page.keyboard.down(k);
          if (Math.hypot(dx, dy) < 40) await page.keyboard.press('KeyV');
          await sleep(300);
          for (const k of keys) await page.keyboard.up(k);
        }
      }
      s = await state();
      check('Ember regains possession (active defending + tackle)', regained && s.ball.owner !== null && s.ball.owner.startsWith('ember'), `owner=${s.ball.owner}`);

      // Shot from a clean kickoff (the probe proves this scores): reset, then
      // drive at the goal and shoot on the run. The shot must fire
      // (ball loose + fast, or a goal freezes it loose + fast).
      await page.evaluate(() => window.__lumen.kickoff('ember'));
      await sleep(1200);
      s = await state();
      check('clean kickoff before the shot', s.ball.owner === 'ember#10', `owner=${s.ball.owner}`);
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyD');
      await sleep(500);
      await page.keyboard.down('KeyC');
      await sleep(600);
      await page.keyboard.up('KeyC');
      await page.keyboard.up('KeyD');
      await page.keyboard.up('ShiftLeft');
      s = await waitFor(state, (x) => x.ball.owner === null && x.ball.speed > 200, 4000, 'shot fires');
      check('charged shot fires (ball loose + fast)', s.ball.owner === null && s.ball.speed > 200, `owner=${s.ball.owner} speed=${s.ball.speed}`);

      // Clock must tick down during play.
      const c1 = s.clock;
      await sleep(3000);
      s = await state();
      check('match clock ticks down', s.clock < c1, `clock ${c1} -> ${s.clock}`);

      // Tackle: press V near the carrier — no crash, and the game continues.
      await page.keyboard.press('KeyV');
      await sleep(300);
      s = await state();
      check('tackle key does not break the game', s.screen === 'play', `screen=${s.screen}`);

      // Mouse pass: click a teammate's position to pass to them.
      // (Only meaningful when we have the ball; re-kickoff to be sure.)
      await page.evaluate(() => window.__lumen.kickoff('ember'));
      await sleep(1200);
      s = await state();
      check('debug kickoff resets to Ember #10', s.ball.owner === 'ember#10', `owner=${s.ball.owner}`);
      // Click far right (toward the goal) — the ball must travel that way.
      await page.mouse.click(1000, 360);
      s = await waitFor(state, (x) => x.ball.owner !== 'ember#10' || x.ball.speed > 60, 6000, 'mouse pass');
      check('mouse click passes the ball', s.ball.owner !== 'ember#10' || s.ball.speed > 60, `owner=${s.ball.owner} speed=${s.ball.speed}`);

      // Full-time: set the clock low via debug and let it run out.
      await page.evaluate(() => window.__lumen.setClock(2));
      s = await waitFor(state, (x) => x.screen === 'fulltime', 10000, 'full-time');
      check('clock hitting 0 ends the match (full-time screen)', s.screen === 'fulltime', `screen=${s.screen}`);
      check('full-time shows a score', typeof s.score.ember === 'number' && typeof s.score.tide === 'number', `score=${s.score.ember}-${s.score.tide}`);

      // Restart from full-time.
      await page.keyboard.press('Enter');
      await sleep(400);
      s = await state();
      check('Enter restarts a new match', s.screen === 'play' && s.score.ember === 0 && s.score.tide === 0, `screen=${s.screen} score=${s.score.ember}-${s.score.tide}`);

      check('0 page errors, 0 failed requests', errors.length === 0, errors.join(' | ').slice(0, 300));
      console.log(failures === 0 ? 'PLAY-TEST: ALL PASS' : `PLAY-TEST: ${failures} FAILURES`);
      process.exitCode = failures === 0 ? 0 : 1;
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
