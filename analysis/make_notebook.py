"""Turns train.py into the public Kaggle notebook, so the notebook and the site can never disagree."""
import nbformat as nb,re,os
H=os.path.dirname(os.path.abspath(__file__)); s=open(H+'/train.py').read(); md,code=nb.v4.new_markdown_cell,nb.v4.new_code_cell
s=s[s.index('import json,sys'):]; s=re.sub(r"D=sys\.argv\[1\].*?OUT=sys\.argv\[2\];","OUT='.';",s,flags=re.S)
cuts=['L=pd.read_csv','X,XV=F(L),F(V)','res={\'unit\'','m=Simple().fit(X,y,a); p,q=m.ev(XV)','b=pd.qcut(e,10','r6=lambda'] ; idx=[0]+[s.index(c) for c in cuts]+[len(s)]; part=[s[a:b].strip() for a,b in zip(idx,idx[1:])]
part[-1]=part[-1].replace("print(json.dumps(res,indent=1))","print(open('model.json').read()[:700])")
C=[md("""# Postpaws: who should a shelter write to?
Shelters have more past donors than time, and donors have limited patience. This notebook trains and tests the model behind **Postpaws**, which decides who gets a postcard this week.

**What is new here:** the model is tested on *real donation outcomes*, not on adoption speed or on made-up donors.

**Data:** KDD Cup 1998 (Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, https://doi.org/10.24432/C5401H). A national charity wrote to 191,779 lapsed donors in 1997 and recorded who gave and how much. The original contest's own test file is our holdout. Turn on Internet in the notebook settings; the first cell downloads the data (140 MB)."""),
code("""import os,io,zipfile,urllib.request
D='kdd98/'
if not os.path.exists(D+'cup98LRN.txt'):
    os.makedirs(D,exist_ok=True)
    z=zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://archive.ics.uci.edu/static/public/129/kdd+cup+1998+data.zip').read()))
    for n in ('cup98lrn.zip','cup98val.zip'): zipfile.ZipFile(io.BytesIO(z.read('epsilon_mirror/'+n))).extractall(D)
    open(D+'valtargt.txt','wb').write(z.read('epsilon_mirror/valtargt.txt'))
print(sorted(os.listdir(D)))"""),
code(part[0]),md("## 1. Twelve facts any gift list holds\nOnly names, dates and amounts are needed. The original file has 481 columns; we ignore age, income and postcode because a small shelter has none of them and should not need them. Amounts are divided by the typical last gift, so the model does not care about currency. Gift dates after the mailing are never used."),code(part[1]),
md("## 2. Two models and the usual fundraising rules\n`Simple` is a logistic regression (will they give?) times a linear regression (how much?). `Trees` is LightGBM on the same facts. `cells` is the classic fundraiser's method: sort people into groups and rank the groups by past results."),code(part[2]),
md("## 3. Cross-validation on the learning file\nBoth models and nine simple rules are compared before the holdout is opened. The best rule here, for money and for givers, is the one we hold ourselves to on the holdout: picking the weakest rival afterwards would flatter us."),code(part[3]+"\nprint('best rule on the learning file:',res['chosen'])\ndisplay(pd.DataFrame({k:res['cv'][k] for k in ('simple','trees')}).round(3)); pd.DataFrame(res['cv']['rules_top15pct']).T.round(0).sort_values('gifts',ascending=False)"),
md("## 4. Holdout: 96,367 donors never seen\nThe question a shelter faces is: *I can write to only some of these people. Whom?* So we rank everyone, take the top 5, 15 or 30%, and add up what those people really gave. Intervals come from 600 bootstrap draws and do not include retraining."),
code(part[4]+"\npd.concat({f'top {float(f):.0%}':pd.DataFrame(c).T for f,c in res['test']['capacity'].items()}).assign(gifts=lambda d:d.gifts.astype(float).round())"),
code("""import matplotlib.pyplot as plt
names=['Postpaws','Biggest last gift first','RFM cells (recency, frequency, last gift)','Anyone, at random']; k=np.linspace(.02,1,50); fig,ax=plt.subplots(figsize=(8,4.5))
for n,c in zip(names,['#b92d24','#24508c','#23694f','#8b9bb0']):
    v=k if n not in order else [g[order[n][:int(f*len(g))]].sum()/g.sum() for f in k]
    ax.plot(k*100,np.array(v)*100,color=c,label=n)
ax.set(xlabel='% of donors written to',ylabel='% of all gift money reached',title='Choosing helps most when time is short'); ax.legend(frameon=False); ax.spines[['top','right']].set_visible(False); plt.show()"""),
md("**Money and givers pull apart.** Ranking by expected gift brings the most money, but from no more people than a random pick would. Ranking by the chance of any gift ('aiming for most givers') brings far more givers than random and much less money. The app lets the shelter choose.\n\n**How big is the lead?** Against the rule chosen on the learning file it is about 7% more money, or 7% more givers. The toughest rules on the holdout come closer: 5% on money, and 3% on givers, which is within chance. An earlier version of this notebook compared givers only with untrained rules and claimed 28%. That was too kind to us.\n\nThe trees come out slightly ahead, but the gap is within chance, so the app ships the simple one: 24 weights, a few hundred bytes, and every score can be explained. At a letter cost of $0.68 the simple model nets more than writing to everyone, but **when messages are free, writing to everyone brings in the most**. The model earns its place only when time or donors' patience is limited."),
md("## 5. Where it is weak"),code(part[5]+"\nprint('value, predicted vs real, by tenth:'); print(np.round(res['calibration_value'],2)); print('gave within the last year:',res['recent_slice']); print('average error on gift size:',res['amount_mae']); print('donors with a single gift:',res['one_gift']); pd.DataFrame(res['small_lists']).T.round(3)"),
md("""* **Gift size:** a person's last gift predicts the next one better than the model does, so the app suggests an amount near the last gift.
* **Small lists:** with 260 donors and 40 cards the model earns more on average but often ties or loses to a simple rule. It pays off on large lists, which is why it belongs inside a platform.
* **People with one gift:** the model can hardly tell them apart. Most donors in this data had given several times; a small rescuer's list may not look like that.
* **Cause:** everyone in this data was written to. It shows who gives when asked, not who gives *because* they were asked. The app leaves one in ten of each batch alone so that can be measured.
* **Place and time:** American donors, letters, 1997. Reply rates in Malaysia must be learned from Malaysian replies, and the app does that."""),
md("## 6. Export to the browser"),code(part[6])]
n=nb.v4.new_notebook(cells=C,metadata={'kernelspec':{'name':'python3','display_name':'Python 3','language':'python'}}); nb.write(n,H+'/../notebook/postpaws.ipynb')
