# Postpaws: follow a rescue animal, get its postcards

**Subtitle:** Visitors follow an animal for free and hear how it is doing. Now and then it asks for help, but nobody is asked more than once in 60 days, by all rescuers together.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/857E6veI7Ng)

## The problem

An invented example. Mei finds Bobby, a rescued dog, on a listing. She can't adopt him, but she would like to know how he gets on. Today she can give once or close the page.

With Postpaws she presses **Follow Bobby, free**. When his rescuer writes an update, Mei gets a postcard from him. Weeks later Bobby needs one more month of treatment. His card says what it costs, and a pet shop doubles what she gives. When he is adopted she gets the good news and picks who to follow next.

Mei may follow five animals from five rescuers. Without a shared limit, all five could ask her in the same week.

## What it does

**Starting from zero: followers**

1. **Follow.** A visitor leaves an email address and picks English, Malay or Chinese.
2. **One update reaches everyone.** The rescuer writes a sentence or two. Postpaws makes a postcard for each follower.
3. **A need goes only to some.** The rescuer says what it is for and what it costs. Postpaws decides who is asked: people who have had a postcard before, and whom no rescuer has asked in 60 days. Everyone else gets the news alone. People who gave to this animal before are offered amounts around that gift.
4. **A sponsor can double gifts,** up to a cap or until the need is met. Then the request closes.
5. **Adoption** closes requests and monthly gifts, with one last card and a choice of the next animal.

**Already have past donors?** Open a spreadsheet of gifts. A model picks who to write to this week, up to the number the shelter has time for. The cards go by WhatsApp or as a file for a mailing tool.

Both share one limit, one stop button and the same cards. If two rescuers press Send together, one request goes out. For now it is first come, first served. PetFinder.my said in the competition forum that it already writes to past donors, and it has the visitors. So it could be the first user of both.

To try it, open the [rescuer's page](https://postpaws.ceja-pontejos.workers.dev/rescue.html), follow Bobby on the phone beside it, and send an update.

## The model, tested on real gifts

KDD Cup 1998 has 191,779 lapsed donors to a US charity, all sent a letter in 1997, and what each gave. From 12 facts any gift list holds, a logistic regression estimates whether someone will give and a linear regression how much. On the contest's own holdout of 96,367 donors, writing to the top 15% would have reached:

| Who is written to first | Money | People who gave |
|---|---|---|
| **Postpaws, most money** | **$19,042** | 710 |
| **Postpaws, most people** | $10,721 | **1,260** |
| Last gift ÷ months since it | $17,809 | 598 |
| Most gifts in the last 2 years | $11,394 | 1,182 |
| Random | $11,413 | 730 |

The last two rules before random were the best of nine, picked on the learning data only. Aiming for money raised **7% more** than its rule (95% interval: $214 to $2,237), from slightly fewer people than a random pick. Aiming for people found **7% more givers** (26 to 129), with smaller gifts. Against whichever rule did best on the test itself, the leads shrink to 5% and 3% and could be chance. Boosted trees did no better, so 24 weights run in the browser.

**Then we tried a second charity, and the lead went away.** We carried a five-fact version, untouched, to 50,083 donors written to in 2005 (Karlan and List, 2007). It reached 3.3 times the money of a random pick, but "biggest gift first" beat it by 13% on money, and "most gifts a year" found 447 givers to its 389. Retrained on that charity's donors, it only drew level. Choosing matters, but a new place needs its own data. The app corrects its reply rate from each shelter's own finished rounds.

**The sponsor has better evidence.** In that same mailing, chance decided who heard about a sponsor. With one, 23% more people gave (8% to 41%). Money per letter rose 19%, just short of conclusive.

## How often to ask

We know of no public data on followers and their gifts. So we simulated 6,000 worlds, with the unknowns wide open and tied to field experiments where we could. This compares rules. It doesn't predict income.

| Asked for money | Money, ordinary worlds | Money, people tire fast | Still following |
|---|---|---|---|
| With every update | 95% | 82% | 75% / 53% |
| Every 60 days | 79% | 90% | 85% / 77% |
| Every 90 days | 76% | 90% | 87% / 81% |
| Gap learned from 50,000 followers | 93% | 93% | |

*Money: average share of what the best rule in each world raises over two years.*

If money were all that counted, asking every time would usually win. It also loses half the followers when people tire. **Sixty days is our choice for the follower, not the best earner.** Learning the gap would do better and isn't built yet.

To make it measurable, **one follower in five, drawn at random, is never asked by anyone,** but can still give. The gap between the groups shows what asking really brings. That takes thousands of followers, perhaps hundreds of thousands: a platform's job.

## What we don't know

- **How many followers will ever give.** This decides whether following works.
- **Whether it works in Malaysia.** Our donors were American and answered letters. No shelter has used Postpaws yet.
- **Whether the card causes the gift.** Everyone in the 1997 data got a letter. With past donors, lists of 100 or more also leave one person in ten alone each week, to compare.

## How the money arrives

Followers, past donors and sponsors pay. The money would go straight to PetFinder.my, the shelter or the rescuer through DuitNow QR or a card provider. Postpaws never holds it.

**Simulated:** payments, sponsors, donors, animals and shelters. In the demo, followers' postcards arrive on a page, because email sending is not connected. **Real:** the model, the shared limit, who gets asked, the matching sums, answers and stops.

## Cost against funds raised

Scoring runs on the shelter's device. The rest is one small Cloudflare Worker and a database, inside the free plan: **RM 0 a month per 1,000 active users** by our estimate, then from US$5 a month. There are no paid AI calls. Sending 1,000 followers a postcard every two weeks costs about US$4 **a year** at Amazon SES prices. One RM 25 gift pays for that.

What 1,000 followers could give in a year if nobody leaves: six requests to the four in five who can be asked, after a 2% fee, before any sponsor:

| Give each time they are asked | Money |
|---|---|
| 0.06% (large US email lists, M+R Benchmarks) | RM 71 |
| 0.35% (past donors of a Danish charity) | RM 412 |
| 0.65% (same charity, two years later) | RM 764 |

These are small sums. Following pays for a platform with many visitors, not for one shelter. The [evidence page](https://postpaws.ceja-pontejos.workers.dev/evidence.html) has a calculator for that. The RM 25 gift and the fee are assumptions.

For past donors, every 1,000 written to would bring about RM 1,470 at the 5% reply rate of our test data and a RM 30 gift. Some of them would have given anyway.

## Safeguards

- One stop is heard by every rescuer in the group, for news and requests.
- The server stores a keyed hash of an address, never the address. A rescuer sees how many follow, not who.
- Real animals can't be followed yet. Anyone could type someone else's address, so real use needs a confirmation email first.
- A donor list is read on the shelter's device and never uploaded.
- With past donors, a gift is only a claim until the shelter confirms the money. Followers' gifts still need that step.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Second charity: Dean Karlan and John A. List, "Does Price Matter in Charitable Giving?", American Economic Review, 2007; the notebook downloads the public file and we don't redistribute it. Reply rates: Damgaard and Gravert, Aarhus working paper 2016-03. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Code, text and video used AI assistance (Claude; synthetic voice: ElevenLabs) and were reviewed by the entrant.
