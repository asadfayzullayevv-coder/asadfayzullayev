/*  WrappedReceipt — reference implementation of the «Золотой состав» receipt (drawn by the app, not in the video).
 *
 *  Closed: a paper tab at the right edge. The finger pulls it left: the paper follows with resistance past the ends
 *  (rubber band), stretches with the speed (scaleX from the right edge) and leans a little (the paper lags behind).
 *  Released past `threshold` (or flung) it springs open, otherwise springs back. When it opens: haptic + money.mp4.
 *  Swipe left / right on the open receipt → next / previous merchant. Every number in text.json "receipt".
 *
 *    const r = new WrappedReceipt(host, spec.receipt, merchants, { onOpen() { playMoney(); } });
 *    live: pointer events on the paper;   video render: r.seek(ms, script) — script = [[ms, fingerX | null], …]
 */
(function (G) {
  const { easeFn } = G.WrappedEase;
  const fmt = v => (/^\d{5,}$/.test(String(v)) ? String(v).replace(/\B(?=(\d{3})+$)/g, ' ') : String(v));
  const css = (e, s) => (e.style.cssText += s, e);
  const div = (p, s = '') => css(p.appendChild(document.createElement('div')), 'position:absolute;' + s);
  const font = (f, extra = '') => f.family === 'Anor Display'
    ? `font-family:'Anor Display ${f.style}';font-weight:900;font-size:${f.capHeight / .7}px;line-height:1;color:${f.color};${extra}`
    : `font-family:${f.family},system-ui,sans-serif;font-size:${f.size}px;line-height:1;color:${f.color};${extra}`;

  class WrappedReceipt {
    constructor(host, spec, merchants, opt = {}) {
      this.s = spec; this.m = merchants; this.opt = opt;
      const c = spec.closed, o = spec.open, T = spec.teeth;
      this.x = c.x; this.v = 0; this.page = 0; this.pageX = 0; this.pageV = 0; this.opened = false; this.openAt = null;
      const root = this.root = div(host, `left:0;top:${o.y}px;width:${o.w + 40}px;height:${o.h}px;transform-origin:100% 50%;will-change:transform;` +
        `filter:drop-shadow(0 8px ${spec.shadow.blur}px rgba(0,0,0,${spec.shadow.opacity}))`);
      // paper: zigzag teeth on the left edge
      const d = o.h / T.count; let path = `M${T.depth} 0 L${o.w + 40} 0 L${o.w + 40} ${o.h} L${T.depth} ${o.h}`;
      for (let i = T.count - 1; i >= 0; i--) path += ` L0 ${(i + .5) * d} L${T.depth} ${i * d}`;
      root.innerHTML = `<svg width="${o.w + 40}" height="${o.h}" style="position:absolute;inset:0"><path d="${path}Z" fill="${spec.paper}"/></svg>`;
      this.hint = div(root, `left:${spec.hint.x - c.x - 200}px;top:${spec.hint.y - o.y - 8}px;width:400px;text-align:center;` +
        `transform:rotate(${spec.hint.rotate}deg);white-space:nowrap;` + font(spec.hint.font));
      this.hint.textContent = spec.hint.text;
      const clip = div(root, `left:${T.depth}px;top:0;width:${o.w - T.depth}px;height:${o.h}px;overflow:hidden`);
      this.strip = div(clip, 'left:0;top:0;height:100%;width:100%');
      const P = spec.page, X = v => v - o.x - T.depth, Y = (b, f) => b - o.y - (f.capHeight || f.size * .72);
      this.pages = merchants.map((mc, i) => {
        const pg = div(this.strip, `left:${i * (o.w - T.depth)}px;top:0;width:${o.w - T.depth}px;height:100%`);
        const logo = div(pg, `left:${X(P.logo.x)}px;top:${P.logo.y - o.y}px;width:${P.logo.w}px;height:${P.logo.h}px;` +
          (mc.logo ? `background:url(${mc.logo}) center/cover` : `background:${mc.color || '#e8e8e8'}`));
        const t = (f, x, b, s, extra = '') => { const e = div(pg, `left:${X(x)}px;top:${Y(b, f)}px;white-space:nowrap;` + font(f, extra)); e.textContent = s; return e; };
        t(P.name.font, P.name.x, P.name.baseline, mc.name.toUpperCase(), `max-width:${P.name.maxWidth}px;overflow:hidden;text-overflow:ellipsis`);
        t(P.countLabel.font, P.countLabel.x, P.countLabel.baseline, P.countLabel.text);
        const n = t(P.count.font, P.count.x, P.count.baseline, '0');
        div(pg, `left:${P.divider.x0 - o.x - T.depth}px;top:${P.divider.y - o.y}px;width:${P.divider.x1 - P.divider.x0}px;border-top:1px dashed ${P.divider.color}`);
        t(P.amountLabel.font, P.amountLabel.x, P.amountLabel.baseline, P.amountLabel.text);
        const a = t(P.amount.font, P.amount.x, P.amount.baseline, '0');
        return { n, a, mc, logo };
      });
      if (!opt.render) this.live();
      this.apply(0);
    }
    // ---- physics (fixed 1/240 s steps, so a recorded finger path always gives the same frames) ----
    step(dt, finger) {
      const c = this.s.closed.x, o = this.s.open.x, D = this.s.drag;
      if (finger != null) {
        if (this.grab == null) { this.grab = finger - this.x; }
        let x = finger - this.grab;
        if (x < o) x = o - (o - x) * D.rubberBand; if (x > c) x = c + (x - c) * D.rubberBand;   // resistance past the ends
        this.v = this.v * .6 + .4 * (x - this.x) / dt; this.x = x; this.target = null; return;
      }
      if (this.grab != null) {                         // released: open or back
        this.grab = null;
        const pulled = (c - this.x) / (c - o);
        this.target = this.opened || pulled > D.threshold || this.v < -D.flingVelocity ? o : c;
        if (this.target === o && !this.opened) { this.opened = true; this.openAt = this.t; this.opt.onOpen && this.opt.onOpen(); }
      }
      if (this.target == null) return;
      const k = this.target === o ? this.s.spring.open : this.s.spring.back;
      const a = (-k.stiffness * (this.x - this.target) - k.damping * this.v) / k.mass;
      this.v += a * dt; this.x += this.v * dt;
    }
    pageStep(dt) {
      const W = this.s.open.w - this.s.teeth.depth, tgt = -this.page * W;
      const a = -220 * (this.pageX - tgt) - 26 * this.pageV; this.pageV += a * dt; this.pageX += this.pageV * dt;
    }
    apply(ms) {
      const D = this.s.drag, sp = Math.abs(this.v);
      const sx = 1 + Math.min(D.stretch.max, sp * D.stretch.perVelocity);          // the paper stretches with the speed
      const lean = Math.max(-D.lean.maxDeg, Math.min(D.lean.maxDeg, this.v * D.lean.perVelocity));
      this.root.style.transform = `translateX(${this.x}px) scaleX(${sx}) skewY(${lean}deg)`;
      const open = (this.s.closed.x - this.x) / (this.s.closed.x - this.s.open.x);
      this.hint.style.opacity = Math.max(0, 1 - open * 2.5);
      this.strip.style.transform = `translateX(${this.pageX}px)`;
      this.strip.style.opacity = Math.min(1, Math.max(0, open * 1.6 - .3));
      const E = easeFn('out');
      this.pages.forEach((p, i) => {                     // numbers count up once the page is in view
        const at = i === 0 ? this.openAt : this.pageAt && this.pageAt[i];
        const q = at == null ? 0 : (ms - at - 150), P = this.s.page;
        p.n.textContent = fmt(Math.round(p.mc.count * E(Math.min(1, Math.max(0, q / P.count.countUp.dur)))));
        p.a.textContent = fmt(Math.round(+String(p.mc.amount).replace(/\s/g, '') * E(Math.min(1, Math.max(0, q / P.amount.countUp.dur)))));
      });
    }
    seek(ms, script) {                                 // replay a finger path from 0 to ms: [[t, x | null], …], [t, 'next']
      Object.assign(this, { x: this.s.closed.x, v: 0, grab: null, target: null, opened: false, openAt: null, page: 0, pageX: 0, pageV: 0, pageAt: [] });
      const dt = 1000 / 240;
      for (this.t = 0; this.t <= ms; this.t += dt) {
        let f = null;
        for (let i = 0; i < script.length; i++) {
          const [t0, x0] = script[i], nx = script[i + 1];
          if (x0 === 'next' && Math.abs(this.t - t0) < dt / 2) { this.page = Math.min(this.page + 1, this.m.length - 1); this.pageAt[this.page] = this.t; }
          if (typeof x0 === 'number' && nx && typeof nx[1] === 'number' && this.t >= t0 && this.t < nx[0]) {
            const q = (this.t - t0) / (nx[0] - t0), e = q * q * (3 - 2 * q); f = x0 + (nx[1] - x0) * e;
          }
        }
        this.step(dt / 1000, f); this.pageStep(dt / 1000);
      }
      this.apply(ms);
    }
    live() {                                           // the real thing: pointer events + a clock
      let f = null, sx = 0; const r = this.root; r.style.touchAction = 'none';
      r.addEventListener('pointerdown', e => { sx = e.clientX; if (!this.opened) f = e.clientX; r.setPointerCapture(e.pointerId); });
      r.addEventListener('pointermove', e => { if (f != null) f = e.clientX; });
      r.addEventListener('pointerup', e => {
        if (this.opened && this.x <= this.s.open.x + 2 && Math.abs(e.clientX - sx) > 40) {
          this.page = Math.max(0, Math.min(this.m.length - 1, this.page + (e.clientX < sx ? 1 : -1)));
          (this.pageAt = this.pageAt || [])[this.page] = this.t; f = null; return;
        }
        f = null;
      });
      let last = performance.now(); this.t = 0;
      const tick = now => {
        const dt = Math.min(.05, (now - last) / 1000); last = now; this.t += dt * 1000;
        const scale = this.root.parentElement.getBoundingClientRect().width / 390;
        this.step(dt, f == null ? null : f / scale - this.root.parentElement.getBoundingClientRect().left / scale);
        this.pageStep(dt); this.apply(this.t); requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  G.WrappedReceipt = WrappedReceipt;
})(window);
