"""Does choosing hold up at another charity? The model is fitted on KDD Cup 1998 and carried over untouched to 50,083 past donors
of a different US charity, who were written to in 2005 (Karlan & List, American Economic Review 2007). Only five of the twelve facts exist in both.
That mailing was also a randomised trial of a sponsor who matches gifts, so it shows what a sponsor adds.
Run: python analysis/second.py path/to/kdd98/  (downloads the second file)
The authors published the data as CC0 at Harvard Dataverse, doi.org/10.7910/DVN/27853. We download a copy that a university keeps for teaching: it has the same people and the same values in every column both files share.
"""
import json, sys, pathlib
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
D = sys.argv[1]; OUT = pathlib.Path(__file__).with_name('second.json')
URL = 'https://raw.githubusercontent.com/gsbDBI/ExperimentData/master/Charitable/ProcessedData/charitable_withdummyvariables.csv'

def facts(rec, ten, n, top):  # years since last gift, years since first, gifts, biggest gift against the typical one, gifts a year
    return np.column_stack([np.clip(rec, 0, 240) / 12, np.clip(ten, 0, 480) / 12, np.log1p(n), np.log1p(top / np.median(top)), np.log1p(n / (ten + 1) * 12)])
def fit(X, y, a):
    mu, sd = X.mean(0), X.std(0); z = lambda x: (x - mu) / sd; gave = y == 1; will = LogisticRegression(max_iter=1000).fit(z(X), y); much = Ridge().fit(z(X)[gave], np.log(a[gave]))
    return lambda x: (will.predict_proba(z(x))[:, 1], np.exp(much.predict(z(x))))

month = lambda s: pd.to_numeric(s, errors='coerce') // 100 * 12 + pd.to_numeric(s, errors='coerce') % 100
L = pd.read_csv(D + '/cup98LRN.txt', usecols=['NGIFTALL', 'MAXRAMNT', 'LASTDATE', 'FISTDATE', 'TARGET_B', 'TARGET_D'], low_memory=False); now = 97 * 12 + 6; last = now - month(L.LASTDATE); model = fit(facts(last, (now - month(L.FISTDATE)).fillna(last), L.NGIFTALL, L.MAXRAMNT), L.TARGET_B.values, L.TARGET_D.values)
K = pd.read_csv(URL, low_memory=False); K = K[K.mrm2.notna() & K.years.notna()]; X = facts(K.mrm2.values, K.years.values * 12, K.freq.values, K.hpa.values); y, a, match = K.out_gavedum.values.astype(int), K.out_amountgive.values, K.treatment.values == 1; N = len(y)
p, q = model(X); P, Q = np.zeros(N), np.zeros(N)
for tr, te in StratifiedKFold(5, shuffle=True, random_state=1).split(X, y): P[te], Q[te] = fit(X[tr], y[tr], a[tr])(X[te])
rng = np.random.default_rng(0); tie = rng.random(N); order = lambda v: np.lexsort((tie, -np.asarray(v, float)))
ways = {'Postpaws model, most money': p * q, 'Postpaws model, most people': p, 'Biggest gift first': K.hpa.values, 'Most gifts a year first': K.freq.values / (K.years.values * 12 + 12), 'Most recent first': -K.mrm2.values, 'Retrained here, most money': P * Q, 'Retrained here, most people': P}
top = int(.15 * N); reach = {k: order(v)[:top] for k, v in ways.items()}; res = {'n': N, 'gave': int(y.sum()), 'auc_carried_over': round(roc_auc_score(y, p), 3), 'auc_retrained': round(roc_auc_score(y, P), 3), 'top15pct': {k: {'money': round(float(a[i].sum())), 'people': int(y[i].sum())} for k, i in reach.items()}}
res['top15pct']['Anyone, at random'] = {'money': round(float(a.sum() * .15)), 'people': round(float(y.sum() * .15))}
member = {k: np.isin(np.arange(N), i) for k, i in reach.items()}; draw = [rng.integers(0, N, N) for _ in range(600)]
ci = lambda f: [round(float(v), 3) for v in np.quantile([f(i) for i in draw], [.025, .975])]
gap = lambda m, r, v: ci(lambda i: (v[i] * (member[m][i] * 1. - member[r][i])).sum())
res['money_minus_biggest_gift_first_ci95'] = gap('Postpaws model, most money', 'Biggest gift first', a); res['people_minus_most_gifts_a_year_ci95'] = gap('Postpaws model, most people', 'Most gifts a year first', y); res['money_times_random_ci95'] = ci(lambda i: (a[i] * member['Postpaws model, most money'][i]).sum() / (a[i].sum() * .15))
lift = lambda v: lambda i: v[i][match[i]].mean() / v[i][~match[i]].mean() - 1; every = np.arange(N)
draw = [np.concatenate([rng.choice(every[match], match.sum()), rng.choice(every[~match], (~match).sum())]) for _ in range(4000)]  # each arm on its own
res['sponsor'] = {'letters': [int((~match).sum()), int(match.sum())], 'replies': [round(float(y[~match].mean()), 4), round(float(y[match].mean()), 4)], 'per_letter': [round(float(a[~match].mean()), 3), round(float(a[match].mean()), 3)], 'more_replies': round(float(lift(y)(every)), 3), 'more_replies_ci95': ci(lift(y)), 'more_money': round(float(lift(a)(every)), 3), 'more_money_ci95': ci(lift(a))}
OUT.write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
