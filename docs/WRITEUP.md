# Postpaws: ask past donors again, without asking too often

**Subtitle:** One rescuer writes one update. Past donors get a postcard from the animal they helped, and rescuers who share a desk share one limit on asking.

[Live demo](https://postpaws.ceja-pontejos.workers.dev) · [Notebook](https://www.kaggle.com/code/khavel21/postpaws-who-should-a-shelter-write-to) · [Code](https://github.com/Khavel/postpaws) · [Video](https://youtu.be/32ba5V242IQ)

## The problem

PetFinder.my said in the competition forum that it keeps records of past donors and writes to them again, and that shelters' own practice varies. So it could be the first user, with its own records. Volunteers' time is short. And a donor who helped five animals could hear from five rescuers, none of whom knows about the others.

Postpaws treats a donor's attention as the thing to spend carefully.

## What it does

1. **Open a gift list.** A spreadsheet export or pasted rows with names, dates and amounts. Bank statement lines work too, but carry no phone numbers, so the shelter picks the contact in WhatsApp. The list stays on the device.
2. **See who to write to this week.** Recent givers get thanks and no ask. Anyone who asked to stop, said "not now" or gives monthly is never asked. The rest are ranked, up to the number of messages the shelter has time for. The shelter picks the aim: most money, or most people giving.
3. **Send a postcard.** The animal thanks the donor for the month they helped, shares one true piece of news, and names one need with its cost. It goes by WhatsApp in English, Malay or Chinese, one at a time. Or one button prepares the whole week: every card made, checked against the shared limit, and saved to a file that a mail or messaging tool can send from.
4. **The donor answers on the card:** give once, give monthly, not now, or stop. With the shared desk on, the answer reaches the shelter's page in seconds. Without it, the donor sends back a short WhatsApp code that the shelter pastes in. A gift counts as claimed until the shelter confirms the money arrived.
5. **Rescuers on the same desk share one limit.** Sending a card takes that donor's next 60 days. If two rescuers press Send together, one goes out and the other is told. A stop reaches all of them too. Donors are matched by phone or email; someone known only by name, or whose phone and email both changed, can't be recognised.

For PetFinder.my, the [listing page](https://postpaws.ceja-pontejos.workers.dev/listing.html) shows how one update could start this from a pet's own listing. To see the shared limit work, open the sample shelter, then its "second rescuer" link, and write to the same person from both.

## The model, tested on real gifts

We read about 140 public entry descriptions and found none tested on individual donors' gift records, so we looked for some. The KDD Cup 1998 data records 191,779 lapsed donors to a national charity, all sent a letter in 1997, with who gave and how much. In the test half, 96% had last given more than a year before.

We use 12 facts any gift list holds, such as months since the last gift, number of gifts and size of the last one. A logistic regression estimates whether someone will give, and a linear regression how much. Their product ranks for money; the first alone ranks for people.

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

**Money and people pull apart.** Aiming for money beats every simple rule on money (its lead over the closest is $228 to $2,456, a 95% interval that excludes retraining), but from no more people than a random pick. They give more each. Aiming for people finds 28% more givers than the best simple rule (213 to 341 more people), but their small gifts add up to less than a random pick brings. So the shelter chooses.

We also trained boosted trees on the same facts. They came out $237 ahead, well within chance, so we shipped the simple model: 24 weights that run in the browser. The site's scores match the notebook's.

## What we learned that did not go our way

- **It is a modest edge.** The AUC is 0.61. On money, the lead over a sensible simple rule is 8 to 13%.
- **If you can write to everyone, do.** The model helps only when time is short.
- **Small lists are noisy.** With 260 donors and 40 cards, it averaged 12% more than "biggest gift first" but won outright only 49% of the time and tied 25%. It is worth more to a platform.
- **It predicts who gives when asked, not because they were asked.** Everyone in the data got a letter. So for lists of 100 or more, Postpaws leaves one in ten of each week's batch alone and compares the two groups after 60 days. Telling a 5% reply rate from 2.5% takes about 3,700 people (80% power), so most shelters could learn this only by pooling results, which we have not built. Our first version of that comparison was biased. We found it by simulating a year in which asking had no effect; the corrected version shows none, and that test is now in our suite.
- **The model guesses gift size worse than a person's last gift does.** So the suggested amount is simply near the last gift.
- **The donors were American, lapsed, and the letters were paper.** Reply rates in Malaysia will differ. The app corrects its estimates from the shelter's own finished rounds.

## Who pays, and how the money arrives

Past donors pay. In a real deployment they would pay PetFinder.my, the shelter or the rescuer directly through DuitNow QR or a card provider. Postpaws never holds money.

**Simulated in this demo:** payments, donors, animals, shelters and past rounds. **Real:** the model, the list reading, the ranking, the postcards, the WhatsApp links, the answers coming back and the shared 60-day limit.

## Cost against funds raised

Scoring runs on the shelter's device. The shared part is one small Cloudflare Worker and database. The free plan allows 100,000 requests and 100,000 written rows a day; we estimate about 20 requests and 10 to 15 rows per card. So hosting and inference cost **RM 0 a month per 1,000 active users**. Beyond the free plan it starts at US$5 a month. There are no paid AI calls.

| Per 1,000 donors written to | None | Half | All |
|---|---|---|---|
| Share of gifts that came because of the card | 0% | 50% | 100% |
| Extra money after a 2% payment fee | RM 0 | RM 735 | RM 1,470 |

This uses the 5% reply rate in our test data. We do not know which column is true, which is why the comparison group exists. The RM 30 gift and the fee are assumptions. Sending 1,000 cards by hand takes about 17 volunteer hours at a minute each, which is why the order matters.

## Safeguards

- With the shared desk, a stop is kept on the server. It holds even if the shelter closes the page without saving, covers every rescuer on the desk, and blocks thank-you cards too.
- Only the platform can issue a desk with a verified name. Test desks say so on every card and are deleted after a week.
- There is no public reward to farm. A bot that opens a postcard earns nothing.
- Repeated replies are ignored, and claimed gifts wait for the shelter to confirm them.
- Gift lists are never uploaded. A connected desk does send a hash of each donor's phone and email, and a phone hash can be guessed by trying every number. So the server mixes it with a secret before storing it. It also keeps each card's words, including the name used in the greeting, its suggested amounts and its answer.

**Still open:** donors must have agreed to be contacted, and only shelters can confirm that. PetFinder.my would issue the desks and fix where the money goes.

## Data, licences and tools

KDD Cup 1998: Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0, doi.org/10.24432/C5401H. Code: MIT. This text: CC BY 4.0. The animals are drawn in code, and no PetFinder.my content is used. Code, text and video used AI assistance (Claude; synthetic voice: ElevenLabs) and were reviewed by the entrant.
