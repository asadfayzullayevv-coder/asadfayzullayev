"""Writes stories/<id>/timeline.json from the scene meta and a short choreography per story.
The JSON is what the player reads; designers and developers can edit it directly
(re-running this script overwrites it, pass ids to regenerate only some stories).
Every card plays as teaser → reveal → punchline:
  0 … REVEAL   dark, grainy background, the hook rises word by word, then the beat line
  REVEAL       the teaser lifts away, the light comes up, the key line snaps in (a number counts up)
  then         headline words, the illustration, the punchline; shareAt = when the share button appears
Hand-made choreography lives in tools/hand/<id>.json (reveal-relative times); it is shifted and wrapped here.

    python3 tools/timelines.py [id,id,...]
"""
import os, sys, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import texts as CP

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REVEAL = 2500                  # ms: end of the teaser

# per story: object entrance order (ms), background motion, duration, extras
STORY = {
    'dinara':   dict(dur=7000, order=['heartR', 'heartL', 'heartC'], bg='drift'),
    'friday':   dict(dur=7000, order=['pageTL', 'pageB', 'pageA', 'pageC', 'pageR', 'heart'], bg='drift'),
    'kfc':      dict(dur=7000, order=['bag', 'straw', 'cup', 'bunBottom', 'patty', 'lettuce', 'bunTop'], bg='drift'),
    'coffee':   dict(dur=7000, order=['saucer', 'cup', 'handle'], bg='drift'),
    'top':      dict(dur=7000, order=['star', 's1', 's2', 's4', 's3'], bg='drift'),
    'streak':   dict(dur=7000, order=['flameC', 'flameL', 'flameR'], bg='drift'),
    'prime':    dict(dur=8000, order=['face', 'ticks', 'handH', 'handM', 'hub'], bg='beams'),
    'valeriya': dict(dur=7500, order=['keys', 'heart'], bg='drift'),
    'days':     dict(dur=7000, order=['anor', 'heart'], bg='drift'),
    'itogi':    dict(dur=7500, order=[], bg='drift'),
    'pays':     dict(dur=6500, order=[], bg='drift'),
    'yaraslav': dict(dur=7000, order=[], bg='beams'),
    'gold':     dict(dur=9000, order=[], bg='drift'),
}

BG = {
    'drift': {"seed": 5, "pivotY": 1400, "on": {"at": 0, "spread": 500, "dur": 1200, "sy": 0.85},
              "sway": {"amp": 2.2, "period": [5000, 9000]}, "breathe": {"min": 0.75, "period": [2500, 5000]}},
    'beams': {"seed": 9, "pivotY": 980, "on": {"at": 0, "spread": 700, "dur": 1100, "sy": 0.55},
              "sway": {"amp": 3.0, "period": [3800, 7200]}, "breathe": {"min": 0.7, "period": [1800, 4200]}},
}


def T(name, el, at, dur, ease='out', **kw):
    d = dict(name=name, el=el, at=int(at), dur=int(dur), ease=ease); d.update(kw); return d


def objects(sid, meta, st, R):
    ob = {o['name']: o for o in meta['objects']}
    tr, t0 = [], 650
    seq = []                                          # entrance start per name
    for name in st['order']:
        if name == 'keys': seq += [(k, None) for k in ob if ob[k]['motion'] == 'key']
        elif name in ob: seq.append((name, None))
    at = {}
    step = {'key': 22, 'stack': 170, 'twinkle': 120, 'page': 110}
    t = t0
    for name, _ in seq:
        at[name] = t
        t += step.get(ob[name]['motion'], 260)
    for name, o in ob.items():
        if name not in at: at[name] = t0
    end = max(at.values(), default=t0) + 900
    for name, o in ob.items():
        m, a, el = o['motion'], at[name], o['id']
        cx, cy, (x0, y0, x1, y1) = o['cx'], o['cy'], o['box']
        bottom = [round(cx, 1), y1]
        idle_at = max(end, a + 1300)
        if m == 'beat':
            tr.append(T(f'{name}: pops in', el, a, 1400, 'spring(0.42)', **{"from": {"scale": 0.2, "rotate": -14, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: heartbeat', el, idle_at, 1500, 'linear', loop=True,
                        keys=[{"scale": 1}, {"t": 0.1, "scale": 1.07}, {"t": 0.22, "scale": 0.99}, {"t": 0.34, "scale": 1.045}, {"t": 0.55, "scale": 1}, {"scale": 1}]))
        elif m == 'float':
            tr.append(T(f'{name}: floats up', el, a, 1300, 'spring(0.6)', **{"from": {"y": 90, "rotate": 6, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: idle float', el, idle_at, 2600 + R.randint(0, 1200), 'sine', loop=True, alternate=True, phase=round(R.random(), 2),
                        **{"from": {"y": 0, "rotate": 0}, "to": {"y": -9, "rotate": 2.5 * R.choice([-1, 1])}}))
        elif m == 'key':
            tr.append(T(f'{name}: rises', el, a, 800, 'spring(0.55)', **{"from": {"y": 40, "opacity": 0, "scale": 0.8}, "to": {}}))
            for k in range(2):                       # random presses: typing
                p = R.randint(end + 300, st['dur'] - 400)
                tr.append(T(f'{name}: press', el, p, 260, 'out', fill='none', origin=[round(cx, 1), round(cy, 1)],
                            keys=[{"y": 0, "scale": 1}, {"t": 0.3, "y": 3, "scale": 0.92}, {"y": 0, "scale": 1}]))
        elif m == 'page':
            tr.append(T(f'{name}: slides in', el, a, 1200, 'spring(0.6)', **{"from": {"y": 140, "rotate": -9, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: idle drift', el, idle_at, 3200 + R.randint(0, 1500), 'sine', loop=True, alternate=True, phase=round(R.random(), 2),
                        **{"from": {"y": 0}, "to": {"y": -6}}))
        elif m == 'stack':
            tr.append(T(f'{name}: drops onto the stack', el, a, 900, 'spring(0.38)', **{"from": {"y": -260, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: lands (squash)', el, a + 260, 380, 'out', fill='none', origin=bottom,
                        keys=[{"sx": 1, "sy": 1}, {"t": 0.35, "sx": 1.04, "sy": 0.9}, {"sx": 1, "sy": 1}]))
            tr.append(T(f'{name}: idle bob (whole burger)', el, idle_at, 1800, 'sine', loop=True, alternate=True, origin=[195, 690],
                        **{"from": {"y": 0, "rotate": 0}, "to": {"y": -6, "rotate": -1.5}}))
        elif m == 'drift':
            tr.append(T(f'{name}: rises', el, a, 1200, 'spring(0.6)', **{"from": {"y": 80, "scale": 0.9, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: idle rock', el, idle_at, 3600, 'sine', loop=True, alternate=True, origin=bottom,
                        **{"from": {"rotate": -1.2}, "to": {"rotate": 1.2}}))
        elif m == 'sway':
            grp = 'cup' if name in ('cup', 'straw', 'handle') else name
            tr.append(T(f'{name}: slides in', el, a, 1200, 'spring(0.5)', **{"from": {"x": 140, "rotate": 14, "opacity": 0}, "to": {}},
                        origin=[round(ob[grp]['cx'], 1), ob[grp]['box'][3]]))
            tr.append(T(f'{name}: idle sway', el, idle_at, 2800, 'sine', loop=True, alternate=True, origin=[round(ob[grp]['cx'], 1), ob[grp]['box'][3]],
                        **{"from": {"rotate": -2.2}, "to": {"rotate": 2.2}}))
        elif m == 'pulse':
            tr.append(T(f'{name}: spins in', el, a, 1500, 'spring(0.42)', **{"from": {"scale": 0.15, "rotate": -150, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: idle glow pulse', el, idle_at, 1900, 'sine', loop=True, alternate=True, **{"from": {"scale": 1}, "to": {"scale": 1.04}}))
        elif m == 'twinkle':
            tr.append(T(f'{name}: pops', el, a, 900, 'spring(0.4)', **{"from": {"scale": 0, "rotate": -90}, "to": {}}))
            tr.append(T(f'{name}: twinkle', el, idle_at, 1400 + R.randint(0, 900), 'sine', loop=True, alternate=True, phase=round(R.random(), 2),
                        **{"from": {"scale": 1, "rotate": 0}, "to": {"scale": 0.82, "rotate": 14}}))
        elif m == 'flicker':
            tr.append(T(f'{name}: ignites', el, a, 1200, 'spring(0.5)', origin=bottom, **{"from": {"sx": 0.6, "sy": 0.05, "opacity": 0}, "to": {}}))
            tr.append(T(f'{name}: flame dance', el, idle_at, 1100 + R.randint(0, 500), 'sine', loop=True, phase=round(R.random(), 2), origin=bottom,
                        keys=[{"sx": 1, "sy": 1, "rotate": 0}, {"t": 0.3, "sx": 0.97, "sy": 1.05, "rotate": 1.6},
                              {"t": 0.65, "sx": 1.025, "sy": 0.97, "rotate": -1.2}, {"sx": 1, "sy": 1, "rotate": 0}]))
        elif m in ('clockH', 'clockM', 'still'):
            hub = [196.4, 517.1]
            tr.append(T(f'{name}: appears', el, a, 900, 'spring(0.55)', **{"from": {"scale": 0.6, "opacity": 0}, "to": {}},
                        **({"origin": hub} if m != 'still' else {})))
            if m == 'clockM':
                tr.append(T('minute hand: 20:22 → 21:22, one full turn', el, end, st['dur'] - end - 500, 'inOut', origin=hub,
                            **{"from": {"rotate": 0}, "to": {"rotate": 360}}))
            if m == 'clockH':
                tr.append(T('hour hand: one hour forward', el, end, st['dur'] - end - 500, 'inOut', origin=hub,
                            **{"from": {"rotate": 0}, "to": {"rotate": 30}}))
        # one glint across the main glass objects
        if m in ('beat', 'pulse', 'drift') or (m == 'flicker' and name == 'flameC') or name == 'face' or (m == 'sway' and name == 'cup'):
            w = o['glint']['travel']
            tr.append(T(f'{name}: glint', o['glint']['id'], end + 250 + R.randint(0, 600), 1100, 'inOut', fill='none',
                        keys=[{"x": 0, "opacity": 0}, {"t": 0.5, "x": round(w / 2), "opacity": 0.7}, {"x": w, "opacity": 0}]))
    return tr


def teaser():
    """step 1: dark grainy ambient, hook words rise, the beat line, then it all lifts away"""
    R = REVEAL
    return [
        T('teaser: background dimmed, then the light comes up', 'dim', 0, R + 500, 'linear',
          keys=[{"opacity": 0.8}, {"t": (R - 300) / (R + 500), "opacity": 0.8, "ease": "inOut"}, {"opacity": 0}]),
        T('grain: stronger on the teaser', 'grainfx', 0, R + 500, 'linear',
          keys=[{"opacity": 0.6}, {"t": (R - 300) / (R + 500), "opacity": 0.6, "ease": "inOut"}, {"opacity": 0.26}]),
        T('grain: film jitter', 'grainfx', 0, 480, 'linear', loop=True, origin=[195, 426],
          keys=[{"x": 0, "y": 0, "ease": "steps(1)"}, {"t": 0.25, "x": -23, "y": 11, "ease": "steps(1)"},
                {"t": 0.5, "x": 17, "y": -29, "ease": "steps(1)"}, {"t": 0.75, "x": -9, "y": 31, "ease": "steps(1)"}, {"x": 0, "y": 0}]),
        T('teaser: hook words rise one by one', 'hook .tw', 250, 900, 'spring(0.62)', stagger=70,
          **{"from": {"y": 24, "opacity": 0}, "to": {}}),
        T('teaser: hook slowly leans in', 'hook', 0, R, 'linear', origin=[195, 420], **{"from": {"scale": 0.98}, "to": {"scale": 1.03}}),
        T('teaser: beat line', 'beat', 1250, 700, 'out', **{"from": {"y": 10, "opacity": 0}, "to": {}}),
        T('teaser: lifts away', 'teaser', R - 350, 500, 'in', origin=[195, 420],
          **{"from": {}, "to": {"y": -46, "opacity": 0, "scale": 0.96}}),
    ]


def text(sid, meta, t):
    """step 2 + 3 from time t: the key line snaps in (or counts up), headline words rise, punchline fades up"""
    cnt = CP.COPY.get(sid, {}).get('count')
    num = meta['lines'][cnt[0]]['id'] if cnt else None
    tr, subs = [], []
    for l in meta['lines']:
        x, y, w, h = l['box']
        o = [195 if l['kind'] == 'acc' else round(x + w / 2, 1), round(y + h / 2, 1)]     # key lines are centred
        if l['kind'] == 'acc':
            tr.append(T(f'line {l["id"]}: snaps in', l['id'], t, 1000, 'spring(0.45)', origin=o, **{"from": {"scale": 1.7}, "to": {}}))
            tr.append(T(f'line {l["id"]}: fades in', l['id'], t, 260, 'out', **{"from": {"opacity": 0}, "to": {}}))
            if l['id'] == num:
                tr.append(dict(name=f'line {l["id"]}: number counts up', count=l['id'], at=t + 120, dur=1500, ease='out'))
                tr.append(T(f'line {l["id"]}: number lands with a click', l['id'], t + 1620, 520, 'out', fill='none', origin=o,
                            keys=[{"scale": 1}, {"t": 0.3, "scale": 1.1}, {"scale": 1}]))
                t += 1150
            else:
                t += 420
        elif l['kind'] == 'h' and l.get('words'):
            tr.append(T(f'line {l["id"]}: words rise one by one', f'{l["id"]} .w', t, 900, 'spring(0.62)', stagger=90,
                        **{"from": {"y": h + 10}, "to": {}}))
            t += 110 + 60 * (l['words'] - 1)
        elif l['kind'] in ('sub', 'pre'):
            subs.append(l)
    t += 450
    for k, l in enumerate(subs):
        a = t + 110 * k
        tr.append(T(f'line {l["id"]}: punchline fades up', l['id'], a, 700, 'out', **{"from": {"y": 12, "opacity": 0}, "to": {}}))
        if '{n}' in l.get('text', ''):
            tr.append(dict(name=f'line {l["id"]}: number counts up', count=l['id'], at=a + 150, dur=1100, ease='out'))
    share = t + 110 * max(len(subs) - 1, 0) + 1100
    return tr, share


def build(sid):
    meta = json.load(open(os.path.join(ROOT, 'stories', sid, 'scene.json')))
    st = STORY[sid]; R = random.Random(sid)
    hand = os.path.join(ROOT, 'tools', 'hand', sid + '.json')
    if os.path.exists(hand):                           # hand-made objects choreography, reveal-relative
        h = json.load(open(hand))
        bg, body = h['bg'], [t for t in h['tracks'] if t['el'] not in ('art', 'bg') and not t['el'].startswith('t')]
        for t in body: t['at'] = t.get('at', 0) + REVEAL
    else:
        bg, body = BG[st['bg']], objects(sid, meta, st, R)
        for t in body: t['at'] += REVEAL - 350
    words, share = text(sid, meta, REVEAL)
    dur = REVEAL + st['dur']
    tl = dict(story=sid, duration=dur, reveal=REVEAL, shareAt=share, bg=bg, tracks=[
        T('camera: slow push on the art', 'art', 0, dur, 'linear', origin=[195, 560], **{"from": {"scale": 1.0}, "to": {"scale": 1.045}}),
        T('camera: background drifts the other way', 'bg', 0, dur, 'linear', origin=[195, 600], **{"from": {"scale": 1.1}, "to": {"scale": 1.0}}),
    ] + teaser() + body + words)
    s = json.dumps(tl, ensure_ascii=False, indent=1)
    open(os.path.join(ROOT, 'stories', sid, 'timeline.json'), 'w').write(s + '\n')
    print(sid, len(tl['tracks']), 'tracks', dur, 'ms, share at', share)


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else [s for s in STORY if os.path.exists(os.path.join(ROOT, 'stories', s, 'scene.json'))]
    for sid in ids:
        build(sid)
    import scene; scene.bundle()                      # refresh stories/bundle.js
