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
REVEAL = 3500                                    # the teaser: 3.5 s (the question ~2 s, the beat ~1 s on screen)
DUR = dict(gold=11000, award=8500)               # default 10500 (the result: 7 s, gold 7.5 s, the final 5 s: it ends soon after it is all in)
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


# stories without line crops in stories.js: measured by hand on the mockup (box x, y, w, h; cap height; baseline)
MANUAL = dict(award=[dict(kind='acc', box=[23, 130, 343, 37], cap=37, base=167, color='#ffffff', words=4),
                     dict(kind='h', box=[55, 174, 279, 38], cap=37, base=211, color='#ffffff', words=2),
                     dict(kind='h', box=[151, 219, 88, 38], cap=37, base=256, color='#ffffff', words=1),
                     dict(kind='sub', box=[40, 280, 309, 9], cap=None, base=288, color='#ffffff', words=1),
                     dict(kind='sub', box=[41, 300, 307, 9], cap=None, base=308, color='#ffffff', words=1),
                     dict(kind='sub', box=[93, 317, 203, 11], cap=None, base=328, color='#ffffff', words=1)])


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
                    animation=[T(1400, 700, 'out', **{'from': {'y': 10, 'opacity': 0}, 'to': {}})] + exit_))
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
            e['animation'] = [T(t, 900, 'spring(0.62)', stagger=90, per='word', clip=[0, y - 30, 390, h + 30], **{'from': {'y': h + 10}, 'to': {}})]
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
    spec = dict(story=sid, stage=[390, 852], duration=DUR.get(sid, 10500), reveal=R, shareAt=share, clips=dict(teaser=dict(file='teaser.mp4', **{'from': 0}, to=R), result=dict(file='result.mp4', **{'from': R}, to=DUR.get(sid, 10500))), teasers={l: teaser(*CP.TEASERS[l][sid]) for l in CP.LANGS}, elements=allels)
    if sid in SHOW_IF: spec['showIf'] = SHOW_IF[sid]
    if sid == 'gold':
        spec['receipt'] = receipt(); A = spec['receipt']['animation']
        spec['shareAt'] = share = A['at'] + 2 * A['stagger'] + A['nameDelay'] + A['dur'] + 400   # the last name is in
        spec['showIf'] = dict(key='topShops', min=3, about='Показывать, только если в topShops 3 мерчанта и больше, иначе пропустить')
    d = os.path.join(ROOT, 'stories', sid); os.makedirs(d, exist_ok=True)
    json.dump(spec, open(os.path.join(d, 'text.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(els), 'texts + the teaser, share at', share)
    return spec


# show the story only to clients for whom it says something: taxi — more than 50 rides a year
SHOW_IF = {'taxi': dict(key='taxi_rides', gt=50, about='Сторис показывать только если поездок на такси больше 50, иначе пропустить')}


def receipt():
    """Золотой состав: the receipt. The paper (white, teeth top and bottom, 2 dashed dividers) is in result.mp4: it is
    printed out from under a slot line, then stands still. The app sets only the words in it: «ТОП n -» and the
    client's top 3 merchants. Fixed slots: every row has room for a 2-line name. Points of the 390×852 stage, story ms."""
    r = CP.RECEIPT
    oq = dict(family='Oqim Sans', style='Bold', file='fonts/OqimSans-Bold.ttf', capHeight=29, uppercase=True)
    B, first, after, gap, lgap, dgap, bgap = 277, 45, 50, 43, 36, 19, 15
    rows, y = [], B
    for i in range(3):
        lb = y + (after if i else first); nb = [lb + gap, lb + gap + lgap]
        rows.append(dict(label=dict(x=32, baseline=lb, oneLine=lb + lgap // 2),
                         name=dict(x=32, maxWidth=310, baselines=nb, oneLine=lb + lgap // 2 + gap)))
        y = nb[1] + dgap
    bottom = y - dgap + bgap
    R = REVEAL; at, stagger, dur, nd = R + 1800, 300, 500, 100
    return dict(
        about='Бумага чека с пунктиром уже в result.mp4: печатается с `paper.print.at` до `paper.print.at + paper.print.dur`, '
              'дальше стоит на месте до конца. Приложение ставит в неё только тексты, когда бумага уже стоит: подпись '
              '`label.text[lang]` («ТОП 1 -») и название мерчанта заглавными. Места фиксированные: у каждой строки место '
              'под название в 2 строки (`name.baselines`); название в 1 строку — подпись и название по `oneLine` '
              '(блок по центру ячейки). Длиннее 2 строк — уменьшать шрифт. Строки по очереди: строка n (0, 1, 2) — '
              'подпись с `at + n × stagger`, название через `nameDelay`; каждый текст поднимается из `from` за `dur`. '
              'Эталон: player/overlay.js (receipt).',
        paper=dict(x=14, width=360, top=B, bottom=bottom, teeth=dict(count=10, depth=15), dividers=[rows[1]['label']['baseline'] - after, rows[2]['label']['baseline'] - after],
                   divider=dict(x0=32, x1=358, dash=[3, 3], color='#D4D4D8', width=1), color='#ffffff',
                   print=dict(slot=B - 15, at=R + 800, dur=900, ease='out'),
                   about='для справки: бумага в видео, приложение её не рисует. top / bottom — основания зубцов, '
                         'остриё на 15 pt дальше; печать — бумага выезжает вниз из-под линии slot'),
        rows=rows,
        label=dict(text={l: v for l, v in r['label'].items()}, font=oq, colors=['#EBAD02', '#A8A8AD', '#906E73']),
        name=dict(font={**oq, 'color': '#1D1D20'}, maxLines=2),
        animation=dict(at=at, stagger=stagger, dur=dur, ease='out', nameDelay=nd, **{'from': {'y': 10, 'opacity': 0}}),
        showIf='topShops: 3 мерчанта и больше, иначе тему не показывать',
        money=dict(at=R + 800, about=f'в result.mp4: с этого момента сверху падают купюры 100 000 сум (18 штук, за бумагой чека), последние уходят вниз к ≈ {R + 6500} мс; приложению ничего делать не надо'),
        merchants=r['merchants'],
    )


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else CP.ORDER
    geo = {}
    for sid in CP.ORDER:
        src = CP.COPY[sid].get('like', sid)
        if src not in geo: geo[src] = MANUAL[src] if src in MANUAL else measure(src)
    # stories/text.js (file:// cannot fetch JSON): the same as the text.json files
    every = {sid: build(sid, geo) for sid in CP.ORDER}
    open(os.path.join(ROOT, 'stories', 'text.js'), 'w').write('window.WRAPPED_TEXT = ' + json.dumps(every, ensure_ascii=False) + ';\n')
