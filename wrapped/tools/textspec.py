"""stories/<id>/text.json — every text of a story, for the app to set over video.<lang>.mp4.

The video holds the background, the art, the bank logo and the teaser (step 1: the same words for every
client, so it is filmed in: one video per language, `video` = {ru, en, uz: file}). The app draws every other text itself (headline, punchline, personal data) from this layout. Coordinates are
points of the 390×852 stage, times are ms from the start of the video.

Each element:
  role       pre | headline | punchline  (the teaser and beat lines are in the video)
  text       the text; {key} is a field from the API, `data` holds the example value from the mockup
  font       family, style, capHeight (brand font: size it so capital letters are this tall) or size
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
IN_VIDEO = ('teaser', 'beat')                   # the teaser is the same for every client: it is in video.<lang>.mp4
DUR = dict(gold=10000)                           # default 9500
LOOP = dict(gold=dict(start=3000, end=10000))    # the app loops this part while it waits for the pull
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
    # step 1: teaser — hook words rise, the beat line, everything lifts away at the reveal (in the video, per language)
    els += teaser(*cp['teaser'])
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
                 font=dict(family='Anor Display', style='Italic' if italic else 'Upright', file=f'fonts/AnorDisplay-{"Italic" if italic else "Upright"}.otf',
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
    spec = dict(story=sid, stage=[390, 852], duration=DUR.get(sid, 9500), reveal=R, shareAt=share, video={l: f'video.{l}.mp4' for l in CP.LANGS}, elements=els)
    if sid in LOOP: spec['loop'] = LOOP[sid]
    if sid == 'gold': spec['receipt'] = receipt()
    d = os.path.join(ROOT, 'stories', sid); os.makedirs(d, exist_ok=True)
    app = dict(spec, elements=[e for e in els if e['role'] not in IN_VIDEO], teaserInVideo=True)
    spec['teasers'] = {l: teaser(*CP.TEASERS[l][sid]) for l in CP.LANGS}       # for video.html (stories/text.js) only
    json.dump(app, open(os.path.join(d, 'text.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(app['elements']), 'texts for the app, share at', share)
    return spec


def receipt():
    """Золотой состав: the receipt paper is in the video (closed tab in video.<lang>.mp4, it opens in money.<lang>.mp4);
    the app only sets the merchant's data on it — logo, name and two numbers — at the positions in `fields`"""
    r = CP.RECEIPT
    num = dict(family='Anor Display', style='Upright', capHeight=26, color='#1a1a1a')
    return dict(
        about='Бумага чека — в видео: в video.<lang>.mp4 язычок у правого края с подсказкой, в money.<lang>.mp4 он раскрывается '
              'и остаётся открытым, купюры падают за ним. Приложение ставит на чек только данные мерчанта (fields): логотип, '
              'название и две цифры. Тап или свайп влево по `tab` → money.<lang>.mp4 с начала (кроссфейд `crossfade`), '
              'haptic. С `dataIn.at` — данные первого мерчанта, цифры набегают. Свайп по открытому чеку — следующий / '
              'предыдущий мерчант (данные меняются, бумага та же). money.<lang>.mp4 доиграл до `loop.end` → снова с `loop.start`.',
        tab=dict(x=318, y=312, w=72, h=378),
        money=dict(video={l: f'money.{l}.mp4' for l in CP.LANGS}, crossfade=150, opened=600, duration=13000,
                   loop=dict(start=6000, end=13000)),
        dataIn=dict(at=560, dur=380, ease='out', fromY=10, stagger=70),
        next=dict(gesture='swipe', out=dict(dur=160, toX=-24), **{'in': dict(dur=260, fromX=24, ease='out')}),
        fields=dict(
            logo=dict(x=104, y=328, w=60, h=60, radius=0, fit='contain'),
            name=dict(x=104, baseline=425, maxWidth=270, font=dict(num, uppercase=True), shrinkToFit=True),
            count=dict(x=104, baseline=520, font=num, countUp=dict(dur=900, ease='out')),
            amount=dict(x=104, baseline=670, font=num, countUp=dict(dur=1100, ease='out'), group=' '),
        ),
        merchants=dict(key='top_merchants', max=5, example=r['merchants']),
        # how the video draws the paper (tools/render.js, video.html) — the app does not draw it
        paper=dict(closed=dict(x=318, y=312, w=72, h=378), open=dict(x=16, y=312, w=374, h=378), color='#ffffff',
                   teeth=dict(edge='left', count=12, depth=18), shadow=dict(color='#000000', opacity=.18, blur=24),
                   slideIn=dict(at=REVEAL, dur=450), nudge=dict(every=3500, at=1000, dur=700, dx=-16),
                   hint=dict(x=354, y=501, rotate=90, font=dict(family='Inter', size=14, color='#6b6b6b')),
                   countLabel=dict(x=104, baseline=467, font=dict(family='Inter', size=15, color='#6b6b6b')),
                   divider=dict(y=593, x0=34, x1=390, dash=[3, 3], color='#cfcfcf'),
                   amountLabel=dict(x=104, baseline=633, font=dict(family='Inter', size=15, color='#6b6b6b')),
                   text=r['paper']),
    )


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else CP.ORDER
    geo = {}
    for sid in CP.ORDER:
        src = CP.COPY[sid].get('like', sid)
        if src not in geo: geo[src] = measure(src)
    # stories/text.js (file:// cannot fetch JSON): every text, the teaser too — video.html bakes it into the video
    every = {sid: build(sid, geo) for sid in CP.ORDER}
    open(os.path.join(ROOT, 'stories', 'text.js'), 'w').write('window.WRAPPED_TEXT = ' + json.dumps(every, ensure_ascii=False) + ';\n')
