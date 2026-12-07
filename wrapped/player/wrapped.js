/*  Wrapped story runtime — no dependencies.
 *
 *  A story = scene.svg (vector layers with ids) + timeline.json (declarative tracks).
 *  Tracks become Web Animations (element.animate), so the browser runs them natively and
 *  the same file can be ported 1:1 to Rive / Lottie / Compose / SwiftUI if needed.
 *
 *    const s = new WrappedStory(hostElement, scene, timeline);
 *    s.play(); s.pause(); s.seek(ms); s.duration; s.destroy();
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

  const TF = ['x', 'y', 'rotate', 'scale', 'sx', 'sy'];
  function frames(tr) {
    const ks = tr.keys ? tr.keys.slice() : [tr.from || {}, tr.to || {}];
    const hasT = ks.some(k => TF.some(p => p in k)), hasO = ks.some(k => 'opacity' in k);
    return ks.map((k, i) => {
      const f = {};
      if (k.t != null) f.offset = k.t;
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
      (timeline.tracks || []).forEach(tr => this.track(tr));
      if (timeline.bg) this.bgMotion(timeline.bg);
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
    seek(ms) { this.t = ms; this.anims.forEach(a => (a.currentTime = ms)); }
    play() { this.anims.forEach(a => a.play()); }
    pause() { this.anims.forEach(a => a.pause()); if (this.anims[0]) this.t = this.anims[0].currentTime; }
    get time() { return this.anims.length ? this.anims[0].currentTime : 0; }
    destroy() { this.anims.forEach(a => a.cancel()); this.host.innerHTML = ''; }
  }
  // '#' selectors from bgMotion are already absolute
  const _$ = WrappedStory.prototype.$;
  WrappedStory.prototype.$ = function (sel) { return sel[0] === '#' ? [...this.svg.querySelectorAll(sel)] : _$.call(this, sel); };

  G.WrappedStory = WrappedStory;
  G.WrappedEase = { spring, ease };
})(window);
