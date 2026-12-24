"""Turns train.py into the public Kaggle notebook, so the notebook and the site can never disagree."""
import nbformat as nb,re,os
H=os.path.dirname(os.path.abspath(__file__)); s=open(H+'/train.py').read(); md,code=nb.v4.new_markdown_cell,nb.v4.new_code_cell
s=s[s.index('import json,sys'):]; s=re.sub(r"D=sys\.argv\[1\].*?OUT=sys\.argv\[2\];","OUT='.';",s,flags=re.S)
cuts=['L=pd.read_csv','X,XV=F(L),F(V)','res={\'unit\'','m=Simple().fit(X,y,a); p,q=m.ev(XV)','b=pd.qcut(e,10','r6=lambda'] ; idx=[0]+[s.index(c) for c in cuts]+[len(s)]; part=[s[a:b].strip() for a,b in zip(idx,idx[1:])]
part[-1]=part[-1].replace("print(json.dumps(res,indent=1))","print(open('model.json').read()[:700])")
second=open(H+'/second.py').read(); second=second[second.index('import json'):].replace("D = sys.argv[1]; OUT = pathlib.Path(__file__).with_name('second.json')","OUT = pathlib.Path('second.json')")
enough=open(H+'/enough.py').read(); enough=enough[enough.index('import json'):].replace('import second as S','import types; S = types.SimpleNamespace(**{k: globals()[k] for k in ("L", "month", "model", "facts", "last", "now", "y", "a", "N")})').replace(', sys.argv[1]',', "kdd98"').replace("pathlib.Path(__file__).with_name('enough.json')","pathlib.Path('enough.json')"); assert 'S = types' in enough and 'argv' not in enough
timing=open(H+'/timing.py').read(); timing=timing[timing.index('import json'):].replace("pathlib.Path(__file__).with_name('timing.json')","pathlib.Path('timing.json')").replace("if __name__ == '__main__': print(json.dumps(main(), indent=1))","out = main(); display(pd.DataFrame({(w, k): {r: v.get(k) for r, v in out[w].items()} for w in ('new worlds', 'harsher worlds') for k in ('share_of_best', 'worst_tenth', 'still_following')})); print({k: v for k, v in out.items() if 'worlds' not in k or k.startswith('chosen')})")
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
md("## 6. Export to the browser"),code(part[6]),
md("""## 7. Another charity: choosing holds up, our lead does not
A second charity wrote to 50,083 past donors in 2005 (Dean Karlan and John A. List, *Does Price Matter in Charitable Giving?*, American Economic Review, 2007). Five of the twelve facts exist in both files, so we fit those five on KDD Cup 1998 and carry the model over untouched.

The same mailing was a randomised trial of a sponsor who matches every gift, so it also shows what a sponsor adds. The authors published the data under CC0 (Harvard Dataverse, https://doi.org/10.7910/DVN/27853). We download a copy kept for teaching. We compared it with the published file: the same 50,083 people, and the same values in every column both share."""),
code(second),
md("""**What it says.** Writing to the 15% the carried-over model picks would have reached 3.3 times what a random pick does. But the plain rule *biggest gift first* reaches more (the interval is entirely on its side), and *most gifts a year first* finds more givers. Retrained on this charity's own donors, the model only draws level. So: choosing matters a lot, our model is one good way to choose, and a new place needs its own data before anyone trusts it over a simple rule.

**The sponsor.** With a sponsor, 23% more people gave (95% interval 8% to 41%). Money per letter rose 19%, just short of conclusive. This is why Postpaws lets a named sponsor double gifts."""),
md("""## 8. How many people should one request go to?
This is the model in the main part of Postpaws. A request for RM 200 does not need every follower, and everyone who is asked is then left alone for 60 days. So the app asks in waves: some people first, five days of waiting, and more people only while money is still missing.

It learns two numbers from earlier waves: the reply rate (people who gave over people asked) and the typical gift. Both start from a guess worth one giver. A wave is 0.7, 0.7, 1 and then 1.5 times what should pay for the rest. **Two cautions, because too few can be mended in five days and too many can't.** The wave is divided by 1 + 2/√givers. And it goes to no more than 400 people for each giver so far, plus one: 400 while nobody has given, 800 after one gift. The sizes, the 2 and the 400 were chosen on the learning file, from first guesses between 0.2% and 10% (`tuning`).

**The test** follows a calendar. 20,000 people, 60 days, needs that come in during the first 45, a quarter more of them than everyone could pay for. All open needs send their waves from the same pool, nobody is asked twice, and only waves at least five days old teach the rate.

**An assumption.** The files do not say how fast people answered. We try two cases: 80% or 50% of the gifts still to come arrive before the next wave."""),
code(enough),
md("""**What it says.** `calendar` and `year_rules` hold the needs paid for. Every rule that needs a rate starts from the same guess as Postpaws.

On familiar ground Postpaws is no better than the simple sum (cost divided by the average gift per letter) topped up every five days: both pay for about 55 of 99 needs. That sum never learns. It pays for 4 or 15 needs instead of about 55 when the first guess is far too low or too high, and for almost none where people answer as rarely as to an email. Waves of 100 never pay for a $1,000 need, although they win when many people answer.

**So compare each rule with the best one in every column.** In its worst column Postpaws still pays for 89% of what the best rule there does. The next best are a learned average with a ceiling of 500 people (72%) and waves of 50 that double (69%). In our central case, a year at 0.35%, the sensible rules are level (12 to 14 needs) and the differences could be chance.

**Where it does not hold.** We left one column out of those percentages: a year at 0.06%. There no rule pays for two needs. Postpaws pays for 1.1 and asking everyone for 1.8.

**Do we need something cleverer?** We built a Bayesian model of the rate, with a wide prior and a likelihood that knows a paid need closes early. It does no better than the average with its caution (86% in its worst column), so the app uses the average. **The caution does matter.** Without it, a first guess that is far too low makes the app ask far too many people at once, and it pays for 12 needs against 54. An earlier version had only the first caution and paid for 35 there, which a reviewer found and the ceiling mended.

When only half of the gifts arrive in time every rule that waits loses. Postpaws' worst column falls to 78%, a year at 1.8% (`year_rules_slow`). The next best rule gets 75%.

**One animal rarely has enough followers.** `herds` gives each person one animal to follow. With 200 followers each, an animal that can only ask its own pays for 11 of 99 needs. If half the people let other animals write to them, 37 are paid for. This is why the app asks for that permission.

**A year in ringgit** (`year`) runs the same rules with needs of RM 240, gifts of RM 25, people leaving, and needs that stay open until they are paid for. At 0.35%, our central case, 20,000 followers pay for about 13 needs a year if half let other animals write, and 25 with a sponsor who doubles every gift and never runs out. If animals can only ask their own 200 followers, almost none is completed. Size matters a lot (`year_sizes`): 1,000 followers finish 0.1 needs a year, 5,000 finish 2.4. With 100,000 (`platform`) it is 63 needs, or 115 with the sponsor. More needs come in than the money can cover, on purpose, because that is where choosing matters: 44 come in for the 13 that are paid for, and 213 for the 63.

**When a need cannot wait** the app asks once, with a margin for luck. `one_need` shows that this covers the need 79 to 80 times in 100, against an aim of 80. The simple sum covers 43 to 46 in 100.

Ranking people with the donor model needs far fewer of them for one $1,000 need, but its margin is badly calibrated (it covers 99 in 100 when it aims for 80), and followers have no giving history to rank. So the app draws at random, and nobody is asked more because they gave before.

**Limits.** The needs that come in a year grow with the reply rate, a quarter more than people could pay for. These were past donors answering letters, not followers. All needs here have the same size, and people answer independently of each other."""),
md("""## 9. How often may a follower be asked?
No public data set we know of records following, news, requests and gifts together. So this part is a **simulation**, and it does not say how much following would raise. It asks which rule holds up when the unknowns are left wide open, with ranges tied to published field experiments where there are any."""),
code(timing),
md("""**What it says.** If money were all that counted, asking with every update would usually win: 95% of the best possible in the first set of worlds and 82% in the harsher ones. It also drives away about half the followers in the harsher worlds. Sixty days gives 79% and 90% and keeps more people. So 60 days is a choice for the followers, not the best earner, and the step that picks a rule on money alone picks "every update".

Learning the gap from a platform's own followers does well in both (about 93%), but needs tens of thousands of them. The app does not learn it yet. It never asks one follower in five, which is what a platform needs to measure whether asking pays. How many followers that takes ranges from about 5,000 to several hundred thousand, depending on the unknowns.

An earlier version of this table charged 15 times too much for email and let a request bring less than no request at all. Both are fixed here.""")]
n=nb.v4.new_notebook(cells=C,metadata={'kernelspec':{'name':'python3','display_name':'Python 3','language':'python'}}); nb.write(n,H+'/../notebook/postpaws.ipynb')
