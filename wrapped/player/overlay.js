/*  WrappedOverlay — draws the personal data of fields.json over video.mp4.
 *
 *  The video holds everything that is the same for every client (background, illustration,
 *  headline, teaser) in one language. Name, numbers and merchant are drawn by the app on top,
 *  driven by the video clock, so they always stay in sync:
 *
 *    const o = new WrappedOverlay(host, spec, { top_sender: 'AZIZA.K', topups_count: 143 });
 *    every frame:  o.seek(video.currentTime * 1000);
 *
 *  Native apps do the same: iOS — AVPlayer + CATextLayer / UILabel, Android — ExoPlayer + TextView,
 *  with the positions, fonts, keyframes and easings from fields.json (coordinates: the 390×852 stage).
 */
(function (G) {
  const { ease, easeFn, frames } = G.WrappedEase;
  const NS = 'http://www.w3.org/2000/svg';

  class WrappedOverlay {
    constructor(host, spec, data = {}, opt = {}) {
      this.anims = []; this.items = [];
      // brand font: Anor Display (fonts/, built from the mockup letters). Without it a narrowed Inter Display stands in.
      const hasBrand = document.fonts.check("40px 'Anor Display Italic'");
      const brand = hasBrand ? "'Anor Display Italic'" : "'Inter Display', Inter, sans-serif";
      const stretch = hasBrand ? 1 : 0.8;
      const cx = document.createElement('canvas').getContext('2d');          // cap height of this font, measured
      cx.font = `900 100px ${brand}`;
      const capRatio = cx.measureText('H').actualBoundingBoxAscent / 100 || 0.727;
      const svg = this.svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${spec.stage[0]} ${spec.stage[1]}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';
      host.appendChild(svg);
      spec.fields.forEach(f => {
        let v = data[f.key] ?? f.example;
        const p = f.position, ft = f.font, isBrand = ft.family === 'Anor Display';
        if (isBrand && ft.uppercase) v = String(v).toUpperCase();
        let parent = svg;
        f.animation.forEach(tr => {                      // one nested layer per track, like the player
          const g = document.createElementNS(NS, 'g'); parent.appendChild(g); parent = g;
          g.style.transformBox = 'view-box';
          const o = tr.origin || [p.x, p.baseline];
          g.style.transformOrigin = `${o[0]}px ${o[1]}px`;
          const a = g.animate(frames(tr), {
            duration: tr.dur, delay: tr.at || 0, easing: ease(tr.ease), fill: tr.fill || 'both',
            iterations: tr.loop ? Infinity : 1, direction: tr.alternate ? 'alternate' : 'normal',
          });
          a.pause(); this.anims.push(a);
        });
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', p.x); t.setAttribute('y', p.baseline); t.setAttribute('text-anchor', 'middle');
        t.setAttribute('fill', ft.color);
        let size;
        if (isBrand) {
          size = ft.capHeight / capRatio;
          t.style.cssText = `font-family:${brand};font-weight:900` + (hasBrand ? `;font-family:'Anor Display ${ft.style}'` : ';font-style:italic');
          t.setAttribute('transform', `translate(${p.x} 0) scale(${stretch} 1) translate(${-p.x} 0)`);
        } else {
          size = ft.size;
          t.style.cssText = `font-family:${ft.family},system-ui,sans-serif;font-weight:${ft.weight};letter-spacing:${ft.letterSpacing}px;` +
            (ft.tabularNumbers ? 'font-variant-numeric:tabular-nums' : '');
        }
        const fill = val => f.template.replace(`{${f.key}}`, val);
        t.style.fontSize = size + 'px';
        t.textContent = fill(v);
        parent.appendChild(t);
        const w = t.getComputedTextLength() * (isBrand ? stretch : 1);   // shrink long names / numbers to fit
        if (w > p.maxWidth) t.style.fontSize = size * p.maxWidth / w + 'px';
        this.items.push({ f, t, v, fill, E: f.count && easeFn(f.count.ease) });
      });
      this.seek(0);
    }
    seek(ms) {
      this.anims.forEach(a => (a.currentTime = ms));
      for (const it of this.items) {
        if (!it.f.count) continue;
        const c = it.f.count, p = Math.min(Math.max((ms - c.at) / c.dur, 0), 1);
        const val = p >= 1 ? it.v : Math.round(c.from + (+it.v - c.from) * it.E(p));
        it.t.textContent = it.fill(val);
      }
    }
    destroy() { this.anims.forEach(a => a.cancel()); this.svg.remove(); }
  }
  G.WrappedOverlay = WrappedOverlay;
})(window);
