// node render.js                 -> ovqatlandingmi-40s.mp4 (needs sound.wav: python3 sound.py)
// node render.js stills 1 20 45  -> still_<t>.png for checking frames
// add  --clean                   -> no English subtitle line (Uzbek only)
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { spawn } = require('child_process');
const path = require('path');

const FPS = 30, DUR = 40;
const args = process.argv.slice(2);
const clean = args.includes('--clean');
const pos = args.filter(a => !a.startsWith('--'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'index.html') + (clean ? '?en=0' : ''));
  await page.evaluate(() => window.ready);
  await page.waitForTimeout(300);

  if (pos[0] === 'stills') {
    for (const s of pos.slice(1)) {
      await page.evaluate(t => window.renderFrame(t), parseFloat(s));
      await page.screenshot({ path: path.join(__dirname, `still_${s}.png`) });
    }
    await browser.close();
    return;
  }

  const out = path.join(__dirname, clean ? 'ovqatlandingmi-40s-uz.mp4' : 'ovqatlandingmi-40s.mp4');
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-i', path.join(__dirname, 'sound.wav'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });

  const total = FPS * DUR;
  for (let f = 0; f < total; f++) {
    await page.evaluate(t => window.renderFrame(t), f / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 96 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 300 === 0) console.log(`frame ${f}/${total}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('wrote', out);
})();
