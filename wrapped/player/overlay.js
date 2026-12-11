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
      this.seek(0);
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
