/*  Demo shell around WrappedStory: progress bars, header, share button, tap / hold / swipe.
 *  In the app this part is native UI; only WrappedStory (wrapped.js) + the story files are the content.
 *
 *  URL options:  ?story=<id>   open on that story
 *                &render=1     frame-by-frame mode for video export (window.__wrapped.seek(ms))
 *                &status=1     draw the iOS status bar and home indicator (always on in the desktop frame)
 */
(function () {
  const Q = new URLSearchParams(location.search);
  const RENDER = Q.get('render') === '1';
  const DATA = window.WRAPPED;
  const ORDER = (window.WRAPPED_ORDER || Object.keys(DATA)).filter(id => DATA[id]);
  const W = 390, H = 852;

  const $ = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.appendChild(e); return e; };
  const root = document.getElementById('app');
  const phone = $('div', 'phone', root);
  const deck = $('div', 'deck', phone);
  const ui = $('div', 'ui', phone);

  if (RENDER || Q.get('status') === '1' || matchMedia('(min-width: 600px)').matches) phone.classList.add('chrome');
  if (RENDER) document.documentElement.classList.add('render');
  // &clean=1: video for the app — no player UI, and the personal lines (&hide=t0,t3) left out
  const CLEAN = Q.get('clean') === '1', HIDE = (Q.get('hide') || '').split(',').filter(Boolean);
  if (CLEAN) phone.classList.remove('chrome');

  // status bar + home indicator (OS chrome, only for previews)
  ui.insertAdjacentHTML('beforeend', `
    <div class="status"><span>9:41</span><svg viewBox="0 0 78 13" width="78" height="13" fill="#fff">
      <rect x="0" y="8" width="3" height="4.5" rx="1"/><rect x="5" y="5.5" width="3" height="7" rx="1"/>
      <rect x="10" y="3" width="3" height="9.5" rx="1"/><rect x="15" y="0.5" width="3" height="12" rx="1"/>
      <path d="M31.5 2.2c2.6 0 5 1 6.8 2.7l1.2-1.3A11.4 11.4 0 0 0 31.5.4c-3.1 0-5.9 1.2-8 3.2l1.2 1.3a9.6 9.6 0 0 1 6.8-2.7Zm0 3.6c1.6 0 3.1.6 4.2 1.7l1.3-1.3a7.8 7.8 0 0 0-11 0l1.3 1.3a6 6 0 0 1 4.2-1.7Zm0 3.6c.7 0 1.3.3 1.7.7l-1.7 1.8-1.7-1.8c.4-.4 1-.7 1.7-.7Z"/>
      <rect x="49.5" y=".5" width="24" height="12" rx="3.6" fill="none" stroke="#fff" stroke-opacity=".38"/>
      <rect x="51.5" y="2.5" width="20" height="8" rx="2"/><path d="M75 4.4v4.2a2.3 2.3 0 0 0 0-4.2Z" fill-opacity=".4"/></svg></div>
    <div class="home"></div>`);
  const bars = $('div', 'bars', ui);
  const fills = ORDER.map(() => $('i', '', $('b', '', bars)));
  const head = $('div', 'head', ui);
  fetchLogo(head);
  const close = $('button', 'close', head);
  close.setAttribute('aria-label', 'Закрыть');
  close.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M8.5 8.5l7 7m0-7l-7 7" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const share = $('button', 'share', ui);
  share.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.5"><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.8 10.7l6.4-3.9M8.8 13.3l6.4 3.9"/></svg><span>Поделиться</span>';

  function fetchLogo(p) {
    const l = $('div', 'logo', p);
    l.innerHTML = window.WRAPPED_LOGO || '';
  }

  // fit the 390×852 stage to the window
  function fit() {
    const k = phone.classList.contains('chrome') && !RENDER
      ? Math.min(innerWidth / (W + 40), innerHeight / (H + 40))
      : Math.max(innerWidth / W, innerHeight / H);
    phone.style.transform = `translate(-50%,-50%) scale(${k})`;
  }
  addEventListener('resize', fit); fit();

  // --- stories -------------------------------------------------------------------------
  let cur = -1, story = null, host = null, raf = 0, t0 = 0, paused = false, held = false, shareAt = 0;

  // the share button comes in only after the punchline (driven by the story clock, so renders match)
  function shareFx(t) {
    const p = Math.min(Math.max((t - shareAt) / 450, 0), 1), e = 1 - Math.pow(1 - p, 3);
    share.style.opacity = e;
    share.style.transform = `translateY(${(1 - e) * 14}px) scale(${.94 + .06 * e})`;
    share.style.pointerEvents = p > .5 ? '' : 'none';
  }

  // tilt the phone (or move the mouse on desktop): the art and the light shift a little, in depth
  let tilt = { x: 0, y: 0 }, tiltTo = { x: 0, y: 0 };
  addEventListener('deviceorientation', e => {
    if (e.gamma == null) return;
    tiltTo = { x: Math.max(-1, Math.min(1, e.gamma / 25)), y: Math.max(-1, Math.min(1, (e.beta - 45) / 25)) };
  });
  phone.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = phone.getBoundingClientRect();
    tiltTo = { x: ((e.clientX - r.left) / r.width - .5) * 2, y: ((e.clientY - r.top) / r.height - .5) * 2 };
  });

  const id = l => ORDER[cur] + '-' + l;
  function mount(i) {
    const id = ORDER[i], d = DATA[id];
    const h = $('div', 'story', deck);
    const s = new WrappedStory(h, d.scene, d.timeline || { duration: 5000, tracks: [] });
    if (window.Scene3D && Scene3D.has(id)) {           // 3D art + live background under the text layer
      const c = document.createElement('canvas');
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0';
      h.prepend(c); s.svg.style.position = 'relative'; s.svg.style.zIndex = 1;
      ['bg', 'dim', 'art', 'grainfx'].forEach(l => { const e = h.querySelector('#' + id + '-' + l); if (e) e.style.display = 'none'; });
      s.gl = Scene3D.create(c, id, { reveal: (d.timeline && d.timeline.reveal) || 2500 });
      const seek0 = s.seek.bind(s), destroy0 = s.destroy.bind(s);
      s.seek = ms => { seek0(ms); s.gl.seek(ms); };
      s.destroy = () => { s.gl.dispose(); destroy0(); };
    }
    return { h, s, id, d };
  }
  function show(i, dir) {
    i = Math.max(0, Math.min(ORDER.length - 1, i));
    if (i === cur && story) return;
    const prev = story && { h: host, s: story };
    const m = mount(i);
    cur = i; story = m.s; host = m.h;
    if (CLEAN) { ui.style.display = 'none'; HIDE.forEach(l => { const e = host.querySelector('#' + id(l)); if (e) e.style.visibility = 'hidden'; }); }
    share.style.display = (m.d.content && m.d.content.share === false) ? 'none' : '';
    shareAt = (m.d.timeline && m.d.timeline.shareAt) || 0;
    fills.forEach((f, k) => (f.style.transform = `scaleX(${k < i ? 1 : 0})`));
    if (prev && !RENDER) {
      host.classList.add(dir > 0 ? 'in-r' : 'in-l');
      prev.h.classList.add(dir > 0 ? 'out-l' : 'out-r');
      setTimeout(() => { prev.s.destroy(); prev.h.remove(); host.classList.remove('in-r', 'in-l'); }, 520);
    } else if (prev) { prev.s.destroy(); prev.h.remove(); }
    start();
  }
  function start() {
    cancelAnimationFrame(raf);
    story.seek(0); shareFx(0);
    if (RENDER) return;
    t0 = performance.now(); paused = false; story.play(); loop();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    if (paused) return;
    const t = story.time;
    shareFx(t);
    if (story.gl) story.gl.seek(t);
    tilt.x += (tiltTo.x - tilt.x) * .08; tilt.y += (tiltTo.y - tilt.y) * .08;
    story.tilt(tilt.x, tilt.y);
    fills[cur].style.transform = `scaleX(${Math.min(t / story.duration, 1)})`;
    if (t >= story.duration) { if (cur < ORDER.length - 1) show(cur + 1, 1); else { paused = true; story.pause(); } }
  }
  function pause(p) { if (!story || RENDER) return; paused = p; p ? story.pause() : story.play(); }

  // --- input: tap left/right, hold to pause, horizontal swipe ----------------------------
  let down = null;
  phone.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    held = setTimeout(() => pause(true), 180);
  });
  addEventListener('pointerup', e => {
    if (!down) return;
    clearTimeout(held);
    const dx = e.clientX - down.x, dt = performance.now() - down.t, r = phone.getBoundingClientRect();
    if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    else if (dt < 250) {
      const fx = (e.clientX - r.left) / r.width;
      fx < 1 / 3 ? (cur > 0 ? show(cur - 1, -1) : start()) : show(cur + 1, 1);
    } else pause(false);
    if (paused && dt >= 250) pause(false);
    down = null;
  });
  addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') show(cur + 1, 1);
    else if (e.key === 'ArrowLeft') show(cur - 1, -1);
    else if (e.key === ' ') { e.preventDefault(); pause(!paused); }
  });
  close.onclick = () => { show(0, -1); };
  share.onclick = () => navigator.share && navigator.share({ title: 'Итоги 2026', url: location.href }).catch(() => {});

  const first = Math.max(0, ORDER.indexOf(Q.get('story')));
  show(first, 1);

  // frame-by-frame API for tools/render.js
  window.__wrapped = {
    order: ORDER,
    get duration() { return story.duration; },
    open(id) { show(ORDER.indexOf(id), 1); },
    seek(ms) { story.seek(ms); shareFx(ms); fills[cur].style.transform = `scaleX(${Math.min(ms / story.duration, 1)})`; },
  };
})();
