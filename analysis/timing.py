"""How often should a follower be asked? No public data set records following, news, requests and gifts together,
so this does not estimate how much following would raise. It asks which rule holds up when the unknowns are wide open.

Each "world" draws the unknowns from ranges anchored on published field experiments where there are any:
  gifts per request   Damgaard & Gravert (Aarhus working paper 2016-03): 0.35 % to 0.65 % per email to past donors. Range 0.03 % to 2 %.
  leaving             Same paper: a second request took leaving from 2.14 % to 3.67 %; other mailings 0.30 % to 0.60 %.
  tiredness           van Diepen, Donkers & Franses (2009): mailings irritate, giving did not fall. So "no effect" is inside the range.
  news warms people   Samek & Longfield (2023): thank-you calls to about 500,000 new donors did not change giving. So is "no effect" here.
  gifts without asking  Unknown. From none at all to as many as a request brings. A request never brings less than no request.
Expected values are computed exactly over 9 kinds of follower, so the only noise is where a platform has to learn from its own gifts.
Run: python analysis/timing.py  (numpy only, under a minute)
"""
import json, pathlib
import numpy as np
STEP, WEEKS, GIFT, COST = 14, 104, 25.0, 0.0007          # one update every two weeks, two years, RM per gift, RM per email (Amazon SES, US$0.16 per 1,000)
T = WEEKS * 7 // STEP
Q = np.exp(np.random.default_rng(1).normal(size=(200000,)))  # people differ: log-normal giving, cut into 9 equal groups
KIND = np.sort(Q).reshape(-1, 200000 // 8).mean(1) if 200000 % 9 == 0 else np.array([g.mean() for g in np.array_split(np.sort(Q), 9)]); KIND = KIND / KIND.mean()
RULES = {'never': (0, 0), 'every update': (1, 1), '30 days': (2, 1), '60 days': (4, 1), '90 days': (6, 1), '180 days': (13, 1), '60 days, after 3 postcards': (4, 3)}  # (ask every n updates, postcards first)
ARMS = ['every update', '30 days', '60 days', '90 days', '180 days']

def worlds(n, seed, hard=False):
    r = np.random.default_rng(seed); u = lambda a, b: r.uniform(a, b, n); lg = lambda a, b: np.exp(r.uniform(np.log(a), np.log(b), n))
    return dict(p=lg(3e-4, .02), tired=u(.5, 1) if hard else u(0, 1), days=lg(30, 240) if hard else lg(7, 120), warm=u(0, 1) if not hard else u(0, .2),
                leave=lg(5e-4, 6e-3), extra=lg(3e-3, .03) if hard else lg(3e-4, .015), free=u(0, 1))

def play(w, rule, until=T):
    """money, gifts and share still following per starting follower: arrays (worlds, updates)"""
    every, first = RULES[rule]; n = len(w['p']); alive = np.ones((n, 9)); gap = np.full(n, 1e9); money = np.zeros((n, until)); stay = np.zeros((n, until)); c = lambda k: w[k][:, None]
    since = None
    for t in range(until):
        ask = every > 0 and t >= first and (since is None or t - since >= every)
        rest = 1 - w['tired'] * np.exp(-gap / w['days']); warm = 1 + w['warm'] * (1 - np.exp(-t / 6))
        rate = np.minimum((w['p'] * warm * (np.maximum(rest, w['free']) if ask else w['free']))[:, None] * KIND, .5)
        money[:, t] = (alive * rate).mean(1); stay[:, t] = alive.mean(1)
        alive = alive * (1 - c('leave') - (c('extra') if ask else 0)); gap = np.where(ask, STEP, gap + STEP) if ask else gap + STEP
        if ask: since = t
    return money, stay

def value(w, rule): m, s = play(w, rule); return m.sum(1) * GIFT - s.sum(1) * COST, s[:, -1]

def learn(w, people, seed, months=6, margin=1.0):
    """Start with everyone split at random over the five gaps. After six months keep 60 days unless another gap is clearly ahead."""
    r = np.random.default_rng(seed); half = round(months * 30.4 / STEP); n = len(w['p']); each = people / len(ARMS); est, var, early, late = [], [], [], []
    for a in ARMS:
        m, s = play(w, a); g = r.poisson(m[:, :half].sum(1) * each); left = r.binomial(int(each), np.clip(s[:, half], 0, 1)) / each
        slope = np.clip(left, .01, 1) ** (1 / half); ahead = sum(slope ** t for t in range(T)) / sum(slope ** t for t in range(half))  # what six months say about two years
        est.append(g / each * GIFT * ahead); var.append(np.maximum(g, 1) * 2 * (GIFT * ahead / each) ** 2); early.append(m[:, :half].sum(1) * GIFT - s[:, :half].sum(1) * COST); late.append(m[:, half:].sum(1) * GIFT - s[:, half:].sum(1) * COST)
    est, var, early, late = map(np.array, (est, var, early, late)); base = ARMS.index('60 days'); z = (est - est[base]) / np.sqrt(var + var[base]); z[base] = 0; best = est.argmax(0); pick = np.where(z[best, np.arange(n)] > margin, best, base)
    return early.mean(0) + late[pick, np.arange(n)], pick  # people keep their own first six months; the later part is approximate for those who switch

def table(w):
    v = {r: value(w, r) for r in RULES}; top = np.max([x[0] for x in v.values()], 0); ok = top > 0
    return {r: dict(share_of_best=round(float(np.mean((x[0] / np.where(ok, top, 1))[ok])), 3), worst_tenth=round(float(np.quantile((x[0] / np.where(ok, top, 1))[ok], .1)), 3), best_in=round(float(np.mean(x[0] >= top - 1e-12)), 3), still_following=round(float(x[1].mean()), 3)) for r, x in v.items()}, v, top

def needed(p_ask, p_free, share=.2, power=.8):
    """followers needed for the never-asked fifth to show the difference (two-sided 5 %, 80 % power)"""
    z = 1.959964 + .841621; return z ** 2 * (p_ask * (1 - p_ask) / (1 - share) + p_free * (1 - p_free) / share) / (p_ask - p_free) ** 2

def main():
    choose, test, hard = worlds(3000, 11), worlds(3000, 12), worlds(3000, 13, True); out = {}
    first, _, _ = table(choose); fixed = [r for r in RULES if r != 'never']; pick = max(fixed, key=lambda r: first[r]['share_of_best']); out['chosen_on_first_worlds'] = pick
    for name, w in (('new worlds', test), ('harsher worlds', hard)):
        t, v, top = table(w); out[name] = t
        for people in (500, 5000, 50000):
            got, arm = learn(w, people, 5); ok = top > 0; s60 = v['60 days'][0]
            t[f'learning from {people} followers'] = dict(share_of_best=round(float(np.mean((got / top)[ok])), 3), worst_tenth=round(float(np.quantile((got / top)[ok], .1)), 3), beats_60_days=round(float(np.mean(got > s60)), 3), switched=round(float(np.mean(arm != ARMS.index('60 days'))), 3))
    v60 = value(test, '60 days')[0]; m60, _ = play(test, '60 days', 26); m0, _ = play(test, 'never', 26); lift = m60.sum(1) - m0.sum(1)
    out['asking_every_60_days_beats_never_in'] = round(float(np.mean(v60 > value(test, 'never')[0])), 3)
    out['first_year_rm_per_1000_followers'] = {k: round(float(np.quantile(m60.sum(1) * GIFT * 1000, q))) for k, q in (('low', .1), ('middle', .5), ('high', .9))}
    n = needed(np.minimum(m60.sum(1), .99), np.minimum(m0.sum(1), .99)); out['followers_to_measure_asking_in_a_year'] = {k: round(float(np.quantile(n, q))) for k, q in (('a quarter of worlds', .25), ('half', .5), ('three quarters', .75))}
    # what decides the winner: the best gap by how much leaving a request causes and how long people stay tired
    names = ARMS; val = np.array([value(test, a)[0] for a in names]); win = val.argmax(0); cut = lambda x: np.digitize(x, np.quantile(x, [1 / 3, 2 / 3])); L, D = cut(test['extra']), cut(test['tired'] * np.log(test['days']))
    out['best_gap'] = {f'{["few", "some", "many"][i]} leave after a request / {["quickly", "slowly", "very slowly"][j]} rested': {names[k]: round(float(np.mean(win[(L == i) & (D == j)] == k)), 2) for k in range(5)} for i in range(3) for j in range(3)}
    pathlib.Path(__file__).with_name('timing.json').write_text(json.dumps(out, indent=1)); return out
if __name__ == '__main__': print(json.dumps(main(), indent=1))
