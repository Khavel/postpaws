"""How many people should one request go to? Enough to pay for the need and no more, because whoever is asked is then left alone for 60 days.
The app learns one reply rate and one typical gift from earlier requests and asks in waves, stopping once the need is paid for (site/engine.js, wave). A need that cannot wait goes at once to the fewest people that should cover it 8 times in 10 (enough).
Tested on real answers: 96,367 donors of the KDD Cup 1998 holdout, then 50,083 donors of a second charity (Karlan and List 2007).
Run: python analysis/enough.py path/to/kdd98/
"""
import json, sys, pathlib
import numpy as np, pandas as pd
from scipy.stats import poisson
import second as S  # loads both files; its model is fitted on the learning file only
rng = np.random.default_rng(7); Z, POOL, D = .8416, 20000, sys.argv[1]
yL, aL = S.L.TARGET_B.values, S.L.TARGET_D.values; rate, gift = yL.mean(), aL[yL == 1].mean(); spread = round(float(np.mean(aL[yL == 1] ** 2) / gift ** 2), 2)

def enough(need, rate, gift, sure, most):  # `sure`: how many givers the rate rests on. The less it rests on, the more people are asked.
    n = np.arange(1, most + 1); m = n * rate * gift; low = m - Z * np.sqrt(m * gift * spread + m * m / sure); ok = low >= need; return int(ok.argmax()) + 1 if ok.any() else most
def learn(needs, rate0, gift0, naive=False):  # needs: [(asked, gave, sum, closed)]. A paid need closes, so it only shows that at least that many people would give.
    r = 1e-4 * 5000 ** (np.arange(120) / 119); L = -(np.log(r / rate0) + .5) ** 2 / 2  # the start: rates differ between places by a factor of e, and their mean is rate0
   
    for n, k, _, shut in needs: L = L + (poisson.logsf(k - 1, n * r) if shut and not naive else k * np.log(r) - n * r)
    w = np.exp(L - L.max()); w /= w.sum(); m = (w * r).sum(); got = sum(d[1] for d in needs); return m, (sum(d[2] for d in needs) + gift0) / (got + 1), m * m / (w * (r - m) ** 2).sum()

V = pd.read_csv(D + '/cup98VAL.txt', usecols=['CONTROLN', 'NGIFTALL', 'MAXRAMNT', 'LASTDATE', 'FISTDATE'], low_memory=False).merge(pd.read_csv(D + '/valtargt.txt'), on='CONTROLN', validate='1:1')
last = 97 * 12 + 6 - S.month(V.LASTDATE); pV, qV = S.model(S.facts(last, (97 * 12 + 6 - S.month(V.FISTDATE)).fillna(last), V.NGIFTALL, V.MAXRAMNT)); a = V.TARGET_D.values; N = len(a)
smear = gift / S.model(S.facts(S.last, (S.now - S.month(S.L.FISTDATE)).fillna(S.last), S.L.NGIFTALL, S.L.MAXRAMNT))[1][yL == 1].mean(); own = float(np.mean((aL[yL == 1] / (S.model(S.facts(S.last, (S.now - S.month(S.L.FISTDATE)).fillna(S.last), S.L.NGIFTALL, S.L.MAXRAMNT))[1][yL == 1] * smear)) ** 2))
def ranked(P, Q, need): m = np.cumsum(P * Q); low = m - Z * np.sqrt(np.cumsum(P * Q * Q * own - (P * Q) ** 2)); ok = low >= need; return int(ok.argmax()) + 1 if ok.any() else len(P)

def ways(need): return {'simple sum': int(np.ceil(need / (rate * gift))), 'Postpaws': enough(need, rate, gift, yL.sum(), POOL)}
res = {'aim': .8, 'rate': round(float(rate), 4), 'gift': round(float(gift), 2), 'spread': spread, 'one_need': {}, 'one_period': {}}
for G in (50, 200, 1000):
    t = {k: [0, 0] for k in ('simple sum', 'Postpaws', 'donor model, best first')}
    for _ in range(3000):
        i = rng.choice(N, POOL, replace=False)
        for k, n in ways(G).items(): t[k][0] += a[i[:n]].sum() >= G; t[k][1] += n
        i = i[np.argsort(-(pV * qV)[i], kind='stable')]; n = ranked(pV[i], qV[i] * smear, G); t['donor model, best first'][0] += a[i[:n]].sum() >= G; t['donor model, best first'][1] += n
    res['one_need'][G] = {k: {'met': round(v[0] / 3000, 3), 'asked': round(v[1] / 3000)} for k, v in t.items()}
# Asking in waves: ask a few, wait five days, count, and ask again only if money is still missing. `quick` is the part of the gifts that arrives before the next wave.
def wave(rest, rate, gift, w, share, free): return min(free, max(1, int(np.ceil(share[min(w, len(share) - 1)] * rest / (rate * gift)))), max(20, int(np.ceil(free * HALF))))
HALF, WAVES = .5, 6  # no wave takes more than half of the people who are left (or 20), so a wrong guess never uses everyone up at once
def fund(x, need, size, know, start, base, quick, waves=WAVES):  # x: what each person would give, in the order they are asked. Returns whether it was paid for, people asked, waves.
    rec, late, got, at = [], [], 0., 0
    while at < len(x) and len(rec) < waves:
        n = min(len(x) - at, size(need - got, learn(know + rec, *start) if getattr(size, 'learns', 0) else None, len(rec), len(x) - at)); g = [(v, len(rec)) for v in x[at:at + n] if v > 0]; at += n; rec.append([n, 0, 0., False])
        now = [v for v in late + g if rng.random() < quick]; late = [v for v in late + g if v not in now]
        for v, w in now:
            if got >= need: break
            got += v; rec[w][1] += 1; rec[w][2] += v
        if got >= need: rec[-1][3] = True; break
    if got < need: got += sum(v for v, _ in late); [rec[w].__setitem__(1, rec[w][1] + 1) or rec[w].__setitem__(2, rec[w][2] + v) for v, w in late]
    know += [tuple(r) for r in rec]; return got >= need, at, len(rec)
def ours(share):
    f = lambda rest, k, w, free: wave(rest, k[0], k[1], w, share, free); f.learns = 1; return f
def period(vals, need, size, start, base, quick, reps, waves=WAVES):  # one 60-day period: 20,000 people, needs one after another, nobody asked twice
    t = np.zeros(5)
    for _ in range(reps):
        x = vals[rng.choice(len(vals), POOL, replace=False)]; know = list(base); short = 0
        while len(x) >= 50: ok, n, w = fund(x, need, size, know, start, base, quick, waves); x = x[n:]; t += [ok, not ok, n, w, 1]
    return {'met': round(t[0] / reps, 1), 'short': round(t[1] / reps, 1), 'asked': round(t[2] / t[4]), 'waves': round(t[3] / t[4], 1)}
# How big a wave is was chosen on the learning file. Everything reported below comes from the other files.
base = [(len(yL), int(yL.sum()), float(aL.sum()), False)]; grid = [(.5,), (.7,), (1,), (.5, .7, 1), (.7, .7, 1), (.7, .7, 1, 1.5), (.5, .7, 1, 1.5)]; tries = {}
for sh in grid: tries[str(sh)] = {f'{G}, {q}': period(aL, G, ours(sh), (rate, gift), base, q, 20) for G in (200, 1000) for q in (.8, .5)}
SHARE = (.5, .7, 1, 1.5); res['share'] = {'chosen': SHARE, 'half': HALF, 'waves': WAVES, 'learning_file': tries}
fixed = lambda n: lambda rest, k, w, free: n
simple = lambda rest, k, w, free: int(np.ceil(rest / (rate * gift)))
thin = np.where(rng.random(N) < .0065 / a.astype(bool).mean(), a, 0.)  # the same gifts, but only as many as an ordinary email appeal brings in
known, guess = ((rate, gift), base), ((.0065, gift), [])
worlds = {'KDD, needs of 200': (a, 200, known), 'KDD, needs of 200, starting from the guess': (a, 200, guess), 'KDD, needs of 1,000': (a, 1000, known), 'second charity, needs of 200, starting from the first one': (S.a, 200, ((rate, gift), [])), 'answers as rare as to an email, needs of 200': (thin, 200, ((rate, gift), []))}
rules = {'everyone at once': (lambda rest, k, w, free: free, 1), 'simple sum, once': (simple, 1), 'fewest that cover 8 in 10, once': (lambda rest, k, w, free: enough(rest, *k, free), 1), 'simple sum, topped up': (simple, WAVES), 'waves of 50': (fixed(50), WAVES), 'waves of 100': (fixed(100), WAVES), 'waves of 300': (fixed(300), WAVES), 'Postpaws waves': (ours(SHARE), WAVES)}; rules['fewest that cover 8 in 10, once'][0].learns = 1
res['trap'] = {w: period(worlds[w][0], 200, ours(SHARE), (*worlds[w][2][0], True), [], .8, 40) for w in list(worlds) if not worlds[w][2][1]}  # the same waves if a paid need is counted as if everyone had answered
res['period'] = {w: {r: {f'{int(q * 100)} % quick': period(v, G, f, st, bs, q, 40, n) for q in (.8, .5)} for r, (f, n) in rules.items()} for w, (v, G, (st, bs)) in worlds.items()}
res['learn_checks'] = [{'in': [list(d) for d in ds], 'out': [float(v) for v in learn(ds, .0065, 25)]} for ds in ([], [(303, 5, 110., True)], [(300, 6, 150., False), (90, 4, 60., True)])]
res['checks'] = [{'in': [need, r, g, s, 5000], 'out': enough(need, r, g, s, 5000)} for need, r, g, s in ((140, .05, 25, 60), (240, .0065, 25, 5), (60, .1, 25, 12), (1, .5, 50, 5))]  # the app must give the same numbers (tests/)
pathlib.Path(__file__).with_name('enough.json').write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
