// Usage:
//   node render.js                     -> out.mp4 (needs music.wav from music.py)
//   node render.js stills 0.5 2.7 ...  -> stills/still_<t>.png
//   node render.js sheet a b step      -> stills/sheet.png (contact sheet of frames from a to b)
//   node render.js silent [fps]        -> out_silent.mp4 (video only, quick preview)
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const args = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html'));
  await page.evaluate(() => window.ready);
  const DUR = await page.evaluate(() => window.DUR);
  const outDir = path.join(__dirname, 'stills');
  fs.mkdirSync(outDir, { recursive: true });
  const shot = async t => {
    await page.evaluate(t => window.renderFrame(t), t);
    return page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  };

  if (args[0] === 'stills') {
    for (const s of args.slice(1)) {
      const t0 = Date.now();
      fs.writeFileSync(path.join(outDir, `still_${s}.png`), await shot(parseFloat(s)));
      console.log(s, Date.now() - t0, 'ms');
    }
  } else if (args[0] === 'sheet') {
    const a = parseFloat(args[1]), b = parseFloat(args[2]), step = parseFloat(args[3] || 0.1);
    const files = [];
    for (let t = a, i = 0; t <= b + 1e-6; t += step, i++) {
      const f = path.join(outDir, `sh_${String(i).padStart(3, '0')}.png`);
      fs.writeFileSync(f, await shot(+t.toFixed(4)));
      files.push(f);
    }
    const cols = Math.min(8, files.length);
    const name = args[4] || 'sheet.png';
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '1', '-i', path.join(outDir, 'sh_%03d.png'),
      '-vf', `scale=216:384,drawtext=text='%{n}':x=6:y=6:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.5,tile=${cols}x${Math.ceil(files.length / cols)}`,
      '-frames:v', '1', path.join(outDir, name)]);
    files.forEach(f => fs.unlinkSync(f));
    console.log('sheet', name, files.length, 'frames');
  } else {
    const silent = args[0] === 'silent';
    const FPS = silent && args[1] ? parseInt(args[1]) : await page.evaluate(() => window.FPS);
    const from = silent && args[2] ? parseFloat(args[2]) : 0, to = silent && args[3] ? parseFloat(args[3]) : DUR;
    const out = path.join(__dirname, silent ? 'out_silent.mp4' : 'out.mp4');
    const ffArgs = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-'];
    if (!silent) ffArgs.push('-i', path.join(__dirname, 'music.wav'));
    ffArgs.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS));
    if (!silent) ffArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(DUR));
    ffArgs.push('-movflags', '+faststart', out);
    const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
    const total = Math.round((to - from) * FPS);
    const t0 = Date.now();
    for (let f = 0; f < total; f++) {
      const buf = await shot(from + f / FPS);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 60 === 0) console.log(`frame ${f}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log('done', out);
  }
  await browser.close();
})();
