# Postpaws

Follow a rescue animal for free and get its postcards. When it needs money, Postpaws asks some followers, then more only while money is missing, and nobody more than once in 60 days. It also picks which past donors a shelter should write to. Entry for PetFinder.my: AI Fur Good.

Live demo: https://postpaws.ceja-pontejos.workers.dev

- `npm start` runs everything on http://localhost:8140 (Node 22.5 or newer, no packages to install)
- `site/` the app. Static files, no build step. It also works alone on any static host; answers then come back by WhatsApp
- `server/` the shared desk: card links, answers, and one 60-day limit across rescuers. `npm run deploy` puts it all on Cloudflare after `npx wrangler login`
- `site/rescue.html`, `site/follow.html`, `server/follow.js` following an animal: one update reaches every follower, with requests under the same 60-day limit. On test desks postcards arrive on a page
- `server/mail.js` postcards by email, with confirmation, one-press unsubscribe and encrypted addresses. It sends through Amazon SES once `MAIL_ID`, `MAIL_KEY`, `MAIL_REGION`, `MAIL_FROM` and `SITE` are set (`npx wrangler secret put MAIL_KEY`), 40 emails an hour unless `MAIL_PER_HOUR` says otherwise. Until then real animals can't be followed, and `site/mailbox.html` shows what would be sent. Bounces are not handled yet
- `analysis/enough.py` how many people one request should go to, tested on real answers. `site/engine.js` (`learn`, `wave`, `enough`) gives the same numbers. `server/follow.js` (`nextWaves`) sends the next wave from an hourly job
- `analysis/second.py` the same model on a second charity, where its lead goes away, and what a sponsor added there
- `analysis/timing.py` how often to ask followers, tried on simulated worlds (3,000 to pick a rule, 6,000 to test it) because no public data records it. It compares rules, it does not predict income
- `notebook/postpaws.ipynb` training and testing, made from `analysis/train.py` by `analysis/make_notebook.py`
- `analysis/build_evidence.py` writes `site/evidence.html` from the result files, so no number is typed by hand
- `npm test` checks the engine, including that browser scores equal the notebook's, and the shared desk
- `docs/` the write-up and the video script

Data: KDD Cup 1998, Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0. Code: MIT. Text: CC BY 4.0. Second charity: Karlan and List 2007, Harvard Dataverse, CC0. Photos: CC BY 2.0, by the people listed in `site/photos.html`; they show other animals. Fonts: Bricolage Grotesque, Atkinson Hyperlegible and Kalam, SIL Open Font License.
