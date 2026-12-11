/*  «Золотой состав» — the receipt, what the app draws over the videos. Everything in text.json "receipt" (gold).
 *
 *  One long paper (teeth on the left), a page per merchant, paged like stories. Before the tap it is a tab at the right
 *  edge of video.mp4; the tap starts money.mp4 (banknotes fall behind the paper) and the paper springs open.
 *
 *    const r = new WrappedReceipt(host, spec.receipt, merchants, 'uz');
 *    every frame, before the tap:  r.seek(videoMs)               after it:  r.seek(moneyMs, { money: true })
 *    swipe / tap right or left:    r.go(+1 | -1, moneyMs)
 */
(function (G) {
  const { easeFn } = G.WrappedEase;
  const css = (e, s) => (e.style.cssText += s, e);
  const div = (p, s = '') => css(p.appendChild(document.createElement('div')), 'position:absolute;' + s);
  const cap = f => f.capHeight || f.size * .72;
  const font = f => f.family === 'Oqim Sans'                     // in the app Oqim Sans (capHeight / 0.744); here its look-alike
    ? `font-family:'Anor Display ${/Italic/.test(f.style) ? 'Italic' : 'Upright'}';font-weight:900;font-size:${f.capHeight / .7}px;line-height:1;color:${f.color};`
    : `font-family:${f.family},system-ui,sans-serif;font-size:${f.size}px;line-height:1;color:${f.color};`;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const outCubic = u => 1 - Math.pow(1 - u, 3);
  // a spring from rest (no jump at the start): opens in ~0.3 of `open.dur`, ~1 % past, settled by the end
  const spring = u => (u >= 1 ? 1 : 1 - Math.exp(-7 * u) * (Math.cos(5 * u) + 1.4 * Math.sin(5 * u)));
  const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  class WrappedReceipt {
    constructor(host, R, merchants, lang = 'ru') {
      this.R = R; this.m = merchants; this.page = 0; this.from = 0; this.at = 0; this.shown = [R.dataIn.at];
      const P = R.paper, T = P.teeth, PW = R.pager.pageWidth, tx = R.text[lang] || R.text.ru, F = R.fields;
      const w = PW * merchants.length + 60, D = P.divider, top = v => v - P.y;
      const root = div(host, 'left:0;top:0;width:390px;height:852px;overflow:hidden;pointer-events:none');
      // the paper: its own coordinates start at its left edge (the tips of the teeth)
      const strip = this.strip = div(root, `left:0;top:${P.y}px;width:${w}px;height:${P.h}px;will-change:transform;` +
        `filter:drop-shadow(0 ${P.shadow.y}px ${P.shadow.blur}px rgba(0,0,0,${P.shadow.opacity}))`);
      const d = P.h / T.count; let path = `M${T.depth} 0 L${w} 0 L${w} ${P.h} L${T.depth} ${P.h}`;
      for (let i = T.count - 1; i >= 0; i--) path += ` L0 ${(i + .5) * d} L${T.depth} ${i * d}`;
      strip.innerHTML = `<svg width="${w}" height="${P.h}" style="position:absolute;inset:0"><path d="${path}Z" fill="${P.color}"/>` +
        `<line x1="${D.x0 - P.x}" x2="${w}" y1="${top(D.y) + .5}" y2="${top(D.y) + .5}" stroke="${D.color}" stroke-width="${D.width}" stroke-dasharray="${D.dash}"/></svg>`;
      const H = R.tab.hint;
      this.hint = div(strip, `left:${H.x - R.tab.x - 200}px;top:${top(H.y) - 8}px;width:400px;text-align:center;` +
        `transform:rotate(${H.rotate}deg);white-space:nowrap;` + font(H.font));
      this.hint.textContent = tx.hint;
      // the pages: page i sits one pageWidth after the other; on its page, a point x of the stage is x − paper.x + i·pageWidth
      const text = (pg, f, s = '') => { const e = div(pg, `left:${f.x}px;top:${top(f.baseline) - cap(f.font)}px;white-space:nowrap;transform-origin:0 50%;` + font(f.font)); e.textContent = s; return e; };
      this.pages = merchants.map((mc, i) => {
        const pg = div(strip, `left:${i * PW - P.x}px;top:0;width:${PW}px;height:${P.h}px`);
        text(pg, R.labels.count, tx.count); text(pg, R.labels.amount, tx.amount);
        const logo = div(pg, `left:${F.logo.x}px;top:${top(F.logo.y)}px;width:${F.logo.w}px;height:${F.logo.h}px;border-radius:${F.logo.radius}px;` +
          `background:center/${F.logo.fit} no-repeat` + (mc.logo ? `;background-image:url(${mc.logo})` : ''));
        const name = text(pg, F.name, mc.name.toUpperCase()), count = text(pg, F.count, '0'), amount = text(pg, F.amount, '0');
        const k = name.scrollWidth > F.name.maxWidth ? F.name.maxWidth / name.scrollWidth : 1;       // a long name shrinks to fit
        if (k < 1) name.style.transform = `scale(${k})`;
        return { parts: [logo, name, count, amount], count, amount, k, mc };
      });
    }
    go(dir, ms) {                                       // the next / previous page; the paper moves one pageWidth
      const j = this.page + dir; if (j < 0 || j >= this.m.length) return;
      this.from = this.pos(ms); this.page = j; this.at = ms;
      if (this.shown[j] == null) this.shown[j] = ms + 150;            // its numbers count up when it is first shown
    }
    pos(ms) { const S = this.R.pager.snap; return this.from + (this.page - this.from) * easeFn(S.ease)(clamp01((ms - this.at) / S.dur)); }
    seek(ms, { money = false } = {}) {
      const R = this.R, P = R.paper, B = R.tab, S = B.slideIn, N = B.nudge, I = R.dataIn, F = R.fields;
      let x, hint = 1;
      if (!money) {                                     // video.mp4: the tab slides in, then a small pull now and then
        x = S.fromX + (B.x - S.fromX) * outCubic(clamp01((ms - S.at) / S.dur));
        const p = ((ms - N.at) % N.every + N.every) % N.every;
        if (ms > S.at + S.dur && p < N.dur) x += N.dx * Math.pow(Math.sin(Math.PI * p / N.dur), 2);
      } else {                                          // money.mp4: springs open, the hint fades; then the pages
        x = B.x + (P.x - B.x) * spring(clamp01(ms / R.open.dur)) - this.pos(ms) * R.pager.pageWidth;
        hint = 1 - clamp01(ms / R.open.hintFade);
      }
      this.strip.style.transform = `translateX(${x}px)`; this.strip.style.visibility = x < 418 ? 'visible' : 'hidden';
      this.hint.style.opacity = hint;
      this.pages.forEach((pg, i) => {
        const t0 = this.shown[i];
        pg.parts.forEach((e, k) => {                    // page 1 comes in with the paper; the others are on it already
          const q = i ? 1 : money ? easeFn(I.ease)(clamp01((ms - I.at - k * I.stagger) / I.dur)) : 0;
          e.style.opacity = q; e.style.transform = `translateY(${I.fromY * (1 - q)}px)` + (k === 1 && pg.k < 1 ? ` scale(${pg.k})` : '');
        });
        const num = (f, v, k) => group(t0 == null || !money ? 0 : Math.round(Number(String(v).replace(/\s/g, '')) *
          easeFn(f.countUp.ease)(clamp01((ms - t0 - (i ? 0 : k * I.stagger) - (i && k === 3 ? I.stagger : 0)) / f.countUp.dur))));
        pg.count.textContent = num(F.count, pg.mc.count, 2); pg.amount.textContent = num(F.amount, pg.mc.amount, 3);
      });
    }
  }
  G.WrappedReceipt = WrappedReceipt;
})(window);
