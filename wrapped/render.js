// Exports a frame-exact preview video of the stories (auto-play, no touches).
// Usage: node render.js [out.mp4]          the whole sequence
//        node render.js --each [dir]       one video per story (default: export/)
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const FPS = 30;
const EACH = process.argv[2] === '--each';           // node render.js --each [dir] → one video per story
const OUT = path.resolve((EACH ? process.argv[3] : process.argv[2]) || path.join(__dirname, EACH ? 'export' : 'preview.mp4'));
const END_HOLD = 1200;   // ms to keep the last frame
const URL = 'file://' + path.join(__dirname, 'index.html') + '?render=1';

function encoder(out) {
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=780:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  return {
    async push(buf) { if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); },
    async end() { ff.stdin.end(); await new Promise(r => ff.on('close', r)); },
  };
}
async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 852 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__wrapped && __wrapped.started);
  return page;
}
const shot = page => page.screenshot({ type: 'jpeg', quality: 95 });

// the whole sequence, with the transitions between stories
async function all() {
  const browser = await playwright.chromium.launch();
  const page = await open(browser), enc = encoder(OUT);
  const dt = 1000 / FPS;
  let f = 0, endFrames = -1;
  while (true) {
    await page.evaluate(d => __wrapped.step(d), f === 0 ? 0 : dt);
    await enc.push(await shot(page));
    f++;
    if (endFrames < 0 && await page.evaluate(() => __wrapped.ended)) endFrames = Math.round(END_HOLD / dt);
    if (endFrames >= 0 && endFrames-- === 0) break;
    if (f % 150 === 0) console.log(`frame ${f} (${(f / FPS).toFixed(1)}s)`);
  }
  await enc.end();
  await browser.close();
  console.log('saved', OUT, `${(f / FPS).toFixed(1)}s`);
}

// every story on its own, from its first frame to its last (3 browsers in parallel)
async function each() {
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = fs.readFileSync(path.join(__dirname, 'stories.js'), 'utf8');
  const ids = JSON.parse(manifest.slice(manifest.indexOf('{'), manifest.lastIndexOf('}') + 1)).stories.map(s => s.id);
  const queue = ids.map((id, i) => ({ id, i }));
  const dt = 1000 / FPS;
  await Promise.all([0, 1, 2].map(async () => {
    const browser = await playwright.chromium.launch();
    const page = await open(browser);
    for (let job; (job = queue.shift());) {
      const out = path.join(OUT, `${String(job.i + 1).padStart(2, '0')}-${job.id}.mp4`), enc = encoder(out);
      await page.evaluate(i => __wrapped.jumpTo(i), job.i);
      const dur = await page.evaluate(i => __wrapped.dur(i), job.i);
      const n = Math.floor((dur - 1) / dt);
      for (let f = 0; f <= n; f++) {
        await page.evaluate(d => __wrapped.step(d), f === 0 ? 0 : dt);
        await enc.push(await shot(page));
      }
      await enc.end();
      console.log('saved', out, `${(n / FPS).toFixed(1)}s`);
    }
    await browser.close();
  }));
}

(EACH ? each : all)();
