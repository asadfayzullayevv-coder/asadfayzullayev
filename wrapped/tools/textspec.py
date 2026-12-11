"""stories/<id>/text.json — every text of a story, for the app to set over its two videos.

A story is two clips played back to back (gapless: AVQueuePlayer / ExoPlayer playlist): `clips.teaser` (0 … reveal) and
`clips.result` (reveal … end). They hold only the picture: background, art and the bank logo — no words, so one file
serves every client and every language. Times in text.json run over the whole story: t = clip.from + clip time. The app draws every text itself from this layout: `teasers` (step 1, the same for every client:
{ru, en, uz} — take the app's language) and `elements` (headline, punchline, personal data — also {ru, en, uz}: the same
lines with the same positions and timings in every language, only text / data change). Coordinates are
points of the 390×852 stage, times are ms from the start of the video.

Each element:
  role       teaser | beat (in `teasers`) | pre | headline | punchline
  text       the text; {key} is a field from the API, `data` holds the example value from the mockup
  font       family, style, capHeight (brand font Oqim Sans: size it so capital letters are this tall, size = capHeight / 0.744) or size
  position   x (centre), baseline, maxWidth: shrink the font to fit
  animation  tracks: at, dur, ease, from/to or keys (x, y, scale, opacity), origin [x, y];
             per: "word" → the track runs on every word with `stagger` ms between them
             (`first`: words before this line, for a sentence over several lines);
             clip → words rise from under this box [x, y, w, h]
  count      the number in {key} counts up from `from` to the value during at … at + dur

Positions, sizes and colours are measured from the mockups (source/, cut by tools/prepare.py);
stories without a mockup on disk take the layout of a similar one (texts.COPY[id]['like']).

    python3 tools/textspec.py [id,id,...]
"""
import os, sys, json, re
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import texts as CP

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REVEAL = 2500
DUR = dict(gold=10000)                           # default 9500
LOOP = dict(gold=dict(start=3000, end=10000))    # the app loops this part while it waits for the pull (story time: in result.mp4 − reveal)
MAN = {x['id']: x for x in json.loads(open(os.path.join(ROOT, 'stories.js')).read().split('= ', 1)[1].rstrip().rstrip(';\n'))['stories']}


def T(at, dur, ease, **kw):
    d = dict(at=int(at), dur=int(dur), ease=ease); d.update(kw); return d


def hexc(c): return '#%02x%02x%02x' % tuple(int(v) for v in c)


def measure(sid):
    """headline / pre / punchline lines of a mockup: box, cap height, baseline, colour, words"""
    out = []
    for l in MAN[sid]['lines']:
        a = cv2.imread(os.path.join(ROOT, l['src']), cv2.IMREAD_UNCHANGED)
        al = a[:, :, 3].astype(float) / 255
        col = hexc(np.median(a[al > .8][:, :3], 0)[::-1])
        bands = [(0, a.shape[0])]
        if sid == 'top' and l['kind'] == 'acc':               # two lines set as one block in the mockup
            p = al.sum(1); m = int(np.argmin(p[a.shape[0] // 3: 2 * a.shape[0] // 3]) + a.shape[0] // 3); bands = [(0, m), (m, a.shape[0])]
        for b0, b1 in bands:
            s = al[b0:b1]; p = (s > .5).sum(1)
            if l['kind'] in ('acc', 'h'):
                rows = np.where(s.sum(1) > .3 * s.sum(1).max())[0]
                cap, base = int(rows[-1] - rows[0] + 1), int(l['y'] + b0 + rows[-1] + 1)
            else:
                cap, base = None, float(l['y'] + b0 + np.where(p > .35 * p.max())[0].max() + 1)
            out.append(dict(kind=l['kind'], box=[l['x'], l['y'] + b0, l['w'], b1 - b0], cap=cap, base=base, color=col,
                            words=len(l.get('words') or []) or 1))
    return out


def teaser(hook, beat):
    """step 1: hook words rise, the beat line, everything lifts away at the reveal"""
    R, hc, els = REVEAL, '#ffffff', []
    exit_ = [T(R - 350, 500, 'in', origin=[195, 420], **{'from': {}, 'to': {'y': -46, 'opacity': 0, 'scale': .96}})]
    first = 0
    for k, line in enumerate(hook):
        els.append(dict(role='teaser', text=line,
                        font=dict(family='Inter Display', weight=700, size=CP.TEASER['size'], letterSpacing=-.4, color=hc),
                        position=dict(x=195, baseline=403.5 + 33 * k, maxWidth=358),
                        animation=[T(250, 900, 'spring(0.62)', stagger=70, per='word', first=first, **{'from': {'y': 24, 'opacity': 0}, 'to': {}}),
                                   T(0, R, 'linear', origin=[195, 420], **{'from': {'scale': .98}, 'to': {'scale': 1.03}})] + exit_))
        first += len(line.split())
    els.append(dict(role='beat', text=beat, font=dict(family='Inter Display', weight=500, size=CP.TEASER['beat'], color='#ffffff', opacity=.82),
                    position=dict(x=195, baseline=403.5 + 33 * len(hook) - 1, maxWidth=358),
                    animation=[T(1250, 700, 'out', **{'from': {'y': 10, 'opacity': 0}, 'to': {}})] + exit_))
    return els


def build(sid, geo):
    cp = CP.COPY[sid]; data = cp.get('data', {}); counts = cp.get('count', [])
    lines = geo[cp.get('like', sid)]
    heads = [l for l in lines if l['kind'] in ('acc', 'h')]
    subs = [l for l in lines if l['kind'] == 'sub']
    pre = [l for l in lines if l['kind'] == 'pre']
    R = REVEAL
    els = []
    acc = next(l['color'] for l in heads if l['kind'] == 'acc') if 'colors' not in cp else cp['colors'][0]
    # step 1: the teaser — `teasers` (per language), drawn by the app like every other text
    # step 2: headline — the key line snaps in (a number counts up), the other words rise one by one
    t = R
    sub_font = dict(family='Inter', weight=CP.SUB['weight'], size=CP.SUB['size'], letterSpacing=CP.SUB['spacing'], color='#ffffff', tabularNumbers=True)
    if cp.get('pre'):
        l = pre[0]
        els.append(dict(role='pre', text=cp['pre'], font=sub_font, position=dict(x=195, baseline=l['base'], maxWidth=374),
                        animation=[T(t, 600, 'out', **{'from': {'y': 10, 'opacity': 0}, 'to': {}})]))
        t += 200
    for k, ((text, italic), l) in enumerate(zip(cp['head'], heads)):
        x, y, w, h = l['box']; o = [195, round(y + h / 2, 1)]
        col = (cp['colors'][k] if k < len(cp['colors']) else '#ffffff') if 'colors' in cp else l['color']
        keys = re.findall(r'\{(\w+)\}', text)
        e = dict(role='headline', text=text,
                 font=dict(family='Oqim Sans', style='Bold Italic' if italic else 'Bold', file=f'fonts/OqimSans-{"BoldItalic" if italic else "Bold"}.ttf',
                           capHeight=l['cap'], color=col, uppercase=True),
                 position=dict(x=195, baseline=l['base'], maxWidth=358))
        if keys: e['data'] = {key: data[key] for key in keys}
        cnt = [key for key in keys if key in counts]
        if l['kind'] == 'acc':
            e['animation'] = [T(t, 1000, 'spring(0.45)', origin=o, **{'from': {'scale': 1.7}, 'to': {}}),
                              T(t, 260, 'out', **{'from': {'opacity': 0}, 'to': {}})]
            if cnt:
                e['count'] = dict(key=cnt[0], **{'from': 0}, at=t + 120, dur=1500, ease='out')
                e['animation'].append(T(t + 1620, 520, 'out', fill='none', origin=o, keys=[{'scale': 1}, {'t': .3, 'scale': 1.1}, {'scale': 1}]))
                t += 1150
            else:
                t += 420
        else:
            n = len(text.split())
            e['animation'] = [T(t, 900, 'spring(0.62)', stagger=90, per='word', clip=[x - 20, y - 30, w + 40, h + 30], **{'from': {'y': h + 10}, 'to': {}})]
            t += 110 + 60 * (n - 1)
        els.append(e)
    # step 3: punchline lines fade up
    t += 450
    for k, text in enumerate(cp['sub']):
        base = subs[k]['base'] if k < len(subs) else subs[-1]['base'] + 20 * (k - len(subs) + 1)
        a = t + 110 * k
        keys = re.findall(r'\{(\w+)\}', text)
        e = dict(role='punchline', text=text, font=sub_font, position=dict(x=195, baseline=base, maxWidth=374),
                 animation=[T(a, 700, 'out', **{'from': {'y': 12, 'opacity': 0}, 'to': {}})])
        if keys: e['data'] = {key: data[key] for key in keys}
        cnt = [key for key in keys if key in counts]
        if cnt: e['count'] = dict(key=cnt[0], **{'from': 0}, at=a + 150, dur=1100, ease='out')
        els.append(e)
    share = t + 110 * (len(cp['sub']) - 1) + 1100
    # the same lines in the other languages: same layout and timings, only text / data / count change
    allels = {'ru': els}
    for lang, tr in CP.I18N.items():
        src = tr[sid]; d = {**data, **src.get('data', {})}
        texts = ([src['pre']] if cp.get('pre') else []) + [h for h, _ in src['head']] + src['sub']
        # a punchline may take more lines than in Russian (a longer language): the extra lines go below, 20 pt apart, 110 ms later
        extra = len(src['sub']) - len(cp['sub']); assert extra >= 0 and len(src['head']) == len(cp['head']), (sid, lang)
        base = list(els)
        for j in range(1, extra + 1):
            e = json.loads(json.dumps(els[-1])); e.pop('count', None); e['position']['baseline'] += 20 * j
            for tr in e['animation']: tr['at'] += 110 * j
            base.append(e)
        share = max(share, t + 110 * (len(src['sub']) - 1) + 1100)
        out = []
        for e, text in zip(base, texts):
            e = json.loads(json.dumps(e)); e['text'] = text
            keys = re.findall(r'\{(\w+)\}', text)
            e.pop('data', None)
            if keys: e['data'] = {key: d[key] for key in keys}
            if 'count' in e: assert e['count']['key'] in keys, (sid, lang, text)
            out.append(e)
        allels[lang] = out
    spec = dict(story=sid, stage=[390, 852], duration=DUR.get(sid, 9500), reveal=R, shareAt=share, clips=dict(teaser=dict(file='teaser.mp4', **{'from': 0}, to=R), result=dict(file='result.mp4', **{'from': R}, to=DUR.get(sid, 9500))), teasers={l: teaser(*CP.TEASERS[l][sid]) for l in CP.LANGS}, elements=allels)
    if sid in SHOW_IF: spec['showIf'] = SHOW_IF[sid]
    if sid in LOOP: spec['loop'] = LOOP[sid]
    if sid == 'gold':
        spec['receipt'] = receipt()
        open(os.path.join(ROOT, 'stories', sid, 'receipt-paper.svg'), 'w').write(paper_svg(spec['receipt']))
    d = os.path.join(ROOT, 'stories', sid); os.makedirs(d, exist_ok=True)
    json.dump(spec, open(os.path.join(d, 'text.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(els), 'texts + the teaser, share at', share)
    return spec


# show the story only to clients for whom it says something: taxi — more than 50 rides a year
SHOW_IF = {'taxi': dict(key='taxi_rides', gt=50, about='Сторис показывать только если поездок на такси больше 50, иначе пропустить')}


def receipt():
    """Золотой состав: the receipt is drawn by the app over the videos — in result.mp4 a tab at the right edge, after the
    tap money.mp4 (banknotes fall behind it) and the receipt opens: one long paper, a page per merchant, paged like stories.
    Points of the 390×852 stage; on every page its coordinates are the screen's."""
    r = CP.RECEIPT
    num = dict(family='Oqim Sans', style='Bold', file='fonts/OqimSans-Bold.ttf', capHeight=26, color='#1a1a1a')
    lab = dict(family='Inter', size=15, color='#6b6b6b')
    return dict(
        about='Чек рисует приложение поверх видео (в видео его нет: он листается). Одна длинная бумага, на ней страница на '
              'каждого мерчанта (merchants, до 5). 1) result.mp4 (время сторис, `clips`): с `tab.slideIn` справа выезжает язычок бумаги с подсказкой '
              '`text[lang].hint`, иногда подёргивается (`tab.nudge`). 2) Только свайп влево по `tab` (тап не открывает чек: тапы листают сторис) → money.mp4 с начала '
              '(кроссфейд `money.crossfade`), haptic; бумага пружиной раскрывается до `paper.x` (`open`), подсказка гаснет, '
              'с `dataIn.at` появляются данные первого мерчанта, цифры набегают. 3) Дальше — как сторис: свайп (бумага '
              'едет за пальцем) влево / вправо → следующий / предыдущий мерчант (тапом не листается), бумага сдвигается '
              'ровно на `pager.pageWidth`: на 1-й странице видны зубцы слева, со 2-й бумага на всю ширину экрана. На каждой '
              'странице — подписи `labels` и данные `fields`, цифры набегают при первом показе страницы. money.mp4 доиграл '
              'до `money.loop.end` → снова с `money.loop.start`. Эталон: player/receipt.js, receipt.html.',
        # the paper: white, zigzag teeth on the left edge; its left edge (tips of the teeth) at x on page 1, x − pageWidth·i on page i+1
        paper=dict(x=16, y=312, h=378, color='#ffffff', teeth=dict(edge='left', count=12, depth=18),
                   shadow=dict(color='#000000', opacity=.18, blur=24, y=8),
                   divider=dict(y=593, x0=34, dash=[3, 3], color='#cfcfcf', width=1, to='end of the paper'),
                   asset='receipt-paper.svg'),
        # closed, over result.mp4: the paper's left edge at tab.x; tap area = tab
        tab=dict(x=318, y=312, w=72, h=378,
                 slideIn=dict(fromX=420, at=REVEAL, dur=450, ease='outCubic'),
                 nudge=dict(every=3500, at=1000, dur=700, dx=-16, curve='dx·sin²(π·p/dur), p = (t − at) mod every, after the slide-in'),
                 hint=dict(x=354, y=501, rotate=90, align='center', font=dict(family='Inter', size=14, color='#6b6b6b'))),
        money=dict(video='money.mp4', crossfade=150, duration=13000, loop=dict(start=6000, end=13000)),
        # the tap: the left edge goes tab.x → paper.x by spring(t/dur), spring(u) = 1 − e^(−7u)·(cos 5u + 1.4·sin 5u), u ≥ 1 → 1
        open=dict(dur=600, spring='1 - exp(-7u)*(cos(5u) + 1.4*sin(5u))', hintFade=180, haptic='light'),
        pager=dict(pageWidth=390, gesture='swipe only (taps navigate the stories)', snap=dict(dur=320, ease='out'), count='on the first show of a page, from 0'),
        dataIn=dict(at=560, dur=380, ease='out', fromY=10, stagger=70),
        labels=dict(count=dict(x=104, baseline=467, font=lab), amount=dict(x=104, baseline=633, font=lab)),
        fields=dict(
            logo=dict(x=104, y=328, w=60, h=60, radius=0, fit='contain'),
            name=dict(x=104, baseline=425, maxWidth=270, font=dict(num, uppercase=True), shrinkToFit=True),
            count=dict(x=104, baseline=520, font=num, countUp=dict(dur=900, ease='out')),
            amount=dict(x=104, baseline=670, font=num, countUp=dict(dur=1100, ease='out'), group=' '),
        ),
        text=r['paper'],
        merchants=dict(key='top_merchants', max=5, example=r['merchants']),
    )


def paper_svg(R):
    """stories/gold/receipt-paper.svg — the paper for page 1 (teeth + one page of body + the divider); repeat the body"""
    P, T = R['paper'], R['paper']['teeth']
    w, h, d = 18 + 390, P['h'], P['h'] / T['count']
    path = f"M{T['depth']} 0 L{w} 0 L{w} {h} L{T['depth']} {h}" + ''.join(
        f" L0 {(i + .5) * d:g} L{T['depth']} {i * d:g}" for i in range(T['count'] - 1, -1, -1))
    D = P['divider']; y = D['y'] - P['y'] + .5
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<path d="{path}Z" fill="{P["color"]}"/><line x1="{D["x0"] - P["x"]}" x2="{w}" y1="{y}" y2="{y}" '
            f'stroke="{D["color"]}" stroke-width="{D["width"]}" stroke-dasharray="{D["dash"][0]} {D["dash"][1]}"/></svg>\n')


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else CP.ORDER
    geo = {}
    for sid in CP.ORDER:
        src = CP.COPY[sid].get('like', sid)
        if src not in geo: geo[src] = measure(src)
    # stories/text.js (file:// cannot fetch JSON): the same as the text.json files
    every = {sid: build(sid, geo) for sid in CP.ORDER}
    open(os.path.join(ROOT, 'stories', 'text.js'), 'w').write('window.WRAPPED_TEXT = ' + json.dumps(every, ensure_ascii=False) + ';\n')
