# Postpaws: follow a rescue animal, get its postcards

**Subtitle:** Follow an animal for free and hear how it is doing. Nobody is asked for money more than once in 60 days, by all rescuers together.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/857E6veI7Ng)

## The problem

An invented example. Mei finds Bobby, a rescued dog, on a listing. She can't adopt him, but she would like to know how he gets on. Today she can give once or close the page.

With Postpaws she presses **Follow Bobby, free**. When his rescuer writes an update, Mei gets a postcard from him. Weeks later Bobby needs one more month of treatment. His card says what it costs, and a pet shop doubles what she gives. When he is adopted she gets the good news and picks who to follow next.

Mei may follow five animals from five rescuers. Without a shared limit, all five could ask her in the same week.

## What it does

**Following an animal**

1. **Follow.** A visitor leaves an email address and picks English, Malay or Chinese.
2. **One update reaches everyone** as a postcard, with the rescuer's photo or a drawing.
3. **A need goes to as many people as it takes.** The rescuer says what it is for and what it costs. Postpaws works out how many followers to ask. The rest get the news alone and stay free for the next animal.
4. **A sponsor can double gifts,** up to a cap or until the need is met. Then the request closes, and the sponsor gets a page showing what its money did.
5. **Adoption** closes requests and monthly gifts, with one last card and a choice of the next animal.

**Already have past donors?** Open a spreadsheet of gifts. A second model picks who to write to this week.

Both share one limit and one stop button. PetFinder.my said in the competition forum that it already writes to past donors, and it has the visitors, so it could use both.

To try it, open the [rescuer's page](https://postpaws.ceja-pontejos.workers.dev/rescue.html), follow Bobby on the phone beside it, add made-up followers, and send news and then a need. "Jump 60 days ahead" shows how the next request learns from the last.

## Model 1: how many people to ask

Everyone who is asked is then left alone for 60 days, so asking too many wastes them and asking too few leaves the animal short. Postpaws learns one reply rate and one typical gift from earlier requests (Poisson givers, a Bayesian rate). It asks the fewest people that should cover the need 8 times in 10. The less it knows, the more it asks.

We tested it on real answers: KDD Cup 1998, 191,779 lapsed donors to a US charity, all sent a letter in 1997. The rate came from the learning half. On the 96,367 donors of the contest's own holdout:

| A $200 need | Covered | People asked |
|---|---|---|
| Cost ÷ average gift per letter | 46% | 253 |
| **Postpaws (aim: 80%)** | **79%** | 341 |

Needs of $50 and $1,000 gave 80% and 79%. Now take 20,000 of those donors and one 60-day period, with $200 needs arriving one after another. If the first need asks everyone, one is covered. The simple sum covers 36 and leaves 44 short. **Postpaws covers 46 and leaves 13 short.**

**A trap we fell into.** A paid request closes, so its givers are fewer than would have given. Counted as finished, closed requests drag the rate down until every request asks everyone. The model now treats them as "at least this many".

**A second charity** (Karlan and List, 2007: 50,083 donors) gave less than half as often and almost three times as much. Starting from a rate far too high or too low, the app moved to 407 or 468 people per $200 need, where 361 would do if the rate were known.

Ranking people by our donor model did *not* cover more needs, so followers are drawn at random. That is simpler, and nobody is asked more for having given.

## Model 2: which past donors to write to

From 12 facts any gift list holds, a logistic regression estimates whether someone will give and a linear regression how much. On the same holdout, writing to the top 15% would have reached:

| Who is written to first | Money | People who gave |
|---|---|---|
| **Postpaws, most money** | **$19,042** | 710 |
| **Postpaws, most people** | $10,721 | **1,260** |
| Last gift ÷ months since it | $17,809 | 598 |
| Most gifts in the last 2 years | $11,394 | 1,182 |
| Random | $11,413 | 730 |

The two simple rules were the best of nine on the learning data. Postpaws raised **7% more money** (95% interval $214 to $2,237) or found **7% more givers** (26 to 129). Against whichever rule did best on the test itself, the leads are 5% and 3% and could be chance. Boosted trees did no better.

**At the second charity the lead went away.** The model reached 3.3 times a random pick, but "biggest gift first" beat it by 13%. A new place needs its own data.

**The sponsor has better evidence.** In that mailing, chance decided who heard about a sponsor. With one, 23% more people gave (8% to 41%).

## Why 60 days

No public data follows followers, so we simulated 6,000 worlds. If money were all that counted, asking with every update would usually win (95% of the best possible, against 79%). Where people tire fast it loses (82% against 90%) and drives away about half of them. **Sixty days is our choice for the follower, not the best earner.**

One follower in five, drawn at random, is never asked but can still give. The gap shows what asking really brings.

## Who pays, and how much

Followers, past donors and sponsors pay. The money would go straight to PetFinder.my, the shelter or the rescuer through DuitNow QR or a card provider. Postpaws never holds it.

Nobody knows yet how often followers give, so here is one platform at every rate we could find: 20,000 people who follow or gave before, four in five of whom can be asked, six times a year, RM 25 a gift, 2% fee.

| Give each time they are asked | A year | With a sponsor doubling |
|---|---|---|
| 0.06% (emails to large US lists) | RM 1,411 | RM 2,851 |
| 0.35% (past donors, Danish charity, email) | RM 8,232 | RM 16,632 |
| 0.65% (same charity, two years later) | RM 15,288 | RM 30,888 |
| 1.8% (second US charity, one letter) | RM 42,101 | RM 85,061 |

The last row is a ceiling, not a forecast. RM 25 is an assumption, and nobody leaves in this table. Following suits a platform with many visitors, not one shelter.

**Cost:** one small Cloudflare Worker and a database, with no paid AI calls. By our estimate that is **RM 0 a month per 1,000 active users** on the free plan, then from US$5. Emailing 1,000 followers every two weeks costs about US$4 **a year** (Amazon SES). One gift pays for that.

## What is simulated, and what we don't know

**Simulated:** payments, sponsors, donors, animals, shelters. Postcards arrive on a page, because email is not connected. **Real:** both models, the shared limit, the matching sums, answers and stops.

- How many followers will ever give decides whether this works. Our donors were American and answered letters. No shelter has used Postpaws yet.
- Real animals can't be followed yet: that needs a confirmation email first.

## Safeguards

- One stop is heard by every rescuer in the group.
- The server stores a keyed hash of an address, never the address. A rescuer sees how many follow, not who.
- A gift can't exceed what the need still lacks. If the money never comes, the rescuer takes it back and the request opens again.
- A donor list is read on the shelter's device and never uploaded.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Second charity: Dean Karlan and John A. List, "Does Price Matter in Charitable Giving?", American Economic Review, 2007; the notebook downloads the public file and we don't redistribute it. Reply rates: Damgaard and Gravert, Aarhus working paper 2016-03; M+R Benchmarks 2025. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Code, text and video used AI assistance (Claude; synthetic voice: ElevenLabs) and were reviewed by the entrant.
