// Renders the knitted splash from index.html (WebGL, frame-accurate).
//
//   node render.js                         -> anorbank-knit-splash.mp4 (+ final frame PNG)
//   node render.js stills 0.5 1.2 3        -> still_<t>.png
//   options: --w 1080 (output width, height = w * 19.5 / 9)  --ss 4|1  --fps 60  --out name
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { spawn } = require('child_process');
const path = require('path');

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const W = parseInt(opt('w', '1080'), 10);
const H = Math.round(W * 19.5 / 9 / 2) * 2;
const SS = opt('ss', '4');
const FPS = parseInt(opt('fps', '60'), 10);
const OUT = opt('out', 'anorbank-knit-splash');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error(e); process.exit(1); });
  page.on('console', m => console.log('[page]', m.text()));
  await page.goto('file://' + path.join(__dirname, 'index.html') + `?render&w=${W}&ss=${SS}`);
  await page.evaluate(() => window.logoReady);
  const DURATION = await page.evaluate(() => window.DURATION);
  const shot = () => page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });

  if (argv[0] === 'stills') {
    const times = [];
    for (let i = 1; i < argv.length; i++) { if (argv[i].startsWith('--')) i++; else times.push(argv[i]); }
    for (const s of times) {
      const t0 = Date.now();
      await page.evaluate(t => window.renderFrame(t), parseFloat(s));
      require('fs').writeFileSync(path.join(__dirname, `still_${s}.png`), await shot());
      console.log(`still ${s}s  (${Date.now() - t0} ms)`);
    }
    await browser.close();
    return;
  }

  const total = Math.round(FPS * DURATION);
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart', path.join(__dirname, OUT + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });

  const t0 = Date.now();
  let last;
  for (let f = 0; f < total; f++) {
    // the last frame lands exactly on DURATION so the hold frame is the finished composition
    const t = f === total - 1 ? DURATION : f / FPS;
    await page.evaluate(tt => window.renderFrame(tt), t);
    last = await shot();
    if (!ff.stdin.write(last)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 30 === 0) console.log(`frame ${f}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  require('fs').writeFileSync(path.join(__dirname, OUT + '-final-frame.png'), last);
  await browser.close();
  console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's');
})();
