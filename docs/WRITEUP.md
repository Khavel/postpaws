# Postpaws: follow a rescue animal, get its postcards

**Subtitle:** Follow an animal for free and hear how it is doing. Nobody is asked for money more than once in 60 days, by all rescuers together.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/857E6veI7Ng)

## The problem

Mei, an invented example, finds Bobby, a rescued dog, on a listing. She can't adopt him. Today she can give once or close the page.

With Postpaws she presses **Follow Bobby, free**. When his rescuer writes an update, Mei gets a postcard from him. Weeks later Bobby needs one more month of treatment. His card says what it costs, and a pet shop doubles her gift. When he is adopted, she picks who to follow next.

## What it does

**Following an animal**

1. **Follow.** A visitor leaves an email address and picks English, Malay or Chinese. A tick box lets other animals write too.
2. **One update reaches everyone** as a postcard, with the rescuer's photo or a drawing.
3. **A need goes out in waves.** Everyone gets the news, and a few are asked for money. Five days later a few more are asked, only if money is still missing. Once an animal's own followers run out, the waves go on to people who ticked the box.
4. **A sponsor can double gifts,** up to a cap or until the need is met. Then the request closes, and the sponsor gets a page showing what its money did.
5. **Adoption** closes requests and monthly gifts, with one last card and a choice of the next animal.

**Already have past donors?** Open a spreadsheet of gifts. A second model picks who to write to this week.

Both share one limit and one stop button, so five rescuers can't ask Mei in the same week, as long as they reach her at the same address or number. News that asks for money is refused.

To try it, open the [rescuer's page](https://postpaws.ceja-pontejos.workers.dev/rescue.html), where Bobby already has 160 made-up followers. Follow him on the phone beside the form, send news and then a need, and press "Jump 5 days ahead" to watch the waves.

## Model 1: who to ask, and when to stop

Everyone who is asked is then left alone for 60 days, so asking too many wastes them. Postpaws learns a reply rate and a typical gift from earlier requests. It asks some people, waits five days, counts, and asks more only while money is missing. While few have given, it asks fewer, by a margin of 1 + 4/√givers: too few can be mended in five days, too many can't.

We tested it on real answers: KDD Cup 1998, 191,779 lapsed donors to a US charity, all sent one letter. Rates, wave sizes and the margin came from the learning half. From the contest's own holdout we took 20,000 people and 60 days. Needs come in day by day and draw on the same people, and nobody is asked twice. Needs paid for:

| | $200 | $1,000 | First guess too low | Too high | Second charity | Few answers | Worst, against the best rule |
|---|---|---|---|---|---|---|---|
| Needs that came | 99 | 20 | 99 | 99 | 114 | 12 | |
| Cost ÷ average gift per letter, topped up | 55.6 | 12.4 | 10.7 | 14.2 | 50.9 | 0.2 | 3% |
| Waves of 100 | 51.8 | 0 | 51.3 | 52.4 | 52.9 | 0 | 0% |
| Waves of 300 | 41.7 | 10.2 | 41.4 | 41.5 | 43.3 | 3.2 | 49% |
| Postpaws without its margin | 55.7 | 12.4 | 17.7 | 54.9 | 54.0 | 6.5 | 32% |
| **Postpaws** | **54.8** | **12.7** | **55.2** | **55.4** | **52.1** | **6.3** | **89%** |

**Every simple rule breaks somewhere. Postpaws never falls below 89% of the best one,** also counting a simulated year at three reply rates. A new platform needs that, because nobody knows its rate. Where the rate is known, a topped-up simple sum does as well, and in our central case below the sensible rules are level. A Bayesian model did no better (88%), so we ship the simpler one. We assumed 80% of gifts arrive before the next wave. With 50% the worst is still 89%.

**One animal rarely has enough followers.** With 200 each, asking only its own pays for 11 of the 99 needs. If half the people let other animals write, 37 are paid for.

## Model 2: which past donors to write to

From 12 facts any gift list holds, a logistic regression estimates who will give and a linear regression how much. On the same holdout, writing to the top 15% reaches:

| Who is written to first | Money | People who gave |
|---|---|---|
| **Postpaws, most money** | **$19,042** | 710 |
| **Postpaws, most people** | $10,721 | **1,260** |
| Last gift ÷ months since it | $17,809 | 598 |
| Most gifts in the last 2 years | $11,394 | 1,182 |
| Random | $11,413 | 730 |

The two simple rules were the best of nine on the learning data. Postpaws raised **7% more money** (95% interval $214 to $2,237) or found **7% more givers** (26 to 129). Against whichever rule did best on the test itself, the leads are 5% and 3% and could be chance.

**At the second charity the lead went away.** The model reached 3.3 times a random pick, but "biggest gift first" beat it by 13%. Trained on that charity's own donors, it only drew level.

**The sponsor has better evidence.** In that mailing, a random part heard about a sponsor, and 23% more of them gave (8% to 41%). Money per letter rose 19%, perhaps by chance.

## Why 60 days

No public data follows followers, so we simulated 6,000 worlds. Counting only money, asking with every update usually wins (95% of the best possible, against 79%). Where people tire fast it loses (82% against 90%), and 53% still follow after two years, against 77%. **Sixty days is our choice for the follower, not the best earner.**

One follower in five, drawn at random, is never asked but can still give. The gap shows what asking really brings.

## Who pays, and how much

Followers, past donors and sponsors pay. The money would go straight to PetFinder.my, the shelter or the rescuer through DuitNow QR or a card provider. Postpaws never holds it.

Nobody knows yet how often followers give, so we ran a year at every rate we could find: 20,000 followers, 200 per animal, half open to other animals, gifts of RM 25 and needs of RM 240. People leave as they go, and the sponsor never runs out.

| Give each time they are asked | Given in a year | Needs fully paid | With a sponsor doubling |
|---|---|---|---|
| 0.06% (emails to large US lists) | RM 607 | 1 | 3 |
| **0.35% (past donors, Danish charity, email): our central case** | **RM 3,927** | **13** | **27** |
| 0.65% (same charity, two years later) | RM 7,745 | 26 | 55 |
| 1.8% (second US charity, one letter) | RM 25,137 | 82 | 183 |

In the central case a quarter of the money sits in needs not yet complete. It still goes to the animal. One RM 240 need a year takes about 1,600 followers, so this suits a platform with many visitors, not one shelter.

**Cost:** one small Cloudflare Worker and a database, with no paid AI calls. We estimate **RM 0 a month per 1,000 active users** on the free plan, plus US$4 **a year** for email (Amazon SES, a postcard every two weeks). Those 1,000 users would give about RM 200 a year in the central case. For all 20,000, server and email cost about US$140 a year, roughly RM 600.

## What is simulated, and what we don't know

**Simulated:** payments, sponsors, donors, animals, shelters. **Real:** both models, the shared limit, the matching sums, answers and stops.

- How many followers will ever give decides whether this works. Our donors were American and answered letters. No shelter has used Postpaws yet.
- Email is built (confirmation link, one-press unsubscribe, hourly sending) but no Amazon account is connected. Test postcards arrive on a page, with a mailbox showing the exact emails. Real animals can't be followed until a sending account is added.

## Safeguards

- One stop is heard by every rescuer in the group.
- An address is kept only once confirmed, encrypted, and deleted after a stop. A rescuer sees how many follow, not who.
- Gifts can't exceed what the need still lacks, even when several arrive at once. If the money never comes, the rescuer takes it back and the request opens again. A real payment provider would confirm it.
- A donor list is read on the shelter's device and never uploaded.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Second charity: Dean Karlan and John A. List, "Does Price Matter in Charitable Giving?", American Economic Review, 2007; the notebook downloads the public file and we don't redistribute it. Reply rates: Damgaard and Gravert, Aarhus working paper 2016-03; M+R Benchmarks 2025. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Made with AI assistance (Claude; synthetic voice: ElevenLabs) and reviewed by the entrant.
