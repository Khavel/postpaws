# Postpaws: ask past donors again, without asking too often

**Subtitle:** Helps a shelter choose which past donors to write to, sends them news of the animal they helped, and stops several rescuers asking the same person at once.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/32ba5V242IQ)

## The problem

An invented example. Bobby, a rescued dog, needs another month of treatment. His rescuer has an evening to raise it and a list of 260 people who have given before. Postpaws picks the 40 most worth writing to and turns one update about Bobby into a postcard for each. One of them, Mei, has helped five animals from five rescuers. When another rescuer tries to ask her that week, Postpaws says she has just been asked. Without it, Mei could hear from all five, because none knows about the others.

PetFinder.my said in the competition forum that it keeps records of past donors and writes to them again, and that what shelters do varies. So it could be the first user.

## What it does

1. **Open a gift list.** A spreadsheet export, or pasted rows with names, dates and amounts. Bank statement lines work too, but carry no phone numbers, so the shelter picks the contact in WhatsApp. The list stays on the device.
2. **See who to write to this week.** People who gave recently get a thank-you with no ask. Nobody who asked to stop, said "not now" or gives monthly is asked. Postpaws ranks the rest, up to the number of messages the shelter has time for, aiming for most money or most people giving.
3. **Send a postcard.** The animal thanks the donor for the month they helped, shares one true piece of news, and names one need with its cost. Cards go by WhatsApp in English, Malay or Chinese, one at a time. Or one button prepares the whole week and saves a file that a mail or messaging tool can send from.
4. **The donor answers on the card:** give once, give monthly, not now, or stop. With a shared desk, the shelter sees it in seconds. Without it, the donor sends back a short WhatsApp code and the shelter pastes it in. A gift counts as claimed until the shelter confirms the money arrived.
5. **Rescuers share one limit.** PetFinder.my would put rescuers in a group, which we call a shared desk. Each keeps their own list. Once one of them asks a donor for money, nobody in the group can ask that donor again for 60 days; thank-you cards can still go. If two press Send together, one card goes out and the other rescuer is told. Donors are matched by phone or email, so we can't recognise someone known only by name, or whose phone and email both changed.

To try it, open the sample shelter, then its "second rescuer" link, and write to the same person from both. The [listing page](https://postpaws.ceja-pontejos.workers.dev/listing.html) shows how a PetFinder.my listing could start all this.

## The model, tested on real gifts

The KDD Cup 1998 data has 191,779 lapsed donors to a national charity, all sent a letter in 1997, and what each gave. In the test half, 96% had not given for over a year.

The model uses 12 facts any gift list holds, such as months since the last gift, number of gifts and size of the last one. A logistic regression estimates whether someone will give, and a linear regression how much. To rank for money we multiply the two. To rank for people we use the first alone. (The amount suggested on the card follows the person's last gift, which predicts it better than our model.)

On the contest's own holdout of 96,367 donors, writing to the top 15% would have reached:

| Who is written to first | Money | People who gave |
|---|---|---|
| **Postpaws, most money** | **$19,042** | 710 |
| **Postpaws, most people** | $10,721 | **1,260** |
| Groups by last gift and number of gifts | $17,682 | 555 |
| Biggest last gift first | $16,933 | 475 |
| Groups by recency, frequency, last gift | $16,830 | 593 |
| Most recent first | $13,996 | 960 |
| Most gifts first | $10,546 | 981 |
| Random | $11,413 | 730 |

In this test the two aims pulled apart. Aiming for money raised 8% more than the best simple rule, but from no more givers than picking at random; they gave more each. Aiming for people found 28% more givers than the best simple rule, yet their small gifts added up to less than a random pick. Shelters will want different things, so they pick the aim. (95% intervals for the leads, resampling the test donors without retraining: $228 to $2,456, and 213 to 341 people.)

Boosted trees on the same facts came out $237 ahead, well within chance, so we shipped the simple model: 24 weights, running in the browser. The site's scores match the notebook's.

## What this shows, and what it doesn't

**Shown on real gifts:** when you can't write to everyone, choosing beats the usual simple rules. The edge is modest: AUC 0.61, and 8 to 13% more money than a sensible rule.

**Shown, but weak:** small lists are noisy. With 260 donors and 40 cards it averaged 12% more than "biggest gift first", but won outright only 49% of the time and tied 25%.

**Not shown yet:**

- That it works in Malaysia. These donors were American and lapsed, and the letters were paper. No shelter has used Postpaws yet. The app corrects its estimates from the shelter's own finished rounds.
- That the card causes the gift. Everyone in the data got a letter, so it only tells us who gives when asked. For lists of 100 or more, Postpaws leaves one in ten of each week's batch alone and compares the two groups after 60 days. Telling a 5% reply rate from 2.5% takes about 3,700 people (80% power), so most shelters would need to pool results, which we have not built.

Our first version of that comparison was biased. We found out by simulating a year in which asking had no effect, and fixed it.

## How the money arrives

In a real deployment, past donors' money would go straight to PetFinder.my, the shelter or the rescuer through DuitNow QR or a card provider. Postpaws never holds it.

**Simulated in this demo:** payments, donors, animals, shelters and past rounds. **Real:** the model, list reading, ranking, postcards, WhatsApp links, answers and the shared 60-day limit.

## Cost against funds raised

Scoring runs on the shelter's device. The shared part is one small Cloudflare Worker and a database. The free plan allows 100,000 requests and 100,000 written rows a day; we estimate 20 requests and 10 to 15 rows per card. That is room for 5,000 cards a day, or 150 a month for each of 1,000 users, so hosting and inference cost **RM 0 a month per 1,000 active users**. Beyond that it starts at US$5 a month. There are no paid AI calls.

| Per 1,000 donors written to | None | Half | All |
|---|---|---|---|
| Share of gifts that came because of the card | 0% | 50% | 100% |
| Extra money after a 2% payment fee | RM 0 | RM 735 | RM 1,470 |

This uses the 5% reply rate in our test data. The RM 30 gift and the fee are assumptions. We do not know which column is true; the comparison group is there to tell. At a minute each, 1,000 cards take about 17 volunteer hours.

## Safeguards

- A stop is kept on the shared desk's server. It holds even if the shelter closes the page without saving, covers every rescuer on the desk, and blocks thank-you cards too.
- Only the platform can issue a desk with a verified name. Test desks say so on every card and last a week.
- There is no public reward to farm. Repeated replies are ignored, and claimed gifts wait for the shelter to confirm them.
- Gift lists are never uploaded. A connected desk does send a hash of each donor's phone and email, and a phone hash can be guessed by trying every number, so the server mixes it with a secret before storing it. It also keeps each card's words, including the greeting name, amounts and answer.

**Still open:** donors must have agreed to be contacted, and only shelters can confirm that. PetFinder.my would issue the desks and fix where the money goes.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Code, text and video used AI assistance (Claude; synthetic voice: ElevenLabs) and were reviewed by the entrant.
