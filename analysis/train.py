"""Postpaws: who to write to, and how much to suggest. Real donation outcomes, official holdout."""
import json,sys,warnings
import numpy as np,pandas as pd,lightgbm as lgb
from sklearn.model_selection import StratifiedKFold
from sklearn.linear_model import LogisticRegression,Ridge
from sklearn.metrics import roc_auc_score
warnings.filterwarnings('ignore')
D=sys.argv[1].rstrip('/')+'/'; OUT=sys.argv[2]; SEED=42; COST=.68
R=range(3,25)
use=['CONTROLN','NGIFTALL','RAMNTALL','MINRAMNT','MAXRAMNT','LASTGIFT','LASTDATE','FISTDATE']+[f'RDATE_{i}' for i in R]
L=pd.read_csv(D+'cup98LRN.txt',usecols=use+['TARGET_B','TARGET_D'],low_memory=False)
V=pd.read_csv(D+'cup98VAL.txt',usecols=use,low_memory=False).merge(pd.read_csv(D+'valtargt.txt'),on='CONTROLN',validate='1:1')
mon=lambda s:(pd.to_numeric(s,errors='coerce')//100)*12+pd.to_numeric(s,errors='coerce')%100
UNIT=float(L.LASTGIFT.median())   # every amount is expressed in "typical last gifts", so currency drops out
FEATS=['rec','ten','n','avg','last','mx','mn','lr','rate','gap','over','n24']
def F(d):
    now=97*12+6; x=pd.DataFrame(index=d.index)
    x['rec']=now-mon(d.LASTDATE); x['ten']=np.maximum(now-mon(d.FISTDATE).fillna(mon(d.LASTDATE)),x.rec)
    x['n']=d.NGIFTALL; avg=d.RAMNTALL/d.NGIFTALL
    x['avg']=avg/UNIT; x['last']=d.LASTGIFT/UNIT; x['mx']=d.MAXRAMNT/UNIT; x['mn']=d.MINRAMNT/UNIT
    x['lr']=d.LASTGIFT/avg; x['rate']=x.n/(x.ten+1); x['gap']=(x.ten-x.rec)/(x.n-1).clip(lower=1); x['over']=x.rec/(x.gap+1)
    ago=np.stack([now-mon(d[f'RDATE_{i}']) for i in R],1); x['n24']=np.maximum(((ago<=24)&(ago>=4)).sum(1),(x.rec<=24).astype(int))
    return x[FEATS].astype(float)
X,XV=F(L),F(V); y,yv=L.TARGET_B.values,V.TARGET_B.values; a,g=L.TARGET_D.values,V.TARGET_D.values
KW=dict(learning_rate=.03,num_leaves=15,subsample=.8,subsample_freq=1,colsample_bytree=.8,verbose=-1,n_jobs=4,random_state=SEED)
LOG=['n','avg','last','mx','mn','lr','rate','gap','over','n24']
def T(X): return np.column_stack([np.log1p(X[f]) if f in LOG else np.clip(X[f],0,240)/12 for f in FEATS])
class Simple:   # logistic regression for "will they give", linear regression for "how much"
    def fit(s,X,y,a):
        Z=T(X); s.mu,s.sd=Z.mean(0),Z.std(0); Z=(Z-s.mu)/s.sd; m=y==1
        c=LogisticRegression(C=1.0,max_iter=1000).fit(Z,y); s.b,s.b0=c.coef_[0],c.intercept_[0]
        r=Ridge(alpha=1.0).fit(Z[m],np.log(a[m]/UNIT)); s.g,s.g0=r.coef_,r.intercept_; s.smear=float(np.mean(a[m]/UNIT)/np.mean(np.exp(r.predict(Z[m])))); return s
    def ev(s,X): Z=(T(X)-s.mu)/s.sd; return 1/(1+np.exp(-(s.b0+Z@s.b))),np.exp(s.g0+Z@s.g)*s.smear*UNIT
class Trees:
    def fit(s,X,y,a):
        m=y==1; s.p=lgb.LGBMClassifier(n_estimators=250,min_child_samples=300,**KW).fit(X,y); s.q=lgb.LGBMRegressor(n_estimators=200,min_child_samples=40,**KW).fit(X[m],np.log(a[m]/UNIT))
        s.smear=float(np.mean(a[m]/UNIT)/np.mean(np.exp(s.q.predict(X[m])))); return s
    def ev(s,X): return s.p.predict_proba(X)[:,1],np.exp(s.q.predict(X))*s.smear*UNIT
def cells(score_cols,bins=5):   # classic RFM: average gift per person in each cell of the learning file
    ed=[np.unique(np.quantile(X[c],np.linspace(0,1,bins+1)[1:-1])) for c in score_cols]
    k=lambda D: sum(np.digitize(D[c],e)*10**i for i,(c,e) in enumerate(zip(score_cols,ed)))
    t=pd.Series(a).groupby(np.asarray(k(X))).mean(); return pd.Series(np.asarray(k(XV))).map(t).fillna(a.mean()).values
res={'unit':UNIT,'cv':{}}
for nm,C in (('simple',Simple),('trees',Trees)):
    oof=np.zeros((len(y),2))
    for tr,te in StratifiedKFold(5,shuffle=True,random_state=SEED).split(X,y): oof[te]=np.stack(C().fit(X.iloc[tr],y[tr],a[tr]).ev(X.iloc[te]),1)
    e=oof.prod(1); o=np.argsort(-e,kind='stable'); res['cv'][nm]={'auc':roc_auc_score(y,oof[:,0]),'net_at_letter_cost':float((a[e>COST]-COST).sum()),'gifts_top15pct':float(a[o[:int(.15*len(a))]].sum())}
m=Simple().fit(X,y,a); p,q=m.ev(XV); e=p*q; et=np.prod(Trees().fit(X,y,a).ev(XV),axis=0)
S={'Postpaws':e,'Postpaws, aiming for most givers':p,'Boosted trees, same facts':et,'RFM cells (recency, frequency, last gift)':cells(['rec','n24','last']),'Last gift x number of gifts, 5 x 5 cells':cells(['last','n']),'Biggest last gift first':XV['last'].values,'Most recent first':-XV.rec.values.astype(float),'Most gifts first':XV.n.values.astype(float)}
rng=np.random.default_rng(SEED); jit=rng.random(len(g)); order={k:np.lexsort((jit,-v)) for k,v in S.items()}
W=rng.poisson(1,(600,len(g))).astype(np.int8)
res['test']={'n':len(g),'givers':int(yv.sum()),'gifts':float(g.sum()),'auc':roc_auc_score(yv,p),'capacity':{}}
for f in (.05,.15,.30):
    k=int(f*len(g)); mask={n:np.isin(np.arange(len(g)),o[:k]) for n,o in order.items()}; r={}
    for n,w in mask.items():
        d=g*(mask['Postpaws'].astype(float)-w); z=W@d; r[n]={'gifts':float(g[w].sum()),'givers':int(yv[w].sum()),'lead_ci95':[float(v) for v in np.percentile(z,[2.5,97.5])],
              'givers_lead_ci95':[float(v) for v in np.percentile(W@(yv*(mask['Postpaws, aiming for most givers'].astype(float)-w)),[2.5,97.5])]}
    r['Anyone, at random']={'gifts':float(g.sum()*f),'givers':int(yv.sum()*f)}; res['test']['capacity'][str(f)]=r
s=e>COST; res['test']['letter']={'net_model':float((g[s]-COST).sum()),'net_all':float((g-COST).sum()),'net_trees':float((g[et>COST]-COST).sum()),'share':float(s.mean())}
res['test']['cost_sweep']={str(c):{'model':float((g[e>c]-c).sum()),'everyone':float((g-c).sum()),'share':float((e>c).mean())} for c in (0,.1,.3,.5,.68,1.)}
b=pd.qcut(e,10,labels=False); res['calibration_value']=[[float(e[b==i].mean()),float(g[b==i].mean())] for i in range(10)]
w=(XV.rec<=12).values; res['recent_slice']={'n':int(w.sum()),'predicted':float(p[w].mean()),'actual':float(yv[w].mean())}
d=yv==1; res['amount_mae']={'model':float(np.abs(q[d]/m.smear-g[d]).mean()),'last gift':float(np.abs(V.LASTGIFT[d]-g[d]).mean())}
res['small_lists']={}
for n,k in ((260,40),(1000,150),(5000,750)):
    J=rng.integers(0,len(g),(3000,n)); pick=lambda v: np.take_along_axis(g[J],np.argsort(-(v[J]+1e-9*jit[J]),1)[:,:k],1).sum(1)
    A,L1=pick(e),pick(XV['last'].values); R1=g[J][:,:k].sum(1); res['small_lists'][n]={'send':k,'mean_model':float(A.mean()),'mean_last_gift':float(L1.mean()),'mean_random':float(R1.mean()),'beats_random':float((A>R1).mean()),'beats_last_gift':float((A>L1).mean()),'ties_last_gift':float((A==L1).mean())}
r6=lambda v:[round(float(x),6) for x in v]
json.dump({'feats':FEATS,'log':LOG,'mu':r6(m.mu),'sd':r6(m.sd),'p':r6(m.b),'p0':float(m.b0),'q':r6(m.g),'q0':float(m.g0),'smear':m.smear,'range':{'rec':[float(X.rec.min()),float(X.rec.max())]}},open(OUT+'/model.json','w'))
i=np.arange(0,len(g),1900); json.dump([{'x':XV.iloc[j].tolist(),'p':float(p[j]),'q':float(q[j]/UNIT)} for j in i],open(OUT+'/parity.json','w'))
json.dump(res,open(OUT+'/results.json','w'),indent=1); print(json.dumps(res,indent=1))
