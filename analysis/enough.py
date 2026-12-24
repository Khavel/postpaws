"""How many people should one request go to? Enough to pay for the need and no more, because whoever is asked is then left alone for 60 days.
The app learns one reply rate and one typical gift from finished requests, and asks the fewest people that should cover the need 8 times in 10 (site/engine.js, enough).
Tested on real answers: 96,367 donors of the KDD Cup 1998 holdout, then 50,083 donors of a second charity (Karlan and List 2007), starting from the first charity's rate.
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
    r = 1e-4 * 5000 ** (np.arange(120) / 119); L = np.log(r) - r / rate0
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
# One 60-day period and one pool of 20,000 people. Needs of 200 arrive one after another and nobody is asked twice.
for w in ('first need asks everyone', 'simple sum', 'Postpaws', 'donor model, best first'):
    met = tried = 0
    for _ in range(300):
        free = rng.choice(N, POOL, replace=False); free = free[np.argsort(-(pV * qV)[free], kind='stable')] if 'model' in w else free
        while len(free): n = POOL if 'everyone' in w else ranked(pV[free], qV[free] * smear, 200) if 'model' in w else ways(200)[w]; met += a[free[:n]].sum() >= 200; tried += 1; free = free[n:]
    res['one_period'][w] = {'met': round(met / 300, 1), 'tried': round(tried / 300, 1)}
# The second charity: 30 needs of 200, one after another, each closing once it is paid for. The app starts from a wrong rate and corrects it as it goes.
res['second'] = {'rate': round(float(S.y.mean()), 4), 'gift': round(float(S.a[S.y == 1].mean()), 2)}; RUNS = 400
right = enough(200, S.y.mean(), S.a[S.y == 1].mean(), S.y.sum(), POOL)
for name, start, naive in (('starts too high', (rate, gift), False), ('starts too low', (.0065, gift), False), ('starts too low, counts closed requests as finished', (.0065, gift), True)):
    met, asked = np.zeros((RUNS, 30)), np.zeros((RUNS, 30))
    for run in range(RUNS):
        needs = []
        for t in range(30):
            n = enough(200, *learn(needs, *start, naive), 5000); i = rng.integers(0, S.N, n); c = np.cumsum(S.a[i]); shut = bool(c[-1] >= 200); stop = int(c.searchsorted(200)) + 1 if shut else n
            needs.append((n, int(S.y[i[:stop]].sum()), float(min(c[-1], 200)), shut)); met[run, t] = shut; asked[run, t] = n
    res['second'][name] = {f'needs {a + 1}-{b}': {'met': round(float(met[:, a:b].mean()), 3), 'asked': round(float(asked[:, a:b].mean()))} for a, b in ((0, 1), (1, 5), (5, 15), (15, 30))}
res['second']['if the rate were known'] = right
res['learn_checks'] = [{'in': [list(d) for d in ds], 'out': [float(v) for v in learn(ds, .0065, 25)]} for ds in ([], [(303, 5, 110., True)], [(300, 6, 150., False), (90, 4, 60., True)])]
res['checks'] = [{'in': [need, r, g, s, 5000], 'out': enough(need, r, g, s, 5000)} for need, r, g, s in ((140, .05, 25, 60), (240, .0065, 25, 5), (60, .1, 25, 12), (1, .5, 50, 5))]  # the app must give the same numbers (tests/)
pathlib.Path(__file__).with_name('enough.json').write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
