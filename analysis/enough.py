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
# Asking in waves, on a calendar. 60 days, 20,000 people, a day of waves every five days. Needs arrive during the first 45 days, a quarter more than everyone together could pay for, so whoever is asked for nothing is missed somewhere else.
# Every open need sends its wave from the same pool, nobody is asked twice, and the rate is learned only from waves that are at least five days old. `quick` is the part of the gifts that arrives before the next wave.
WAVES = 6
def average(needs, rate0, gift0): n, k, m = (sum(d[i] for d in needs) for i in (0, 1, 2)); return (k + 1) / (n + 1 / rate0), (m + gift0) / (k + 1), 1e9  # the plain rival to `learn`: people who gave over people asked
def shares(sh, hope=0): return lambda rest, k, w, free: max(1, int(np.ceil(sh[min(w, len(sh) - 1)] * rest / (k[0] * (1 + hope / np.sqrt(k[2])) * k[1]))))  # `hope`: while the rate is uncertain, count on one this many standard deviations better. Too few people asked can be mended in five days, too many can't.
def capped(f): return lambda rest, k, w, free: min(f(rest, k, w, free), max(20, int(np.ceil(free / 2))), free)  # no wave takes more than half of the people who are left
def days60(vals, cost, size, know, start, base, quick, reps, waves=WAVES, herd=0, open_to_others=1.):  # herd: followers per animal. 0 lets every need reach everyone.
    out = np.zeros(4)
    for _ in range(reps):
        x = vals[rng.choice(len(vals), POOL, replace=False)]; free = np.ones(POOL, bool); came = max(1, int(round(1.25 * vals.mean() * POOL / cost))); born = np.sort(rng.integers(0, 10, came)); home = rng.integers(0, POOL // herd, came) if herd else None; says_yes = rng.random(POOL) < open_to_others
        got, rec, late, paid, over = np.zeros(came), [[] for _ in range(came)], [], np.zeros(came, bool), np.zeros(came, bool)
        for tick in range(13):
            now = rng.random(len(late)) < quick; arrive = [late[i] for i in rng.permutation(np.flatnonzero(now))]; late = [late[i] for i in np.flatnonzero(~now)]
            for v, j, w in arrive:
                if not paid[j]: got[j] += v; rec[j][w][1] += 1; rec[j][w][2] += v; paid[j] = got[j] >= cost
            if tick == 12: break
            k = know(base + [(*r[:3], bool(paid[j]) and w == len(rec[j]) - 1) for j in range(came) for w, r in enumerate(rec[j])], *start) if know else None
            for j in np.flatnonzero((born <= tick) & ~paid & ~over):
                if len(rec[j]) >= waves: over[j] = True; continue
                if herd: own = np.arange(home[j] * herd, (home[j] + 1) * herd); can = np.concatenate([own[free[own]], np.setdiff1d(np.flatnonzero(free & says_yes), own)]) if open_to_others else own[free[own]]
                else: can = np.flatnonzero(free)
                if not len(can): over[j] = True; continue
                n = min(len(can), size(cost - got[j], k, len(rec[j]), len(can))); who = can[:n]; free[who] = False; rec[j].append([n, 0, 0.]); late += [(v, j, len(rec[j]) - 1) for v in x[who] if v > 0]
        out += [paid.sum(), came, got.sum(), POOL - free.sum()]
    return {'paid': round(out[0] / reps, 1), 'came': round(out[1] / reps), 'raised': round(out[2] / reps), 'asked': round(out[3] / reps)}
# How big the waves are was chosen on the learning file. Everything reported below comes from the other files.
base, right, guess = [(len(yL), int(yL.sum()), float(aL.sum()), False)], (rate, gift), (.0065, gift); few = np.where(rng.random(len(aL)) < .0065 / rate, aL, 0.)
tune = ((aL, 200, right, base), (aL, 200, guess, []), (aL, 1000, guess, []), (aL, 200, right, []), (few, 200, right, []), (few, 200, guess, [])); SHARE, HOPE = (.7, .7, 1, 1.5), 3
res['tuning'] = {f'shares {sh}, hope {h}': [days60(v, G, capped(shares(sh, h)), learn, st, b, .8, 40)['paid'] for v, G, st, b in tune] for sh in ((.7, .7, 1), (.7, .7, 1, 1.5), (1,)) for h in (0, 1, 2, 3)}
simple = lambda rest, k, w, free: int(np.ceil(rest / (rate * gift)))
thin = np.where(rng.random(N) < .0065 / a.astype(bool).mean(), a, 0.)  # the same gifts, but only as many as an ordinary email appeal brings in
worlds = {'$200': (a, 200, right, base), '$1,000': (a, 1000, right, base), '$200, starts too low': (a, 200, guess, []), 'second charity, $200': (S.a, 200, right, []), 'few answers, $200': (thin, 200, right, [])}
rules = {'everyone at once': (lambda rest, k, w, free: free, None, 1), 'simple sum, once': (simple, None, 1), 'simple sum, topped up': (simple, None, WAVES), 'waves of 100': (lambda *_: 100, None, WAVES), 'waves of 300': (lambda *_: 300, None, WAVES), 'Postpaws': (capped(shares(SHARE, HOPE)), learn, WAVES), 'Postpaws, plain average': (capped(shares(SHARE)), average, WAVES)}
res['calendar'] = {w: {r: {f'{int(q * 100)} % quick': days60(v, G, f, k, st, bs, q, 60, n) for q in (.8, .5)} for r, (f, k, n) in rules.items()} for w, (v, G, st, bs) in worlds.items()}
# The same people, but each follows one animal. Can a need reach only that animal's followers, or also people who follow others and said yes to that?
res['herds'] = {f'{h} followers each': {t: days60(a, 200, capped(shares(SHARE, HOPE)), learn, right, base, .8, 60, herd=h, open_to_others=o) for t, o in (('own followers only', 0), ('one in four open to others', .25), ('half open to others', .5))} for h in (50, 200, 1000)}
res['learn_checks'] = [{'in': [list(d) for d in ds], 'out': [float(v) for v in learn(ds, .0065, 25)]} for ds in ([], [(303, 5, 110., True)], [(300, 6, 150., False), (90, 4, 60., True)])]
res['wave_checks'] = [{'in': [rest, r, g, s, w, f], 'out': int(capped(shares(SHARE, HOPE))(rest, (r, g, s), w, f))} for rest, r, g, s, w, f in ((200, .05, 25, 60, 0, 5000), (120, .0065, 25, .6, 1, 400), (40, .02, 30, 5, 5, 30))]
res['checks'] = [{'in': [need, r, g, s, 5000], 'out': enough(need, r, g, s, 5000)} for need, r, g, s in ((140, .05, 25, 60), (240, .0065, 25, 5), (60, .1, 25, 12), (1, .5, 50, 5))]  # the app must give the same numbers (tests/)
pathlib.Path(__file__).with_name('enough.json').write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
