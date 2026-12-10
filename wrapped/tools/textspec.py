"""stories/<id>/text.json — every text of a story, for the app to set over video.mp4.

The video holds only the background and the art. The app draws all text itself (teaser, headline,
punchline, personal data), in any language, from this layout. Coordinates are points of the
390×852 stage, times are ms from the start of the video.

Each element:
  role       teaser | beat | headline | punchline
  text       the text (headlines: as in the mockup; {key} is a field from the API)
  key        for personal data: the API field; example: the value from the mockup
  font       family, style, capHeight (brand font: size it so capital letters are this tall) or size
  position   x (centre), baseline, maxWidth: shrink the font to fit
  animation  tracks: at, dur, ease, from/to or keys (x, y, scale, opacity), origin [x, y];
             per: "word" → the track runs on every word with `stagger` ms between them
             (`first`: words before this line, for a sentence over several lines);
             clip → words rise from under this box [x, y, w, h]
  count      the number counts up from `from` to the value during at … at + dur

    python3 tools/textspec.py [id,id,...]
"""
import os, sys, json, re
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import texts as CP
from font import LINES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
HEAD = {(l[0], l[1]): (l[2], l[3]) for l in LINES}


def build(sid):
    d = os.path.join(ROOT, 'stories', sid)
    meta = json.load(open(os.path.join(d, 'scene.json')))
    tl = json.load(open(os.path.join(d, 'timeline.json')))
    svg = open(os.path.join(d, 'scene.svg')).read()
    MAN = {x['id']: x for x in json.loads(open(os.path.join(ROOT, 'stories.js')).read().split('= ', 1)[1].rstrip().rstrip(';\n'))['stories']}
    cp, FL = CP.COPY.get(sid, {}), {f['line']: f for f in CP.FIELDS.get(sid, [])}
    clean = lambda t: {k: v for k, v in t.items() if k not in ('name', 'el', 'count')}
    on = lambda el: [clean(t) for t in tl['tracks'] if t.get('el') == el]
    exit_ = on('teaser')
    els = []
    # step 1: teaser
    hook, beat = cp['teaser']
    col = re.search(rf'id="{sid}-hook" fill="(#[0-9a-fA-F]+)"', svg).group(1)
    ys = [float(y) for y in re.findall(r'<g class="tl"><text class="tw" x="[\d.]+" y="([\d.]+)"', svg)]
    first = 0
    for line, y in zip(hook, ys):
        wt = [dict(t, per='word', first=first) for t in on('hook .tw')]; first += len(line.split())
        els.append(dict(role='teaser', text=line,
                        font=dict(family='Inter Display', weight=700, size=CP.TEASER['size'], letterSpacing=-.4, color=col),
                        position=dict(x=195, baseline=y, maxWidth=358),
                        animation=wt + on('hook') + exit_))
    by = float(re.search(rf'id="{sid}-beat" x="[\d.]+" y="([\d.]+)"', svg).group(1))
    els.append(dict(role='beat', text=beat, font=dict(family='Inter Display', weight=500, size=CP.TEASER['beat'], color='#ffffff', opacity=.72),
                    position=dict(x=195, baseline=by, maxWidth=358), animation=on('beat') + exit_))
    # steps 2 and 3: headline and punchline
    for k, l in enumerate(meta['lines']):
        lid = l['id']; x, y, w, h = l['box']; f = FL.get(k)
        e = dict(role='headline' if l['kind'] in ('acc', 'h') else 'punchline')
        if l['kind'] in ('acc', 'h'):
            text, it = HEAD[(sid, k)]
            ml = MAN[sid]['lines'][k]
            a = cv2.imread(os.path.join(ROOT, ml['src']), cv2.IMREAD_UNCHANGED)[:, :, 3].astype(float)
            rows = np.where(a.sum(1) > .3 * a.sum(1).max())[0]
            col = re.search(rf'id="{sid}-{lid}"[^>]*fill="(#[0-9a-fA-F]+)"', svg).group(1)
            e['text'] = f['template'] if f else text
            e['font'] = dict(family='Anor Display', style='Italic' if it else 'Upright', file=f'fonts/AnorDisplay-{"Italic" if it else "Upright"}.otf',
                             capHeight=int(rows[-1] - rows[0] + 1), color=col, uppercase=True)
            e['position'] = dict(x=195, baseline=int(ml['y'] + rows[-1] + 1), maxWidth=358)
            e['animation'] = on(lid) + [dict(t, per='word', clip=[x - 20, y - 30, w + 40, h + 30]) for t in on(f'{lid} .w')]
        else:
            m = re.search(rf'id="{sid}-{lid}".*?<text x="([\d.]+)" y="([\d.]+)"', svg)
            e['text'] = f['template'] if f else l['text'].replace('{n}', str(cp.get('n', '')))
            e['font'] = dict(family='Inter', weight=CP.SUB['weight'], size=CP.SUB['size'], letterSpacing=CP.SUB['spacing'],
                             color='#ffffff', tabularNumbers=True)
            e['position'] = dict(x=float(m[1]), baseline=float(m[2]), maxWidth=374)
            e['animation'] = on(lid)
        if f: e['key'], e['example'] = f['key'], f['example']
        cnt = [t for t in tl['tracks'] if t.get('count') == lid]
        if cnt: e['count'] = {'from': cnt[0].get('from', 0), 'at': cnt[0]['at'], 'dur': cnt[0]['dur'], 'ease': cnt[0]['ease']}
        els.append(e)
    spec = dict(story=sid, stage=[390, 852], duration=tl['duration'], reveal=tl['reveal'], shareAt=tl['shareAt'],
                video='video.mp4', elements=els)
    json.dump(spec, open(os.path.join(d, 'text.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(els), 'texts')


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else list(CP.FIELDS)
    for sid in ids: build(sid)
    every = {}                                    # stories/text.js for overlay.html (file:// cannot fetch JSON)
    for sid in sorted(os.listdir(os.path.join(ROOT, 'stories'))):
        f = os.path.join(ROOT, 'stories', sid, 'text.json')
        if os.path.exists(f): every[sid] = json.load(open(f))
    open(os.path.join(ROOT, 'stories', 'text.js'), 'w').write('window.WRAPPED_TEXT = ' + json.dumps(every, ensure_ascii=False) + ';\n')
