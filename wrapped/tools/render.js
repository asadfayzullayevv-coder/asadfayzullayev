// The videos for the app and the previews, frame-exact (deterministic seek).
//   node tools/render.js [id,id,...]            stories/<id>/teaser.mp4 + result.mp4 (cut at the reveal, played back to
//                                               back) — 1080×2360 HEVC Main10 (hvc1), both together under 1 MB: background, 3D art and
//                                               the bank logo; no words, no UI (one file for every language: the app sets
//                                               every text, the teaser too, from text.json). gold: + money.mp4 (banknotes
//                                               fall; the app's receipt lies over them)
//       --keep                                  keep the masters (re-encode fast)       gold --money-only   only money.mp4
//   node tools/render.js [id,...] --preview     stories/<id>/preview.mp4 + poster.png — teaser + result with the text layer
//                                               of overlay.html on top (what the app shows, ru), full size, HEVC Main10, to look at
//   node tools/render.js --demo                 stories/gold/demo.mp4 — what the app does over teaser + result → money.mp4: the receipt tab
//                                               tapped, the receipt opens, the merchants paged like stories (receipt.html)
//   node tools/render.js --reel                 stories/reel.mp4 — the demo with texts: every preview.mp4 in story order
//                                               (gold: demo.mp4)
// How: the picture is filmed into a near-lossless master, then x265 two-pass at the bitrate that lands the story just
// under 1 MB (MAX), checked, with an IDR key frame at the reveal; there it is cut in two without re-encoding.
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn, execFileSync } = require('child_process');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/node22/lib/node_modules/playwright'); }

const ROOT = path.join(__dirname, '..'), FPS = 30, W = 1080, H = 2360, MAX = 1e6, AIM = 968e3;
// itogi: thousands of firework sparks, gold money: fast banknotes full of fine print — in 1 MB they go to blocks and
// smears, so these two get a bigger budget (bytes): the sizes they had at crf 28 in 8 bit
const BUDGET = { itogi: 3.75e6, 'gold-money': 2.85e6 };
const budget = tag => BUDGET[Object.keys(BUDGET).sort((a, b) => b.length - a.length).find(k => tag.startsWith(k))];
const limits = tag => (budget(tag) ? [budget(tag) * .968, budget(tag)] : [AIM, MAX]);       // [aim, max]
const ARGS = process.argv.slice(2), PREVIEW = ARGS.includes('--preview'), REEL = ARGS.includes('--reel'), DEMO = ARGS.includes('--demo');
const KEEP = ARGS.includes('--keep'), MONEY_ONLY = ARGS.includes('--money-only'), opt = (k, d) => (ARGS.find(a => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
const TMP = process.env.WRAPPED_TMP || os.tmpdir();
const TEXT = JSON.parse(fs.readFileSync(path.join(ROOT, 'stories', 'text.js'), 'utf8').replace(/^window\.WRAPPED_TEXT = /, '').replace(/;\s*$/, ''));
const ORDER = Object.keys(TEXT);
// the previews, the demo and the reel (for people to look at, not shipped): full size, HEVC Main10 like the clips, encoded
// once (headers in every keyframe, so the reel joins them as they are)
const SHOW = ['-c:v', 'libx265', '-preset', 'medium', '-crf', '20', '-x265-params', 'log-level=error:repeat-headers=1', '-tag:v', 'hvc1',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart'];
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
  await page.waitForFunction(() => window.__v || window.__ov, null, { timeout: 180e3 });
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
  const n = await frames(browser, `video.html?story=${id}&render=1${q}`, W / 390, 0, { type: 'png' }, b => enc.push(b));
  await enc.end(); fs.renameSync(part, out); return n / FPS;                 // a master is whole, or not there
}

// x265 two-pass to a size: the bitrate that fills AIM bytes; again a little lower if the file came out over MAX
// (BUDGET stories: their own budget)
async function encode(src, over, dest, sec, tag, key = []) {
  const out = path.join(TMP, `${tag}.mp4`), size = await encodeTo(src, over, out, sec, tag, key);
  fs.copyFileSync(out, dest); fs.rmSync(out); return size;          // only a finished file lands in stories/
}
async function encodeTo(src, over, out, sec, tag, key) {
  const graph = over ? ['-framerate', String(FPS), '-i', path.join(over, '%04d.png'), '-filter_complex',
    `[1]scale=${W}:${H}[t];[0][t]overlay=eof_action=pass:format=yuv444,format=yuv420p10le`] : ['-vf', 'format=yuv420p10le'];   // HEVC Main10: cleaner at the same size, no banding
  const log = path.join(TMP, `x265-${tag}`);
  const x265 = p => ['-c:v', 'libx265', '-preset', 'slow', '-b:v', `${kbps}k`, '-x265-params',
    `pass=${p}:stats=${log}.log:aq-mode=3:aq-strength=0.9:psy-rd=1.6:psy-rdoq=1.2:bframes=6:rc-lookahead=48:keyint=300:log-level=error`];
  const [aim, max] = limits(tag);
  let kbps = Math.floor(aim * 8 / sec / 1000 * .985), size = Infinity;
  for (let tries = 0; size > max && tries < 4; tries++) {
    await ff('-i', src, ...graph, ...key, ...x265(1), '-an', '-f', 'null', '-');
    await ff('-i', src, ...graph, ...key, ...x265(2), ...BT709, '-tag:v', 'hvc1', '-an', '-movflags', '+faststart', out);
    size = fs.statSync(out).size;
    if (size > max) kbps = Math.floor(kbps * aim / size);
  }
  for (const f of fs.readdirSync(TMP)) if (f.startsWith(`x265-${tag}`)) fs.rmSync(path.join(TMP, f));
  if (size > max) throw new Error(`${out}: ${size} bytes, over ${max}`);
  return size;
}

async function video(browser, id) {
  const dir = path.join(ROOT, 'stories', id), work = path.join(TMP, 'wrapped-' + id); fs.mkdirSync(work, { recursive: true });
  const say = (f, size, sec) => console.log('saved', `stories/${id}/${f}`, sec.toFixed(1) + 's', (size / 1e6).toFixed(3), 'MB');
  const m = path.join(work, 'master.mkv'), sec = (KEEP && fs.existsSync(m)) || MONEY_ONLY ? TEXT[id].duration / 1000 : await master(browser, id, '', m);
  if (!MONEY_ONLY) {
    // an IDR at the reveal: the cut between teaser.mp4 and result.mp4; gold: and at loop.start (the app loops from there)
    const R = TEXT[id].reveal / 1000, ks = [R, ...(TEXT[id].loop ? [TEXT[id].loop.start / 1000] : [])];
    const full = path.join(TMP, `${id}-full.mp4`), size = await encodeTo(m, null, full, sec, id, ['-force_key_frames', ks.join(','), '-forced-idr', '1']);
    const t = path.join(TMP, `${id}-teaser.mp4`), r = path.join(TMP, `${id}-result.mp4`);
    // the teaser: the frames before the IDR — in decode order too (no leading pictures), so a frame count cuts it exactly
    await ff('-i', full, '-frames:v', String(Math.round(R * FPS)), '-c', 'copy', '-tag:v', 'hvc1', '-movflags', '+faststart', t);
    await ff('-ss', String(R), '-i', full, '-c', 'copy', '-tag:v', 'hvc1', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart', r);
    const st = fs.statSync(t).size, sr = fs.statSync(r).size;
    if (st + sr > limits(id)[1]) throw new Error(`${id}: teaser + result ${st + sr} bytes, over ${limits(id)[1]}`);
    fs.copyFileSync(t, path.join(dir, 'teaser.mp4')); fs.copyFileSync(r, path.join(dir, 'result.mp4'));        // only whole files
    [full, t, r].forEach(f => fs.rmSync(f));
    say('teaser.mp4', st, R); say('result.mp4', sr, sec - R);
  }
  if (id === 'gold') {                            // the receipt opens, the money falls: money.mp4
    const M = TEXT.gold.receipt.money, mm = path.join(work, 'money.mkv');
    const ms = KEEP && fs.existsSync(mm) ? M.duration / 1000 : await master(browser, id, '&money=1', mm);
    const key = ['-force_key_frames', String(M.loop.start / 1000), '-forced-idr', '1'];      // the app loops it from there
    say('money.mp4', await encode(mm, null, path.join(dir, 'money.mp4'), ms, 'gold-money', key), ms);
  }
  if (!KEEP) fs.rmSync(work, { recursive: true, force: true });
}

async function preview(browser, id) {
  const dir = path.join(ROOT, 'stories', id), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-' + id + '-'));
  await frames(browser, `overlay.html?story=${id}&render=1`, W / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', path.join(dir, 'teaser.mp4'), '-i', path.join(dir, 'result.mp4'), '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', `[0][1]concat=n=2:v=1:a=0[v];[2]scale=${W}:${H}[t];[v][t]overlay=shortest=1:format=yuv444,format=yuv420p10le`, ...SHOW, path.join(dir, 'preview.mp4')]);
  const spec = JSON.parse(fs.readFileSync(path.join(dir, 'text.json'), 'utf8'));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(spec.shareAt + 1500, spec.duration - 100) / 1000),
    '-i', path.join(dir, 'preview.mp4'), '-frames:v', '1', '-vf', 'scale=540:-2', path.join(dir, 'poster.png')]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved', `stories/${id}/preview.mp4`, (fs.statSync(path.join(dir, 'preview.mp4')).size / 1e6).toFixed(2), 'MB');
}

async function demo(browser) {                  // what the app shows: the tab is tapped, the receipt opens, the words and data come in, swipes
  const dir = path.join(ROOT, 'stories', 'gold'), tmp = fs.mkdtempSync(path.join(TMP, 'wrapped-demo-'));
  const tap = 6.0;                                // receipt.html TAP
  await frames(browser, 'receipt.html?render=1', W / 390, 0, { type: 'png', omitBackground: true },
    (b, f) => fs.writeFileSync(path.join(tmp, String(f).padStart(4, '0') + '.png'), b));
  await ff('-i', path.join(dir, 'teaser.mp4'), '-i', path.join(dir, 'result.mp4'), '-i', path.join(dir, 'money.mp4'), '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', `[0][1]concat=n=2:v=1:a=0,trim=0:${tap + .15},setpts=PTS-STARTPTS,settb=AVTB[a];[2]setpts=PTS-STARTPTS,settb=AVTB[b];[a][b]xfade=transition=fade:duration=0.15:offset=${tap}[bg];[3]scale=${W}:${H}[t];[bg][t]overlay=shortest=1:format=yuv444,format=yuv420p10le`,
    ...SHOW, path.join(dir, 'demo.mp4'));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('saved stories/gold/demo.mp4', (fs.statSync(path.join(dir, 'demo.mp4')).size / 1e6).toFixed(2), 'MB');
}

(async () => {
  if (DEMO) { const b = await playwright.chromium.launch(); await demo(b); return b.close(); }
  if (REEL) {                                   // the demo with texts: every preview.mp4 in order, gold — its demo.mp4
    const files = ORDER.map(id => path.join(ROOT, 'stories', id, id === 'gold' ? 'demo.mp4' : 'preview.mp4'));
    const list = path.join(TMP, 'reel.txt'); fs.writeFileSync(list, files.map(f => `file '${f}'\n`).join(''));
    await ff('-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-tag:v', 'hvc1', '-movflags', '+faststart', path.join(ROOT, 'stories', 'reel.mp4'));
    return console.log('saved stories/reel.mp4', (fs.statSync(path.join(ROOT, 'stories', 'reel.mp4')).size / 1e6).toFixed(2), 'MB');
  }
  const arg = ARGS.find(a => !a.startsWith('--'));
  const queue = (arg ? arg.split(',') : ORDER).slice(), work = PREVIEW ? preview : video;
  const P = Math.min(PREVIEW ? 2 : +opt('jobs', 2), queue.length);
  await Promise.all(Array.from({ length: P }, async () => {
    const browser = await playwright.chromium.launch();
    for (let id; (id = queue.shift());) await work(browser, id);
    await browser.close();
  }));
})();
