/* Anorbank · Итоги 2026 — animated stories prototype
   Tap right/left edge or swipe to navigate, hold to pause, ← → / space on desktop. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const f2 = n => Math.round(n * 100) / 100;
const fmt = (n, group) => group ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : String(n);
const easeOut4 = p => 1 - Math.pow(1 - p, 4);
const easeOut3 = p => 1 - Math.pow(1 - p, 3);
const qs = new URLSearchParams(location.search);
// ?render=1 → time is driven by __wrapped.step(dt) instead of the wall clock (used to export video)
const VCLK = { on: qs.has('render'), t: 0 };
const now = () => VCLK.on ? VCLK.t : performance.now();

/* ================= shapes (SVG path strings in px, origin top-left) ================= */
const SH = {
  heart(w) {
    const a = w / 2.41421, o = 1.20711 * a, r = a / Math.SQRT2;
    return { w, h: f2(2.20711 * a), d: `M${f2(o)} ${f2(o + a)}L${f2(o - a)} ${f2(o)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(o)} ${f2(o - a)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(o + a)} ${f2(o)}Z` };
  },
  star(w, k = .5) {
    const R = w / 2, pts = [];
    for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * k : R; pts.push(f2(R + rr * Math.cos(t)) + ' ' + f2(R + rr * Math.sin(t))); }
    return { w, h: f2(R * (1 + Math.cos(Math.PI / 5))), d: 'M' + pts.join('L') + 'Z' };
  },
  rrect(w, h, r) {
    return { w, h, d: `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z` };
  },
  ring(w, h, r, t) {
    const iw = w - 2 * t, ih = h - 2 * t, ir = Math.max(r - t, 1);
    const inner = `M${t + ir} ${t}A${ir} ${ir} 0 0 0 ${t} ${t + ir}V${t + ih - ir}A${ir} ${ir} 0 0 0 ${t + ir} ${t + ih}H${t + iw - ir}A${ir} ${ir} 0 0 0 ${t + iw} ${t + ih - ir}V${t + ir}A${ir} ${ir} 0 0 0 ${t + iw - ir} ${t}Z`;
    return { w, h, d: SH.rrect(w, h, r).d + inner };
  },
  ellipse(w, h) { const rx = w / 2, ry = h / 2; return { w, h, d: `M0 ${ry}A${rx} ${ry} 0 0 1 ${w} ${ry}A${rx} ${ry} 0 0 1 0 ${ry}Z` }; },
  poly(w, h, pts) { return { w, h, d: 'M' + pts.map(p => p.join(' ')).join('L') + 'Z' }; },
  cup(w, h) { const s = h * .4; return { w, h, d: `M0 0H${w}V${s}A${w / 2} ${h - s} 0 0 1 0 ${s}Z` }; },
  flame(w, h) {
    const X = v => f2(v * w), Y = v => f2(v * h);
    return { w, h, d: `M${X(.56)} 0C${X(.64)} ${Y(.2)} ${X(.98)} ${Y(.32)} ${w} ${Y(.62)}C${w} ${Y(.86)} ${X(.78)} ${h} ${X(.5)} ${h}C${X(.22)} ${h} 0 ${Y(.86)} 0 ${Y(.64)}C0 ${Y(.45)} ${X(.14)} ${Y(.36)} ${X(.25)} ${Y(.21)}C${X(.3)} ${Y(.31)} ${X(.36)} ${Y(.36)} ${X(.43)} ${Y(.37)}C${X(.4)} ${Y(.2)} ${X(.46)} ${Y(.08)} ${X(.56)} 0Z` };
  },
  // Anorbank pomegranate "a": drop with a crown and a drop-shaped hole
  anor(w) {
    const ch = w * .16, S = w, r = S / 2, y0 = ch;
    const outer = `M${r} ${y0}A${r} ${r} 0 0 1 ${S} ${y0 + r}V${y0 + S}H${r}A${r} ${r} 0 0 1 0 ${y0 + r}A${r} ${r} 0 0 1 ${r} ${y0}Z`;
    const cw = w * .34, cx = r, tb = y0 + w * .06, tm = ch * .62;
    const crown = `M${f2(cx - cw / 2)} ${f2(tb)}L${f2(cx - cw / 2)} 0L${f2(cx - cw / 4)} ${f2(tm)}L${f2(cx)} 0L${f2(cx + cw / 4)} ${f2(tm)}L${f2(cx + cw / 2)} 0L${f2(cx + cw / 2)} ${f2(tb)}Z`;
    const hs = S * .42, hr = hs / 2, hx = S * .22, hy = y0 + S * .36;
    const hole = `M${f2(hx + hr)} ${f2(hy)}A${f2(hr)} ${f2(hr)} 0 0 0 ${f2(hx)} ${f2(hy + hr)}A${f2(hr)} ${f2(hr)} 0 0 0 ${f2(hx + hr)} ${f2(hy + hs)}H${f2(hx + hs)}V${f2(hy + hr)}A${f2(hr)} ${f2(hr)} 0 0 0 ${f2(hx + hr)} ${f2(hy)}Z`;
    return { w, h: f2(S + ch), d: outer + crown + hole };
  },
};

/* glass object: frosted (backdrop-blur) fill clipped to a path + bright rim */
function glass(parent, o) {
  const g = mk('div', 'g ' + (o.cls || ''));
  const s = o.s, st = g.style;
  st.setProperty('--x', o.x + 'px'); st.setProperty('--y', o.y + 'px');
  st.setProperty('--w', s.w + 'px'); st.setProperty('--h', s.h + 'px');
  if (o.d != null) st.setProperty('--d', o.d + 's');
  if (o.du) st.setProperty('--du', o.du);
  if (o.fd) st.setProperty('--fd', o.fd);
  if (o.ft) st.setProperty('--ft', o.ft);
  if (o.bx != null) { st.setProperty('--bx', o.bx + 'px'); st.setProperty('--by', o.by + 'px'); }
  const gi = mk('div', 'gi');
  if (o.r) gi.style.setProperty('--r', o.r + 'deg');
  const gf = mk('div', 'gf');
  const clip = `path(evenodd, '${s.d}')`;
  gf.style.clipPath = clip; gf.style.webkitClipPath = clip;
  if (o.tint) gf.style.setProperty('--tint', o.tint);
  const svg = `<svg class="gr" viewBox="0 0 ${s.w} ${s.h}"><path d="${s.d}"/></svg>`;
  gi.append(gf); gi.insertAdjacentHTML('beforeend', svg);
  g.append(gi); parent.append(g);
  return { g, gi, gf };
}

/* ================= backgrounds ================= */
// blob: color, x%, y%, size px, opacity, period s, drift dx, dy, ring
const B = (c, x, y, s, o = 1, t = 14, dx = 40, dy = -30, ring = false) => ({ c, x, y, s, o, t, dx, dy, ring });
const BG = {
  itogi: { blobs: [B('#ff2bd6', 6, 30, 360, .42, 13, 60, 40), B('#2bff88', 94, 20, 300, .28, 16, -50, 40), B('#ff7a1a', 98, 60, 340, .38, 12, -40, -50),
    B('#7b2cfa', 4, 80, 440, .6, 15, 50, -40), B('#00b2ff', 50, 104, 380, .32, 17, -30, -30), B('#ff3bd8', 78, 8, 150, .7, 9, -20, 30, true),
    B('#7bffb0', 14, 50, 130, .5, 11, 30, 20, true), B('#ffb02b', 88, 86, 170, .55, 10, -30, -20, true), B('#a46bff', 30, 12, 110, .5, 12, 20, 30, true)], post: ['vignette'] },
  dinara: { blobs: [B('#7b2cfa', 50, 40, 540, 1, 14, 40, 30), B('#ff5a1f', 48, 84, 460, .95, 12, -40, -30), B('#ff3bd8', 98, 62, 380, .7, 13, -50, 20),
    B('#12052e', 0, 18, 440, .85, 16, 40, 40), B('#3b1fd1', 0, 70, 380, .8, 15, 40, -30), B('#ff8a3c', 28, 102, 320, .6, 11, 40, -20)] },
  pays: { pre: ['streaks'], blobs: [B('#ff4a00', 50, 50, 560, .75, 10, 20, 20)] },
  friday: { blobs: [B('#9b4dff', 50, 6, 480, .95, 14, 40, 30), B('#ff8a2b', 0, 96, 480, .95, 13, 40, -30), B('#ff2bbd', 88, 55, 420, .8, 12, -40, 30),
    B('#ffc4ef', 100, 6, 320, .8, 15, -30, 30), B('#ff5f6d', 92, 100, 380, .8, 14, -30, -30), B('#c03cff', 18, 44, 280, .6, 11, 40, 30)] },
  kfc: { blobs: [B('#2a0750', 30, 0, 400, .95, 15, 30, 30), B('#d33cf5', 0, 50, 460, .9, 13, 50, 30), B('#1a0633', 55, 46, 380, .85, 15, -30, 30),
    B('#9b5cff', 96, 10, 400, .8, 14, -40, 40), B('#ff4fd8', 100, 86, 400, .75, 12, -40, -30), B('#6b1fd1', 40, 102, 440, .8, 16, 30, -30)] },
  coffee: { pre: ['halo'], blobs: [B('#ff4a1a', 0, 0, 380, .7, 12, 30, 30), B('#ff4a1a', 100, 0, 380, .7, 13, -30, 30), B('#ffd36b', 50, 110, 440, .8, 14, 30, -20)] },
  gold: { blobs: [B('#9b5cff', 0, 10, 480, .95, 14, 40, 30), B('#0a0420', 62, 18, 380, .95, 15, -30, 30), B('#00c2ff', 40, 100, 540, .95, 13, 40, -30),
    B('#1a6bff', 100, 50, 400, .8, 14, -40, 30), B('#ff7ae0', 100, 92, 320, .6, 12, -30, -30), B('#ff9a3c', 0, 52, 190, .55, 10, 30, 20), B('#4b1fd6', 50, 62, 320, .6, 16, 30, 30)] },
  top: { blobs: [B('#ffb27a', 0, 4, 500, .95, 14, 40, 30), B('#ff3d1a', 100, 90, 540, .9, 13, -40, -30), B('#ffd9b8', 60, 0, 380, .75, 15, -30, 30),
    B('#ff4d4d', 0, 100, 440, .7, 12, 40, -30), B('#ff8a4c', 50, 56, 380, .6, 16, 30, 30)] },
  streak: { blobs: [B('#ff8a2b', 0, 50, 480, .95, 12, 50, 30), B('#22b8c9', 0, 96, 440, .9, 14, 40, -30), B('#ff4fa3', 50, 104, 480, .9, 13, -30, -30),
    B('#7a3df5', 100, 60, 440, .85, 15, -40, 30), B('#ffb06a', 100, 92, 320, .7, 11, -30, -20), B('#ff4fa3', 62, 56, 280, .6, 12, 30, 30)], post: ['topdark'] },
  prime: { pre: ['rays'], post: ['raymask'] },
  days: { pre: ['vstreaks'], blobs: [B('#ff4fd8', 50, 102, 540, .85, 13, 40, -30), B('#0b1a6b', 0, 0, 400, .7, 15, 40, 40), B('#7b2cfa', 100, 40, 340, .5, 12, -30, 30)] },
  valeriya: { blobs: [B('#1a0650', 0, 0, 480, .95, 15, 40, 40), B('#7b2cfa', 60, 45, 480, .9, 13, -30, 30), B('#e7d6ff', 50, 106, 540, .95, 14, 30, -30),
    B('#3b4cff', 0, 60, 380, .8, 12, 40, -30), B('#b48cff', 100, 70, 380, .7, 14, -40, 30), B('#2a0a8a', 92, 8, 320, .8, 16, -30, 30)] },
  yaraslav: { pre: ['fire'], post: ['firemask'] },
};
function buildBg(slide) {
  const cfg = BG[slide.dataset.name] || {};
  const bg = mk('div', 'bg');
  const layer = n => { const l = mk('div', 'L L-' + n); if (n === 'streaks') l.append(mk('i')); bg.append(l); };
  (cfg.pre || []).forEach(layer);
  (cfg.blobs || []).forEach(b => {
    const i = mk('i', b.ring ? 'ring' : '');
    const s = i.style;
    s.setProperty('--c', b.c); s.setProperty('--x', b.x + '%'); s.setProperty('--y', b.y + '%'); s.setProperty('--s', b.s + 'px');
    s.setProperty('--o', b.o); s.setProperty('--t', b.t + 's'); s.setProperty('--dx', b.dx + 'px'); s.setProperty('--dy', b.dy + 'px');
    s.setProperty('--dl', (-(b.x * 7 + b.y * 3) % 11) + 's');
    bg.append(i);
  });
  (cfg.post || []).forEach(layer);
  slide.prepend(mk('div', 'grain'));
  slide.prepend(bg);
  slide.append(mk('div', 'shade'));
}

/* ================= art per story (390×440 canvas) ================= */
const DIGITS = ["M22 212Q19.8 212 18.9 211.1Q18 209.8 18.6 207.7L22.6 180.7Q25.4 161.8 32.7 148.6Q40 135.4 49.7 125.8Q59.5 116.2 69.7 108.5Q80 100.7 88.7 93.1Q97.3 85.5 102.8 76.4Q108.2 67.2 108.2 54.5Q108.2 49.6 106 47.2Q103.8 44.9 99.8 44.9Q87.1 44.9 85.9 66Q85.2 70.3 81.2 70.3H48.7Q46.8 70.3 45.9 69.4Q44.9 68.5 45.2 66Q48 38.7 64.3 22.9Q80.6 7.1 107.6 7.1Q130.5 7.1 141.8 17.8Q153.1 28.5 153.1 49.2Q153.1 67.2 146.9 80.7Q140.7 94.2 131 104.1Q121.3 114 110.1 121.9Q98.9 129.9 89 137.4Q79.1 144.9 72.9 153.3Q66.6 161.8 65.4 172.9H127.1Q129 172.9 130 174Q130.9 175.1 130.6 177L125.8 207.7Q125.4 209.8 124.1 210.9Q122.8 212 120.9 212Z","M265.1 238.2Q238.7 238.2 225.9 220.8Q213.1 203.4 213.1 170.6Q213.1 143.7 220.4 101.8Q228.4 56.4 245.9 43.7Q263.4 31.1 285.8 31.1Q311.5 31.1 324.6 48.5Q337.7 65.8 337.7 98.7Q337.7 125.5 330.4 167.4Q322.4 213.1 304.9 225.7Q287.4 238.2 265.1 238.2ZM271.6 199.2Q277.8 199.2 281.3 192.1Q284.8 185 288 167.4Q295.4 126.3 295.4 105.6Q295.4 87.9 292.8 79.1Q290.2 70.2 279.3 70.2Q273.1 70.2 269.6 77.2Q266.1 84.2 262.8 101.8Q255.3 143.1 255.3 163.6Q255.3 181.3 258 190.3Q260.7 199.2 271.6 199.2Z","M14 440Q11.8 440 10.9 439.1Q10 437.8 10.6 435.7L14.6 408.7Q17.4 389.8 24.7 376.6Q32 363.4 41.7 353.8Q51.5 344.2 61.7 336.5Q72 328.7 80.7 321.1Q89.3 313.5 94.8 304.4Q100.2 295.2 100.2 282.5Q100.2 277.6 98 275.2Q95.8 272.9 91.8 272.9Q79.1 272.9 77.9 294Q77.2 298.3 73.2 298.3H40.7Q38.8 298.3 37.9 297.4Q36.9 296.5 37.2 294Q40 266.7 56.3 250.9Q72.6 235.1 99.6 235.1Q122.5 235.1 133.8 245.8Q145.1 256.5 145.1 277.2Q145.1 295.2 138.9 308.7Q132.7 322.2 123 332.1Q113.3 342 102.1 349.9Q90.9 357.9 81 365.4Q71.1 372.9 64.9 381.3Q58.6 389.8 57.4 400.9H119.1Q121 400.9 122 402Q122.9 403.1 122.6 405L117.8 435.7Q117.4 437.8 116.1 438.9Q114.8 440 112.9 440Z","M259.2 418.2Q236.2 418.2 223.4 401.6Q210.6 385.1 210.6 352.2Q210.6 331.5 214.8 307Q219.6 277.9 228.2 255.1Q236.7 232.3 250.7 219.2Q264.6 206.1 285.1 206.1Q300.1 206.1 309.7 212.1Q319.2 218.2 322.9 227.9Q326.6 237.6 325.4 248.5Q325 250.6 323.5 251.5Q322.1 252.3 320.6 252.3H288.4Q285.1 252.3 283.9 249.9Q281.2 246.2 275.6 246.2Q267.1 246.2 263.4 256.4Q259.7 266.7 257.2 281.8L256 289.4Q262.2 283.3 269.5 280.3Q276.8 277.3 286.4 277.3Q304.8 277.3 315.9 291.3Q326.9 305.4 326.9 330.5Q326.9 357.3 317.5 377.8Q308.1 398.2 294.4 408.2Q276.8 418.2 259.2 418.2ZM265.8 379.2Q273.5 379.2 277.9 371.1Q282.3 363 284.6 346.9Q285.6 340.4 285.6 335.8Q285.6 327.8 282.5 322.7Q279.4 317.6 273.5 317.6Q265.8 317.6 261.4 325.7Q256.9 333.8 254.7 349.9Q253.7 356.5 253.7 361Q253.7 369.1 256.8 374.1Q259.9 379.2 265.8 379.2Z"];
const ICONS = {
  heart: '<path fill="#fff" d="M0 8.5C-6.5 3.5-10.5.2-10.5-4.2c0-3.2 2.4-5.4 5.3-5.4 2.2 0 4 1.2 5.2 3 1.2-1.8 3-3 5.2-3 2.9 0 5.3 2.2 5.3 5.4C10.5.2 6.5 3.5 0 8.5Z"/>',
  basket: '<path fill="#fff" d="M-11-3h22l-3 12.5h-16Z"/><path d="M-6-3-2-10M6-3 2-10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M-4 1.5v4.5M0 1.5v4.5M4 1.5v4.5" stroke="#20b04a" stroke-width="2" stroke-linecap="round"/>',
  bag: '<path fill="#fff" d="M-9-4h18l1.5 14.5h-21Z"/><path d="M-4.5-4v-1.5a4.5 4.5 0 0 1 9 0V-4" fill="none" stroke="#fff" stroke-width="2.2"/>',
  tag: '<path fill="#fff" d="M-11-1.5 0-10.5l11 9v11.5h-22Z"/><path fill="#f2b705" d="M1.8-6-4.5 2.2h4.2l-1.4 6.3L4.8.2H.6Z"/>',
};
const ART = {
  itogi(c) {
    const cols = [['#ff3b30', '#ff9a3d', '#7a0c0c'], ['#1fe05a', '#e8ff3b', '#0a5a20'], ['#8a2cff', '#ff3bd8', '#38097a'], ['#ff7a1a', '#ffd23b', '#7a3405']];
    let defs = '<filter id="nb" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>' +
      '<radialGradient id="bsh" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>';
    let g = '';
    DIGITS.forEach((d, i) => {
      const [a, b, dk] = cols[i];
      defs += `<linearGradient id="ng${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
      g += `<g class="dgf" style="--i:${i}"><g class="dg" style="--i:${i}">` +
        `<path d="${d}" pathLength="1" transform="translate(5 7)" stroke="${dk}" stroke-width="3"/>` +
        `<path class="glow" d="${d}" pathLength="1" stroke="${a}" stroke-width="10" filter="url(#nb)"/>` +
        `<path d="${d}" pathLength="1" stroke="url(#ng${i})" stroke-width="3.8"/>` +
        `<path d="${d}" pathLength="1" stroke="#fff" stroke-opacity=".75" stroke-width="1"/></g></g>`;
    });
    const sw = [['M286 18C348 2 384 44 352 64S300 110 344 150', '#c8ff3b', 1.5], ['M30 26 66 4l34 44', '#ff5a4a', 1.4], ['M10 258 58 250 22 330', '#b05cff', 1.3],
      ['M372 296c22 56-4 120-74 150', '#ffa23b', 1.6], ['M210 236c-30 10-46 40-30 70', '#ff6ad5', 1.75]];
    sw.forEach(([d, col, dl]) => { g += `<path class="sw" d="${d}" pathLength="1" stroke="${col}" stroke-width="1.6" style="--d:${dl}s"/>`; });
    const bubs = [[122, 66, 24, '#e8322b', 'heart', 1.25], [266, 168, 26, '#20b04a', 'basket', 1.45], [118, 404, 28, '#7b2cfa', 'bag', 1.6], [304, 368, 28, '#f2b705', 'tag', 1.75]];
    let bb = '';
    bubs.forEach(([x, y, r, col, ic, dl]) => {
      bb += `<g transform="translate(${x} ${y})"><g class="bub" style="--d:${dl}s"><circle r="${r + 8}" fill="${col}" opacity=".45" filter="url(#nb)"/>` +
        `<circle r="${r}" fill="${col}"/><circle r="${r}" fill="url(#bsh)"/><g transform="scale(${r / 24})">${ICONS[ic]}</g></g></g>`;
    });
    c.insertAdjacentHTML('beforeend', `<svg class="neon" viewBox="0 0 390 460"><defs>${defs}</defs><g transform="translate(10 0) scale(1.06 1)">${g}</g>${bb}</svg>`);
  },
  dinara(c) {
    glass(c, { s: SH.heart(230), x: -80, y: 150, r: -38, tint: 'linear-gradient(160deg,rgba(190,140,255,.55),rgba(120,60,255,.3))', cls: 'in-left float', d: .35, fd: '-1s' });
    glass(c, { s: SH.heart(240), x: 238, y: 168, r: 28, tint: 'linear-gradient(200deg,rgba(255,120,230,.55),rgba(255,60,200,.3))', cls: 'in-right float', d: .45, fd: '-2s' });
    glass(c, { s: SH.heart(292), x: 48, y: 38, r: -14, tint: 'radial-gradient(circle at 52% 58%,rgba(255,96,40,.98),rgba(255,70,90,.72) 42%,rgba(170,80,255,.35) 78%)', cls: 'in-pop beat', d: .6 });
  },
  friday(c) {
    const t = 'linear-gradient(180deg,rgba(255,190,205,.38),rgba(255,110,140,.26))';
    glass(c, { s: SH.rrect(150, 184, 30), x: -48, y: 124, r: -6, tint: t, cls: 'in-up float', d: .3, fd: '-1s', ft: '5s' });
    glass(c, { s: SH.rrect(230, 312, 36), x: 80, y: 42, tint: t, cls: 'in-up float', d: .4, ft: '5.5s' });
    glass(c, { s: SH.rrect(130, 192, 28), x: 302, y: 92, r: 6, tint: t, cls: 'in-up float', d: .5, fd: '-2s', ft: '4.6s' });
    glass(c, { s: SH.heart(282), x: 116, y: 68, r: 14, tint: 'radial-gradient(circle at 42% 44%,rgba(110,40,250,.96),rgba(170,90,255,.62) 50%,rgba(255,140,210,.35) 86%)', cls: 'in-drop beat', d: .85, du: '1.1s', fd: '2.1s' });
  },
  kfc(c) {
    const bag = glass(c, { s: SH.poly(250, 290, [[14, 0], [236, 0], [250, 290], [0, 290]]), x: 40, y: 64, tint: 'linear-gradient(180deg,rgba(255,255,255,.22),rgba(230,180,255,.14))', cls: 'in-up float', d: .3, ft: '5s' });
    const win = glass(bag.gi, { s: SH.rrect(112, 34, 3), x: 69, y: 0, tint: 'rgba(255,255,255,.22)' });
    win.g.classList.add('flat');
    const cup = glass(c, { s: SH.poly(62, 228, [[0, 0], [62, 0], [54, 228], [8, 228]]), x: 284, y: 128, tint: 'transparent', cls: 'in-right', d: .6, du: '.9s' });
    cup.gf.append(mk('div', 'liq'));
    cup.gi.insertAdjacentHTML('beforeend', '<svg class="svgart" style="left:0;top:0" width="62" height="228"><path class="straw" pathLength="1" d="M36 6 39-34 54-46"/></svg>');
    c.insertAdjacentHTML('beforeend', `<svg class="svgart burger" style="left:118px;top:322px" width="154" height="112" viewBox="0 0 154 112">
      <defs><linearGradient id="bunB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset="1" stop-color="#ffd3c6"/></linearGradient>
      <radialGradient id="bunT" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="#ff9a80"/><stop offset=".6" stop-color="#ff5d4c"/><stop offset="1" stop-color="#e8443a"/></radialGradient>
      <filter id="pat"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" result="n"/><feColorMatrix in="n" values="0 0 0 0 .55  0 0 0 0 .12  0 0 0 0 .1  0 0 0 .9 0" result="c"/><feComposite in="c" in2="SourceGraphic" operator="in"/><feBlend in2="SourceGraphic" mode="multiply"/></filter></defs>
      <ellipse class="layer" style="--d:1s" cx="77" cy="94" rx="70" ry="15" fill="url(#bunB)" stroke="rgba(255,255,255,.6)"/>
      <ellipse class="layer" style="--d:1.12s" cx="77" cy="80" rx="73" ry="14" fill="#4a0f12" filter="url(#pat)"/>
      <path class="layer" style="--d:1.24s" d="M3 68q10-9 20 0t20 0 20 0 20 0 20 0 20 0 20 0 9 0l2 3q-74 14-150 0Z" fill="#36c44a"/>
      <ellipse class="layer" style="--d:1.36s" cx="77" cy="52" rx="74" ry="22" fill="url(#bunT)" stroke="rgba(255,255,255,.65)"/></svg>`);
  },
  coffee(c) {
    glass(c, { s: SH.ellipse(172, 44), x: 100, y: 298, tint: 'rgba(255,230,220,.24)', cls: 'in-up', d: .3 });
    const cup = glass(c, { s: SH.cup(250, 236), x: 62, y: 72, tint: 'linear-gradient(180deg,rgba(150,105,100,.45),rgba(225,125,100,.5))', cls: 'in-up', d: .38 });
    cup.gf.prepend(mk('div', 'coffee'));
    glass(c, { s: SH.ring(80, 118, 38, 15), x: 296, y: 94, tint: 'rgba(255,220,200,.22)', cls: 'in-up', d: .46 });
    c.insertAdjacentHTML('beforeend', `<svg class="svgart steam" style="left:0;top:0" width="390" height="80">
      <path pathLength="1" style="--d:2s" d="M140 74c-12-18 14-28 2-48"/><path pathLength="1" style="--d:2.7s" d="M188 74c-12-22 16-32 2-60"/><path pathLength="1" style="--d:3.3s" d="M236 74c-12-18 14-28 2-48"/></svg>`);
  },
  top(c) {
    const big = glass(c, { s: SH.star(312, .5), x: 39, y: 62, r: -4, tint: 'radial-gradient(circle at 50% 54%,rgba(255,255,255,.92),rgba(255,226,206,.52) 45%,rgba(255,190,160,.3) 80%)', cls: 'in-spin wobble', d: .45, du: '1.25s' });
    big.gf.append(mk('div', 'shim'));
    const t = 'linear-gradient(160deg,rgba(255,215,195,.62),rgba(255,150,110,.42))';
    [[38, 70, 84, -12], [286, 58, 94, 16], [-36, 270, 140, -22], [318, 278, 66, 10]].forEach(([x, y, w, r], i) => {
      const s = SH.star(w, .5);
      glass(c, { s, x, y, r, tint: t, cls: 'in-burst twinkle', d: .9 + i * .08, du: '.9s', bx: 195 - (x + w / 2), by: 220 - (y + s.h / 2), fd: (1.8 + i * .4) + 's', ft: (2 + i * .35) + 's' });
    });
  },
  streak(c) {
    const side = 'radial-gradient(circle at 50% 70%,rgba(255,170,90,.78),rgba(255,140,120,.45) 72%)';
    glass(c, { s: SH.flame(182, 244), x: -52, y: 162, tint: side, cls: 'in-up flick', d: .3, ft: '1.4s' });
    const r = glass(c, { s: SH.flame(182, 244), x: 262, y: 150, tint: side, cls: 'in-up flick', d: .42, ft: '1.7s', fd: '-.5s' });
    r.g.style.scale = '-1 1';
    glass(c, { s: SH.flame(252, 322), x: 66, y: 86, tint: 'radial-gradient(circle at 50% 66%,rgba(236,50,230,.98),rgba(255,110,210,.72) 55%,rgba(255,170,150,.45) 90%)', cls: 'in-up flick', d: .55, ft: '1.5s', fd: '-.8s' });
  },
  prime(c) {
    const clock = glass(c, { s: SH.poly(256, 272, [[0, 26], [256, 0], [232, 272], [0, 244]]), x: 68, y: 58,
      tint: 'radial-gradient(circle at 50% 50%,rgba(255,178,104,.96),rgba(255,140,62,.84) 55%,rgba(205,88,40,.62))', cls: 'in-pop', d: .35, du: '.9s' });
    clock.gi.insertAdjacentHTML('beforeend', `<svg class="svgart" style="left:0;top:0" width="256" height="272" viewBox="0 0 256 272">
      <path class="tick" d="M126 42v22M126 212v22M18 138h22M212 138h22"/>
      <line class="hand hh" x1="126" y1="138" x2="126" y2="72"/><line class="hand hm" x1="126" y1="138" x2="126" y2="36"/>
      <circle cx="126" cy="138" r="7.5" fill="#fff"/></svg>`);
  },
  days(c) {
    glass(c, { s: SH.heart(252), x: 150, y: 18, r: -18, tint: 'linear-gradient(160deg,rgba(90,90,255,.78),rgba(150,110,255,.45))', cls: 'in-pop beat', d: .35, fd: '1.8s' });
    glass(c, { s: SH.anor(250), x: 38, y: 112, tint: 'linear-gradient(170deg,rgba(255,255,255,.46),rgba(255,160,235,.42) 55%,rgba(255,110,200,.52))', cls: 'in-up float', d: .55 });
  },
  valeriya(c) {
    const rows = [[8, 17, 150], [8, 17, 202], [7, 40, 254]];
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    rows.forEach(([n, x0, y], ri) => {
      for (let k = 0; k < n; k++) {
        const key = mk('div', 'key');
        key.style.cssText = `left:${x0 + k * 46}px;top:${y}px;--d:${f2(.25 + k * .035 + ri * .07)}s;--kd:${f2(rnd() * 3)}s;--kt:${f2(2.6 + rnd() * 1.8)}s`;
        c.append(key);
      }
    });
    const sp = mk('div', 'key space'); sp.style.cssText = 'left:99px;top:306px;--d:.5s;--kd:.6s;--kt:3.6s'; c.append(sp);
    glass(c, { s: SH.heart(272), x: 52, y: 26, r: -24, tint: 'radial-gradient(circle at 46% 50%,rgba(70,50,255,.95),rgba(140,100,255,.62) 50%,rgba(220,200,255,.38) 85%)', cls: 'in-drop beat', d: .85, du: '1.1s', fd: '2.1s' });
  },
  yaraslav(c) {
    glass(c, { s: SH.star(344, .5), x: 14, y: 72, r: -12, tint: 'linear-gradient(160deg,rgba(255,200,150,.6),rgba(255,140,70,.5) 55%,rgba(255,110,40,.56))', cls: 'in-spin', d: .35, du: '1.2s' });
    const L = 'M12 40C12 30 18 26 28 26H118C128 26 133 32 131 42L124 82C119 108 100 122 74 122 46 122 24 108 17 84Z';
    const R = 'M258 40C258 30 252 26 242 26H152C142 26 137 32 139 42L146 82C151 108 170 122 196 122 224 122 246 108 253 84Z';
    c.insertAdjacentHTML('beforeend', `<svg class="shades" style="left:60px;top:96px" width="270" height="140" viewBox="0 0 270 140">
      <defs><clipPath id="lensClip"><path d="${L}"/><path d="${R}"/></clipPath></defs>
      <path class="arm" d="M16 34-6 8-2-18"/><path class="arm" d="M254 34 276 8 272-18"/>
      <path class="lens" d="${L}"/><path class="lens" d="${R}"/>
      <path d="M129 40q6-10 12 0" fill="none" stroke="#3a3a3a" stroke-width="9" stroke-linecap="round"/>
      <g clip-path="url(#lensClip)"><rect class="glint" x="0" y="-20" width="46" height="180" fill="rgba(255,255,255,.32)" transform="skewX(-22)"/>
      <path d="M12 44C40 34 90 32 131 44V26H12Z" fill="rgba(255,255,255,.08)"/></g>
      <path class="lensR" d="${L}"/><path class="lensR" d="${R}"/></svg>`);
  },
};

/* ================= receipt (Золотой состав) ================= */
const MERCH = [
  { n: 'Korzinka', logo: 'korzinka', c: 642, s: 89120990 },
  { n: 'Uzum Market', logo: 'uzum', c: 186, s: 42456000 },
  { n: 'Baraka Market', logo: 'baraka', c: 330, s: 38530900 },
  { n: 'Olma', logo: 'olma', c: 168, s: 26990300 },
  { n: 'Embassy Burger Restaurant', logo: 'embassy', c: 93, s: 12440120 },
];
function Receipt(slide, onEndReached, getDur) {
  const PW = 352, CLOSED = 318, MIN = -(MERCH.length - 1) * PW, OPEN_AT = 2300;
  const root = mk('div', 'receipt closed'), rx = mk('div', 'rx'), strip = mk('div', 'strip');
  let html = '<svg class="zz zl"><path fill="#fff"/></svg><div class="paper"></div><div class="divider"></div>';
  MERCH.forEach((m, i) => {
    html += `<div class="panel" style="left:${18 + i * PW}px"><img src="img/logos/${m.logo}.png" alt="${m.n}" draggable="false">
      <div class="rk">#${i + 1}</div><div class="nm">${m.n}</div><div class="lb">Количество оплат:</div><div class="vl" data-v="${m.c}">${m.c}</div>
      <div class="bot"><div class="lb">Общая сумма (сум)</div><div class="vl" data-v="${m.s}" data-g="1">${fmt(m.s, 1)}</div></div></div>`;
  });
  html += '<svg class="zz zr"><path fill="#fff"/></svg><div class="hint">Потяните влево, чтобы увидеть чек</div>';
  strip.innerHTML = html; rx.append(strip); root.append(rx); $('.art', slide).append(root);
  const panels = $$('.panel', strip), hint = $('.hint', strip);
  let x = CLOSED, idx = -1, manual = false, drag = null, shownAt = 0, endFired = false;

  function setX(nx, anim) {
    strip.style.transition = anim ? 'transform .7s cubic-bezier(.2,.85,.25,1)' : 'none';
    strip.style.transform = `translate3d(${nx}px,0,0)`; x = nx;
    root.classList.toggle('closed', nx >= CLOSED - 2);
    hint.style.opacity = nx > CLOSED - 50 ? 1 : 0;
  }
  function goPanel(i) {
    i = clamp(i, -1, panels.length - 1);
    idx = i;
    if (i < 0) { setX(CLOSED, true); panels.forEach(p => p.classList.remove('cur')); return; }
    setX(-i * PW, true);
    panels.forEach((p, k) => { p.classList.toggle('cur', k === i); if (k <= i) p.classList.add('seen'); });
    shownAt = now();
    if (manual && i === panels.length - 1 && !endFired) { endFired = true; onEndReached(); }
  }
  function zig(svg, h, left) {
    const n = Math.max(6, Math.round(h / 26)), p = h / n; let d = left ? 'M19 0' : 'M0 0';
    for (let k = 0; k < n; k++) d += left ? `L1 ${f2(k * p + p / 2)}L19 ${f2((k + 1) * p)}` : `L18 ${f2(k * p + p / 2)}L0 ${f2((k + 1) * p)}`;
    svg.setAttribute('viewBox', `0 0 19 ${h}`); svg.firstChild.setAttribute('d', d + 'Z');
  }
  return {
    get paused() { return manual && !endFired; },
    layout(artH) {
      const h = clamp(Math.round(artH - 52), 290, 384);
      root.style.setProperty('--rh', h + 'px');
      zig($('.zl', strip), h, true); zig($('.zr', strip), h, false);
    },
    enter() { manual = false; endFired = false; idx = -1; panels.forEach(p => p.classList.remove('cur', 'seen')); setX(CLOSED, false); },
    leave() {},
    tick(el) {
      const STEP = (getDur() - OPEN_AT - 200) / panels.length;
      if (!manual) { const i = el < OPEN_AT ? -1 : Math.min(panels.length - 1, Math.floor((el - OPEN_AT) / STEP)); if (i !== idx && i >= 0) goPanel(i); }
      if (idx >= 0) {
        const p = easeOut4(clamp((now() - shownAt - 250) / 900, 0, 1));
        $$('.vl', panels[idx]).forEach(v => { v.textContent = fmt(Math.round(+v.dataset.v * p), v.dataset.g); });
      }
    },
    down(lx) { manual = true; drag = { lx0: lx, x0: x, last: lx, lt: now(), v: 0 }; setX(x, false); },
    move(lx) {
      if (!drag) return;
      const t = now(), dt = Math.max(1, t - drag.lt);
      drag.v = drag.v * .6 + ((lx - drag.last) / dt) * .4; drag.last = lx; drag.lt = t;
      let nx = drag.x0 + (lx - drag.lx0);
      if (nx > CLOSED) nx = CLOSED + (nx - CLOSED) * .3;
      if (nx < MIN) nx = MIN + (nx - MIN) * .3;
      setX(nx, false);
    },
    up(lx) {
      if (!drag) return null;
      const moved = Math.abs(lx - drag.lx0), v = drag.v; drag = null;
      if (moved < 6) { // tap on receipt
        if (idx < panels.length - 1) { goPanel(idx + 1); return null; }
        return 'next';
      }
      if (x < MIN - 70) { goPanel(panels.length - 1); return 'next'; }
      const proj = x + v * 220;
      let best = -1, bd = Math.abs(proj - CLOSED);
      panels.forEach((_, k) => { const dd = Math.abs(proj + k * PW); if (dd < bd) { bd = dd; best = k; } });
      goPanel(best);
      return null;
    },
  };
}

/* ================= setup ================= */
const app = $('#app'), stage = $('#stage'), device = $('#device');
const slides = $$('.slide'), N = slides.length;
const durs = slides.map(s => +s.dataset.dur || 6500);
const hooks = {};

slides.forEach(s => {
  buildBg(s);
  const canvas = $('.canvas', s);
  if (canvas && ART[s.dataset.name]) ART[s.dataset.name](canvas);
  // split title lines for staggered reveal
  let li = 0;
  $$('.title > span', s).forEach(line => {
    const ln = mk('span', 'ln'); const inner = mk('span');
    while (line.firstChild) inner.append(line.firstChild);
    ln.append(inner); ln.style.setProperty('--i', li++); line.append(ln);
  });
  $$('.cnt', s).forEach(c => {
    c.dataset.from = c.dataset.from || 0;
    c.style.fontVariantNumeric = 'tabular-nums';
  });
});
{ const gs = slides.find(s => s.dataset.name === 'gold'), gi = slides.indexOf(gs);
  hooks.gold = Receipt(gs, () => { el = Math.max(el, durs[cur] - 3500); }, () => durs[gi]); }

// logo glyph
{ const a = SH.anor(15); const p = $('#lglyph'); p.setAttribute('d', a.d); p.setAttribute('transform', `translate(6 ${f2((27 - a.h) / 2 + .3)})`); }

// progress bars
const bars = $('#bars');
slides.forEach(() => bars.append(mk('b', '', '<i></i>')));
const barEls = $$('#bars b i');

/* ================= layout ================= */
const probe = mk('div'); probe.style.cssText = 'position:fixed;left:0;top:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
document.body.append(probe);
let K = 1, H = 844, framed = false;
function layout() {
  const vw = innerWidth, vh = innerHeight;
  framed = !VCLK.on && vw / vh > .68;
  let st, sb;
  app.classList.toggle('shot', VCLK.on);
  if (VCLK.on) { K = vw / 390; H = vh / K; st = 47; sb = 35; }
  else if (framed) { H = 844; K = Math.min((vh - 90) / H, (vw - 170) / 390, 1.25); st = 47; sb = 35; }
  else {
    K = vw / 390; H = Math.max(600, vh / K);
    const cs = getComputedStyle(probe);
    st = parseFloat(cs.paddingTop) / K + 4; sb = Math.max(4, parseFloat(cs.paddingBottom) / K);
  }
  app.classList.toggle('framed', framed);
  device.style.setProperty('--k', K); stage.style.setProperty('--k', K);
  stage.style.setProperty('--H', H + 'px'); device.style.setProperty('--H', H + 'px');
  stage.style.setProperty('--st', st + 'px'); stage.style.setProperty('--sb', sb + 'px');
  const dw = 390 * K / 2;
  $('#prevBtn').style.left = `calc(50% - ${dw + 74}px)`; $('#nextBtn').style.left = `calc(50% + ${dw + 26}px)`;
  $('#prevBtn').style.top = $('#nextBtn').style.top = `calc(50% - 16px)`;
  slides.forEach(s => s.classList.contains('vis') && fit(s));
}
const fitted = new WeakSet();
function fit(s) {
  if (!fitted.has(s)) { // shrink any title line wider than the screen
    fitted.add(s);
    $$('.title .ln', s).forEach(ln => {
      const w = ln.firstChild.offsetWidth, max = 372;
      if (w > max) ln.style.fontSize = (parseFloat(getComputedStyle(ln).fontSize) * max / w).toFixed(1) + 'px';
    });
  }
  const art = $('.art', s); if (!art) return;
  const h = art.clientHeight;
  const cv = $('.canvas', s); if (cv) cv.style.setProperty('--cs', (h >= 440 ? 1 : clamp(h / 466, .5, 1)).toFixed(3));
  if (hooks[s.dataset.name] && hooks[s.dataset.name].layout) hooks[s.dataset.name].layout(h);
}
addEventListener('resize', layout);
layout();

/* ================= story engine ================= */
let cur = 0, el = 0, lastTs = 0, hold = false, dragging = false, ended = false, started = false, trans = null, kbPause = false;
const hook = s => hooks[s.dataset.name];

function vis(s, on) { s.classList.toggle('vis', on); if (on) fit(s); }
function place(s, pos) {
  const st = s.style, sh = s.lastElementChild;
  if (pos >= 0) { st.transform = pos ? `translate3d(${pos * 100}%,0,0)` : ''; st.zIndex = 3; sh.style.opacity = 0; st.borderRadius = pos ? '28px' : ''; }
  else { const a = -pos; st.transform = `translate3d(${pos * 28}%,0,0) scale(${1 - .09 * a})`; st.zIndex = 2; sh.style.opacity = (a * .6).toFixed(3); st.borderRadius = (a * 32) + 'px'; }
}
function resetPos(s) { s.style.transform = ''; s.style.zIndex = ''; s.style.borderRadius = ''; s.lastElementChild.style.opacity = 0; }
function pair(A, Bs, dir, p) { if (dir > 0) { place(A, -p); place(Bs, 1 - p); } else { place(A, p); place(Bs, -(1 - p)); } }

function activate(s) {
  s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
  $$('.cnt', s).forEach(c => { c.textContent = fmt(+c.dataset.from, c.dataset.group); });
  const h = hook(s); if (h) h.enter();
}
function deactivate(s) { s.classList.remove('on'); const h = hook(s); if (h) h.leave(); }

const tweens = new Set();
function tween(ms, fn, done, ease = easeOut3) {
  const tw = { t0: now(), ms, fn, done, ease };
  tweens.add(tw);
  return () => tweens.delete(tw);
}
function runTweens() {
  const t = now();
  [...tweens].forEach(tw => {
    const p = Math.min(1, (t - tw.t0) / tw.ms);
    tw.fn(tw.ease(p));
    if (p >= 1) { tweens.delete(tw); tw.done && tw.done(); }
  });
}

function go(to, p0 = 0) {
  if (trans) finishTrans();
  if (ended) return;
  if (to < 0) { el = 0; activate(slides[cur]); return; }
  if (to >= N) { endShow(); return; }
  if (to === cur) return;
  const A = slides[cur], Bs = slides[to], dir = to > cur ? 1 : -1;
  vis(A, true); vis(Bs, true);
  if (p0 === 0) pair(A, Bs, dir, 0);
  activate(Bs);
  cur = to; el = 0; ambient(); drawBars();
  const ms = 120 + (1 - p0) * 480;
  trans = { A, Bs, dir, cancel: tween(ms, e => pair(A, Bs, dir, p0 + (1 - p0) * e), endTrans) };
}
function endTrans() {
  if (!trans) return;
  const { A, Bs } = trans; trans = null;
  deactivate(A); vis(A, false); resetPos(A); resetPos(Bs);
}
function finishTrans() { trans.cancel(); pair(trans.A, trans.Bs, trans.dir, 1); endTrans(); }

function jumpTo(i) { // instant (replay)
  if (trans) finishTrans();
  slides.forEach(s => { deactivate(s); vis(s, false); resetPos(s); });
  cur = i; el = 0; vis(slides[i], true); activate(slides[i]); ambient(); drawBars();
}
function ambient() { $('#amb').style.backgroundColor = slides[cur].dataset.amb || '#3a1060'; }
function drawBars() {
  barEls.forEach((b, i) => b.style.setProperty('--p', ended || i < cur ? 1 : i > cur ? 0 : clamp(el / durs[cur], 0, 1).toFixed(4)));
}
function endShow() {
  ended = true; drawBars(); $('#end').classList.add('show'); syncPause();
}
function replay() { $('#end').classList.remove('show'); ended = false; jumpTo(0); syncPause(); }

const paused = () => hold || dragging || ended || !started || kbPause || document.hidden || (hook(slides[cur]) && hook(slides[cur]).paused);
function syncPause() {
  const p = hold || dragging || kbPause || ended || document.hidden;
  stage.classList.toggle('paused', p);
  app.classList.toggle('holding', hold);
}

function tickCounts(s) {
  $$('.cnt', s).forEach(c => {
    const d = c.dataset, p = easeOut4(clamp((el - (+d.delay || 0)) / (+d.ms || 1200), 0, 1));
    c.textContent = fmt(Math.round(+d.from + (+d.to - +d.from) * p), d.group);
  });
}
function step(dt) {
  if (VCLK.on) VCLK.t += dt;
  runTweens();
  if (!paused()) {
    el += dt;
    if (el >= durs[cur]) { if (cur === N - 1) endShow(); else go(cur + 1); }
  }
  const s = slides[cur];
  tickCounts(s);
  const h = hook(s); if (h) h.tick(el);
  drawBars();
}
function frame(ts) {
  const dt = lastTs ? Math.min(50, ts - lastTs) : 0; lastTs = ts;
  step(dt);
  requestAnimationFrame(frame);
}

/* ================= input ================= */
let ptr = null, holdTimer = 0, dragT = null, rcActive = null;
const localX = e => (e.clientX - stage.getBoundingClientRect().left) / K;
const localY = e => (e.clientY - stage.getBoundingClientRect().top) / K;

stage.addEventListener('pointerdown', e => {
  if (e.button > 0 || ended || ptr) return;
  if (e.target.closest('button')) return;
  stage.setPointerCapture(e.pointerId);
  const rcEl = e.target.closest('.receipt');
  if (rcEl && slides[cur].contains(rcEl) && !trans) { rcActive = hook(slides[cur]); rcActive.down(localX(e)); ptr = { id: e.pointerId, mode: 'rc' }; return; }
  if (trans) finishTrans();
  ptr = { id: e.pointerId, x0: localX(e), y0: localY(e), mode: 'pending', last: localX(e), lt: now(), v: 0 };
  holdTimer = setTimeout(() => { if (ptr && ptr.mode === 'pending') { ptr.mode = 'hold'; hold = true; syncPause(); } }, 200);
});
stage.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  const x = localX(e);
  if (ptr.mode === 'rc') { rcActive.move(x); return; }
  const dx = x - ptr.x0, dy = localY(e) - ptr.y0;
  const t = now(), dt = Math.max(1, t - ptr.lt);
  ptr.v = ptr.v * .6 + ((x - ptr.last) / dt) * .4; ptr.last = x; ptr.lt = t;
  if ((ptr.mode === 'pending' || ptr.mode === 'hold') && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
    clearTimeout(holdTimer); ptr.mode = 'drag'; hold = false; dragging = true; syncPause();
  }
  if (ptr.mode === 'drag') dragMove(dx);
});
const endPtr = e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  clearTimeout(holdTimer);
  const p = ptr; ptr = null;
  if (p.mode === 'rc') { const r = rcActive.up(localX(e)); rcActive = null; if (r === 'next') go(cur + 1); return; }
  if (e.type === 'pointercancel') { if (p.mode === 'drag') dragEnd(0, 0); hold = false; dragging = false; syncPause(); return; }
  const x = localX(e);
  if (p.mode === 'pending') { if (x < 390 * .3) go(cur - 1); else go(cur + 1); }
  else if (p.mode === 'hold') { hold = false; syncPause(); }
  else if (p.mode === 'drag') { dragEnd(x - p.x0, p.v); }
};
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);

function dragMove(dx) {
  const dir = dx < 0 ? 1 : -1, to = cur + dir, A = slides[cur];
  if (dragT !== to) {
    if (dragT != null && slides[dragT]) { vis(slides[dragT], false); resetPos(slides[dragT]); }
    dragT = to; if (slides[to]) vis(slides[to], true);
  }
  if (!slides[to]) { A.style.transform = `translate3d(${dx * .22}px,0,0)`; return; }
  pair(A, slides[to], dir, clamp(Math.abs(dx) / 390, 0, 1));
}
function dragEnd(dx, v) {
  dragging = false; syncPause();
  const dir = dx < 0 ? 1 : -1, to = cur + dir, A = slides[cur], Bs = slides[to], p = clamp(Math.abs(dx) / 390, 0, 1);
  dragT = null;
  const fling = (v < -.4 && dir === 1) || (v > .4 && dir === -1);
  if (Bs && dx !== 0 && (p > .25 || fling)) { go(to, p); return; }
  tween(260, e => { if (Bs) pair(A, Bs, dir, p * (1 - e)); else A.style.transform = `translate3d(${dx * .22 * (1 - e)}px,0,0)`; },
    () => { if (Bs) { vis(Bs, false); resetPos(Bs); } resetPos(A); });
}

addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') go(cur + 1);
  else if (e.key === 'ArrowLeft') go(cur - 1);
  else if (e.key === ' ') { e.preventDefault(); kbPause = !kbPause; syncPause(); }
  else if (e.key === 'Escape') endShow();
});
document.addEventListener('visibilitychange', syncPause);
$('#prevBtn').addEventListener('click', () => go(cur - 1));
$('#nextBtn').addEventListener('click', () => go(cur + 1));
$('#close').addEventListener('click', endShow);
$('#replay').addEventListener('click', replay);

let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
async function share() {
  const text = slides[cur].dataset.share || document.title;
  kbPause = true; syncPause();
  try {
    if (navigator.share) await navigator.share({ title: 'Итоги 2026 · Anorbank', text, url: location.href });
    else { await navigator.clipboard.writeText(text + ' — ' + location.href); toast('Ссылка скопирована'); }
  } catch (_) { /* dismissed */ }
  kbPause = false; syncPause();
}
$('#share').addEventListener('click', share);
$('#share2').addEventListener('click', share);

/* ================= start ================= */
// ?s=5 opens a specific story (1-based)
const start = () => {
  started = true;
  jumpTo(clamp((+qs.get('s') || 1) - 1, 0, N - 1));
  if (!VCLK.on) requestAnimationFrame(frame);
};
Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]).then(start);

// tiny API for automated previews
window.__wrapped = {
  go, jumpTo, get cur() { return cur; }, set el(v) { el = v; }, pause(v) { kbPause = v; syncPause(); },
  setDur(i, ms) { durs[i] = ms; }, get n() { return N; }, get ended() { return ended; },
  // advance the virtual clock and seek every CSS animation/transition to match
  step(dt) {
    step(dt);
    document.getAnimations().forEach(a => { a._vt = a._vt == null ? 0 : a._vt + dt; a.pause(); a.currentTime = a._vt; });
  },
};
})();
