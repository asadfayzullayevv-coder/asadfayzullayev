"""Anor Display: the headline font of the mockups, rebuilt from the mockup letters themselves.

Every letter is cut out of the headlines, straightened (the italic is a slanted upright),
traced and set into two OTF fonts: Upright (main headlines) and Italic (key lines: name, numbers).
Letters that never occur in the mockups are built from parts of others (mirrors, stems, bars);
they are listed in fonts/report.txt so a designer can check them.

    python3 tools/font.py   →  fonts/AnorDisplay-Upright.otf, fonts/AnorDisplay-Italic.otf,
                               fonts/specimen.png, fonts/report.txt
"""
import os, sys, json, math
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vector as V

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'fonts')
HR = 120                     # working cap height, px
UPM, CAP = 1000, 700

# headline lines of the mockups: (story, line, text, italic, xmax)
LINES = [
    ('itogi', 0, 'ИТОГИ', 1), ('itogi', 1, 'ГОДА', 0), ('dinara', 0, 'DINARA —', 1), ('dinara', 1, 'ВЫ ЧЕЛОВЕК ГОДА', 0),
    ('dinara', 2, 'ПО ВЕРСИИ БАНКА', 0), ('pays', 0, '1904', 1, 200), ('pays', 1, 'ОПЛАТ', 1), ('friday', 0, 'ПЯТНИЦА', 1),
    ('friday', 1, 'ВАШ ГЛАВНЫЙ ДЕНЬ', 0), ('friday', 2, 'В КАЛЕНДАРЕ', 0), ('kfc', 0, 'KFC —', 1), ('kfc', 1, 'МЕСТО ГДЕ ВАМ', 0),
    ('kfc', 2, 'РАДЫ БОЛЬШЕ ЧЕМ', 0), ('kfc', 3, 'ВАШЕЙ ЗАРПЛАТЕ', 0), ('coffee', 0, '194', 1), ('coffee', 1, 'СТОЛЬКО БЫЛО', 0),
    ('coffee', 2, 'ВЫПИТО СТАКАНОВ', 0), ('coffee', 3, 'КОФЕ', 0), ('gold', 0, 'ЗОЛОТОЙ СОСТАВ', 1), ('gold', 1, 'ВАШЕГО ГОДА', 0),
    ('top', 1, 'КЛИЕНТОВ', 1), ('streak', 1, '18 ДНЕЙ', 1), ('streak', 2, 'БЕЗ ВЫХОДНЫХ', 1), ('prime', 0, '20:25-21:25', 1),
    ('prime', 1, 'ПРАЙМ-ТАЙМ ВАШИХ', 0), ('prime', 2, 'ОПЛАТ', 0), ('days', 0, '212 ДНЕЙ ВМЕСТЕ', 1), ('days', 1, 'ЧЕКАЛИ БАЛАНС КАК', 0),
    ('days', 2, 'ЛЕНТУ В СОЦСЕТЯХ', 0), ('valeriya', 0, 'VALERIYA.M', 1), ('valeriya', 1, 'ТОП-1 В ВАШИХ', 0),
    ('valeriya', 2, 'ПЕРЕВОДАХ', 0), ('yaraslav', 0, 'YARASLAV.M', 1), ('yaraslav', 1, 'ИНВЕСТОР В ВАШЕ', 0),
    ('yaraslav', 2, 'НАСТРОЕНИЕ', 0),
]
SKIP = {('kfc', 2, 'Б')}                      # covered by the straw in the mockup
OFFBASE = set('ДЦЩЙЁ.,:-—QJ')                 # letters that do not span exactly baseline … cap height
WIDTH = dict(I=.3, **{'1': .38, '.': .22, ':': .22, '-': .38, '—': .8}, Г=.48, Т=.52, Е=.5, E=.5, F=.5, L=.5, С=.56, C=.56,
             З=.56, Р=.56, Б=.58, Ш=.86, Ы=.82, М=.8, M=.8, Ф=.78, Д=.66, Ц=.66, Й=.62, Х=.62)


def man():
    M = json.loads(open(os.path.join(ROOT, 'stories.js')).read().split('= ', 1)[1].rstrip().rstrip(';\n'))
    return {s['id']: s for s in M['stories']}


def shear(img, s, base):
    """x' = x + s·(y − base): s > 0 straightens a right-leaning italic"""
    h, w = img.shape; pad = int(abs(s) * h) + 4
    M = np.float32([[1, s, pad - s * base], [0, 1, 0]])
    return cv2.warpAffine(img, M, (w + 2 * pad, h), flags=cv2.INTER_CUBIC)


def slant(a, base):
    best = (-1, 0)
    for s in np.linspace(0, .45, 46):
        P = shear(a, s, base).sum(0)
        best = max(best, ((P ** 2).sum(), s))
    return best[1]


def cuts(P, n, ew, H):
    """n letters in a word: cut where the column ink is lowest, widths near the expected ones (DP)"""
    W = len(P); Pc = P / H
    INF = 1e9
    def wc(i, w): return .4 * ((w - ew[i]) / ew[i]) ** 2
    dp = np.full((n, W + 1), INF); back = np.zeros((n, W + 1), int)
    ws = np.arange(W + 1)
    dp[0] = wc(0, ws) + np.r_[Pc, 0]
    for i in range(1, n):
        for c in range(1, W + 1):
            prev = dp[i - 1, :c] + wc(i, c - ws[:c])
            k = int(np.argmin(prev)); dp[i, c] = prev[k] + (Pc[c] if c < W else 0); back[i, c] = k
    c = W; out = []
    for i in range(n - 1, 0, -1):
        c = back[i, c]; out.append(c)
    return out[::-1]


def clean(g):
    """drop thin slivers of a neighbour letter left at the left / right edge of a cut glyph"""
    m = (g > .2).astype(np.uint8)
    n, lb, st, _ = cv2.connectedComponentsWithStats(cv2.erode(m, np.ones((5, 5), np.uint8)))
    if n <= 2: return g
    total, W = st[1:, 4].sum(), g.shape[1]; keep = np.zeros_like(m)
    for j in range(1, n):
        x, y, w, h, area = st[j]
        edge = x < .25 * W or x + w > .75 * W
        if area < .08 * total and edge and w < .12 * HR: continue
        keep |= (lb == j).astype(np.uint8)
    keep = cv2.dilate(keep, np.ones((9, 9), np.uint8)) & m
    return g * keep


def segment():
    """→ {char: [(H_line, img, top, italic)]}, gaps, word gaps, italic slants, debug image"""
    MAN = man(); inst = {}; gaps, wgaps, slants, dbg = [], [], [], []
    global PAIRS; PAIRS = []                        # (left, right, gap / HR, italic) for spacing + kerning
    for L in LINES:
        sid, k, text, it = L[:4]; xmax = L[4] if len(L) > 4 else None
        l = MAN[sid]['lines'][k]
        a = cv2.imread(os.path.join(ROOT, l['src']), cv2.IMREAD_UNCHANGED)[:, :, 3].astype(np.float32) / 255
        if xmax: a = a[:, :xmax]
        rows = np.where(a.sum(1) > .3 * a.sum(1).max())[0]
        H0 = rows[-1] - rows[0] + 1; f = HR / H0
        a = cv2.resize(a, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC).clip(0, 1)
        a = np.pad(a, ((24, 24), (0, 0)))
        base = (rows[-1] + 1) * f + 24
        s = slant(a, base) if it else 0.
        if it: slants.append(s)
        d = shear(a, s, base)
        P = (d > .5).sum(0).astype(float)
        on = np.where(P > 0)[0]; d = d[:, on[0]:on[-1] + 1]; P = P[on[0]:on[-1] + 1]
        words = text.split(' ')
        runs, x = [], 0                              # zero runs → word gaps
        while x < len(P):
            if P[x] == 0:
                e = x
                while e < len(P) and P[e] == 0: e += 1
                runs.append((e - x, x, e)); x = e
            else: x += 1
        wb = sorted(sorted(runs, reverse=True)[:len(words) - 1], key=lambda r: r[1])
        wgaps += [r[0] / HR for r in wb]
        spans, x0 = [], 0
        for r in wb: spans.append((x0, r[1])); x0 = r[2]
        spans.append((x0, len(P)))
        vis = cv2.cvtColor((d * 200).astype(np.uint8), cv2.COLOR_GRAY2BGR)
        for w, (x0, x1) in zip(words, spans):
            ew = np.array([WIDTH.get(ch, .6) for ch in w]); ew *= (x1 - x0) / ew.sum()
            cs = [x0] + [x0 + c for c in cuts(P[x0:x1], len(w), ew, HR)] + [x1]
            # kerned letters overlap in x without touching: a separate piece goes whole to the letter
            # that holds most of it; only touching letters are cut along the column
            wd = d[:, x0:x1]; nl, lab = cv2.connectedComponents((wd > .2).astype(np.uint8))
            col_l = np.searchsorted(np.array(cs[1:-1]) - x0, np.arange(x1 - x0), side='right')
            own = np.broadcast_to(col_l, wd.shape).copy()
            for j in range(1, nl):
                m = lab == j; cnt = np.bincount(own[m], minlength=len(w))
                if cnt.max() >= .8 * m.sum(): own[m] = cnt.argmax()
            own[lab == 0] = -1
            prev_r = prev_ch = None
            for i_, (ch, c0, c1) in enumerate(zip(w, cs, cs[1:])):
                g = np.where(own == i_, wd, 0)
                cols = np.where((g > .5).any(0))[0]; rws = np.where((g > .5).any(1))[0]
                if not len(cols): continue
                if prev_r is not None:
                    gaps.append((cols[0] - prev_r) / HR)
                    if (sid, k, ch) not in SKIP and (sid, k, prev_ch) not in SKIP: PAIRS.append((prev_ch, ch, (cols[0] - prev_r) / HR, it))
                prev_r = cols[-1] + 1; prev_ch = ch
                g = clean(g[rws[0]:rws[-1] + 1, cols[0]:cols[-1] + 1])
                top = int(round(rws[0] - base))
                if ch not in OFFBASE:                    # cut shadows / strays outside baseline … cap height
                    y0, y1 = max(0, -HR - 2 - top), min(g.shape[0], 1 - top)
                    g = g[y0:y1]; top += y0
                if ch.isdigit():                         # numbers in the mockups sit on a thin shadow plate
                    ink = g > .5; n = len(g)
                    L = np.array([np.argmax(r) if r.any() else 999 for r in ink])
                    R = np.array([len(r) - np.argmax(r[::-1]) if r.any() else -999 for r in ink])
                    for r in range(int(n * .88), n):
                        if L[r] <= L[r - 1] - 3 or L[r] >= L[r - 1] + 5 or R[r] <= R[r - 1] - 5:
                            g = g[:r]; top += n - r; break
                if (sid, k, ch) not in SKIP:
                    inst.setdefault(ch, []).append(dict(H=H0, img=g, top=top, it=it, src=f'{sid}:{k}'))
                cv2.line(vis, (c1, 0), (c1, vis.shape[0]), (0, 0, 255), 1)
                cv2.putText(vis, ch if ord(ch) < 128 else '', (c0 + 3, 20), cv2.FONT_HERSHEY_SIMPLEX, .6, (0, 255, 0), 1)
        dbg.append(vis)
    return inst, np.median(gaps), np.median(wgaps), float(np.median(slants)), dbg


# --- building missing letters from parts ---------------------------------------------------
def canvas(w, top=-HR, h=HR): return dict(img=np.zeros((int(h), int(w)), np.float32), top=top)

def hcat(*gs, ov=0):
    top = min(g['top'] for g in gs); bot = max(g['top'] + g['img'].shape[0] for g in gs)
    w = sum(g['img'].shape[1] for g in gs) - ov * (len(gs) - 1)
    c = np.zeros((bot - top, w), np.float32); x = 0
    for g in gs:
        y = g['top'] - top; h, gw = g['img'].shape
        c[y:y + h, x:x + gw] = np.maximum(c[y:y + h, x:x + gw], g['img']); x += gw - ov
    return dict(img=c, top=top)

def put(g, part, x, y):
    """part drawn into g at x and y (relative to the baseline); g grows as needed"""
    top = min(g['top'], y); bot = max(g['top'] + g['img'].shape[0], y + part.shape[0])
    w = max(g['img'].shape[1], x + part.shape[1])
    c = np.zeros((bot - top, w), np.float32)
    c[g['top'] - top:g['top'] - top + g['img'].shape[0], :g['img'].shape[1]] = g['img']
    yy = y - top; c[yy:yy + part.shape[0], x:x + part.shape[1]] = np.maximum(c[yy:yy + part.shape[0], x:x + part.shape[1]], part)
    return dict(img=c, top=top)

def poly(w, h, pts):
    m = np.zeros((int(h), int(w)), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(pts) * 8).astype(np.int32)], 255, cv2.LINE_AA, 3)
    return m.astype(np.float32) / 255

def flip(g, lr=True, ud=False):
    i = g['img']
    if lr: i = i[:, ::-1]
    if ud: i = i[::-1]
    return dict(img=i.copy(), top=g['top'] if not ud else -(g['top'] + g['img'].shape[0]) - HR)


def build_missing(G, rep):
    cap = lambda ch: G[ch] if G[ch]['top'] == -HR and G[ch]['img'].shape[0] == HR else norm(G[ch])
    def norm(g):                                   # the cap band only: rows −HR … 0
        c = np.zeros((HR, g['img'].shape[1]), np.float32)
        for r in range(HR):
            src = r - HR - g['top']
            if 0 <= src < g['img'].shape[0]: c[r] = g['img'][src]
        return dict(img=c, top=-HR)
    H_ = G['Н']['img']; SW = int(np.argmax(H_[HR // 4] < .5))                       # stem width
    T_ = cap('Т')['img']; TH = int(np.argmax(T_[:, int(T_.shape[1] * .12)] < .5))   # bar thickness (on the arm)
    def add(ch, g, how):
        if ch not in G: G[ch] = g; rep.append(f'{ch}  построена: {how}')
    alias = dict(A='А', B='В', C='С', E='Е', H='Н', K='К', M='М', O='О', P='Р', T='Т', X='Х')
    for la, cy in alias.items():
        if la not in G and cy in G: G[la] = G[cy]; rep.append(f'{la}  = кириллическая {cy}')
        if cy not in G and la in G: G[cy] = G[la]; rep.append(f'{cy}  = латинская {la}')
    add('N', flip(cap('И')), 'зеркальная И')
    add('R', flip(cap('Я')), 'зеркальная Я')
    add('U', flip(cap('П'), lr=False, ud=True), 'П, перевёрнутая')
    add('W', flip(cap('M'), lr=False, ud=True), 'M, перевёрнутая')
    o = cap('О'); w = o['img'].shape[1]
    add('Q', put(o, poly(w * .5, HR * .4, [(0, 0), (SW * .8, 0), (w * .5, HR * .4), (w * .5 - SW * .8, HR * .4)]), int(w * .55), -int(HR * .22)), 'О + хвост')
    c = cap('С'); cw = c['img'].shape[1]; oo = cv2.resize(o['img'], (cw, HR))
    gi = c['img'].copy(); gi[HR // 2:, cw // 2:] = np.maximum(gi[HR // 2:, cw // 2:], oo[HR // 2:, cw // 2:])
    gi[int(HR * .45):int(HR * .45) + TH, int(cw * .5):] = 1
    add('G', dict(img=gi, top=-HR), 'С + нижняя часть О + полка')
    ji = np.zeros((HR, w), np.float32); ji[int(HR * .62):] = o['img'][int(HR * .62):]; ji[:, w - SW:] = np.maximum(ji[:, w - SW:], o['img'][:, w - SW:])
    ji[:HR // 2, w - SW:] = 1
    add('J', dict(img=ji, top=-HR), 'низ О + правая штанга')
    zw = int(HR * .55)
    add('Z', dict(img=np.maximum(poly(zw, HR, [(0, 0), (zw, 0), (zw, TH), (0, TH)]) + poly(zw, HR, [(0, HR - TH), (zw, HR - TH), (zw, HR), (0, HR)]),
                                 poly(zw, HR, [(zw - SW * 1.15, TH), (zw, TH), (SW * 1.15, HR - TH), (0, HR - TH)])).clip(0, 1), top=-HR), 'нарисована: полки + диагональ')
    if 'Ы' in G:
        y = cap('Ы')['img']; P = (y > .5).sum(0); stem = np.where(P > .9 * HR)[0]
        right = stem[stem > y.shape[1] * .55]; cut = right[0] if len(right) else int(y.shape[1] * .7)
        while cut > 0 and P[cut - 1] > .9 * HR: cut -= 1
        z = y[:, :cut]; zc = np.where((z > .5).any(0))[0]
        add('Ь', dict(img=z[:, :zc[-1] + 1], top=-HR), 'Ы без правой штанги')
    bar = canvas(HR * .22); bar['img'][:TH] = 1
    add('Ъ', hcat(bar, cap('Ь')), 'Ь + полка слева')
    e = flip(cap('С')); ei = e['img'].copy(); ew_ = ei.shape[1]; ei[HR // 2 - TH // 2:HR // 2 + TH // 2 + 1, int(ew_ * .3):int(ew_ * .85)] = 1
    add('Э', dict(img=ei, top=-HR), 'зеркальная С + перекладина')
    st = canvas(SW); st['img'][:] = 1; br = canvas(HR * .12); br['img'][HR // 2 - TH // 2:HR // 2 + TH // 2 + 1] = 1
    add('Ю', hcat(st, br, o), 'штанга + перекладина + О')
    k = cap('К')['img']; kst = k[:, :SW]; karm = k[:, SW:]
    add('Ж', hcat(dict(img=karm[:, ::-1].copy(), top=-HR), dict(img=kst, top=-HR), dict(img=karm, top=-HR)), 'К + зеркальная К')
    if 'Ш' in G and 'Ц' in G:
        cz = G['Ц']; tail = cz['img'][-(cz['top'] + cz['img'].shape[0]):] if cz['top'] + cz['img'].shape[0] > 0 else None
        if tail is not None and len(tail):
            tc = np.where((tail > .5).any(0))[0]; tail = tail[:, tc[0]:tc[-1] + 1]; sh = cap('Ш')
            add('Щ', put(sh, tail, sh['img'].shape[1] - tail.shape[1], 0), 'Ш + хвост Ц')
    dot = G['.']['img']; dh, dw = dot.shape; d2 = cv2.resize(dot, (int(dw * .8), int(dh * .8)))
    ee = cap('Е'); add('Ё', put(put(ee, d2, int(ee['img'].shape[1] * .12), -HR - int(HR * .06) - d2.shape[0]),
                                d2, int(ee['img'].shape[1] * .58), -HR - int(HR * .06) - d2.shape[0]), 'Е + точки')
    if '9' in G: add('6', flip(G['9'], lr=True, ud=True), '9, повёрнутая')
    if '8' in G:
        t = cap('8')['img'].copy(); tw = t.shape[1]
        for a0, a1 in ((.2, .42), (.58, .8)): t[int(HR * a0):int(HR * a1), :int(tw * .42)] = 0
        add('3', dict(img=t, top=-HR), '8 с открытыми петлями слева')
    sw7 = int(HR * .55)
    add('7', dict(img=np.maximum(poly(sw7, HR, [(0, 0), (sw7, 0), (sw7, TH), (0, TH)]),
                                 poly(sw7, HR, [(sw7 - SW * 1.1, TH), (sw7, TH), (sw7 * .25 + SW * 1.1, HR), (sw7 * .25, HR)])), top=-HR), 'нарисована: полка + диагональ')
    tl = poly(dw, dh * 1.4, [(dw * .35, 0), (dw, 0), (dw * .45, dh * 1.4), (0, dh * 1.4)])
    add(',', put(dict(img=dot, top=G['.']['top']), tl, 0, G['.']['top'] + int(dh * .5)), 'точка + хвост')
    ap = poly(dw, dh * 1.5, [(dw * .4, 0), (dw, 0), (dw * .55, dh * 1.5), (0, dh * 1.5)])
    add('’', dict(img=ap, top=-HR), 'нарисован')
    add("'", dict(img=ap, top=-HR), 'нарисован')
    add('ʻ', dict(img=ap[::-1, ::-1].copy(), top=-HR), 'нарисован (узбекский)')
    ex = canvas(dw, -HR, HR); ex['img'][:int(HR * .66)] = poly(dw, int(HR * .66), [(dw * .15, 0), (dw, 0), (dw * .8, HR * .66), (dw * .2, HR * .66)])
    ex['img'][HR - dh:] = np.maximum(ex['img'][HR - dh:], dot[:, :dw])
    add('!', ex, 'нарисован')
    if '—' in G: add('–', dict(img=cv2.resize(G['—']['img'], (int(G['—']['img'].shape[1] * .62), G['—']['img'].shape[0])), top=G['—']['top']), 'сокращённое тире')
    return SW, TH


def spacing():
    """side bearings per letter and tracking per style, fitted to the letter gaps in the mockups:
    gap(a, b) ≈ R[a] + L[b] + T[style]; what is left over becomes kerning pairs"""
    chars = sorted({c for p in PAIRS for c in p[:2]}); ix = {c: i for i, c in enumerate(chars)}; n = len(chars)
    A, y = [], []
    for a, b, g, it in PAIRS:
        r = np.zeros(2 * n + 2); r[ix[a]] = 1; r[n + ix[b]] = 1; r[2 * n + it] = 1; A.append(r); y.append(g)
    lam = .5
    for i in range(2 * n):
        r = np.zeros(2 * n + 2); r[i] = lam; A.append(r); y.append(0)
    x = np.linalg.lstsq(np.array(A), np.array(y), rcond=None)[0]
    R = {c: x[ix[c]] for c in chars}; L = {c: x[n + ix[c]] for c in chars}; T = x[2 * n:]
    res = {}
    for a, b, g, it in PAIRS: res.setdefault((a, b), []).append(g - (R[a] + L[b] + T[it]))
    kern = {k: float(np.mean(v)) for k, v in res.items() if abs(np.mean(v)) > .02}
    return L, R, T, kern


def otf(G, path, style, s_it, gap, space, sp=None):
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.svgLib.path import parse_path
    u = CAP / HR
    Ls, Rs, T, kern = sp; tr = T[1 if style == 'Italic' else 0] * HR
    order, cmap, cs, mt = ['.notdef', 'space'], {32: 'space', 0xA0: 'space'}, {}, {}
    pen = T2CharStringPen(500, None); cs['.notdef'] = pen.getCharString(); mt['.notdef'] = (500, 0)
    spw = int((space * HR - T[1 if style == 'Italic' else 0] * HR) * u)
    pen = T2CharStringPen(spw, None); cs['space'] = pen.getCharString(); mt['space'] = (spw, 0)
    sh = s_it if style == 'Italic' else 0
    for ch in sorted(G):
        g = G[ch]; name = 'uni%04X' % ord(ch); order.append(name)
        for c in {ch, ch.lower()}: cmap[ord(c)] = name
        sb = tr / 2 + Ls.get(ch, 0) * HR
        adv = int(round((g['img'].shape[1] + tr + (Ls.get(ch, 0) + Rs.get(ch, 0)) * HR) * u))
        d = V.trace(np.pad(g['img'], 4), up=4, smooth=.6, alphamax=.9, turd=2)
        bp = BoundsPen(None); p = T2CharStringPen(adv, None)
        for target in (bp, p):
            t = TransformPen(target, (1, 0, sh, 1, 0, 0))
            t = TransformPen(t, (u, 0, 0, -u, (sb - 4) * u, -(g['top'] - 4) * u))
            parse_path(d, t)
        cs[name] = p.getCharString(); mt[name] = (adv, int(bp.bounds[0]) if bp.bounds else 0)
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    fam = 'Anor Display'; ps = 'AnorDisplay-' + style
    fb.setupCFF(ps, {'FullName': f'{fam} {style}'}, cs, {})
    fb.setupHorizontalMetrics(mt)
    pairs = [f'pos uni{ord(a):04X} uni{ord(b):04X} {int(round(v * HR * u))};' for (a, b), v in kern.items() if a in G and b in G]
    if pairs: fb.addOpenTypeFeatures('feature kern {\n' + '\n'.join(pairs) + '\n} kern;')
    fb.setupHorizontalHeader(ascent=900, descent=-220)
    fb.setupNameTable({'familyName': fam, 'styleName': style, 'uniqueFontIdentifier': ps, 'fullName': f'{fam} {style}', 'psName': ps,
                       'version': 'Version 0.1'})
    fb.setupOS2(sTypoAscender=880, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=900, usWinDescent=220, sCapHeight=CAP, sxHeight=CAP,
                fsSelection=0x01 if style == 'Italic' else 0x40, usWeightClass=900)
    if style == 'Italic': fb.font['head'].macStyle |= 2
    fb.setupPost(italicAngle=-math.degrees(math.atan(sh)) if sh else 0)
    fb.save(path)


def specimen(paths, mock):
    from PIL import Image, ImageDraw, ImageFont
    lines = [('Upright', 'ИНВЕСТОР В ВАШЕ'), ('Italic', 'YARASLAV.M  AZIZA.K'), ('Upright', 'ЁЖ ЩЪ ЭЮ ФЦЧШ'), ('Italic', '0123456789 1904'),
             ('Upright', 'OʻZBEKISTON GʻALABA'), ('Italic', 'THE QUICK BROWN FOX JUMPS'), ('Upright', 'SHAXSIY CHEGIRMA QUVVAT')]
    im = Image.new('L', (1100, 120 + 86 * len(lines)), 0); dr = ImageDraw.Draw(im)
    m = Image.fromarray((mock * 255).astype(np.uint8)); m = m.resize((int(m.width * 64 / m.height), 64))
    im.paste(m, (20, 20)); dr.text((20, 2), 'макет', fill=120)
    for i, (st, t) in enumerate(lines):
        f = ImageFont.truetype(paths[st], 80)
        dr.text((20, 110 + 86 * i), t, font=f, fill=255)
    im.save(os.path.join(OUT, 'specimen.png'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    inst, gap, wgap, s_it, dbg = segment()
    W_ = max(v.shape[1] for v in dbg)
    cv2.imwrite(os.path.join(OUT, 'segments.check.png'), np.vstack([cv2.copyMakeBorder(v, 0, 0, 0, W_ - v.shape[1], cv2.BORDER_CONSTANT) for v in dbg]))
    G, rep = {}, []
    for ch, lst in inst.items():                     # the sharpest instance: from the largest line
        b = max(lst, key=lambda r: r['H'])
        G[ch] = dict(img=b['img'], top=b['top'])
        rep.append(f'{ch}  из макета ({b["src"]}, {len(lst)} шт.)')
    rep.append('')
    build_missing(G, rep)
    sp = spacing()
    rep.append(f'\nтрекинг: прямой {sp[2][0]:.3f}, курсив {sp[2][1]:.3f}; кернинговых пар: {len(sp[3])}')
    paths = {}
    for st in ('Upright', 'Italic'):
        paths[st] = os.path.join(OUT, f'AnorDisplay-{st}.otf'); otf(G, paths[st], st, s_it, gap, wgap, sp)
    MAN = man(); l = MAN['yaraslav']['lines'][1]
    specimen(paths, cv2.imread(os.path.join(ROOT, l['src']), cv2.IMREAD_UNCHANGED)[:, :, 3].astype(np.float32) / 255)
    open(os.path.join(OUT, 'report.txt'), 'w').write(
        f'Anor Display: {len(G)} знаков. Наклон курсива {math.degrees(math.atan(s_it)):.1f}°, межбуквенный {gap:.3f}, пробел {wgap:.3f} (доли высоты заглавной)\n\n' + '\n'.join(rep) + '\n')
    print(len(G), 'glyphs, slant %.3f gap %.3f space %.3f' % (s_it, gap, wgap))
