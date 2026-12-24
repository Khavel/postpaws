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
def bayes(needs, rate0, gift0, naive=False):  # needs: [(asked, gave, sum, closed)]. A paid need closes, so it only shows that at least that many people would give.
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
def learn(needs, rate0, gift0): n, k, m = (sum(d[i] for d in needs) for i in (0, 1, 2)); return (k + 1) / (n + 1 / rate0), (m + gift0) / (k + 1), k + 1  # what the app uses: people who gave over people asked, starting from a guess worth one giver. The last number says how many givers the rate rests on.
def fixed(needs, rate0, gift0): return rate0, gift0, 1e9  # never learns
def careless(*a): return *learn(*a)[:2], 1e9  # the same average, taken at its word
def shares(sh, hope=0): return lambda rest, k, w, free: max(1, int(np.ceil(sh[min(w, len(sh) - 1)] * rest / (k[0] * (1 + hope / np.sqrt(k[2])) * k[1]))))  # `hope`: while the rate is uncertain, count on one this many standard deviations better. Too few people asked can be mended in five days, too many can't.
def capped(f, first=400): return lambda rest, k, w, free: max(1, min(f(rest, k, w, free), int(first * k[2]) if k else 10**9, max(20, int(np.ceil(free / 2))), 2000, free))  # while nobody has given, no more than 400 people in a wave, then 800 after one gift, and so on. Never more than half of the people who are left, or 2,000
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
base, right, guess = [(len(yL), int(yL.sum()), float(aL.sum()), False)], (rate, gift), (.002, gift); few = np.where(rng.random(len(aL)) < .0065 / rate, aL, 0.)
SHARE, HOPE = (.7, .7, 1, 1.5), 2; firsts = (.002, .0065, .02, .05, .1)
tune = [(aL, 200, g) for g in firsts] + [(aL, 1000, g) for g in firsts] + [(few, 200, g) for g in firsts]
res['tuning'] = {f'{n}, shares {sh}, hope {h}, first {c}': [days60(v, G, capped(shares(sh, h), c), f, (g, gift), [], .8, 25)['paid'] for v, G, g in tune] for n, f, sh, h, c in [('average', learn, SHARE, h, c) for h, c in ((0, 400), (2, 200), (2, 300), (2, 400), (2, 500), (2, 700), (3, 400), (4, 400), (4, 10**9))] + [('average', learn, (1,), 2, 400), ('bayes', bayes, SHARE, 2, 400)]}
simple = lambda rest, k, w, free: int(np.ceil(rest / (k[0] * k[1])))
thin = np.where(rng.random(N) < .0065 / a.astype(bool).mean(), a, 0.)  # the same gifts, but only as many as an ordinary email appeal brings in
worlds = {'$200': (a, 200, right, base), '$1,000': (a, 1000, right, base), '$200, starts too low': (a, 200, guess, []), '$200, starts too high': (a, 200, (.2, gift), []), 'second charity, $200': (S.a, 200, right, []), 'few answers, $200': (thin, 200, right, [])}
rules = {'everyone at once': (lambda rest, k, w, free: free, None, 1), 'simple sum, once': (simple, fixed, 1), 'simple sum, topped up': (simple, fixed, WAVES), 'simple sum, doubled each time': (lambda rest, k, w, free: simple(rest, k, w, free) * 2 ** w, fixed, WAVES), 'waves of 50, doubled each time': (lambda rest, k, w, free: 50 * 2 ** w, None, WAVES), 'learned average, 500 at most': (lambda rest, k, w, free: min(500, simple(rest, k, w, free)), careless, WAVES), 'waves of 100': (lambda *_: 100, None, WAVES), 'waves of 300': (lambda *_: 300, None, WAVES), 'Postpaws': (capped(shares(SHARE, HOPE)), learn, WAVES), 'Postpaws, no caution': (capped(shares(SHARE)), careless, WAVES), 'Postpaws, Bayesian model': (capped(shares(SHARE, HOPE)), bayes, WAVES)}
res['calendar'] = {w: {r: {f'{int(q * 100)} % quick': days60(v, G, f, k, st, bs, q, 60, n) for q in (.8, .5)} for r, (f, k, n) in rules.items()} for w, (v, G, st, bs) in worlds.items()}
# The same people, but each follows one animal. Can a need reach only that animal's followers, or also people who follow others and said yes to that?
res['herds'] = {f'{h} followers each': {t: days60(a, 200, capped(shares(SHARE, HOPE)), learn, right, base, .8, 60, herd=h, open_to_others=o) for t, o in (('own followers only', 0), ('one in four open to others', .25), ('half open to others', .5))} for h in (50, 200, 1000)}
# A year on a platform, in ringgit. 20,000 people, 200 followers per animal, one in five never asked. Needs of RM 240 come in all year, a quarter more than the money could pay for. A need stays open until it is paid for.
# Gifts have the shape of the real ones, scaled to RM 25 on average. People leave: 0.45% a month anyway and 1% each time they are asked, about what the milder worlds of timing.py lose. Everyone can be asked again after 60 days (12 ticks of five days).
def year(p, opens, match=0., size=capped(shares(SHARE, HOPE)), know=learn, waves=WAVES, quick=.8, POOL=POOL, reps=40, need=240, herd=200):
    out = []; pos = a[a > 0] * 25 / a[a > 0].mean()
    for _ in range(reps):
        ask = rng.random(POOL) < .8; ok = rng.random(POOL) < opens; free = np.zeros(POOL, int); here = np.ones(POOL, bool); owner = np.arange(POOL) // herd; came = rng.poisson(1.25 * .8 * POOL * 6 * p * 25 * (1 + match) / need / 73, 73); N1 = []; late = []; K = []; asked = 0
        for tick in range(73 + 1):
            now = rng.random(len(late)) < quick
            for i in rng.permutation(np.flatnonzero(now)):
                v, d, w = late[i]
                if need - d['got'] >= 1: v = min(v, need - d['got']); m = min(v * match, need - d['got'] - v); d['got'] += v + m; d['own'] += v; w[1] += 1; w[2] += v
            late = [late[i] for i in np.flatnonzero(~now)]
            if tick == 73: break
            here &= rng.random(POOL) > .0045 / 6; k = know(K, .0065, 25); N1 += [{'got': 0., 'own': 0., 'pet': rng.integers(0, POOL // herd), 'waves': []} for _ in range(came[tick])]
            for d in N1:
                rest = need - d['got']; mine = rest / (1 + match)
                if rest < 1 or sum(t > tick - 12 for t in d['waves']) >= waves: continue
                can = ask & here & (free <= tick); own = np.flatnonzero(can & (owner == d['pet'])); others = np.flatnonzero(can & ok & (owner != d['pet'])); can = np.concatenate([rng.permutation(own), rng.permutation(others)])
                if not len(can): continue
                who = can[:size(mine, k, sum(t > tick - 12 for t in d['waves']), len(can))]; free[who] = tick + 12; gave = who[rng.random(len(who)) < p]; w = [len(who), 0, 0., False]; K.append(w); d['waves'].append(tick); asked += len(who); late += [(v, d, w) for v in rng.choice(pos, len(gave))]; here[who] &= rng.random(len(who)) > .01
        done = [d for d in N1 if need - d['got'] < 1]; out.append([len(done), sum(d['own'] for d in N1) * .98, sum(d['got'] for d in N1 if need - d['got'] >= 1), here.mean(), len(N1), asked])
    o = np.array(out); return {'needs_paid': round(o[:, 0].mean(), 1), 'from_to': [int(v) for v in np.quantile(o[:, 0], [.1, .9])], 'given': round(o[:, 1].mean()), 'in_unfinished': round(o[:, 2].mean()), 'still_following': round(o[:, 3].mean(), 3), 'needs_that_came': round(o[:, 4].mean()), 'asked': round(o[:, 5].mean())}
res['year'] = {f'{p * 100:.2f} %': {n: year(p, o, m) for n, o, m in (('own followers only', 0, 0), ('one in four open to others', .25, 0), ('half open to others', .5, 0), ('half open, a sponsor doubles', .5, 1.))} for p in (.0006, .0035, .0065, .018)}
# The same year for every rule, half of the people open to other animals and no sponsor. All start from the same guess, 0.65%.
res['year_rules'] = {r: {f'{p * 100:.2f} %': year(p, .5, 0., f, k or learn, n, reps=80 if p < .001 else 40) for p in (.0006, .0035, .0065, .018)} for r, (f, k, n) in rules.items()}
res['year_rules_slow'] = {r: {f'{p * 100:.2f} %': year(p, .5, 0., f, k or learn, n, .5, reps=80 if p < .001 else 40) for p in (.0006, .0035, .0065, .018)} for r, (f, k, n) in rules.items()}  # half of the gifts arrive before the next wave
res['year_sizes'] = {n: year(.0035, .5, POOL=n, reps=int(4e6 / n) if n < 20000 else 40) for n in (1000, 2000, 5000, 10000)}
rng = np.random.default_rng(8)  # a draw of its own, so adding this left every number above as it was
res['platform'] = {f'{p * 100:.2f} %, {n}': year(p, .5, m, POOL=100000, reps=5) for p in (.0035, .0065) for n, m in (('no sponsor', 0.), ('a sponsor doubles', 1.))}  # five times as many followers
res['learn_checks'] = [{'in': [list(d) for d in ds], 'out': [float(v) for v in learn(ds, .0065, 25)]} for ds in ([], [(303, 5, 110.)], [(300, 6, 150.), (90, 4, 60.)])]
res['wave_checks'] = [{'in': [rest, r, g, s, w, f], 'out': int(capped(shares(SHARE, HOPE))(rest, (r, g, s), w, f))} for rest, r, g, s, w, f in ((200, .05, 25, 60, 0, 5000), (120, .0065, 25, .6, 1, 400), (40, .02, 30, 5, 5, 30))]
res['checks'] = [{'in': [need, r, g, s, 5000], 'out': enough(need, r, g, s, 5000)} for need, r, g, s in ((140, .05, 25, 60), (240, .0065, 25, 5), (60, .1, 25, 12), (1, .5, 50, 5))]  # the app must give the same numbers (tests/)
pathlib.Path(__file__).with_name('enough.json').write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
