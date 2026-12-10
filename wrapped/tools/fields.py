"""stories/<id>/fields.json — where and how the app draws the personal data over video.mp4.

Coordinates are in points of the 390×852 stage (the video is the same frame, any resolution).
Each field: key, template, font, position (x of the centre, baseline, maxWidth: shrink the
font to fit), animation (the same tracks as in timeline.json: at/dur ms, from/to or keys,
ease, origin), count (the number counts up from `from` to the value).

    python3 tools/fields.py [id,id,...]
"""
import os, sys, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import texts as CP

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def build(sid):
    d = os.path.join(ROOT, 'stories', sid)
    meta = json.load(open(os.path.join(d, 'scene.json')))
    tl = json.load(open(os.path.join(d, 'timeline.json')))
    svg = open(os.path.join(d, 'scene.svg')).read()
    out = []
    for f in CP.FIELDS.get(sid, []):
        l = meta['lines'][f['line']]; lid = l['id']; x, y, w, h = l['box']
        clean = lambda t: {k: v for k, v in t.items() if k not in ('name', 'el', 'count')}
        anim = [clean(t) for t in tl['tracks'] if t.get('el') == lid]
        cnt = [t for t in tl['tracks'] if t.get('count') == lid]
        fd = dict(key=f['key'], line=lid, template=f['template'], example=f['example'])
        if l['kind'] == 'acc':                        # key line, brand display font (traced in the mockup)
            col = re.search(rf'id="{sid}-{lid}"[^>]*fill="(#[0-9a-fA-F]+)"', svg).group(1)
            fd['font'] = dict(family='Druk Cyr Super', style='Italic', file='fonts/DrukCyr-SuperItalic.otf', capHeight=h, italic=True, color=col, uppercase=True)
            fd['position'] = dict(x=195, baseline=y + h, align='center', maxWidth=358)
        else:                                         # punchline, Inter
            m = re.search(rf'id="{sid}-{lid}".*?<text x="([\d.]+)" y="([\d.]+)"', svg)
            fd['font'] = dict(family='Inter', size=CP.SUB['size'], weight=CP.SUB['weight'], letterSpacing=CP.SUB['spacing'],
                              color='#ffffff', tabularNumbers=True)
            fd['position'] = dict(x=float(m[1]), baseline=float(m[2]), align='center', maxWidth=374)
        fd['animation'] = anim
        if cnt:
            fd['count'] = {'from': cnt[0].get('from', 0), 'at': cnt[0]['at'], 'dur': cnt[0]['dur'], 'ease': cnt[0]['ease']}
        out.append(fd)
    spec = dict(story=sid, stage=[390, 852], duration=tl['duration'], shareAt=tl['shareAt'], video='video.mp4', fields=out)
    json.dump(spec, open(os.path.join(d, 'fields.json'), 'w'), ensure_ascii=False, indent=1)
    print(sid, len(out), 'fields')
    return spec


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else list(CP.FIELDS)
    for sid in ids: build(sid)
    every = {}                                    # stories/fields.js for overlay.html (file:// cannot fetch JSON)
    for sid in os.listdir(os.path.join(ROOT, 'stories')):
        f = os.path.join(ROOT, 'stories', sid, 'fields.json')
        if os.path.exists(f): every[sid] = json.load(open(f))
    open(os.path.join(ROOT, 'stories', 'fields.js'), 'w').write('window.WRAPPED_FIELDS = ' + json.dumps(every, ensure_ascii=False) + ';\n')
