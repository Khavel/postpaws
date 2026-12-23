# Postpaws

Turns a shelter's old gift list into this week's postcards. Entry for PetFinder.my: AI Fur Good.

Live demo: https://postpaws.ceja-pontejos.workers.dev

- `npm start` runs everything on http://localhost:8140 (Node 22.5 or newer, no packages to install)
- `site/` the app. Static files, no build step. It also works alone on any static host; answers then come back by WhatsApp
- `server/` the shared desk: card links, answers, and one 60-day limit across rescuers. `npm run deploy` puts it all on Cloudflare after `npx wrangler login`
- `notebook/postpaws.ipynb` training and testing, made from `analysis/train.py` by `analysis/make_notebook.py`
- `analysis/build_evidence.py` writes `site/evidence.html` from `results.json`
- `npm test` checks the engine, including that browser scores equal the notebook's, and the shared desk
- `docs/` the write-up and the video script

Data: KDD Cup 1998, Ismail Parsa, UCI Machine Learning Repository, CC BY 4.0. Code: MIT. Text: CC BY 4.0. Fonts: Bricolage Grotesque, Atkinson Hyperlegible and Kalam, SIL Open Font License.
