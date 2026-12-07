// Render the 4 deterministic screenshots for LUMEN LEAGUE.
// Usage: node shot.cjs [port] — serves game/ itself, loads each ?shot=
// scene at 1280x720, waits for window.__shotReady, saves a JPEG.
// Re-running must produce byte-identical files (fixed seed, fixed scenes).
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('/home/hatch/workspace/garapan-wc-browser/node_modules/puppeteer');

const BUILD = __dirname;
const SHOTS = JSON.parse(fs.readFileSync(path.join(BUILD, 'shots.json'), 'utf8'));
const PORT = Number(process.argv[2] || 8901);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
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
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
      page.on('requestfailed', (r) => errors.push(`reqfail: ${r.url()}`));
      for (const shot of SHOTS) {
        await page.goto(`http://127.0.0.1:${PORT}/index.html${shot.query}`, { waitUntil: 'networkidle0', timeout: 30000 });
        await page.waitForFunction('window.__shotReady === true', { timeout: 60000 });
        await sleep(150);
        const out = path.join(BUILD, 'screenshots', shot.name);
        await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
        const size = fs.statSync(out).size;
        const st = await page.evaluate(() => window.__lumen.state());
        console.log(`${shot.name}: ${size} bytes, screen=${st.screen} score=${st.score.ember}-${st.score.tide} clock=${st.clock} ball=${st.ball.owner || 'loose'} speed=${st.ball.speed}`);
      }
      console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : '0 page errors, 0 failed requests');
      if (errors.length) process.exitCode = 1;
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
