// The videos for the app and the previews, frame-exact (deterministic seek).
//   node tools/render.js [id,id,...]            stories/<id>/video.<lang>.mp4 for ru, en, uz — 1080×2360 HEVC (hvc1):
//                                               background, 3D art, bank logo and the teaser in that language; no other
//                                               text, no UI (the app sets it from text.json). gold: + the receipt paper,
//                                               and money.<lang>.mp4 (it opens, banknotes fall)
//       --lang=ru,en                            only these languages      --keep  keep the masters (re-encode fast)
//       gold --money-only                       only money.<lang>.mp4
//   node tools/render.js [id,...] --preview     stories/<id>/preview.mp4 + poster.png — video.ru.mp4 with the text layer
//                                               of overlay.html on top (what the app shows), H.264 540×1180, to look at
//   node tools/render.js --demo                 stories/gold/demo.mp4 — the tab tapped, the receipt opens (money.ru.mp4), the app's
//                                               merchant data on it, two swipes to the next merchants
//   node tools/render.js --reel                 stories/reel.mp4 — every video.ru.mp4 in story order (what the app plays)
// How: the picture is filmed once per story into a near-lossless master; each language's teaser is filmed alone on
// transparent and laid over it; then x265 two-pass at the bitrate that lands each file just under 1 MB (MAX), checked.
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn, execFileSync } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const ROOT = path.join(__dirname, '..'), FPS = 30, W = 1080, H = 2360, MAX = 1e6, AIM = 968e3;
// itogi: thousands of firework sparks, gold money: fast banknotes full of fine print — in 1 MB they go to blocks and
// smears, so these two are encoded by quality instead
const BY_QUALITY = { itogi: 28, 'gold-money': 28 };
const ARGS = process.argv.slice(2), PREVIEW = ARGS.includes('--preview'), REEL = ARGS.includes('--reel'), DEMO = ARGS.includes('--demo');
const KEEP = ARGS.includes('--keep'), MONEY_ONLY = ARGS.includes('--money-only'), opt = (k, d) => (ARGS.find(a => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
const LANGS = opt('lang', 'ru,en,uz').split(','), TMP = process.env.WRAPPED_TMP || os.tmpdir();
const TEXT = JSON.parse(fs.readFileSync(path.join(ROOT, 'stories', 'text.js'), 'utf8').replace(/^window\.WRAPPED_TEXT = /, '').replace(/;\s*$/, ''));
const ORDER = Object.keys(TEXT);
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
// async: two stories render side by side, and a blocking call would stall the other one's browser
const ff = (...a) => new Promise((ok, no) => spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a], { stdio: ['ignore', 'inherit', 'inherit'] })
  .on('close', c => (c ? no(new Error('ffmpeg failed: ' + a.slice(-1))) : ok())));

function encoder(out, input, codec) {
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), ...input, '-i', '-',
    ...codec, out], { stdio: ['pipe', 'inherit', 'inherit'] });
  return {
    async push(buf) { if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); },
    async end() { ff.stdin.end(); await new Promise(r => ff.on('close', r)); },
  };
}

async function frames(browser, url, dpr, n, shot, push, until = Infinity) {
  const page = await browser.newPage({ viewport: { width: 390, height: 852 }, deviceScaleFactor: dpr });
  page.on('pageerror', e => console.error(url, 'page error:', e.message));
  await page.goto('file://' + path.join(ROOT, url));
  await page.waitForFunction(() => window.__v || window.__ov);
  await page.evaluate(() => document.fonts.ready);
  const api = await page.evaluate(() => (window.__v ? '__v' : '__ov'));
  const dur = await page.evaluate(a => (window[a].duration || 0), api);
  const count = n || Math.round(Math.min(dur, until) / 1000 * FPS) + 1;
  for (let f = 0; f < count; f++) {
    await page.evaluate(([a, t]) => window[a].seek(t), [api, f * 1000 / FPS]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await push(await page.screenshot(shot), f);
  }
  await page.close(); return count;
}

// the picture (background, 3D, logo), once: PNG frames → near-lossless 4:4:4 master, BT.709
async function master(browser, id, q, out) {
  const part = out.replace('.mkv', '.part.mkv'), enc = encoder(part, ['-c:v', 'png'], ['-vf', `scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv444p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '2', ...BT709]);
  const n = await frames(browser, `video.html?story=${id}&render=1&layer=base${q}`, W / 390, 0, { type: 'png' }, b => enc.push(b));
  await enc.end(); fs.renameSync(part, out); return n / FPS;                 // a master is whole, or not there
}

// one language's layer alone, on transparent: the teaser until it has lifted away (gold: and the receipt paper, all along)
async function teaser(browser, id, lang, dir, q = '') {
  fs.mkdirSync(dir, { recursive: true });
  const until = TEXT[id].receipt ? Infinity : Math.max(...TEXT[id].teasers[lang].flatMap(e => e.animation.map(a => a.at + a.dur))) + 100;
  await frames(browser, `video.html?story=${id}&render=1&layer=teaser&lang=${lang}${q}`, W / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(dir, String(f).padStart(4, '0') + '.png'), b), until);
}

// x265 two-pass to a size: the bitrate that fills AIM bytes; again a little lower if the file came out over MAX
// (BY_QUALITY stories: one pass at that crf, no size cap)
async function encode(src, over, dest, sec, tag, key = []) {
  const out = path.join(TMP, `${tag}.mp4`), size = await encodeTo(src, over, out, sec, tag, key);
  fs.copyFileSync(out, dest); fs.rmSync(out); return size;          // only a finished file lands in stories/
}
async function encodeTo(src, over, out, sec, tag, key) {
  const graph = over ? ['-framerate', String(FPS), '-i', path.join(over, '%04d.png'), '-filter_complex',
    `[1]scale=${W}:${H}[t];[0][t]overlay=eof_action=pass:format=yuv444,format=yuv420p`] : ['-vf', 'format=yuv420p'];
  const log = path.join(TMP, `x265-${tag}`);
  const x265 = p => ['-c:v', 'libx265', '-preset', 'slow', '-b:v', `${kbps}k`, '-x265-params',
    `pass=${p}:stats=${log}.log:aq-mode=3:aq-strength=0.9:psy-rd=1.6:psy-rdoq=1.2:bframes=6:rc-lookahead=48:keyint=300:log-level=error`];
  const crf = BY_QUALITY[Object.keys(BY_QUALITY).sort((a, b) => b.length - a.length).find(k => tag.startsWith(k))];
  if (crf) {
    await ff('-i', src, ...graph, ...key, '-c:v', 'libx265', '-preset', 'slow', '-crf', String(crf), '-x265-params',
      'aq-mode=3:aq-strength=0.9:psy-rd=1.6:psy-rdoq=1.2:bframes=6:rc-lookahead=48:keyint=300:log-level=error', ...BT709, '-tag:v', 'hvc1', '-an', '-movflags', '+faststart', out);
    return fs.statSync(out).size;
  }
  let kbps = Math.floor(AIM * 8 / sec / 1000 * .985), size = Infinity;
  for (let tries = 0; size > MAX && tries < 4; tries++) {
    await ff('-i', src, ...graph, ...key, ...x265(1), '-an', '-f', 'null', '-');
    await ff('-i', src, ...graph, ...key, ...x265(2), ...BT709, '-tag:v', 'hvc1', '-an', '-movflags', '+faststart', out);
    size = fs.statSync(out).size;
    if (size > MAX) kbps = Math.floor(kbps * AIM / size);
  }
  for (const f of fs.readdirSync(TMP)) if (f.startsWith(`x265-${tag}`)) fs.rmSync(path.join(TMP, f));
  if (size > MAX) throw new Error(`${out}: ${size} bytes, over ${MAX}`);
  return size;
}

async function video(browser, id) {
  const dir = path.join(ROOT, 'stories', id), work = path.join(TMP, 'wrapped-' + id); fs.mkdirSync(work, { recursive: true });
  const say = (f, size, sec) => console.log('saved', `stories/${id}/${f}`, sec.toFixed(1) + 's', (size / 1e6).toFixed(3), 'MB');
  const m = path.join(work, 'master.mkv'), sec = (KEEP && fs.existsSync(m)) || MONEY_ONLY ? TEXT[id].duration / 1000 : await master(browser, id, '', m);
  for (const lang of MONEY_ONLY ? [] : LANGS) {
    const t = path.join(work, 'teaser-' + lang); fs.rmSync(t, { recursive: true, force: true });
    await teaser(browser, id, lang, t);
    // gold: the app loops from loop.start, so a key frame there (instant seek)
    const key = TEXT[id].loop ? ['-force_key_frames', String(TEXT[id].loop.start / 1000), '-forced-idr', '1'] : [];
    const f = `video.${lang}.mp4`; say(f, await encode(m, t, path.join(dir, f), sec, `${id}-${lang}`, key), sec);
    fs.rmSync(t, { recursive: true, force: true });
  }
  if (id === 'gold') {                            // the receipt opens, the money falls: money.<lang>.mp4 (words on the paper)
    const M = TEXT.gold.receipt.money, mm = path.join(work, 'money.mkv');
    const ms = KEEP && fs.existsSync(mm) ? M.duration / 1000 : await master(browser, id, '&money=1', mm);
    const key = ['-force_key_frames', String(M.loop.start / 1000), '-forced-idr', '1'];      // the app loops it from there
    for (const lang of LANGS) {
      const t = path.join(work, 'money-' + lang); fs.rmSync(t, { recursive: true, force: true });
      await teaser(browser, id, lang, t, '&money=1');
      const f = `money.${lang}.mp4`; say(f, await encode(mm, t, path.join(dir, f), ms, `gold-money-${lang}`, key), ms);
      fs.rmSync(t, { recursive: true, force: true });
    }
  }
  if (!KEEP) fs.rmSync(work, { recursive: true, force: true });
}

async function preview(browser, id) {
  const dir = path.join(ROOT, 'stories', id), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-' + id + '-'));
  await frames(browser, `overlay.html?story=${id}&render=1`, 540 / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', path.join(dir, 'video.ru.mp4'), '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', '[0]scale=540:1180[v];[v][1]overlay=shortest=1', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', path.join(dir, 'preview.mp4')]);
  const spec = JSON.parse(fs.readFileSync(path.join(dir, 'text.json'), 'utf8'));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(spec.shareAt + 1500, spec.duration - 100) / 1000),
    '-i', path.join(dir, 'preview.mp4'), '-frames:v', '1', path.join(dir, 'poster.png')]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved', `stories/${id}/preview.mp4`, (fs.statSync(path.join(dir, 'preview.mp4')).size / 1e6).toFixed(2), 'MB');
}

async function demo(browser) {                  // what the app shows: the tab is tapped, the receipt opens, the data comes in, swipes
  const dir = path.join(ROOT, 'stories', 'gold'), tmp = fs.mkdtempSync(path.join(TMP, 'wrapped-demo-'));
  const tap = 6.0;                                // receipt.html TAP
  await frames(browser, 'receipt.html?render=1', 540 / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  await ff('-i', path.join(dir, 'video.ru.mp4'), '-i', path.join(dir, 'money.ru.mp4'), '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', `[0]trim=0:${tap + .15},setpts=PTS-STARTPTS[a];[1]setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.15:offset=${tap},scale=540:1180[bg];[bg][2]overlay=shortest=1`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, 'demo.mp4'));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved stories/gold/demo.mp4', (fs.statSync(path.join(dir, 'demo.mp4')).size / 1e6).toFixed(2), 'MB');
}

(async () => {
  if (DEMO) { const b = await playwright.chromium.launch(); await demo(b); return b.close(); }
  if (REEL) {
    const list = path.join(os.tmpdir(), 'wrapped-reel.txt');
    fs.writeFileSync(list, ORDER.map(id => `file '${path.join(ROOT, 'stories', id, 'video.ru.mp4')}'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart',
      path.join(ROOT, 'stories', 'reel.mp4')]);
    return console.log('saved stories/reel.mp4');
  }
  const arg = ARGS.find(a => !a.startsWith('--'));
  const queue = (arg ? arg.split(',') : ORDER).slice(), work = PREVIEW ? preview : video;
  const P = Math.min(PREVIEW ? 4 : +opt('jobs', 2), queue.length);
  await Promise.all(Array.from({ length: P }, async () => {
    const browser = await playwright.chromium.launch();
    for (let id; (id = queue.shift());) await work(browser, id);
    await browser.close();
  }));
})();
