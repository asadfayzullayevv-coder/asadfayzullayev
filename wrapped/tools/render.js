// The videos for the app and the previews, frame-exact (deterministic seek).
//   node tools/render.js [id,id,...]            stories/<id>/video.mp4 — 1080×2360 HEVC (hvc1), background + 3D art only:
//                                               no text, no UI (the app sets every text from text.json). gold: + money.mp4
//   node tools/render.js [id,...] --preview     stories/<id>/preview.mp4 + poster.png — video.mp4 with the text layer of
//                                               overlay.html on top (what the app shows), H.264 540×1180, to look at
//   node tools/render.js --demo                 stories/gold/demo.mp4 — the receipt pulled out by a finger, money.mp4 after it opens
//   node tools/render.js --reel                 stories/reel.mp4 — every video.mp4 in story order (what the app plays)
// Size: still grain, x265 slow + aq-mode 3, crf 28 → about 1–2 MB for 9.5 s.
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn, execFileSync } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const ROOT = path.join(__dirname, '..'), FPS = 30;
const ARGS = process.argv.slice(2), PREVIEW = ARGS.includes('--preview'), REEL = ARGS.includes('--reel'), DEMO = ARGS.includes('--demo');
const ORDER = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'stories', 'text.js'), 'utf8').replace(/^window\.WRAPPED_TEXT = /, '').replace(/;\s*$/, '')));
const CRF = (ARGS.find(a => a.startsWith('--crf=')) || '--crf=28').slice(6);
const HEVC = ['-vf', 'scale=1080:2360', '-c:v', 'libx265', '-preset', 'slow', '-crf', CRF, '-tag:v', 'hvc1', '-x265-params', 'aq-mode=3:log-level=error'];

function encoder(out, input, codec) {
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), ...input, '-i', '-',
    ...codec, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  return {
    async push(buf) { if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); },
    async end() { ff.stdin.end(); await new Promise(r => ff.on('close', r)); },
  };
}

async function frames(browser, url, dpr, n, shot, push) {
  const page = await browser.newPage({ viewport: { width: 390, height: 852 }, deviceScaleFactor: dpr });
  page.on('pageerror', e => console.error(url, 'page error:', e.message));
  await page.goto('file://' + path.join(ROOT, url));
  await page.waitForFunction(() => window.__v || window.__ov);
  await page.evaluate(() => document.fonts.ready);
  const api = await page.evaluate(() => (window.__v ? '__v' : '__ov'));
  const dur = await page.evaluate(a => (window[a].duration || 0), api);
  const count = n || Math.round(dur / 1000 * FPS) + 1;
  for (let f = 0; f < count; f++) {
    await page.evaluate(([a, t]) => window[a].seek(t), [api, f * 1000 / FPS]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await push(await page.screenshot(shot), f);
  }
  await page.close(); return count;
}

async function video(browser, id) {
  const dir = path.join(ROOT, 'stories', id);
  const jobs = [['video.mp4', '']]; if (id === 'gold') jobs.push(['money.mp4', '&money=1']);
  for (const [out, q] of jobs) {
    const enc = encoder(path.join(dir, out), ['-c:v', 'mjpeg'], HEVC);
    const n = await frames(browser, `video.html?story=${id}&render=1${q}`, 1080 / 390, 0, { type: 'jpeg', quality: 95 }, b => enc.push(b));
    await enc.end();
    console.log('saved', `stories/${id}/${out}`, (n / FPS).toFixed(1) + 's', (fs.statSync(path.join(dir, out)).size / 1e6).toFixed(2), 'MB');
  }
}

async function preview(browser, id) {
  const dir = path.join(ROOT, 'stories', id), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-' + id + '-'));
  await frames(browser, `overlay.html?story=${id}&render=1`, 540 / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', path.join(dir, 'video.mp4'), '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', '[0]scale=540:1180[v];[v][1]overlay=shortest=1', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', path.join(dir, 'preview.mp4')]);
  const spec = JSON.parse(fs.readFileSync(path.join(dir, 'text.json'), 'utf8'));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(spec.shareAt + 1500, spec.duration - 100) / 1000),
    '-i', path.join(dir, 'preview.mp4'), '-frames:v', '1', path.join(dir, 'poster.png')]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved', `stories/${id}/preview.mp4`, (fs.statSync(path.join(dir, 'preview.mp4')).size / 1e6).toFixed(2), 'MB');
}

async function demo(browser) {
  const dir = path.join(ROOT, 'stories', 'gold'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-demo-'));
  await frames(browser, 'receipt.html?render=1', 540 / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  const open = 6.16;                              // receipt.html: the finger lets go → it opens → money.mp4
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', path.join(dir, 'video.mp4'), '-i', path.join(dir, 'money.mp4'),
    '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'), '-filter_complex',
    `[0]trim=0:${open + .2},setpts=PTS-STARTPTS[a];[1]setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.2:offset=${open},scale=540:1180[bg];[bg][2]overlay=shortest=1`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, 'demo.mp4')]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved stories/gold/demo.mp4', (fs.statSync(path.join(dir, 'demo.mp4')).size / 1e6).toFixed(2), 'MB');
}

(async () => {
  if (DEMO) { const b = await playwright.chromium.launch(); await demo(b); return b.close(); }
  if (REEL) {
    const list = path.join(os.tmpdir(), 'wrapped-reel.txt');
    fs.writeFileSync(list, ORDER.map(id => `file '${path.join(ROOT, 'stories', id, 'video.mp4')}'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart',
      path.join(ROOT, 'stories', 'reel.mp4')]);
    return console.log('saved stories/reel.mp4');
  }
  const arg = ARGS.find(a => !a.startsWith('--'));
  const queue = (arg ? arg.split(',') : ORDER).slice(), work = PREVIEW ? preview : video;
  const P = Math.min(PREVIEW ? 4 : 3, queue.length);
  await Promise.all(Array.from({ length: P }, async () => {
    const browser = await playwright.chromium.launch();
    for (let id; (id = queue.shift());) await work(browser, id);
    await browser.close();
  }));
})();
