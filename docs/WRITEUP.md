# Postpaws: follow a rescue animal, get its postcards

**Subtitle:** Follow an animal for free and hear how it is doing. Nobody is asked for money more than once in 60 days, by all rescuers together.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/s2WKfzzqhIk)

## The problem

Mei, an invented example, finds Bobby, a rescued dog, on a listing. She can't adopt him, so she gives once or closes the page.

With Postpaws she presses **Follow Bobby, free**. When his rescuer writes an update, Mei gets a postcard from him. Weeks later Bobby needs more treatment. His card says what it costs, and a pet shop doubles her gift. When he is adopted, she picks who to follow next.

## What it does

**Following an animal**

1. **Follow.** A visitor leaves an email address and picks English, Malay, Chinese or Spanish. A tick box lets other animals write too.
2. **One update reaches everyone** as a postcard, with the rescuer's photo.
3. **A need goes out in waves.** Everyone gets the news, and some are asked for money: at most half of those it can reach, unless it's urgent. Five days later it asks more, only if money is still missing. When an animal's own followers run out, people who ticked the box come next.
4. **A sponsor can double gifts,** up to a cap or until the need is met. Then the request closes.
5. **Adoption** closes requests and monthly gifts, with one last card.

**Already have past donors?** Open a spreadsheet of gifts, and a second model picks who to write to this week.

Both share one limit and one stop button, so five rescuers can't ask Mei in the same week if they use the same address or number. Texts with an account number, a link or a plain plea for money are refused, though some wordings get through.

Try it on the [rescuer's page](https://postpaws.ceja-pontejos.workers.dev/rescue.html): follow Bobby, send news, then a need, and press "Jump 5 days ahead".

## Model 1: who to ask, and when to stop

Whoever is asked is then left alone for 60 days, so asking too many wastes them. Postpaws learns a reply rate and a typical gift from earlier requests. Too few can be mended in five days, too many can't. So while few have given it asks fewer: it divides by 1 + 2/√givers, and asks at most 400 people per giver so far, plus 400.

We tested it on KDD Cup 1998: 191,779 lapsed donors to a US charity. Settings were tuned on the learning half, though we added the 400 after a reviewer saw the rule fail in the "too low" column. From the contest's holdout we took 20,000 people and 60 days. Needs come in daily, and nobody is asked twice. Needs paid for:

| | $200 | $1,000 | First guess too low | Too high | Second charity | Few answers (gifts thinned to 0.65%) | A year at 1.8% | Worst of nine tests, against the best rule |
|---|---|---|---|---|---|---|---|---|
| Needs that came | 99 | 20 | 99 | 99 | 114 | 13 | 227 | |
| Cost ÷ average gift per letter, topped up (never learns) | 56.1 | 12.2 | 4.0 | 14.7 | 51.7 | 0.4 | 58.2 | 6% |
| Waves of 50, 100, 200… | 41.2 | 8.8 | 41.1 | 40.7 | 43.3 | 5.5 | 72.0 | 69% |
| Learned average, 500 people at most | 56.1 | 11.9 | 40.2 | 50.7 | 48.0 | 5.7 | 82.8 | 72% |
| Postpaws without its caution | 55.8 | 12.5 | 12.1 | 55.9 | 53.4 | 7.0 | 74.2 | 22% |
| **Postpaws** | **55.0** | **12.7** | **53.5** | **55.5** | **54.4** | **7.1** | **82.6** | **89%** |

**Every simpler rule breaks somewhere. Postpaws gets at least 89% of the best of eleven rules,** also counting simulated years at 0.35% and 0.65%. Its worst test is the year at 1.8%, where plain waves of 100 beat it, 92.6 needs to 82.6. But those never pay for a $1,000 need. (We left out a year at 0.06%, where nothing works.) A new platform doesn't know its rate, so it needs a rule that holds up. Where the rate is known, a topped-up sum does as well. A Bayesian model did no better. We assumed 80% of gifts arrive before the next wave. With 50% our worst is 78%, the next best rule's 75%.

The gifts are real; the calendar is simulated.

**One animal rarely has enough followers.** With 200 each, asking only its own pays for 11 of the 99 needs. If half let other animals write, 37.

## Model 2: which past donors to write to

From 12 facts any gift list holds, a logistic regression estimates who will give and a linear regression how much. On the same holdout, writing to the top 15% reaches:

| Who is written to first | Money | People who gave |
|---|---|---|
| **Postpaws, most money** | **$19,042** | 710 |
| **Postpaws, most people** | $10,721 | **1,260** |
| Last gift ÷ months since it | $17,809 | 598 |
| Most gifts in the last 2 years | $11,394 | 1,182 |
| Random | $11,413 | 730 |

The two simple rules were the best of nine on learning data. Postpaws raised **7% more money** (95% interval $214 to $2,237) or found **7% more givers** (26 to 129). Against the best rule in hindsight, 5% and 3%, perhaps by chance.

**At the second charity the lead went away.** The model reached 3.3 times a random pick, but "biggest gift first" beat it by 13%. Retrained there, it only drew level.

**The sponsor has better evidence.** In that mailing, a random part heard of a sponsor, and 23% more gave (8% to 41%). Money per letter rose 19%, perhaps by chance.

## Why 60 days

We found no public data on followers, so we simulated 6,000 worlds. Counting only money, asking with every update usually wins (95% of the best possible, against 79%). Where people tire fast it loses (82% against 90%), and keeps 53% of followers after two years, against 77%. **Sixty days is for the follower, not the best earner.**

One follower in five, at random, is never asked. The gap shows what asking really brings.

## Who pays, and how much

Followers, past donors and sponsors pay PetFinder.my, the shelter or the rescuer directly, by DuitNow QR or card.

Nobody knows yet how often followers give, so we simulated a year at every rate we could find: 20,000 followers, 200 per animal, half open to other animals, gifts of RM 25, needs of RM 240. On purpose, more needs come in than money, so most stay unpaid.

| Give each time they are asked | Given in a year | Needs paid, of those that came | With a sponsor doubling |
|---|---|---|---|
| 0.06% (emails to large US lists) | RM 608 | 1 of 7 | 3 of 14 |
| **0.35% (past donors, Danish charity, email): our central case** | **RM 3,967** | **13 of 44** | **25 of 87** |
| 0.65% (same charity, two years later) | RM 7,883 | 26 of 82 | 53 of 162 |
| 1.8% (second US charity, one letter) | RM 24,865 | 81 of 221 | 182 of 451 |
| **Central case, 100,000 followers** | **RM 17,762** | **63 of 213** | **115 of 448** |

**The sponsor is the lever:** a pet shop pays only when someone else gives, and gets a page showing what its money did. Size matters: 1,000 followers finish almost no need. This suits a platform with many visitors, not one shelter.

**Cost:** one small Cloudflare Worker and a database, with no paid AI calls. **RM 0 a month per 1,000 active users** on the free plan, plus US$4 **a year** for email (Amazon SES, a postcard every two weeks), against RM 160 given in the central case. For 100,000 followers we estimate US$480 (RM 2,000) a year, 11% of what they give. At 20,000 it breaks even at a rate of 0.06%.

## What is simulated, and what we don't know

**Simulated:** payments, sponsors, donors, animals, shelters. **Real:** both models, the shared limit, the matching sums, answers and stops.

- How many followers give decides whether this works. Our donors were Americans answering letters. No shelter has used Postpaws yet.
- With 100 followers, one need ends up asking most of them. The rescuer is told so.
- Email is built (confirmation link, one-press unsubscribe, hourly sending) but no Amazon account is connected. Test postcards arrive on a page, with a mailbox showing the exact emails.

## Safeguards

- One stop is heard by every rescuer in the group.
- An address is kept only once confirmed, encrypted, and deleted after a stop. A rescuer sees how many follow, not who.
- Gifts can't exceed what the need still lacks, even when several arrive at once. If the money never comes, the rescuer takes the gift back and the request reopens.
- A donor list is read on the shelter's device. Only hashed contacts and card texts reach the server.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Second charity: Dean Karlan and John A. List, "Does Price Matter in Charitable Giving?", American Economic Review, 2007, CC0, doi.org/10.7910/DVN/27853. Reply rates: Damgaard and Gravert, Aarhus working paper 2016-03; M+R Benchmarks 2025. Code: MIT. This text: CC BY 4.0. Photos show other animals: CC BY 2.0, via Open Images, credited on each card. No PetFinder.my content is used. Made with AI assistance (Claude; synthetic voice: ElevenLabs) and reviewed by the entrant.
