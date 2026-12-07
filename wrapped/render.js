// Exports a frame-exact preview video of the stories (auto-play, no touches).
// Usage: node render.js [out.mp4]      needs Playwright (Chromium) and ffmpeg
const path = require('path');
const { spawn } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const FPS = 30;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'preview.mp4'));
// preview timing per story (ms); the receipt story needs longer to scroll through 5 merchants
const DUR = [4600, 4200, 4200, 4200, 4400, 4400, 11000, 4200, 4400, 4600, 4200, 4200, 4600];
const END_HOLD = 1800;

(async () => {
  const browser = await playwright.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html') + '?render=1');
  await page.waitForFunction(() => window.__wrapped && document.querySelector('.slide.on'));
  await page.evaluate(d => d.forEach((ms, i) => __wrapped.setDur(i, ms)), DUR);

  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-vf', 'scale=600:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });

  const dt = 1000 / FPS;
  let f = 0, endFrames = -1;
  while (true) {
    await page.evaluate(d => __wrapped.step(d), f === 0 ? 0 : dt);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    f++;
    if (endFrames < 0 && await page.evaluate(() => __wrapped.ended)) endFrames = Math.round(END_HOLD / dt);
    if (endFrames >= 0 && endFrames-- === 0) break;
    if (f % 150 === 0) console.log(`frame ${f} (${(f / FPS).toFixed(1)}s)`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('saved', OUT, `${(f / FPS).toFixed(1)}s`);
})();
