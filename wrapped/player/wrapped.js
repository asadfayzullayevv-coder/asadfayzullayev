/*  Wrapped story runtime — no dependencies.
 *
 *  A story = scene.svg (vector layers with ids) + timeline.json (declarative tracks).
 *  Tracks become Web Animations (element.animate), so the browser runs them natively and
 *  the same file can be ported 1:1 to Rive / Lottie / Compose / SwiftUI if needed.
 *
 *    const s = new WrappedStory(hostElement, scene, timeline);
 *    s.play(); s.pause(); s.seek(ms); s.duration; s.destroy();
 *    s.tilt(x, y)   device tilt or pointer, -1..1: the art and the background light shift in depth
 *
 *  Track fields (times in ms):
 *    el       element id in the scene without the story prefix ("o-star"), then an optional
 *             CSS selector inside it ("t1 .w"), or a class selector (".glow")
 *    at       start time;  dur: duration;  stagger: extra delay per matched element
 *    from/to  property sets, or keys: [{t:0..1, ...}, ...] for more than two keyframes
 *             properties: x, y (px), rotate (deg), scale, sx, sy, opacity
 *    ease     linear | out | in | inOut | sine | back | soft | spring(z)  (z = damping 0.2..1)
 *    origin   [x, y] pivot in scene px (default: object centre from the scene meta, else bbox centre)
 *    loop     true → repeats forever; alternate: true → ping-pong
 *    phase    0..1 start offset inside a loop (desynchronises similar loops)
 *    fill     'both' (default: holds the first keyframe before and the last one after the track)
 *             or 'none' (no effect outside the track; used for glints that run more than once)
 *    count    instead of el: a line id whose number counts up (from → the number in the scene)
 *  Every track on the same element gets its own nested layer, so tracks never override each other.
 */
(function (G) {
  const EASE = {
    linear: 'linear', out: 'cubic-bezier(.16,1,.3,1)', in: 'cubic-bezier(.7,0,.84,0)',
    inOut: 'cubic-bezier(.65,0,.35,1)', sine: 'cubic-bezier(.37,0,.63,1)',
    back: 'cubic-bezier(.34,1.56,.64,1)', soft: 'cubic-bezier(.22,1,.36,1)',
  };
  const springCache = {};
  function spring(z) {                       // damped spring that settles at t = 1, as CSS linear()
    if (springCache[z]) return springCache[z];
    const w = 6.9 / z, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4)), pts = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64, e = Math.exp(-z * w * t);
      const v = z >= 1 ? 1 - e * (1 + w * t) : 1 - e * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
      pts.push(i === 64 ? '1' : v.toFixed(4));
    }
    return (springCache[z] = `linear(${pts.join(',')})`);
  }
  function ease(name) {
    if (!name) return EASE.out;
    const m = /^spring\(([\d.]+)\)$/.exec(name);
    return m ? spring(+m[1]) : EASE[name] || name;
  }

  function easeFn(name) {                    // the same curves as plain functions, for counters
    const m = /^spring\(([\d.]+)\)$/.exec(name || '');
    if (m) { const z = +m[1], w = 6.9 / z, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4));
      return t => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t)); }
    if (name === 'linear') return t => t;
    if (name === 'inOut') return t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    return t => 1 - Math.pow(1 - t, 4);         // out
  }

  const TF = ['x', 'y', 'rotate', 'scale', 'sx', 'sy'];
  function frames(tr) {
    const ks = tr.keys ? tr.keys.slice() : [tr.from || {}, tr.to || {}];
    const hasT = ks.some(k => TF.some(p => p in k)), hasO = ks.some(k => 'opacity' in k);
    return ks.map((k, i) => {
      const f = {};
      if (k.t != null) f.offset = k.t;
      if (k.ease) f.easing = ease(k.ease);
      if (hasT) {
        const s = k.scale ?? 1;
        f.transform = `translate(${k.x || 0}px,${k.y || 0}px) rotate(${k.rotate || 0}deg) scale(${k.sx ?? s},${k.sy ?? s})`;
      }
      if (hasO) f.opacity = k.opacity ?? 1;
      return f;
    });
  }

  // tiny seeded RNG so generated motion is identical on every play / render
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  const LEAF = { path: 1, rect: 1, ellipse: 1, circle: 1, image: 1, text: 1, polygon: 1, use: 1 };
  const NS = 'http://www.w3.org/2000/svg';

  class WrappedStory {
    constructor(host, scene, timeline) {
      this.host = host; this.scene = scene; this.tl = timeline;
      this.pre = scene.id + '-';
      host.innerHTML = scene.svg;
      this.svg = host.querySelector('svg');
      this.svg.removeAttribute('width'); this.svg.removeAttribute('height');
      this.svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      this.svg.style.cssText = 'display:block;width:100%;height:100%';
      this.meta = {};
      (scene.objects || []).forEach(o => (this.meta[o.id] = o));
      this.layers = new Map();
      this.anims = [];
      this.duration = timeline.duration;
      this.counters = [];
      (timeline.tracks || []).forEach(tr => (tr.count ? this.counter(tr) : this.track(tr)));
      if (timeline.bg) this.bgMotion(timeline.bg);
      // depth layers for tilt parallax: art moves with the device, the light moves against it
      this.depth = [['art', 9], ['bg', -5]].map(([id, k]) => {
        const el = this.svg.getElementById(this.pre + id), g = document.createElementNS(NS, 'g');
        if (!el) return null;
        while (el.firstChild) g.appendChild(el.firstChild);
        el.appendChild(g); return [g, k];
      }).filter(Boolean);
      this.seek(0);
    }
    $(sel) {
      const parts = sel.trim().split(/\s+/);
      const head = parts[0][0] === '.' ? parts[0] : '#' + this.pre + parts[0];
      return [...this.svg.querySelectorAll([head, ...parts.slice(1)].join(' '))];
    }
    layer(el) {                                 // nested wrapper per extra track on one element
      const n = this.layers.get(el) || 0;
      this.layers.set(el, n + 1);
      if (n === 0 && !el.hasAttribute('transform')) return el;   // a transform attribute would be overridden
      const g = document.createElementNS(NS, 'g');
      if (LEAF[el.tagName]) { el.replaceWith(g); g.appendChild(el); }   // wrap outside a shape
      else { while (el.firstChild) g.appendChild(el.firstChild); el.appendChild(g); }
      return g;
    }
    pivot(el, tr) {
      let o = tr.origin;
      const id = el.id && el.id.slice(this.pre.length);
      if (!o && this.meta[id]) o = [this.meta[id].cx, this.meta[id].cy];
      const bb = el.getBBox();
      if (!o) o = [bb.x + bb.width / 2, bb.y + bb.height / 2];
      return { box: 'fill-box', origin: `${o[0] - bb.x}px ${o[1] - bb.y}px` };
    }
    track(tr) {
      const kf = frames(tr), easing = ease(tr.ease);
      this.$(tr.el).forEach((el, i) => {
        const pv = this.pivot(el, tr);          // measured before wrapping
        const t = this.layer(el);
        t.style.transformBox = pv.box; t.style.transformOrigin = pv.origin;
        const delay = (tr.at || 0) + i * (tr.stagger || 0) - (tr.loop ? (tr.phase || 0) * tr.dur : 0);
        const a = t.animate(kf, {
          duration: tr.dur, delay, easing, fill: tr.fill || 'both',
          iterations: tr.loop ? Infinity : 1, direction: tr.alternate ? 'alternate' : 'normal',
        });
        a.pause(); this.anims.push(a);
      });
    }
    bgMotion(b) {                               // generated motion for the background light
      const R = rng(b.seed || 7), glows = this.$('.glow');
      glows.forEach((g, i) => {
        const e = g.firstElementChild, cx = +e.getAttribute('cx');
        const on = b.on || {};
        this.track({ el: '#' + g.id, at: (on.at || 0) + R() * (on.spread || 0), dur: on.dur || 900, ease: 'out',
          from: { opacity: 0, sy: on.sy ?? 1 }, to: {}, origin: [cx, b.pivotY || 900] });
        if (b.sway) this.track({ el: '#' + g.id, dur: b.sway.period[0] + R() * (b.sway.period[1] - b.sway.period[0]),
          loop: true, alternate: true, ease: 'sine', phase: R(), origin: [cx, b.pivotY || 900],
          from: { rotate: -b.sway.amp * (.4 + .6 * R()) }, to: { rotate: b.sway.amp * (.4 + .6 * R()) } });
        if (b.breathe) this.track({ el: '#' + g.id, dur: b.breathe.period[0] + R() * (b.breathe.period[1] - b.breathe.period[0]),
          loop: true, alternate: true, ease: 'sine', phase: R(), from: { opacity: b.breathe.min }, to: { opacity: 1 } });
      });
    }
    // numbers that count up: brand-font digit slots (.num) or live text (tspan.n)
    counter(tr) {
      this.$(tr.count).forEach(root => {
        const els = root.matches('.num, tspan.n') ? [root] : [...root.querySelectorAll('.num, tspan.n')];
        els.forEach(el => {
          const to = String(el.dataset.to), from = +(tr.from ?? el.dataset.from ?? 0), E = easeFn(tr.ease);
          const c = { el, to, from, at: tr.at || 0, dur: tr.dur, E };
          if (el.classList.contains('num')) {
            c.slots = [...el.querySelectorAll('.dg')]; c.wrap = el.querySelector('.numwrap');
            c.xs = c.slots.map(u => +u.getAttribute('x'));
            const have = new Set([...this.svg.querySelectorAll('[id^="' + this.pre + 'dg-"]')].map(e => e.id.slice(-1)));
            const near = { 3: '8', 5: '9', 6: '0', 7: '1' };
            c.glyph = d => '#' + this.pre + 'dg-' + (have.has(d) ? d : near[d] || '0');
          }
          this.counters.push(c);
        });
      });
    }
    tick(ms) {
      for (const c of this.counters) {
        const p = Math.min(Math.max((ms - c.at) / c.dur, 0), 1);
        const v = Math.round(c.from + (+c.to - c.from) * c.E(p));
        const str = p >= 1 ? c.to : String(v);
        if (!c.slots) { if (c.el.textContent !== str) c.el.textContent = str; continue; }
        const n = c.slots.length, off = n - str.length;
        c.slots.forEach((u, i) => {
          const d = str[i - off];
          u.style.visibility = d == null ? 'hidden' : '';
          if (d != null) u.setAttribute('href', c.glyph(d));
        });
        const vis = c.xs.slice(Math.max(off, 0));
        const shift = (c.xs[0] + c.xs[n - 1]) / 2 - (vis[0] + vis[vis.length - 1]) / 2;
        c.wrap.setAttribute('transform', `translate(${shift.toFixed(2)} 0)`);
      }
    }
    seek(ms) { this.t = ms; this.anims.forEach(a => (a.currentTime = ms)); this.tick(ms); }
    play() {
      this.anims.forEach(a => a.play()); this.playing = true;
      const loop = () => { if (!this.playing) return; this.tick(this.time); this.raf = requestAnimationFrame(loop); };
      loop();
    }
    pause() { this.playing = false; this.anims.forEach(a => a.pause()); if (this.anims[0]) this.t = this.anims[0].currentTime; }
    tilt(x, y) {                                // x, y in -1..1
      this.depth.forEach(([g, k]) => g.setAttribute('transform', `translate(${(x * k).toFixed(2)} ${(y * k * .6).toFixed(2)})`));
    }
    get time() { return this.anims.length ? this.anims[0].currentTime : 0; }
    destroy() { this.playing = false; this.anims.forEach(a => a.cancel()); this.host.innerHTML = ''; }
  }
  // '#' selectors from bgMotion are already absolute
  const _$ = WrappedStory.prototype.$;
  WrappedStory.prototype.$ = function (sel) { return sel[0] === '#' ? [...this.svg.querySelectorAll(sel)] : _$.call(this, sel); };

  G.WrappedStory = WrappedStory;
  G.WrappedEase = { spring, ease, easeFn, frames };
})(window);
