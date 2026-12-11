/*  WrappedText — reference implementation of the text layer over teaser.mp4 + result.mp4.
 *
 *  The two clips (played back to back, gapless) hold only the picture: background, art and the logo — no
 *  words, so one pair serves every client and every language. Every text is set by the app from text.json:
 *  the teaser in the app's language (teasers[lang]), then headline, punchline, name and numbers. Driven by
 *  the story clock, t = clips.<clip>.from + the playing clip's time:
 *
 *    const t = new WrappedText(host, { ...spec, lang, elements: [...spec.teasers[lang], ...spec.elements[lang]] },
 *                              { top_sender: 'AZIZA.K', topups_count: 143 });
 *    every frame:  t.seek(clipFrom + video.currentTime * 1000);   // clipFrom: clips.teaser.from or clips.result.from
 *
 *  Native apps do the same: iOS AVPlayer + CATextLayer / UILabel, Android ExoPlayer + TextView,
 *  with the fonts, positions (points of the 390×852 stage), keyframes and easings of text.json.
 */
(function (G) {
  const { ease, easeFn, frames } = G.WrappedEase;
  const NS = 'http://www.w3.org/2000/svg';
  // numbers: ru / uz 12 000 982 and 1904 (no-break space from 5 digits), en 12,000,982 and 1,904
  const fmt = (v, lang) => (lang === 'en' ? /^\d{4,}$/ : /^\d{5,}$/).test(String(v)) ? String(v).replace(/\B(?=(\d{3})+$)/g, lang === 'en' ? ',' : '\u00a0') : String(v);
  const el = (tag, parent) => { const e = document.createElementNS(NS, tag); parent.appendChild(e); return e; };

  class WrappedText {
    constructor(host, spec, data = {}) {
      this.anims = []; this.counts = []; this.lang = spec.lang;
      const svg = this.svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${spec.stage[0]} ${spec.stage[1]}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';
      host.appendChild(svg);
      const defs = el('defs', svg);
      spec.elements.forEach((e, n) => {
        const ft = e.font, p = e.position;
        let text = e.text;
        const val = k => data[k] ?? (e.data || {})[k];                  // personal data, example from the mockup
        if (e.data) text = text.replace(/\{(\w+)\}/g, (m, k) => (e.count && k === e.count.key ? m : val(k)));
        if (ft.uppercase) text = text.toUpperCase();
        // the app sets Oqim Sans (size = capHeight / 0.744); these previews stand in its look-alike Anor Display (cap = 0.7 em)
        const style = ft.family === 'Oqim Sans'
          ? `font-family:'Anor Display ${/Italic/.test(ft.style) ? 'Italic' : 'Upright'}';font-weight:900`
          : `font-family:'${ft.family}',Inter,system-ui,sans-serif;font-weight:${ft.weight}` +
            (ft.letterSpacing ? `;letter-spacing:${ft.letterSpacing}px` : '') + (ft.tabularNumbers ? ';font-variant-numeric:tabular-nums' : '');
        let size = ft.capHeight ? ft.capHeight / 0.7 : ft.size;        // Anor Display: cap height = 0.7 em
        const make = (parent, s, x) => {
          const t = el('text', parent); t.setAttribute('x', x); t.setAttribute('y', p.baseline);
          t.setAttribute('fill', ft.color); if (ft.opacity) t.setAttribute('fill-opacity', ft.opacity);
          t.style.cssText = style + `;font-size:${size}px;white-space:pre`; t.textContent = s; return t;
        };
        // fit: one measuring pass, then shrink the font if the line is too wide
        const probe = make(svg, e.count ? text.replace(new RegExp(`\\{${e.count.key}\\}`, 'i'), fmt(val(e.count.key), spec.lang)) : text, 0), full = probe.getComputedTextLength(); probe.remove();
        if (full > p.maxWidth) size *= p.maxWidth / full;
        const lineT = e.animation.filter(t => !t.per), wordT = e.animation.filter(t => t.per === 'word');
        let parent = svg;
        lineT.forEach(tr => (parent = this.track(parent, tr, p)));     // one nested layer per line track
        if (!wordT.length || e.count) {
          const t = make(parent, text, p.x); t.setAttribute('text-anchor', 'middle');
          if (e.count) this.counts.push({ t, e, text, v: +String(val(e.count.key)).replace(/[\s,]/g, ''), E: easeFn(e.count.ease) });
          return;
        }
        // words: measured, laid out centred, each with its own layers
        const clip = wordT.find(t => t.clip);
        if (clip) {
          const cp = el('clipPath', defs); cp.id = 'wt-clip-' + n;
          const r = el('rect', cp); const [x, y, w, h] = clip.clip;
          r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h);
          parent = el('g', parent); parent.setAttribute('clip-path', `url(#${cp.id})`);
        }
        const words = text.split(' '), sp = (() => { const t = make(svg, 'a a', 0), a = make(svg, 'aa', 0);
          const v = t.getComputedTextLength() - a.getComputedTextLength(); t.remove(); a.remove(); return v; })();
        const ws = words.map(w => { const t = make(svg, w, 0), v = t.getComputedTextLength(); t.remove(); return v; });
        let x = p.x - (ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1)) / 2;
        words.forEach((w, i) => {
          let g = parent;
          wordT.forEach(tr => (g = this.track(g, { ...tr, at: tr.at + ((tr.first || 0) + i) * (tr.stagger || 0) }, p)));
          make(g, w, x); x += ws[i] + sp;
        });
      });
      if (spec.receipt) this.receipt(spec.receipt, data.shops ? String(data.shops).split(',') : spec.receipt.merchants, defs);
      this.seek(0);
    }
    // Золотой состав: the receipt with the top 3 merchants (text.json "receipt") — white paper, teeth top and bottom,
    // rows «ТОП n -» + name; it is printed out from under the slot line, then the rows come in one by one
    receipt(R, names, defs) {
      const P = R.paper, L = R.layout, tw = P.width / P.teeth.count, d = P.teeth.depth;
      // Oqim Sans where it is loaded (cap height = 0.744 em; the font is not in the repo), else the look-alike Anor Display
      const oqim = document.fonts.check("700 20px 'Oqim Sans'");
      const font = f => oqim ? { style: "font-family:'Oqim Sans';font-weight:700;white-space:pre", size: f.capHeight / 0.744 }
        : { style: `font-family:'Anor Display Upright';font-weight:900;white-space:pre`, size: f.capHeight / 0.7 };
      const lf = font(R.label.font), nf = font(R.name.font);
      const text = (parent, s, x, y, size, style, color) => { const t = el('text', parent); t.setAttribute('x', x); t.setAttribute('y', y);
        t.setAttribute('fill', color); t.style.cssText = style + `;font-size:${size}px`; t.textContent = s; return t; };
      const width = (s, size) => { const t = text(this.svg, s, 0, 0, size, nf.style, '#000'), w = t.getComputedTextLength(); t.remove(); return w; };
      const wrap = (s, size) => s.split(' ').reduce((ls, w) => { const c = ls.length ? ls[ls.length - 1] + ' ' + w : w;
        if (ls.length && width(c, size) <= L.maxWidth) ls[ls.length - 1] = c; else ls.push(w); return ls; }, []);
      // layout: rows from the top of the paper down, the paper as tall as its rows
      let y = P.top, rows = [];
      names.slice(0, 3).forEach((name, i) => {
        let size = nf.size, lines = wrap(name.toUpperCase(), size);
        while (lines.length > L.maxNameLines || lines.some(l => width(l, size) > L.maxWidth)) { size *= .94; lines = wrap(name.toUpperCase(), size); }
        const lb = y + (i ? L.afterDivider : L.firstBaseline), nb = lines.map((_, k) => lb + L.nameGap + k * L.nameLineGap);
        rows.push({ i, lb, nb, lines, size }); y = nb[nb.length - 1] + L.dividerGap;
      });
      const bottom = y - L.dividerGap + L.bottomGap, H = bottom - P.top + 2 * d;
      // the slot: nothing above it shows; the paper slides down out of it
      const cp = el('clipPath', defs); cp.id = 'wt-receipt'; const r = el('rect', cp);
      r.setAttribute('x', 0); r.setAttribute('y', R.print.slot); r.setAttribute('width', 390); r.setAttribute('height', 852 - R.print.slot);
      const clip = el('g', this.svg); clip.setAttribute('clip-path', 'url(#wt-receipt)');
      const g = this.track(clip, { at: R.print.at, dur: R.print.dur, ease: R.print.ease, from: { y: -H }, to: {} }, { x: 195, baseline: P.top });
      let path = `M${P.x} ${P.top}`;
      for (let k = 0; k < P.teeth.count; k++) path += `L${P.x + k * tw + tw / 2} ${P.top - d}L${P.x + (k + 1) * tw} ${P.top}`;
      path += `L${P.x + P.width} ${bottom}`;
      for (let k = P.teeth.count - 1; k >= 0; k--) path += `L${P.x + k * tw + tw / 2} ${bottom + d}L${P.x + k * tw} ${bottom}`;
      const paper = el('path', g); paper.setAttribute('d', path + 'Z'); paper.setAttribute('fill', P.color);
      rows.forEach(({ i, lb, nb, lines, size }) => {
        if (i) { const ln = el('line', g), D = R.divider, yy = lb - L.afterDivider;
          [['x1', D.x0], ['x2', D.x1], ['y1', yy], ['y2', yy], ['stroke', D.color], ['stroke-width', D.width], ['stroke-dasharray', D.dash.join(' ')]].forEach(([k, v]) => ln.setAttribute(k, v)); }
        const at = R.rows.at + i * R.rows.stagger, tr = { at, dur: R.rows.dur, ease: R.rows.ease, from: R.rows.from, to: {} };
        text(this.track(g, tr, { x: L.x, baseline: lb }), R.label.text[this.lang].replace('{n}', i + 1), L.x, lb, lf.size, lf.style, R.label.colors[i]);
        const ng = this.track(g, { ...tr, at: at + R.rows.nameDelay }, { x: L.x, baseline: nb[0] });
        lines.forEach((l, k) => text(ng, l, L.x, nb[k], size, nf.style, R.name.font.color));
      });
    }
    track(parent, tr, p) {
      const g = el('g', parent);
      g.style.transformBox = 'view-box';
      const o = tr.origin || [p.x, p.baseline];
      g.style.transformOrigin = `${o[0]}px ${o[1]}px`;
      const a = g.animate(frames(tr), {
        duration: tr.dur, delay: tr.at || 0, easing: ease(tr.ease), fill: tr.fill || 'both',
        iterations: tr.loop ? Infinity : 1, direction: tr.alternate ? 'alternate' : 'normal',
      });
      a.pause(); this.anims.push(a); return g;
    }
    seek(ms) {
      this.anims.forEach(a => (a.currentTime = ms));
      for (const c of this.counts) {
        const k = c.e.count, q = Math.min(Math.max((ms - k.at) / k.dur, 0), 1);
        const v = q >= 1 ? c.v : Math.round(k.from + (c.v - k.from) * c.E(q));
        c.t.textContent = c.text.replace(new RegExp(`\\{${k.key}\\}`, 'i'), fmt(v, this.lang));        // the text may be upper-cased
      }
    }
    destroy() { this.anims.forEach(a => a.cancel()); this.svg.remove(); }
  }
  G.WrappedText = WrappedText;
})(window);
