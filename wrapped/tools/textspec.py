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
    if sid == 'gold':
        spec['receipt'] = receipt(); R_ = spec['receipt']['rows']
        spec['shareAt'] = share = R_['at'] + 2 * R_['stagger'] + R_['nameDelay'] + R_['dur'] + 400   # the last name is in
    d = os.path.join(ROOT, 'stories', sid); os.makedirs(d, exist_ok=True)
    json.dump(spec, open(os.path.join(d, 'text.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(els), 'texts + the teaser, share at', share)
    return spec


# show the story only to clients for whom it says something: taxi — more than 50 rides a year
SHOW_IF = {'taxi': dict(key='taxi_rides', gt=50, about='Сторис показывать только если поездок на такси больше 50, иначе пропустить')}


def receipt():
    """Золотой состав: the receipt with the client's top 3 merchants. The app draws it over result.mp4 (the video has
    only the background: the names are the client's). Points of the 390×852 stage, story time (ms)."""
    r = CP.RECEIPT
    oq = dict(family='Oqim Sans', style='Bold', file='fonts/OqimSans-Bold.ttf', capHeight=29, uppercase=True)
    return dict(
        about='Чек рисует приложение поверх result.mp4: белая бумага с зубцами сверху и снизу, на ней до 3 строк — '
              'топ-3 мерчанта клиента (API `topShops[0..2].merchantName`, по убыванию числа оплат). Строка: подпись '
              '`label` («ТОП 1 -») своим цветом и под ней название заглавными. Строки идут сверху вниз, между ними '
              'пунктир. Высота бумаги зависит от строк: длинное название переносится на 2-ю строку (не больше 2, '
              'дальше уменьшать шрифт). Бумага «печатается»: выезжает вниз из-под линии `print.slot` (выше неё '
              'не видна), потом строки по очереди проявляются. Эталон: player/overlay.js (drawReceipt).',
        paper=dict(x=14, width=360, top=298, color='#ffffff',
                   teeth=dict(edges=['top', 'bottom'], count=10, depth=15, about='зубцы — треугольники шириной '
                              'width / count; на верхнем крае остриё вверх на depth, на нижнем вниз; первый начинается '
                              'с основания в x, остриё на x + 18')),
        layout=dict(x=32, maxWidth=310, firstBaseline=45, afterDivider=50, nameGap=43, nameLineGap=36, dividerGap=19,
                    bottomGap=15, maxNameLines=2,
                    about='от paper.top (основание верхних зубцов): baseline подписи 1-й строки = top + firstBaseline; '
                          'baseline названия = baseline подписи + nameGap, каждая следующая строка названия + nameLineGap; '
                          'пунктир = последняя baseline названия + dividerGap; подпись следующей строки = пунктир + '
                          'afterDivider; основание нижних зубцов = последняя baseline + bottomGap'),
        label=dict(text={l: v for l, v in r['label'].items()}, font=oq, colors=['#EBAD02', '#A8A8AD', '#906E73']),
        name=dict(font={**oq, 'color': '#1D1D20'}),
        divider=dict(x0=32, x1=358, dash=[3, 3], color='#D4D4D8', width=1),
        print=dict(slot=283, at=3300, dur=900, ease='out', about='бумага сдвигается от y − (высота бумаги + 2 × depth) '
                   'до своего места; всё, что выше y = slot, обрезано'),
        rows=dict(at=3950, stagger=300, dur=500, ease='out', nameDelay=100, **{'from': {'y': 10, 'opacity': 0}},
                  about='строка n (0, 1, 2): подпись с at + n × stagger, название через nameDelay; из from к месту'),
        empty='0 мерчантов — тему не показывать; 1–2 — только эти строки, бумага короче',
        merchants=r['merchants'],
    )


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else CP.ORDER
    geo = {}
    for sid in CP.ORDER:
        src = CP.COPY[sid].get('like', sid)
        if src not in geo: geo[src] = measure(src)
    # stories/text.js (file:// cannot fetch JSON): the same as the text.json files
    every = {sid: build(sid, geo) for sid in CP.ORDER}
    open(os.path.join(ROOT, 'stories', 'text.js'), 'w').write('window.WRAPPED_TEXT = ' + json.dumps(every, ensure_ascii=False) + ';\n')
