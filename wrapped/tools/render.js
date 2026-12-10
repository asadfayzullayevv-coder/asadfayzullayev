// Frame-exact preview video + poster for each story, from the same player the app would use.
// Usage: node tools/render.js [id,id,...] [--clean]   (default: every story in stories/bundle.js)
// Writes stories/<id>/preview.mp4 (780×1704, 30 fps, H.264, with demo UI) and poster.png.
// --clean: stories/<id>/video.mp4 for the app — 1080×2360, HEVC (hvc1), no player UI and no
//          personal lines (fields.json); the app draws those over the video.
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const ROOT = path.join(__dirname, '..');
const FPS = 30, HOLD = 600;                      // ms of the last frame kept at the end
const POSTER_AT = 0.72;                          // poster frame, as a share of the story duration

const CLEAN = process.argv.includes('--clean');
const CODEC = CLEAN
  ? ['-vf', 'scale=1080:2360', '-c:v', 'libx265', '-preset', 'slow', '-crf', '25', '-tag:v', 'hvc1', '-x265-params', 'log-level=error']
  : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18'];

function encoder(out) {
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...CODEC, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  return {
    async push(buf) { if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); },
    async end() { ff.stdin.end(); await new Promise(r => ff.on('close', r)); },
  };
}

async function story(browser, id) {
  const page = await browser.newPage({ viewport: { width: 390, height: 852 }, deviceScaleFactor: CLEAN ? 1080 / 390 : 2 });
  page.on('pageerror', e => console.error(id, 'page error:', e.message));
  let q = `?story=${id}&render=1`;
  if (CLEAN) {
    const f = path.join(ROOT, 'stories', id, 'fields.json');
    q += '&clean=1&hide=' + (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).fields.map(x => x.line).join(',') : '');
  }
  await page.goto('file://' + path.join(ROOT, 'index.html') + q);
  await page.waitForFunction(() => window.__wrapped);
  await page.evaluate(() => document.fonts.ready);
  const dur = await page.evaluate(() => __wrapped.duration);
  const dir = path.join(ROOT, 'stories', id), enc = encoder(path.join(dir, CLEAN ? 'video.mp4' : 'preview.mp4'));
  const n = Math.round((dur + HOLD) / 1000 * FPS);
  const frame = async t => {
    await page.evaluate(t => __wrapped.seek(t), t);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  for (let f = 0; f < n; f++) {
    await frame(Math.min(f * 1000 / FPS, dur));
    await enc.push(await page.screenshot({ type: 'jpeg', quality: 94 }));
  }
  await enc.end();
  if (CLEAN) { await page.close(); return console.log('saved', path.relative(ROOT, dir), 'video.mp4'); }
  await frame(dur * POSTER_AT);
  await page.screenshot({ path: path.join(dir, 'poster.png') });
  await page.close();
  console.log('saved', path.relative(ROOT, dir), `preview.mp4 ${(n / FPS).toFixed(1)}s, poster.png`);
}

(async () => {
  const bundle = fs.readFileSync(path.join(ROOT, 'stories', 'bundle.js'), 'utf8');
  const all = [...bundle.matchAll(/^ {2}"([\w-]+)": /gm)].map(m => m[1]);
  const arg = process.argv.slice(2).find(a => !a.startsWith('--'));
  const ids = arg ? arg.split(',') : all;
  const queue = ids.slice();
  await Promise.all([0, 1, 2].slice(0, Math.min(3, ids.length)).map(async () => {
    const browser = await playwright.chromium.launch();
    for (let id; (id = queue.shift());) await story(browser, id);
    await browser.close();
  }));
})();
