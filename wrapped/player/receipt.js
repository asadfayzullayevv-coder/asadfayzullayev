/*  «Золотой состав» — the receipt. Everything in text.json "receipt" (gold).
 *
 *  WrappedReceiptPaper — the paper, drawn into the videos (video.html → tools/render.js): the closed tab at the right
 *    edge with the hint (video.<lang>.mp4), and its opening (money.<lang>.mp4). The app does not draw it.
 *      const p = new WrappedReceiptPaper(host, spec.receipt.paper, 'ru');   p.seek(ms) | p.seek(ms, { money: true })
 *
 *  WrappedReceipt — what the app does, the reference: the merchant's data on the open paper (logo, name, count, amount)
 *    from `dataIn.at` of money.<lang>.mp4, the numbers count up; swipe → next / previous merchant.
 *      const r = new WrappedReceipt(host, spec.receipt, merchants);   every frame: r.seek(moneyMs);   swipe: r.go(±1, moneyMs)
 */
(function (G) {
  const { easeFn } = G.WrappedEase;
  const css = (e, s) => (e.style.cssText += s, e);
  const div = (p, s = '') => css(p.appendChild(document.createElement('div')), 'position:absolute;' + s);
  const cap = f => f.capHeight || f.size * .72;
  const font = f => f.family === 'Anor Display'
    ? `font-family:'Anor Display ${f.style}';font-weight:900;font-size:${f.capHeight / .7}px;line-height:1;color:${f.color};`
    : `font-family:${f.family},system-ui,sans-serif;font-size:${f.size}px;line-height:1;color:${f.color};`;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const outCubic = u => 1 - Math.pow(1 - u, 3);
  // a spring from rest (no jump at the start): opens in ~0.3 of `opened`, ~1 % past, settled by the end
  const open = u => (u >= 1 ? 1 : 1 - Math.exp(-7 * u) * (Math.cos(5 * u) + 1.4 * Math.sin(5 * u)));
  const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  class WrappedReceiptPaper {
    constructor(host, P, lang = 'ru', opened = 600) {
      this.P = P; this.opened = opened; const o = P.open, c = P.closed, T = P.teeth, w = o.w + 60, tx = P.text[lang] || P.text.ru;
      const root = this.root = div(host, `left:0;top:${o.y}px;width:${w}px;height:${o.h}px;will-change:transform;` +
        `filter:drop-shadow(0 8px ${P.shadow.blur}px rgba(0,0,0,${P.shadow.opacity}))`);
      const d = o.h / T.count; let path = `M${T.depth} 0 L${w} 0 L${w} ${o.h} L${T.depth} ${o.h}`;
      for (let i = T.count - 1; i >= 0; i--) path += ` L0 ${(i + .5) * d} L${T.depth} ${i * d}`;     // zigzag teeth on the left
      const D = P.divider;
      root.innerHTML = `<svg width="${w}" height="${o.h}" style="position:absolute;inset:0"><path d="${path}Z" fill="${P.color}"/>` +
        `<line x1="${D.x0 - o.x}" x2="${D.x1 - o.x + 60}" y1="${D.y - o.y + .5}" y2="${D.y - o.y + .5}" stroke="${D.color}" stroke-dasharray="${D.dash}"/></svg>`;
      const label = (L, s) => { const e = div(root, `left:${L.x - o.x}px;top:${L.baseline - o.y - cap(L.font)}px;white-space:nowrap;` + font(L.font)); e.textContent = s; };
      label(P.countLabel, tx.count); label(P.amountLabel, tx.amount);
      this.hint = div(root, `left:${P.hint.x - c.x - 200}px;top:${P.hint.y - o.y - 8}px;width:400px;text-align:center;` +
        `transform:rotate(${P.hint.rotate}deg);white-space:nowrap;` + font(P.hint.font));
      this.hint.textContent = tx.hint;
    }
    // story video: slides in at the reveal, then a small pull now and then (the period divides the loop: seamless)
    // money video: springs open from the tab, the hint fades
    seek(ms, { money = false } = {}) {
      const P = this.P, c = P.closed.x, o = P.open.x, S = P.slideIn, N = P.nudge;
      let x, hint = 1;
      if (money) { x = c + (o - c) * open(clamp01(ms / this.opened)); hint = 1 - clamp01(ms / 180); }
      else {
        x = 420 + (c - 420) * outCubic(clamp01((ms - S.at) / S.dur));
        const p = ((ms - N.at) % N.every + N.every) % N.every;
        if (ms > S.at + S.dur && p < N.dur) x += N.dx * Math.pow(Math.sin(Math.PI * p / N.dur), 2);
      }
      this.root.style.transform = `translateX(${x}px)`; this.root.style.visibility = x < 418 ? 'visible' : 'hidden';
      this.hint.style.opacity = hint;
    }
  }

  class WrappedReceipt {
    constructor(host, R, merchants) {
      this.R = R; this.m = merchants; this.swap = null; this.counted = false;
      const F = R.fields, box = div(host, 'left:0;top:0;width:390px;height:852px;pointer-events:none');
      this.logo = div(box, `left:${F.logo.x}px;top:${F.logo.y}px;width:${F.logo.w}px;height:${F.logo.h}px;border-radius:${F.logo.radius}px;` +
        `background:center/${F.logo.fit} no-repeat`);
      const t = f => div(box, `left:${f.x}px;top:${f.baseline - cap(f.font)}px;white-space:nowrap;transform-origin:0 50%;` + font(f.font));
      this.name = t(F.name); this.count = t(F.count); this.amount = t(F.amount);
      this.parts = [this.logo, this.name, this.count, this.amount];
      this.show(0, R.dataIn.at);
    }
    show(i, base) {                                     // base: when its data starts to come in (ms of the money video)
      const mc = this.m[i]; this.i = i; this.base = base;
      this.logo.style.backgroundImage = mc.logo ? `url(${mc.logo})` : 'none';
      this.name.textContent = mc.name.toUpperCase();
      const mw = this.R.fields.name.maxWidth, w = this.name.scrollWidth;                 // a long name shrinks to fit
      this.k = w > mw ? mw / w : 1;
    }
    go(dir, ms) {                                       // swipe on the open receipt: the data slides out, the next slides in
      const j = this.i + dir; if (j < 0 || j >= this.m.length || this.swap) return;
      this.swap = { j, at: ms };
    }
    seek(ms) {                                          // ms of money.<lang>.mp4
      const R = this.R, I = R.dataIn, F = R.fields, nx = R.next;
      let out = null;
      if (this.swap) {
        const u = (ms - this.swap.at) / nx.out.dur;
        if (u < 1) out = u; else { this.show(this.swap.j, this.swap.at + nx.out.dur); this.swap = null; this.counted = true; }
      }
      this.parts.forEach((e, k) => {
        let o, x = 0, y = 0;
        if (out != null) { o = 1 - out; x = nx.out.toX * out; }
        else if (!this.counted) { const q = easeFn(I.ease)(clamp01((ms - this.base - k * I.stagger) / I.dur)); o = q; y = I.fromY * (1 - q); }
        else { const q = easeFn(nx.in.ease)(clamp01((ms - this.base) / nx.in.dur)); o = q; x = nx.in.fromX * (1 - q); }
        e.style.opacity = o; e.style.transform = `translate(${x}px,${y}px)` + (e === this.name && this.k < 1 ? ` scale(${this.k})` : '');
      });
      const mc = this.m[this.i], num = (f, v, k) => group(Math.round(Number(String(v).replace(/\s/g, '')) *
        easeFn(f.countUp.ease)(clamp01((ms - this.base - k * I.stagger) / f.countUp.dur))));
      this.count.textContent = num(F.count, mc.count, 2); this.amount.textContent = num(F.amount, mc.amount, 3);
    }
  }
  G.WrappedReceiptPaper = WrappedReceiptPaper; G.WrappedReceipt = WrappedReceipt;
})(window);
