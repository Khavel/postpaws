# Postpaws: follow a rescue animal, get its postcards

**Subtitle:** Visitors follow an animal for free and hear how it is doing. Now and then it asks for help, but nobody is asked more than once in 60 days, by all rescuers together.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](VIDEO_URL)

## The problem

An invented example. Mei finds Bobby, a rescued dog, on a listing. She can't adopt him, but she would like to know how he gets on. Today she can give once or close the page.

With Postpaws she presses **Follow Bobby, free**. When his rescuer writes an update, Mei gets a postcard from him. Weeks later Bobby needs one more month of treatment. His card says what it costs, and a pet shop doubles what she gives. When he is adopted she gets the good news and picks who to follow next.

Mei may follow five animals from five rescuers. Without a shared limit, all five could ask her for money in the same week.

## What it does

**Starting from zero: followers**

1. **Follow.** A visitor leaves an email address and picks English, Malay or Chinese.
2. **One update reaches everyone.** The rescuer writes a sentence or two. Postpaws makes a postcard for each follower.
3. **A need goes only to some.** The rescuer says what it is for and what it costs. Postpaws decides who is asked: people who have had a postcard before, and whom no rescuer has asked in 60 days. Everyone else gets the news alone. People who gave before are offered amounts around their last gift.
4. **A sponsor can double gifts,** up to a cap or until the need is met. Then the request closes.
5. **Adoption** closes everything with one last card and a choice of the next animal.

**Already have past donors?** Open a spreadsheet of gifts. A model picks who to write to this week, up to the number of messages the shelter has time for. People who gave recently get only thanks. The cards go by WhatsApp or as a file for a mailing tool.

Both share one limit, one stop button and the same cards. If two rescuers press Send together, one request goes out. PetFinder.my said in the competition forum that it keeps records of past donors and writes to them again, and it already has the visitors. So it could be the first user of both.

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

The last two rules before random were the best of nine, picked on the learning data only. Aiming for money raised **7% more** than its rule (95% interval: $214 to $2,237). Aiming for people found **7% more givers** (26 to 129). Against whichever rule did best on the test itself, the leads shrink to 5% and 3% and could be chance. Boosted trees did no better, so we shipped 24 weights that run in the browser.

**Then we tried a second charity, and the lead went away.** We carried a five-fact version, untouched, to 50,083 donors written to in 2005 (Karlan and List, 2007). It reached 3.3 times the money of a random pick, but "biggest gift first" reached 13% more than the model did. Retrained on that charity's donors, it only drew level. Choosing matters; our model is one good way to choose, and a new place needs its own data. The app corrects its reply rate from each shelter's own finished rounds.

**The sponsor has better evidence.** In that same mailing, chance decided who heard about a sponsor. With one, 23% more people gave (8% to 41%). Money per letter rose 19%, just short of conclusive.

## How often to ask

We know of no public data on followers, news, requests and gifts together. So we simulated 6,000 worlds, leaving the unknowns wide open and tying them to field experiments where we could. This compares rules. It doesn't predict income.

| Asked for money | Ordinary worlds | People tire and leave fast |
|---|---|---|
| With every update | 74% | 1% |
| Every 60 days | 50% | 62% |
| Gap learned from 50,000 followers | 80% | 70% |

*Average share of what the best rule in each world would raise over two years.*

Sixty days is a cautious start. It leaves money behind if people don't tire. To find out, **one follower in five, drawn at random, is never asked by anyone,** but can still give. The gap between the two groups shows what asking really brings. In half of our worlds, settling that takes about 29,000 followers and a year, so it is a job for a platform, not a shelter. Learning the gap itself is not built yet.

## What we don't know

- **How many followers will ever give.** This decides whether following works, and simulated payments can't answer it.
- **Whether it works in Malaysia.** Our donors were American and answered letters. No shelter has used Postpaws yet.
- **Whether the card causes the gift.** Everyone in the 1997 data got a letter. With past donors, lists of 100 or more also leave one person in ten alone each week, to compare.

Small lists are noisy too. With 260 donors and 40 cards, the model beat "biggest gift first" 49% of the time and tied 25%.

## How the money arrives

Followers, past donors and sponsors pay. The money would go straight to PetFinder.my, the shelter or the rescuer through DuitNow QR or a card provider. Postpaws never holds it.

**Simulated:** payments, sponsors, donors, animals and shelters. In the demo, followers' postcards arrive on a page, because email sending is not connected. **Real:** the model, the shared limit, who gets asked, the matching sums, answers and stops.

## Cost against funds raised

Scoring runs on the shelter's device. The rest is one small Cloudflare Worker and a database, inside the free plan: **RM 0 a month per 1,000 active users**, then from US$5 a month. There are no paid AI calls. Sending 1,000 followers a postcard every two weeks costs about US$4 **a year** at Amazon SES prices. One RM 25 gift pays for that.

What 1,000 followers could give in a year, asked every 60 days, after a 2% fee and before any sponsor:

| Give each time they are asked | Money |
|---|---|
| 0.06% (large US email lists, M+R Benchmarks) | RM 71 |
| 0.35% (past donors of a Danish charity) | RM 412 |
| 0.65% (same charity, two years later) | RM 764 |

These are small sums. Following pays at the scale of a platform with many visitors, not for one shelter on its own. The RM 25 gift and the fee are assumptions.

For past donors, every 1,000 written to would bring about RM 1,470 at the 5% reply rate of our test data and a RM 30 gift. Some of them would have given anyway.

## Safeguards

- One stop is heard by every rescuer in the group, for news and requests.
- The server stores a keyed hash of an address, never the address. A rescuer sees how many follow, not who.
- Real animals can't be followed yet. Anyone could type someone else's address, so real use needs a confirmation email first. Test spaces are deleted after a week.
- A donor list is read on the shelter's device and never uploaded.
- With past donors, a gift is only a claim until the shelter confirms the money. Followers' gifts still need that step.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Second charity: Dean Karlan and John A. List, "Does Price Matter in Charitable Giving?", American Economic Review, 2007; the notebook downloads the public file and we don't redistribute it. Reply rates: Damgaard and Gravert, Aarhus working paper 2016-03. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Code, text and video used AI assistance (Claude; synthetic voice: ElevenLabs) and were reviewed by the entrant.
