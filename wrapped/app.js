/* Anorbank · Итоги 2026 — stories player.
   Every screen is the original mockup split into layers (tools/prepare.py): background plate,
   each object of the illustration, each text line. The motion moves those layers: the background
   flows (WebGL), objects float, beat, flicker and sway, headlines land word by word. Nothing is redrawn.
   Tap right/left, swipe, hold to pause; ← → / space on desktop. */
(() => {
'use strict';
const D = window.STORIES, PL = window.PLATES || {}, W = 390, H = 852;
const $ = (s, r = document) => r.querySelector(s);
const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;
const prog = (t, t0, ms) => clamp((t - t0) / ms, 0, 1);
const E = {
  out3: p => 1 - Math.pow(1 - p, 3),
  out4: p => 1 - Math.pow(1 - p, 4),
  outExpo: p => p >= 1 ? 1 : 1 - Math.pow(2, -10 * p),
  inOut3: p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
  inOutSine: p => (1 - Math.cos(Math.PI * p)) / 2,
};
// damped spring 0 → 1 (overshoots), t in ms
function spring(t, f = 2, z = .45) {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * f, wd = w * Math.sqrt(1 - z * z), s = t / 1000;
  return 1 - Math.exp(-z * w * s) * (Math.cos(wd * s) + z * w / wd * Math.sin(wd * s));
}
const TAU = Math.PI * 2;
const sn = (t, period, ph = 0) => Math.sin(TAU * t / period + ph);
const box = (el, r) => { const s = el.style; s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px'; };
const qs = new URLSearchParams(location.search);
// ?render=1 → time is driven by __wrapped.step(dt) instead of the wall clock (video export)
const VCLK = { on: qs.has('render'), t: 0 };
const now = () => VCLK.on ? VCLK.t : performance.now();

const DUR = 6500;               // ms per story
const SHARE_TEXT = {
  itogi: 'Мои итоги 2026 в Anorbank', dinara: 'Я — человек года по версии Anorbank', pays: '1904 оплаты за 2026 год с Anorbank',
  friday: 'Пятница — мой главный день', kfc: 'KFC — место, где мне рады больше, чем зарплате', coffee: '194 стакана кофе за год',
  gold: 'Золотой состав моего 2026 года', top: 'Я в топ‑10% активных клиентов Anorbank', streak: '18 дней без выходных',
  prime: 'Прайм‑тайм моих оплат — 20:25–21:25', days: '212 дней вместе с Anorbank', valeriya: 'Топ‑1 в моих переводах',
  yaraslav: 'Инвестор в моё настроение',
};

/* ================= receipt (Золотой состав) =================
   One long strip glued from the 5 receipt screens; snaps reproduce those screens exactly. */
function Receipt(slide, R, onEnd) {
  const root = mk('div', 'rc'), strip = mk('img', 'strip'), hint = mk('img', 'hint');
  root.style.top = R.y + 'px'; root.style.height = R.h + 'px';
  strip.src = R.strip; strip.alt = 'Чек: топ‑5 мерчантов'; strip.style.width = R.w + 'px'; strip.style.height = R.h + 'px'; strip.style.left = '0px';
  hint.src = R.hint.src; hint.alt = ''; hint.style.height = R.h + 'px'; hint.style.left = '0px';
  root.append(strip, hint);
  slide.append(root);
  const C = R.closed, SN = R.snaps, OUT = W + 8;
  // auto timeline (ms from story start)
  const T_IN = 650, T_NUDGE = 2200, T_OPEN = 3100, OPEN_MS = 950, DWELL = 1500, MOVE = 620;
  const tArrive = k => T_OPEN + OPEN_MS + (k > 0 ? DWELL + (k - 1) * (DWELL + MOVE) + MOVE : 0);
  const dur = tArrive(SN.length - 1) + 1900;
  let x = OUT, manual = false, drag = null, snapTw = null, endReached = false;

  function autoX(t) {
    if (t < T_IN) return OUT;
    if (t < T_NUDGE) return lerp(OUT, C, E.out4(prog(t, T_IN, 900)));
    if (t < T_OPEN) return C - 30 * Math.sin(Math.PI * E.inOutSine(prog(t, T_NUDGE, 650)));
    if (t < T_OPEN + OPEN_MS) return lerp(C, SN[0], E.inOut3(prog(t, T_OPEN, OPEN_MS)));
    for (let k = SN.length - 1; k >= 1; k--) {
      const t0 = tArrive(k) - MOVE;
      if (t >= t0) return lerp(SN[k - 1], SN[k], E.inOut3(prog(t, t0, MOVE)));
    }
    return SN[0];
  }
  function draw() {
    strip.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    hint.style.transform = `translate3d(${(x - C + 336).toFixed(2)}px,0,0)`;
    hint.style.opacity = clamp((x - (C - 80)) / 50, 0, 1).toFixed(3);
  }
  const nearest = v => { let best = 0; SN.forEach((s, k) => { if (Math.abs(v - s) < Math.abs(v - SN[best])) best = k; }); return best; };
  function snapTo(k) {
    const from = x, to = k < 0 ? C : SN[k], t0 = now();
    snapTw = { from, to, t0, ms: 520 };
    if (k === SN.length - 1 && !endReached) { endReached = true; onEnd(); }
  }
  return {
    dur,
    get manualHold() { return manual && !endReached; },     // story timer waits while the user explores
    get edge() { return x; },
    enter() { x = OUT; manual = false; drag = null; snapTw = null; endReached = false; draw(); },
    tick(t) {
      if (!manual) x = autoX(t);
      else if (snapTw) {
        const p = E.out3(prog(now(), snapTw.t0, snapTw.ms));
        x = lerp(snapTw.from, snapTw.to, p);
        if (p >= 1) snapTw = null;
      }
      draw();
    },
    hit(lx, ly) { return ly >= R.y && ly <= R.y + R.h && lx >= Math.max(0, x + 6) && x < W - 10; },
    down(lx) { manual = true; snapTw = null; drag = { lx0: lx, x0: x, last: lx, lt: now(), v: 0 }; },
    move(lx) {
      if (!drag) return;
      const t = now(), dt = Math.max(1, t - drag.lt);
      drag.v = drag.v * .6 + ((lx - drag.last) / dt) * .4; drag.last = lx; drag.lt = t;
      let nx = drag.x0 + (lx - drag.lx0);
      const max = C, min = SN[SN.length - 1];
      if (nx > max) nx = max + (nx - max) * .3;
      if (nx < min) nx = min + (nx - min) * .3;
      x = nx;
    },
    up(lx) {
      if (!drag) return null;
      const moved = Math.abs(lx - drag.lx0), v = drag.v; drag = null;
      const cur = x >= C - 40 ? -1 : nearest(x);
      if (moved < 6) {                                           // tap = next merchant
        if (cur < SN.length - 1) { snapTo(cur + 1); return null; }
        return 'next';
      }
      if (x < SN[SN.length - 1] - 60) { snapTo(SN.length - 1); return 'next'; }
      const proj = x + v * 200;
      let k = proj > (C + SN[0]) / 2 ? -1 : nearest(proj);
      if (cur >= 0 && Math.abs(k - cur) > 1) k = cur + Math.sign(k - cur);
      snapTo(k);
      return null;
    },
  };
}

/* ================= flowing background =================
   The plates are soft gradients, so a slow domain warp of their own pixels makes them flow like
   liquid light. One shared WebGL canvas renders each visible story into that story's 2D canvas. */
const FLOW = (() => {
  if (qs.has('noflow')) return null;
  const c = mk('canvas'); c.width = W; c.height = H;
  let gl = null;
  try { gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, premultipliedAlpha: false }); } catch (_) {}
  if (!gl) return null;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,-p.y)*.5+.5;gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;
    varying vec2 v; uniform sampler2D T; uniform float t, k; uniform vec2 px;
    vec2 mir(vec2 u) { return 1. - abs(1. - abs(u)); }
    void main() {
      vec2 u = v; float a = t;
      vec2 d;
      d.x = sin(u.y * 4.1 + a * .52 + 2. * sin(u.x * 2.7 - a * .31)) + .45 * sin(u.y * 8.7 - a * .83 + u.x * 3.1);
      d.y = sin(u.x * 3.4 - a * .44 + 2. * sin(u.y * 2.2 + a * .27)) + .45 * sin(u.x * 7.9 + a * .71 - u.y * 2.3);
      // the darkened top and bottom of the mockups stay put, so they never ripple into the picture
      float e = smoothstep(.0, .1, v.y) * smoothstep(.0, .11, 1. - v.y) * smoothstep(.0, .06, v.x) * smoothstep(.0, .06, 1. - v.x);
      vec2 c = u - vec2(.5, .55);                       // slow swirl around the art
      float r = .05 * k * e * sin(a * .23) * exp(-dot(c, c) * 3.);
      u = vec2(.5, .55) + mat2(cos(r), sin(r), -sin(r), cos(r)) * c;
      u += d * vec2(20., 26.) * px * k * e;
      gl_FragColor = texture2D(T, mir(u));
    }`));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n), uT = U('t'), uK = U('k');
  gl.uniform2f(U('px'), 1 / W, 1 / H);
  gl.viewport(0, 0, W, H);
  const tex = new Map();
  let dead = false;
  function texOf(img) {
    if (tex.has(img)) return tex.get(img);
    if (!img.complete || !img.naturalWidth) return null;
    const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); }
    catch (_) { dead = true; return null; }                // image not readable (e.g. file:// without plates.js)
    tex.set(img, o);
    return o;
  }
  return {
    draw(s, t, k) {
      if (dead) return false;
      const o = texOf(s.plate); if (!o) return false;
      gl.bindTexture(gl.TEXTURE_2D, o);
      gl.uniform1f(uT, t / 1000); gl.uniform1f(uK, k);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      s.fctx.drawImage(c, 0, 0);
      return true;
    },
  };
})();

/* ================= objects =================
   Each object of the illustration is its own layer (tools/objects.py). It pops in on a spring,
   then keeps moving in its own way. Displacements stay small enough that the layers behind
   never show their edges. */
const LOOP = {
  float:   (t, q) => ({ x: 4 * sn(t, 4300, q), y: 9 * sn(t, 3100, q + 1), r: 2.6 * sn(t, 3700, q + 2) }),
  beat:    (t, q) => { const c = (t % 1150) / 1150, b = Math.exp(-(((c - .1) / .045) ** 2)) + .6 * Math.exp(-(((c - .3) / .055) ** 2));
                       return { s: 1 + .065 * b, y: 4 * sn(t, 3400, q), r: 1.8 * sn(t, 4100, q) }; },
  drift:   (t, q) => ({ x: 7 * sn(t, 5200, q), y: 6 * sn(t, 4300, q + 2), r: 1.3 * sn(t, 6100, q) }),
  bounce:  (t, q, o) => { const P = 1000, c = ((t + q * 97) % P) / P, hop = Math.sin(Math.PI * c), sq = Math.max(0, 1 - hop / .22) ** 2;
                          const A = o.h > 110 ? 16 : 9;
                          return { y: -A * hop, sx: 1 + .05 * sq, sy: 1 - .06 * sq, r: 2 * sn(t, 2 * P, q) }; },
  sway:    (t, q) => ({ r: 4 * sn(t, 2700, q), x: 2 * sn(t, 2700, q + 1.2) }),
  flicker: (t, q) => { const n = .55 * sn(t, 380, q) + .3 * sn(t, 610, q + 1) + .25 * sn(t, 1130, q + 2);
                       return { sy: 1 + .06 * n, sx: 1 - .025 * n, k: 3.2 * (.6 * sn(t, 830, q) + .4 * sn(t, 1370, q + 3)), y: 0 }; },
  spin:    (t, q) => ({ r: 9 * sn(t, 5200, q), s: 1 + .03 * sn(t, 2600, q) }),
  pulse:   (t, q) => ({ s: 1 + .045 * sn(t, 1900, q), r: 3 * sn(t, 4300, q) }),
  twinkle: (t, q) => ({ s: 1 + .16 * sn(t, 1250, q), r: 15 * sn(t, 2600, q), o: .82 + .18 * sn(t, 1250, q) }),
  neon:    (t, q) => ({ x: 3 * sn(t, 4700, q), y: 6 * sn(t, 3600, q + 1), o: .9 + .1 * sn(t, 1500, q) * sn(t, 230, q) }),
  bubble:  (t, q) => ({ y: 7 * sn(t, 2500, q), s: 1 + .04 * sn(t, 1700, q + 1) }),
};
const FOLLOW = { prime: { handH: 'face', handM: 'face', hub: 'face' } };   // the clock hands ride on the face
const BOTTOM = new Set(['sway', 'bounce', 'flicker']);                       // these pivot on their base

// neon tube switching on: a few quick blinks, then steady
function ignite(t) {
  if (t <= 0) return 0;
  const seq = [[0, .7], [50, 0], [110, .9], [170, .15], [240, 1]];
  let v = 0; for (const [at, o] of seq) if (t >= at) v = o;
  return t > 240 ? 1 : v;
}

function buildObjects(st, bgw) {
  const follow = FOLLOW[st.id] || {}, leaders = new Set(Object.values(follow)), groups = {};
  let reg = 0, neon = 0, bub = 0;
  const list = st.objects.map((o, i) => {
    const im = mk('img', 'ob' + (o.add ? ' add' : '')); im.src = o.src; im.alt = ''; box(im, o);
    const O = { o, im, tf: im, q: i * 1.37 + o.cx * .013, loop: LOOP[o.motion] || null, intro: 'pop', t0: 0 };
    let ox = o.cx, oy = o.cy;
    if (BOTTOM.has(o.motion)) oy = o.y + o.h * .96;
    if (leaders.has(o.name)) {
      const g = mk('div', 'grp'); g.style.transformOrigin = `${ox}px ${oy}px`; g.append(im); bgw.append(g);
      groups[o.name] = g; O.tf = g;
    } else if (follow[o.name]) {
      groups[follow[o.name]].append(im); O.intro = 'none';
      im.style.transformOrigin = `${ox - o.x}px ${oy - o.y}px`;
    } else {
      bgw.append(im);
      im.style.transformOrigin = `${ox - o.x}px ${oy - o.y}px`;
    }
    if (o.motion === 'key') { O.intro = 'key'; O.t0 = 260 + o.cx * .9 + (o.cy - 500) * 1.6; }
    else if (o.motion === 'neon') { O.intro = 'ignite'; O.t0 = 180 + neon++ * 190; }
    else if (o.motion === 'bubble') { O.t0 = 1000 + bub++ * 140; }
    else if (O.intro === 'pop') { O.t0 = 140 + reg++ * 140; }
    return O;
  });
  // keyboard: deterministic "typing" — one key at a time, every 130–300 ms
  const keys = list.filter(O => O.o.motion === 'key');
  if (keys.length) {
    let seed = 7, t = 1500;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    keys.forEach(O => { O.presses = []; });
    while (t < 40000) { keys[Math.floor(rnd() * keys.length)].presses.push(t); t += 130 + rnd() * 170 + (rnd() < .12 ? 380 : 0); }
  }
  return list;
}

function paintObject(O, t) {
  const o = O.o, tt = t - O.t0;
  let x = 0, y = 0, r = 0, s = 1, sx = 1, sy = 1, k = 0, op = 1;
  if (O.intro === 'pop') {
    const p = spring(tt, 1.7, .42);
    s = .55 + .45 * p; y = 50 * (1 - p); r = (O.q % 2 > 1 ? 9 : -9) * (1 - p); op = clamp(tt / 220, 0, 1);
  } else if (O.intro === 'key') {
    const p = spring(tt, 2.6, .4);
    s = .4 + .6 * p; y = 18 * (1 - p); op = clamp(tt / 120, 0, 1);
  } else if (O.intro === 'ignite') {
    op = ignite(tt);
  }
  const env = O.intro === 'none' ? E.inOutSine(prog(t, 300, 900)) : E.inOutSine(prog(tt, 250, 1000));
  if (O.loop) {
    const L = O.loop(t, O.q, o);
    x += (L.x || 0) * env; y += (L.y || 0) * env; r += (L.r || 0) * env; k += (L.k || 0) * env;
    s *= 1 + ((L.s || 1) - 1) * env; sx *= 1 + ((L.sx || 1) - 1) * env; sy *= 1 + ((L.sy || 1) - 1) * env;
    if (L.o != null) op *= 1 + (L.o - 1) * env;
  }
  if (o.motion === 'clockM' || o.motion === 'clockH') {
    // prime time 20:25 → 21:25: the minute hand runs one full hour, the hour hand one step
    const p = E.inOut3(prog(t, 900, 4700));
    r = (o.motion === 'clockM' ? 360 : 30) * p;
  }
  if (O.presses) {
    let d = 0;
    for (const pt of O.presses) { if (pt > t) break; const a = t - pt; if (a < 220) d = Math.max(d, a < 60 ? a / 60 : 1 - (a - 60) / 160); }
    y += 3 * d; s *= 1 - .07 * d;
    O.im.style.filter = d > .01 ? `brightness(${(1 + .25 * d).toFixed(3)})` : '';
  }
  O.tf.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(3)}deg)` +
    (k ? ` skewX(${k.toFixed(3)}deg)` : '') + ` scale(${(s * sx).toFixed(4)},${(s * sy).toFixed(4)})`;
  O.tf.style.opacity = clamp(op, 0, 1).toFixed(3);
}

/* ================= build ================= */
const slidesEl = $('#slides');
const S = D.stories.map(st => {
  const el = mk('section', 'slide');
  const bgw = mk('div', 'bgw');
  const plate = mk('img', 'plate'); plate.src = PL[st.id] || st.plate; plate.alt = '';
  bgw.append(plate);
  let flow = null, fctx = null;
  if (FLOW) { flow = mk('canvas', 'plate flow'); flow.width = W; flow.height = H; fctx = flow.getContext('2d', { alpha: false }); bgw.append(flow); }
  const blur = mk('img', 'blur'); blur.src = st.blur; blur.alt = '';
  bgw.append(blur);
  const objs = buildObjects(st, bgw);
  el.append(bgw);
  // logo, close and share buttons stay crisp and still while the background moves
  (st.ui || []).forEach(u => { const im = mk('img', 'ui'); im.src = u.src; im.alt = ''; box(im, u); el.append(im); });
  // text: headline words land one by one on a spring; small text fades up after them
  const heads = st.lines.filter(l => l.kind === 'acc' || l.kind === 'h');
  const lines = [];
  st.lines.forEach(l => {
    const b = mk('div', 'ln'); box(b, l); el.append(b);
    if (l.kind === 'acc' || l.kind === 'h') {
      const li = heads.indexOf(l), ws = l.words || [[0, l.w]];
      ws.forEach(([a0, a1], k) => {
        const L0 = k === 0 ? 0 : Math.round((ws[k - 1][1] + a0) / 2), R0 = k === ws.length - 1 ? l.w : Math.round((a1 + ws[k + 1][0]) / 2);
        const wd = mk('div', 'wd'); box(wd, { x: L0, y: 0, w: R0 - L0, h: l.h });
        const im = mk('img'); im.src = l.src; im.alt = ''; box(im, { x: -L0, y: 0, w: l.w, h: l.h });
        wd.append(im); b.append(wd);
        wd.style.transformOrigin = l.kind === 'acc' ? '50% 60%' : '0% 100%';
        lines.push({ b: wd, kind: l.kind, fx: l.kind === 'acc' ? 'slam' : 'word', t0: 360 + li * 170 + k * 75, h: l.h });
      });
    } else {
      const im = mk('img'); im.src = l.src; im.alt = ''; box(im, { x: 0, y: 0, w: l.w, h: l.h }); b.append(im);
      lines.push({ b, im, kind: l.kind, fx: 'fade', t0: l.kind === 'pre' ? 140 : 0 });
    }
  });
  const lastHead = lines.filter(L => L.fx !== 'fade').reduce((m, L) => Math.max(m, L.t0), 0);
  lines.filter(L => L.kind === 'sub').forEach((L, k) => { L.t0 = lastHead + 380 + k * 80; });
  const s = { st, el, bgw, plate, flow, fctx, flowOk: false, blur, objs, lines, shade: null, dur: DUR, rc: null, alt: SHARE_TEXT[st.id] || '' };
  // after the user has flipped to the last merchant by hand, the story moves on shortly after
  if (st.id === 'gold' && D.receipt) { s.rc = Receipt(el, D.receipt, () => storyNearEnd(s)); s.dur = s.rc.dur; }
  s.shade = mk('div', 'shade'); el.append(s.shade);
  el.setAttribute('aria-label', s.alt);
  slidesEl.append(el);
  return s;
});
const N = S.length;

// the motion of one story at time t (ms since it started); pure function of t → frame-exact in video export
function paint(s, t) {
  const f = E.out3(prog(t, 0, 1150));                       // focus pull
  const push = E.inOutSine(prog(t, 0, s.dur + 1200));       // slow camera push, never stops mid-story
  s.bgw.style.transform = `scale(${(1 + .05 * (1 - f) + .028 * push).toFixed(5)})`;
  s.blur.style.opacity = (1 - f).toFixed(3);
  if (s.flow) {
    const ok = FLOW.draw(s, t, E.inOutSine(prog(t, 150, 1700)));
    if (ok !== s.flowOk) { s.flowOk = ok; s.flow.style.visibility = ok ? 'visible' : 'hidden'; }
  }
  for (const O of s.objs) paintObject(O, t);
  for (const L of s.lines) {
    const tt = t - L.t0;
    if (L.fx === 'word') {
      const p = spring(tt, 2.1, .5);
      const y = L.h * .85 * (1 - p), r = 8 * (1 - p), sc = .8 + .2 * p;
      L.b.style.transform = tt < 2500 ? `translate3d(0,${y.toFixed(2)}px,0) rotate(${r.toFixed(3)}deg) scale(${sc.toFixed(4)})` : 'none';
      L.b.style.opacity = clamp(tt / 160, 0, 1).toFixed(3);
    } else if (L.fx === 'slam') {
      const p = spring(tt, 2.3, .42);
      const sc = 1.55 - .55 * p;
      L.b.style.transform = tt < 2500 ? `scale(${sc.toFixed(4)})` : 'none';
      L.b.style.opacity = clamp(tt / 110, 0, 1).toFixed(3);
    } else {
      const p = E.out3(prog(tt, 0, 700));
      L.b.style.opacity = p.toFixed(3);
      L.im.style.transform = p < 1 ? `translate3d(0,${(9 * (1 - p)).toFixed(2)}px,0)` : 'none';
    }
  }
  if (s.rc) s.rc.tick(t);
}

// chrome
{
  const u = D.ui;
  $('#status').src = u.status.src; $('#home').src = u.home.src;
}
const bars = $('#bars');
S.forEach(() => { const b = mk('b'); b.append(mk('i')); bars.append(b); });
const barEls = [...bars.querySelectorAll('i')];
const ambEls = [...document.querySelectorAll('#amb i')];
let ambFlip = 0, ambSrc = '';

/* ================= layout ================= */
const app = $('#app'), stage = $('#stage'), device = $('#device');
const probe = mk('div'); probe.style.cssText = 'position:fixed;left:0;top:0;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none';
document.body.append(probe);
let K = 1, OX = 0, OY = 0, framed = false, mobile = false;
function layout() {
  const vw = innerWidth, vh = innerHeight;
  framed = !VCLK.on && vw / vh > .72;
  mobile = !VCLK.on && !framed;
  OX = 0; OY = 0;
  if (VCLK.on) K = vw / W;
  else if (framed) K = Math.min((vh - 70) / H, (vw - 190) / W, 1.15);
  else {
    // phone: the device draws its own status bar, so the mockup's one (top 47px) is cropped
    const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    const TOP = 47, visH = H - TOP - 10;
    K = vw / W;
    if (visH * K + inset > vh) { K = (vh - inset) / visH; OX = (vw - W * K) / 2; }
    OY = inset - TOP * K;
  }
  app.classList.toggle('framed', framed);
  app.classList.toggle('mobile', mobile);
  device.style.setProperty('--k', K);
  stage.style.setProperty('--k', K);
  stage.style.setProperty('--ox', OX + 'px'); stage.style.setProperty('--oy', OY + 'px');
  if (framed) {
    const dw = W * K / 2;
    $('#prevBtn').style.left = `calc(50% - ${dw + 84}px)`; $('#nextBtn').style.left = `calc(50% + ${dw + 38}px)`;
  }
}
addEventListener('resize', layout);
layout();

/* ================= story engine ================= */
let cur = 0, el = 0, lastTs = 0, hold = false, dragging = false, ended = false, started = false, trans = null, kbPause = false;

function vis(s, on) { s.el.classList.toggle('vis', on); }
// stack transition: the next story slides over, the previous one recedes and darkens
function place(s, pos) {
  const st = s.el.style;
  if (pos >= 0) { st.transform = pos ? `translate3d(${(pos * 100).toFixed(3)}%,0,0)` : ''; st.zIndex = 3; s.shade.style.opacity = 0; st.borderRadius = pos ? '24px' : ''; }
  else { const a = -pos; st.transform = `translate3d(${(pos * 26).toFixed(3)}%,0,0) scale(${(1 - .08 * a).toFixed(4)})`; st.zIndex = 2; s.shade.style.opacity = (a * .55).toFixed(3); st.borderRadius = (a * 30).toFixed(1) + 'px'; }
}
function resetPos(s) { const st = s.el.style; st.transform = ''; st.zIndex = ''; st.borderRadius = ''; s.shade.style.opacity = 0; }
function pair(A, B, dir, p) { if (dir > 0) { place(A, -p); place(B, 1 - p); } else { place(A, p); place(B, -(1 - p)); } }

function activate(s) { if (s.rc) s.rc.enter(); paint(s, 0); }

const tweens = new Set();
function tween(ms, fn, done, ease = E.out3) {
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
  if (to < 0) { el = 0; activate(S[cur]); return; }
  if (to >= N) { if (ended) jumpTo(0); else finish(); return; }
  if (to === cur) return;
  ended = false;
  const A = S[cur], B = S[to], dir = to > cur ? 1 : -1;
  vis(A, true); vis(B, true);
  if (p0 === 0) pair(A, B, dir, 0);
  activate(B);
  cur = to; el = 0; onStory();
  const ms = 140 + (1 - p0) * 460;
  trans = { A, B, dir, cancel: tween(ms, e => pair(A, B, dir, p0 + (1 - p0) * e), endTrans, E.out3) };
}
function endTrans() {
  if (!trans) return;
  const { A, B } = trans; trans = null;
  vis(A, false); resetPos(A); resetPos(B);
}
function finishTrans() { trans.cancel(); pair(trans.A, trans.B, trans.dir, 1); endTrans(); }

function jumpTo(i) {
  if (trans) finishTrans();
  S.forEach(s => { vis(s, false); resetPos(s); });
  ended = false; cur = i; el = 0; vis(S[i], true); activate(S[i]); onStory();
}
function storyNearEnd(s) { if (S[cur] === s) el = Math.max(el, s.dur - 2400); }
function finish() { ended = true; el = S[cur].dur; drawBars(); }   // last story stays on screen; next tap restarts
function onStory() {
  const s = S[cur];
  $('#share').classList.toggle('off', !s.st.share);
  drawBars();
  if (framed || mobile) {               // soft ambient light around the phone
    const src = s.st.blur;
    if (src !== ambSrc) { ambSrc = src; ambFlip ^= 1; ambEls[ambFlip].style.backgroundImage = `url("${src}")`; ambEls.forEach((a, k) => a.classList.toggle('on', k === ambFlip)); }
  }
}
function drawBars() {
  barEls.forEach((b, i) => b.style.setProperty('--p', i < cur ? 1 : i > cur ? 0 : clamp(el / S[cur].dur, 0, 1).toFixed(4)));
}

const rcOf = () => S[cur].rc;
const paused = () => hold || dragging || ended || !started || kbPause || document.hidden || (rcOf() && rcOf().manualHold);
function syncPause() { app.classList.toggle('holding', hold); }

function step(dt) {
  if (VCLK.on) VCLK.t += dt;
  runTweens();
  if (!paused()) {
    el += dt;
    if (el >= S[cur].dur) { if (cur === N - 1) finish(); else go(cur + 1); }
  }
  if (started) paint(S[cur], el);
  drawBars();
}
function frame(ts) {
  const dt = lastTs ? Math.min(50, ts - lastTs) : 0; lastTs = ts;
  step(dt);
  requestAnimationFrame(frame);
}

/* ================= input ================= */
let ptr = null, holdTimer = 0, dragT = null, rcActive = null;
const local = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / K, (e.clientY - r.top) / K]; };

stage.addEventListener('pointerdown', e => {
  if (e.button > 0 || ptr) return;
  if (e.target.closest('button')) return;
  stage.setPointerCapture(e.pointerId);
  const [lx, ly] = local(e);
  const rc = rcOf();
  if (rc && !trans && rc.hit(lx, ly)) { rcActive = rc; rc.down(lx); ptr = { id: e.pointerId, mode: 'rc' }; return; }
  if (trans) finishTrans();
  ptr = { id: e.pointerId, x0: lx, y0: ly, mode: 'pending', last: lx, lt: now(), v: 0 };
  holdTimer = setTimeout(() => { if (ptr && ptr.mode === 'pending') { ptr.mode = 'hold'; hold = true; syncPause(); } }, 220);
});
stage.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  const [x, y] = local(e);
  if (ptr.mode === 'rc') { rcActive.move(x); return; }
  const dx = x - ptr.x0, dy = y - ptr.y0;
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
  const [x] = local(e);
  if (p.mode === 'rc') { const r = rcActive.up(x); rcActive = null; if (r === 'next') go(cur + 1); return; }
  if (e.type === 'pointercancel') { if (p.mode === 'drag') dragEnd(0, 0); hold = false; dragging = false; syncPause(); return; }
  if (p.mode === 'pending') { if (x < W * .3) go(cur - 1); else go(cur + 1); }
  else if (p.mode === 'hold') { hold = false; syncPause(); }
  else if (p.mode === 'drag') dragEnd(x - p.x0, p.v);
};
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);

function dragMove(dx) {
  const dir = dx < 0 ? 1 : -1, to = cur + dir, A = S[cur];
  if (dragT !== to) {
    if (dragT != null && S[dragT]) { vis(S[dragT], false); resetPos(S[dragT]); }
    dragT = to;
    if (S[to]) { vis(S[to], true); activate(S[to]); }
  }
  if (!S[to]) { A.el.style.transform = `translate3d(${(dx * .2).toFixed(2)}px,0,0)`; return; }
  pair(A, S[to], dir, clamp(Math.abs(dx) / W, 0, 1));
}
function dragEnd(dx, v) {
  dragging = false; syncPause();
  const dir = dx < 0 ? 1 : -1, to = cur + dir, A = S[cur], B = S[to], p = clamp(Math.abs(dx) / W, 0, 1);
  dragT = null;
  const fling = (v < -.4 && dir === 1) || (v > .4 && dir === -1);
  if (B && dx !== 0 && (p > .25 || fling)) { go(to, p); return; }
  tween(280, e => { if (B) pair(A, B, dir, p * (1 - e)); else A.el.style.transform = `translate3d(${(dx * .2 * (1 - e)).toFixed(2)}px,0,0)`; },
    () => { if (B) { vis(B, false); resetPos(B); } resetPos(A); });
}

addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') go(cur + 1);
  else if (e.key === 'ArrowLeft') go(cur - 1);
  else if (e.key === ' ') { e.preventDefault(); kbPause = !kbPause; syncPause(); }
  else if (e.key === 'Escape') jumpTo(0);
});
document.addEventListener('visibilitychange', syncPause);
$('#prevBtn').addEventListener('click', () => go(cur - 1));
$('#nextBtn').addEventListener('click', () => go(cur + 1));
$('#close').addEventListener('click', () => jumpTo(0));

let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
$('#share').addEventListener('click', async () => {
  const text = S[cur].alt || document.title;
  kbPause = true;
  try {
    if (navigator.share) await navigator.share({ title: 'Итоги 2026 · Anorbank', text, url: location.href });
    else { await navigator.clipboard.writeText(text + ' — ' + location.href); toast('Ссылка скопирована'); }
  } catch (_) { /* dismissed */ }
  kbPause = false;
});

/* ================= start ================= */
const first = clamp((+qs.get('s') || 1) - 1, 0, N - 1);
const decode = s => Promise.all([...s.el.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
const ready = VCLK.on ? Promise.all(S.map(decode)) : Promise.race([decode(S[first]), new Promise(r => setTimeout(r, 3000))]);
ready.then(() => {
  started = true;
  jumpTo(first);
  if (!VCLK.on) requestAnimationFrame(frame);
});

// tiny API for automated previews / video export
window.__wrapped = {
  go, jumpTo, get cur() { return cur; }, get el() { return el; }, set el(v) { el = v; }, get started() { return started; },
  pause(v) { kbPause = v; }, get n() { return N; }, get ended() { return ended; }, dur: i => S[i].dur,
  step,
};
})();
