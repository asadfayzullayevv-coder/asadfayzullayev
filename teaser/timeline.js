// Anorbank "Итоги 2026" Instagram teaser — gradient style, 120 BPM (beat = 0.5 s).
'use strict';
const BPM = 120;
const DUR = 13.0, FPS = 60;

// ---------------- palette ----------------
const P = {
  violet: [.42, .12, .86], violetL: [.68, .32, .98], lilac: [.88, .72, 1.0], magenta: [.82, .27, .93], deepV: [.16, .04, .36],
  pinkF: [.98, .56, .84], flameO: [1.0, .56, .20], flameY: [1.0, .84, .36], night: [.07, .02, .16],
  bgV: [.30, .08, .66], bgM: [.60, .15, .78], bgD: [.17, .05, .42],
};

// ---------------- helpers ----------------
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, p) => a + (b - a) * p;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eOut = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
const eIn = x => x <= 0 ? 0 : Math.pow(2, 10 * (x - 1));
const cOut = x => 1 - Math.pow(1 - x, 3);
const cIn = x => x * x * x;
const cInOut = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const backOut = (x, s = 1.7) => x >= 1 ? 1 : 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const decay = (t, t0, k) => t < t0 ? 0 : Math.exp(-(t - t0) * k);
const mixC = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

const DISPLAY = s => `italic 900 ${s}px Rubik`;
let ctxM;
const mCache = {};
function mBase(text) {
  if (!mCache[text]) {
    ctxM.font = DISPLAY(200);
    const m = ctxM.measureText(text), pre = [];
    for (let i = 0; i <= text.length; i++) pre.push(ctxM.measureText(text.slice(0, i)).width);
    mCache[text] = { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, pre };
  }
  return mCache[text];
}
const sizeForW = (text, w) => { const m = mBase(text); return 200 * w / (m.l + m.r); };
const sizeForH = (text, h) => { const m = mBase(text); return 200 * h / (m.a + m.d); };
const box = (text, size) => { const m = mBase(text), k = size / 200; return { w: (m.l + m.r) * k, h: (m.a + m.d) * k }; };
// ink-centred text; optional per-letter hook fn(i) -> {dx, dy, sc, a}
function word(ctx, text, size, cx, cy, color, fn = null) {
  const m = mBase(text), k = size / 200;
  const x0 = cx - ((m.r - m.l) * k) / 2, y0 = cy + ((m.a - m.d) * k) / 2;
  ctx.font = DISPLAY(size); ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  if (!fn) { ctx.fillText(text, x0, y0); return; }
  for (let i = 0; i < text.length; i++) {
    const o = fn(i, text.length);
    if (o.a !== undefined && o.a <= 0.002) continue;
    const lx = x0 + m.pre[i] * k, lw = (m.pre[i + 1] - m.pre[i]) * k;
    ctx.save(); ctx.globalAlpha = o.a ?? 1;
    ctx.translate(lx + lw / 2 + (o.dx || 0), y0 - m.a * k / 2 + (o.dy || 0));
    if (o.sc !== undefined) ctx.scale(Math.max(o.sc, 1e-3), Math.max(o.sc, 1e-3));
    ctx.fillText(text[i], -lw / 2, m.a * k / 2);
    ctx.restore();
  }
}
function label(ctx, text, x, y, align = 'left', size = 28, ls = 4, a = 1) {
  ctx.globalAlpha = a;
  ctx.font = `600 ${size}px Inter`; ctx.fillStyle = '#fff6ee'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.letterSpacing = ls + 'px'; ctx.fillText(text, x + (align === 'center' ? ls / 2 : 0), y); ctx.letterSpacing = '0px';
  ctx.globalAlpha = 1;
}
function camT(ctx, cam) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(W / 2, H / 2); ctx.rotate(cam[3]); ctx.scale(cam[2], cam[2]); ctx.translate(-cam[0], -cam[1]); }
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

let eng;
const CX = W / 2, CY = H / 2;

// mesh-gradient fill: four colour points orbiting the glyph centre
function setFill(cols, cx, cy, t, spin = 1, rad = 560) {
  const u = eng.u;
  for (let i = 0; i < 4; i++) {
    const a = t * .55 * spin + i * Math.PI / 2 + (i % 2 ? .4 : 0);
    const r = rad * (i % 2 ? .75 : 1.1);
    u.fillP[i * 2] = cx + Math.cos(a) * r * .8; u.fillP[i * 2 + 1] = cy + Math.sin(a) * r * 1.2;
    u.fillC.set(cols[i], i * 3);
  }
}
// soft gooey blobs in the background
function setBlobs(list) {
  const u = eng.u;
  for (let i = 0; i < 6; i++) {
    const b = list[i];
    if (!b) { u.blobP[i * 3 + 2] = 0; continue; }
    u.blobP.set([b[0], b[1], b[2]], i * 3); u.blobC.set(b[3], i * 3);
  }
}
function orbit(t, i, cx, cy, ax, ay, sp) {
  return [cx + Math.sin(t * sp * (.7 + i * .13) + i * 2.1) * ax, cy + Math.cos(t * sp * (.6 + i * .11) + i * 1.3) * ay];
}


// ---------------- flames (the "Итоги" banner motif, drawn, not emoji) ----------------
function flamePath(c, sway, tongue) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-.26, 0, -.42, -.17, -.42, -.39);
  c.bezierCurveTo(-.42, -.52, -.36, -.62, -.29 + tongue, -.73);
  c.bezierCurveTo(-.23, -.63, -.16, -.58, -.10, -.57);
  c.bezierCurveTo(-.13, -.76, -.03, -.90, .06 + sway, -1.0);
  c.bezierCurveTo(.22, -.83, .42, -.63, .42, -.39);
  c.bezierCurveTo(.42, -.17, .26, 0, 0, 0);
  c.closePath();
}
function flame(c, x, y, h, o = {}) {
  const t = o.t || 0, s = o.seed || 0;
  if (h < 2 || (o.a ?? 1) <= .01) return;
  const sway = .07 * Math.sin(t * 5.3 + s) + .03 * Math.sin(t * 11.7 + s * 2);
  const tongue = .04 * Math.sin(t * 7.1 + s * 3);
  const fl = 1 + .045 * Math.sin(t * 9.3 + s) + .02 * Math.sin(t * 17 + s);
  c.save();
  c.globalAlpha = o.a ?? 1;
  c.filter = o.blur > .5 ? `blur(${o.blur}px)` : 'none';
  c.translate(x, y + h * .5); c.rotate(o.rot || 0); c.scale(h, h * fl);
  c.shadowColor = 'rgba(255,120,70,.55)'; c.shadowBlur = h * .45;
  flamePath(c, sway, tongue);
  const g = c.createLinearGradient(0, 0, 0, -1);
  g.addColorStop(0, '#ffe36b'); g.addColorStop(.38, '#ffbd3c'); g.addColorStop(.72, '#ff8c3c'); g.addColorStop(1, '#f58fd2');
  c.fillStyle = g; c.fill();
  c.shadowBlur = 0; c.shadowColor = 'transparent';
  c.clip();
  // warm core and a lilac bounce light from the violet surroundings
  let r = c.createRadialGradient(-.04, -.24, 0, -.04, -.24, .34);
  r.addColorStop(0, 'rgba(255,252,225,.85)'); r.addColorStop(1, 'rgba(255,240,200,0)');
  c.fillStyle = r; c.fillRect(-1, -1.2, 2, 1.4);
  r = c.createRadialGradient(.44, -.5, 0, .44, -.5, .36);
  r.addColorStop(0, 'rgba(214,150,255,.75)'); r.addColorStop(1, 'rgba(214,150,255,0)');
  c.fillStyle = r; c.fillRect(-1, -1.2, 2, 1.4);
  r = c.createRadialGradient(-.42, -.62, 0, -.42, -.62, .3);
  r.addColorStop(0, 'rgba(255,170,220,.55)'); r.addColorStop(1, 'rgba(255,170,220,0)');
  c.fillStyle = r; c.fillRect(-1, -1.2, 2, 1.4);
  c.restore();
}
// a set of flames placed in screen space, parallaxed by the camera zoom; far ones go behind the type
function flames(list, t, opt = {}) {
  const z = opt.z || 1, a = opt.a ?? 1;
  for (const f of list) {
    const [x0, y0, h0, d, seed] = f;
    const k = Math.pow(z, .35 + d * .9);
    const rise = (opt.rise || 0) * (40 + 60 * d) * t;
    const x = CX + (x0 + 14 * Math.sin(t * .9 + seed) - CX) * k;
    const y = CY + (y0 - rise + 10 * Math.cos(t * 1.1 + seed) - CY) * k;
    const near = d > .5;
    const c = near ? eng.ovl.ctx : eng.under.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pop = opt.pop ? opt.pop(f) : 1;
    flame(c, x, y, h0 * k * pop, { t, seed, rot: .25 * Math.sin(seed * 3.7), blur: near ? 3 + d * 9 : 1.5 + (1 - d) * 3, a: a * (near ? .95 : .85) });
    if (near) eng.used.ovl = true; else eng.used.under = true;
  }
}

// ---------------- countdown 0–6 s ----------------
const DIGITS = ['5', '4', '3', '2', '1'];
const WORDS = ['ПЯТЬ', 'ЧЕТЫРЕ', 'ТРИ', 'ДВА', 'ОДИН'];
const FILLS = [
  [P.violetL, P.magenta, P.lilac, P.violet],
  [P.magenta, P.violetL, P.pinkF, P.lilac],
  [P.lilac, P.violet, P.magenta, P.pinkF],
  [P.violetL, P.pinkF, P.magenta, P.violet],
  [P.magenta, P.violetL, P.lilac, P.violet],
];
const HOT = [P.flameO, P.flameY, P.pinkF, P.magenta];
// flames around the numbers: [x, y, height, depth 0..1, seed]
const F_CD = [[170, 1540, 120, .35, 1], [905, 1640, 170, .8, 2], [880, 360, 95, .25, 3], [140, 330, 70, .12, 4], [985, 1060, 58, .08, 5], [80, 980, 230, .95, 6]];
function cdFlames(t, i, z, a) {
  const mir = i % 2 ? (f => [W - f[0], f[1], f[2], f[3], f[4] + i * 1.7]) : (f => [f[0], f[1], f[2], f[3], f[4] + i * 1.7]);
  flames(F_CD.map(mir), t, { z, a, rise: .4 });
}
const DIG_H = 1420;
function digit(i, cam, o = {}) {
  const m = eng.mask.ctx;
  camT(m, cam);
  const s = sizeForH(DIGITS[i], DIG_H);
  m.save(); m.translate(o.x ?? CX, o.y ?? CY); m.rotate(o.rot || 0); m.scale(o.sx ?? 1, o.sy ?? 1);
  word(m, DIGITS[i], s, 0, 0, '#fff');
  m.restore();
  eng.used.mask = true;
}
function chrome(t, n, a = 1) {
  const c = eng.ovl.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const x0 = 48, x1 = W - 48, gap = 12, segW = (x1 - x0 - gap * 4) / 5;
  c.fillStyle = '#fff6ee';
  for (let i = 0; i < 5; i++) {
    const f = i < 4 ? clamp(t - i) : prog(t, 4, 5.15);
    const x = x0 + i * (segW + gap);
    c.globalAlpha = .28 * a; rr(c, x, 64, segW, 5, 2.5); c.fill();
    c.globalAlpha = a; if (f > 0) { rr(c, x, 64, Math.max(5, segW * f), 5, 2.5); c.fill(); }
  }
  c.globalAlpha = 1;
  label(c, `0${n} / 05`, 48, 1852, 'left', 26, 4, .85 * a);
  label(c, '2026', W - 48, 1852, 'right', 26, 4, .85 * a);
  eng.used.ovl = true;
}
function wordLabel(i, a, y = 1690) {
  if (a <= .01) return;
  const c = eng.ovl.ctx; c.setTransform(1, 0, 0, 1, 0, 0);
  label(c, WORDS[i], CX, y, 'center', 30, 22, a);
}
// violet atmosphere like the banner: deep violet, magenta light leaking in from the edges
function bgGlow(t, k = 1) {
  setBlobs([
    [...orbit(t, 0, 60, 1700, 160, 140, .5), 560, P.bgM],
    [...orbit(t, 1, 1040, 260, 140, 160, .45), 520, P.bgV],
    [...orbit(t, 2, 540, 960, 200, 260, .35), 620, P.bgD],
    [...orbit(t, 3, 1000, 1500, 120, 160, .4), 380, P.bgV],
  ]);
  eng.u.blobAmt = Math.min(1, .8 * k); eng.u.blobSoft = .95;
  eng.u.shadow = .4; eng.u.halo = .75;
}

function countdown(t) {
  const u = eng.u, dt = 1 / FPS;
  u.base = [.075, .02, .17];
  bgGlow(t);
  if (t < 1.0) {
    // 5: lens settles from defocus, then the camera dives into the stroke
    const zf = q => Math.exp(Math.log(18) * eIn(prog(q, .76, 1.0)));
    const z = zf(t), m = cOut(prog(t, .7, .98));
    const piv = [CX - 80, CY + 330];
    const cam = [lerp(CX, piv[0], m), lerp(CY, piv[1], m), z, 0];
    u.cam = cam;
    const s = lerp(1.08, 1, eOut(prog(t, 0, .6))) * (1 + .04 * t);
    digit(0, cam, { sx: s, sy: s, rot: -.03 });
    setFill(FILLS[0], CX, CY, t);
    u.defocus = .035 * (1 - cOut(prog(t, 0, .4)));
    u.expo = cOut(prog(t, 0, .25));
    u.zb = clamp(Math.log(z / zf(t - dt)) * 3, 0, .7);
    wordLabel(0, prog(t, .15, .35) * (1 - prog(t, .7, .8)));
    chrome(t, 5, 1 - prog(t, .78, .9));
  } else if (t < 2.0) {
    // 4: pull back out of the stroke, then a focus pull away
    const zf = q => Math.exp(Math.log(18) * (1 - eOut(prog(q, 1.0, 1.5))));
    const z = zf(t), m = 1 - cOut(prog(t, 1.0, 1.42));
    const piv = [CX + 260, CY + 200];
    const cam = [lerp(CX, piv[0], m), lerp(CY, piv[1], m), z, 0];
    u.cam = cam;
    const s = 1 + .05 * (t - 1) + .1 * cIn(prog(t, 1.75, 2.0));
    digit(1, cam, { sx: s, sy: s });
    setFill(FILLS[1], CX, CY, t, -1);
    u.zb = clamp(Math.log(zf(t - dt) / z) * 3, 0, .7);
    u.defocus = .07 * cIn(prog(t, 1.74, 2.0));
    wordLabel(1, prog(t, 1.3, 1.45) * (1 - prog(t, 1.72, 1.8)));
    chrome(t, 4, prog(t, 1.25, 1.4));
  } else if (t < 3.0) {
    // 3: focus pull in, then a spiral zoom
    const zf = q => Math.exp(Math.log(14) * eIn(prog(q, .78 + 2, 3.0)));
    const z = zf(t), rot = .5 * eIn(prog(t, 2.72, 3.0));
    const cam = [CX, CY + 120 * cOut(prog(t, 2.7, 3.0)), z, rot];
    u.cam = cam;
    const s = lerp(1.12, 1, cOut(prog(t, 2.0, 2.45))) * (1 + .04 * (t - 2));
    digit(2, cam, { sx: s, sy: s, rot: .02 });
    setFill(FILLS[2], CX, CY, t);
    u.defocus = .07 * (1 - cOut(prog(t, 2.0, 2.38)));
    u.zb = clamp(Math.log(z / zf(t - dt)) * 3, 0, .6);
    wordLabel(2, prog(t, 2.25, 2.4) * (1 - prog(t, 2.68, 2.76)));
    chrome(t, 3, prog(t, 2.2, 2.35) * (1 - prog(t, 2.72, 2.8)));
  } else if (t < 4.0) {
    // 2: counter-rotating pull out, then whip left
    const zf = q => Math.exp(Math.log(14) * (1 - eOut(prog(q, 3.0, 3.5))));
    const z = zf(t), rot = -.5 * (1 - eOut(prog(t, 3.0, 3.55)));
    const whip = q => 1500 * cIn(prog(q, 3.8, 4.0));
    const cam = [CX + whip(t), CY, z, rot];
    u.cam = cam;
    digit(3, cam, { sx: 1 + .04 * (t - 3), sy: 1 + .04 * (t - 3), rot: -.02 });
    if (t > 3.85) digit(4, cam, { x: CX + 1500, y: CY });
    setFill(FILLS[3], CX, CY, t, -1);
    u.zb = clamp(Math.log(zf(t - dt) / z) * 3, 0, .6);
    u.db = [(whip(t) - whip(t - dt)) / W * 1.6, 0];
    wordLabel(3, prog(t, 3.35, 3.5) * (1 - prog(t, 3.7, 3.78)));
    chrome(t, 2, prog(t, 3.3, 3.45) * (1 - prog(t, 3.75, 3.82)));
  } else if (t < 5.5) {
    one(t);
  } else {
    pauseBeat(t);
  }
  if (t < 5.4) cdFlames(t, Math.min(4, Math.floor(t)), u.cam[2], 1 - prog(t, 5.1, 5.35));
}

const HITS1 = [4.5, 4.75, 5.0, 5.125, 5.25, 5.375];
function one(t) {
  const u = eng.u, dt = 1 / FPS;
  const land = q => 1500 * (1 - cOut(prog(q, 4.0, 4.32)));
  const camX = CX + 1500 - land(t);
  const z = 1 + .16 * cIn(prog(t, 4.1, 5.4));
  const cam = [camX, CY, z, 0];
  u.cam = cam;
  u.db = [(land(t - dt) - land(t)) / W * 1.6, 0];
  let pulse = 0, n = 0; for (const h of HITS1) { pulse += .045 * decay(t, h, 14); if (t >= h) n++; }
  const squeeze = eIn(prog(t, 5.12, 5.42));
  const sx = (1 + pulse) * lerp(1, .035, squeeze), sy = (1 + pulse) * lerp(1, 1.5, cIn(prog(t, 5.12, 5.42)));
  if (t < 4.12) digit(3, cam, { x: CX, y: CY, sx: 1.04, sy: 1.04, rot: -.02 });
  digit(4, cam, { x: CX + 1500, y: CY, sx, sy: sy * (1 - eIn(prog(t, 5.42, 5.5))) });
  // the gradient rotates a quarter turn on every hit and heats up towards flame colours
  const heat = clamp((n + 2 * pulse) / 6);
  setFill(FILLS[4].map((c, k) => mixC(c, HOT[k], heat)), CX + 1500, CY, t + n * .9, 1, 560);
  u.halo = .75 + 4 * pulse + 1.5 * squeeze;
  u.softEdge = .35 + .4 * squeeze;
  bgGlow(t, 1 + n * .25);
  u.expo = 1 + 2.5 * pulse;
  wordLabel(4, prog(t, 4.3, 4.45) * (1 - prog(t, 5.0, 5.1)));
  chrome(t, 1, prog(t, 4.25, 4.4) * (1 - prog(t, 5.15, 5.3)));
}

function pauseBeat(t) {
  const u = eng.u, dt = 1 / FPS;
  u.base = [.05, .014, .11];
  // the "1" collapses into a single flame that breathes on the two heartbeats, then rushes into the lens
  const hb = .16 * decay(t, 5.62, 10) + .12 * decay(t, 5.8, 10);
  const rush = q => Math.exp(Math.log(16) * eIn(prog(q, 5.84, 6.0)));
  const h = 300 * backOut(prog(t, 5.5, 5.66), 2.2) * (1 + hb) * rush(t);
  setBlobs([[CX, CY + 40, 260 + 380 * hb + 200 * prog(t, 5.5, 5.7), [.36, .10, .42]], [CX, CY + 320, 420, P.bgD]]);
  u.blobAmt = .9 * prog(t, 5.48, 5.6); u.blobSoft = 1;
  const c = eng.ovl.ctx; c.setTransform(1, 0, 0, 1, 0, 0);
  flame(c, CX, CY + 30, h, { t, seed: 9, blur: 1 + 30 * eIn(prog(t, 5.86, 6.0)) });
  label(c, 'ГОТОВЫ?', CX, CY + 330, 'center', 34, 22, prog(t, 5.6, 5.7) * (1 - prog(t, 5.84, 5.9)));
  eng.used.ovl = true;
  u.zb = clamp(Math.log(rush(t) / rush(t - dt)) * 3, 0, .7);
  u.flash = .9 * eIn(prog(t, 5.9, 6.0)); u.flashC = [1, .78, .5];
}

// ---------------- drop 6–10 s ----------------
const SLAMS = [
  { text: 'ВАШИ', t: 6.0, liquid: false, blobs: [P.bgV, P.bgM, P.bgD] },
  { text: 'ИТОГИ', t: 6.5, liquid: true, blobs: [P.bgM, P.bgV, P.bgD] },
  { text: '2026', t: 7.0, liquid: true, blobs: [P.bgD, P.bgV, P.bgM] },
  { text: 'ГОДА', t: 7.5, liquid: false, blobs: [P.bgV, P.bgD, P.bgM] },
];
// banner violet for "ИТОГИ 2026", moving softly inside the letters
const BANNER_FILL = [[.80, .50, 1.0], [.64, .25, .98], [.92, .70, 1.0], [.74, .36, .99]];
function dropBlobs(t, cols, burst) {
  const k = backOut(burst, 1.3);
  setBlobs([
    [...orbit(t, 0, 120, 380, 180, 160, 1.1), 470 * k, cols[0]],
    [...orbit(t, 1, 980, 700, 160, 200, 1.0), 420 * k, cols[1]],
    [...orbit(t, 2, 300, 1500, 200, 180, .9), 500 * k, cols[2]],
    [...orbit(t, 3, 900, 1650, 180, 160, 1.2), 380 * k, cols[0]],
    [...orbit(t, 4, 540, 960, 260, 300, .8), 340 * k, P.bgD],
  ]);
}
// flames rising through the frame during the drop and the lockup: [x, phase, height, depth, seed]
const F_RISE = [[130, .05, 110, .3, 11], [940, .35, 150, .75, 12], [300, .62, 80, .15, 13], [820, .85, 95, .25, 14], [60, .5, 210, .92, 15], [1010, .12, 70, .1, 16], [560, .74, 60, .05, 17]];
function riseFlames(t, z = 1, pop = 1, a = 1) {
  const list = F_RISE.map(([x, ph, h, d, s]) => [x, 2080 - ((ph + (t - 6) * (.16 + .22 * d)) % 1) * 2400, h, d, s]);
  flames(list, t, { z, a, pop: () => pop });
}
function whiteText(c, text, size, x, y, fn, a = 1) {
  c.save(); c.globalAlpha = a;
  c.shadowColor = 'rgba(40,0,80,.5)'; c.shadowBlur = 60; c.shadowOffsetY = 6;
  word(c, text, size, x, y, '#ffffff', fn);
  c.restore();
}
function drop(t) {
  const u = eng.u;
  const w = SLAMS[Math.min(3, Math.floor((t - 6) / .5))];
  u.base = [.07, .02, .16];
  dropBlobs(t, w.blobs, prog(t, w.t, w.t + .4));
  u.blobAmt = 1; u.blobSoft = .85;
  u.flash = (w.t === 6.0 ? .9 : .22) * decay(t, w.t, 9); u.flashC = w.t === 6.0 ? [1, .78, .5] : [.95, .85, 1];
  const s = sizeForW(w.text, 960);
  const sc = lerp(1.35, 1, eOut(prog(t, w.t, w.t + .45)));
  u.defocus = .03 * (1 - eOut(prog(t, w.t, w.t + .3)));
  u.zb = .25 * decay(t, w.t, 12);
  riseFlames(t, 1, 1 + .3 * decay(t, w.t, 7));
  const fn = i => ({ dy: 260 * (1 - eOut(prog(t, w.t + i * .03, w.t + i * .03 + .38))), a: prog(t, w.t + i * .03, w.t + i * .03 + .12) });
  if (w.liquid) {
    const m = eng.mask.ctx; m.setTransform(1, 0, 0, 1, 0, 0);
    m.translate(CX, CY); m.scale(sc, sc); m.translate(-CX, -CY);
    word(m, w.text, s, CX, CY, '#fff', fn);
    eng.used.mask = true;
    setFill(BANNER_FILL, CX, CY, t * 1.4, 1, 520);
    u.softEdge = .12; u.halo = .35; u.shadow = .6; u.rim = .5;
  } else {
    const c = eng.ovl.ctx; c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(CX, CY); c.scale(sc, sc); c.translate(-CX, -CY);
    whiteText(c, w.text, s, CX, CY, fn);
    eng.used.ovl = true;
  }
}

const LOCK = [{ text: 'ВАШИ', liquid: false }, { text: 'ИТОГИ', liquid: true }, { text: '2026', liquid: true }, { text: 'ГОДА', liquid: false }];
let LOCK_L = null;
function lockLayout() {
  const BW = 860, GAP = 40;
  const ls = LOCK.map(l => { const s = sizeForW(l.text, BW); return { ...l, s, h: box(l.text, s).h }; });
  const tot = ls.reduce((a, l) => a + l.h, 0) + GAP * 3;
  let y = CY - tot / 2;
  ls.forEach(l => { l.y = y + l.h / 2; y += l.h + GAP; });
  const l2 = ls[2], m = mBase('2026'), k = l2.s / 200;
  const x0 = CX - ((m.r - m.l) * k) / 2;
  // centre of the counter of the "0" in 2026
  LOCK_L = { ls, zero: [x0 + (m.pre[1] + m.pre[2]) / 2 * k + 6, l2.y] };
}
function lockup(t) {
  if (!LOCK_L) lockLayout();
  const u = eng.u, dt = 1 / FPS;
  u.base = [.07, .02, .16];
  // zoom through the "0" of 2026 into the end card
  const zf = q => Math.exp(Math.log(40) * eIn(prog(q, 9.55, 10.0)));
  const z = zf(t) * lerp(1, 1.04, prog(t, 8, 9.6));
  const m = cOut(prog(t, 9.4, 9.85));
  const cam = [lerp(CX, LOCK_L.zero[0], m), lerp(CY, LOCK_L.zero[1], m), z, 0];
  u.cam = cam;
  u.zb = clamp(Math.log(zf(t) / zf(t - dt)) * 3, 0, .7);
  dropBlobs(t, [P.bgV, P.bgM, P.bgD], 1);
  u.blobAmt = 1; u.blobSoft = .85;
  u.flash = .3 * decay(t, 8.0, 8); u.flashC = [.95, .85, 1];
  setFill(BANNER_FILL, CX, CY, t * 1.4, 1, 520);
  u.softEdge = .12; u.halo = .35; u.shadow = .6; u.rim = .5;
  riseFlames(t, z, 1 + .3 * decay(t, 8.0, 7));
  const mc = eng.mask.ctx, c = eng.ovl.ctx;
  camT(mc, cam); camT(c, cam);
  LOCK_L.ls.forEach((l, i) => {
    const p = eOut(prog(t, 8.0 + i * .06, 8.5 + i * .06));
    const fn = j => ({ dy: 200 * (1 - eOut(prog(t, 8.0 + i * .06 + j * .02, 8.45 + i * .06 + j * .02))), a: prog(t, 8.0 + i * .06 + j * .02, 8.12 + i * .06 + j * .02) });
    const y = l.y + 40 * (1 - p);
    if (l.liquid) { word(mc, l.text, l.s, CX, y, '#fff', fn); eng.used.mask = true; }
    else { whiteText(c, l.text, l.s, CX, y, fn); eng.used.ovl = true; }
  });
}

// ---------------- end card 10–13 s ----------------
const MARK = new Path2D('M35 30 38 14l7 8 5-13 5 13 7-8 3 16Z M14 62a36 36 0 0 1 72 0v34a6 6 0 0 1-6 6H50a36 36 0 0 1-36-36v-4Z M66 63a15 15 0 0 0-30 0a15 15 0 0 0 15 15H66Z');
function endCard(t) {
  const u = eng.u, dt = 1 / FPS;
  u.base = [.08, .022, .18];
  // continue the forward motion from the zoom-through, settling
  const zf = q => lerp(1.5, 1, eOut(prog(q, 10.0, 10.8)));
  u.cam = [CX, CY, zf(t), 0];
  u.zb = clamp(Math.log(zf(t - dt) / zf(t)) * 3, 0, .5);
  setBlobs([
    [...orbit(t, 0, 80, 300, 160, 140, .5), 560, P.bgM],
    [...orbit(t, 1, 1000, 760, 140, 180, .45), 500, P.bgV],
    [...orbit(t, 2, 160, 1560, 160, 160, .4), 540, P.bgV],
    [...orbit(t, 3, 960, 1700, 160, 140, .55), 460, P.bgM],
    [...orbit(t, 4, 540, 1000, 200, 200, .3), 520, P.bgD],
  ]);
  u.blobAmt = 1; u.blobSoft = .95;
  u.vig = .5;
  u.flash = .5 * decay(t, 10.0, 7); u.flashC = [.95, .85, 1];
  flames([[150, 1560, 120, .35, 21], [930, 1700, 170, .8, 22], [900, 380, 90, .2, 23], [160, 260, 66, .12, 24]], t, { z: zf(t), rise: .5, a: prog(t, 10.0, 10.3) });
  const c = eng.ovl.ctx; c.setTransform(1, 0, 0, 1, 0, 0);
  const lines = [{ text: 'ОБНОВИТЕ', t: 10.05 }, { text: 'ПРИЛОЖЕНИЕ', t: 10.25 }];
  const L = lines.map(l => { const s = sizeForW(l.text, 900); return { ...l, s, b: box(l.text, s) }; });
  let y = 820 - (L[0].b.h + 30 + L[1].b.h) / 2;
  L.forEach(l => { l.y = y + l.b.h / 2; y += l.b.h + 30; });
  for (const l of L) {
    whiteText(c, l.text, l.s, CX, l.y, i => ({
      dy: 120 * (1 - eOut(prog(t, l.t + i * .025, l.t + i * .025 + .5))),
      a: prog(t, l.t + i * .025, l.t + i * .025 + .2),
    }));
  }
  // logo only here, at the very end
  const lp = prog(t, 11.0, 11.6);
  if (lp > 0) {
    const font = '700 100px Montserrat';
    c.font = font; const tw = c.measureText('ANORBANK').width;
    const markH = 140, markW = markH * 100 / 108, gap = 30, total = markW + gap + tw;
    const x0 = CX - total / 2, ly = 1330 + 40 * (1 - eOut(lp));
    c.save();
    c.globalAlpha = cOut(lp);
    c.filter = lp < .4 ? `blur(${(1 - lp / .4) * 12}px)` : 'none';
    c.save(); c.translate(x0, ly - markH / 2 - 4); c.scale(markH / 108, markH / 108); c.fillStyle = '#fff'; c.fill(MARK); c.restore();
    c.font = font; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText('ANORBANK', x0 + markW + gap, ly + 6);
    c.restore();
  }
  eng.used.ovl = true;
}

// ---------------- frame ----------------
function renderFrame(t) {
  eng.begin();
  if (t < 6.0) countdown(t);
  else if (t < 8.0) drop(t);
  else if (t < 10.0) lockup(t);
  else endCard(t);
  eng.draw(t);
}

window.ready = (async () => {
  await document.fonts.ready;
  await Promise.all(['italic 900 100px Rubik', '600 30px Inter', '700 30px Montserrat'].map(f => document.fonts.load(f, 'ВАШИ 2026 ANORBANK abc')));
  eng = new Engine(document.getElementById('gl'));
  ctxM = mkCanvas(10, 10).ctx;
  window.renderFrame = renderFrame;
  return true;
})();
window.DUR = DUR; window.FPS = FPS;
