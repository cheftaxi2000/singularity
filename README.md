# Nightwatch

A free morning report on major hacks: banks, governments and companies that hold personal data. English and German. Starts on 1 December 2026.

- **Today**: last night's report, one thing to do today, one dot per hack for the month, "Am I affected?"
- **Globus**: a photo-real 3D Earth with the major hacks, real daylight and city lights, playback since 1 December, helplines and official advice per country
- **Hacks**: weekly and monthly trend, searchable list with sources
- **Prepare**: supplies calculator, checklists, what to do when the internet is down, official advice
- **Help**: first aid after a hack, helplines, fake message quiz, glossary

## How it runs

A scheduled Claude task runs every night and follows [NIGHTLY.md](NIGHTLY.md). It searches the news, writes a proposal, and `scripts/add.mjs` checks it before anything reaches `docs/data`. Then it updates the live page. The live page is the master copy: each run starts from its data (`scripts/live.mjs`). The copy here is a backup and only follows if the repository is attached to the scheduled task.

The site is plain HTML, CSS and JavaScript with no build step and no library. Any static host works: serve the `docs` folder. For GitHub Pages choose Settings, Pages, Deploy from a branch, `main`, `/docs`.

```bash
python3 -m http.server --directory docs
```

```bash
npm test
```

## Protection against prompt injection

The nightly model reads untrusted pages, so its output is not trusted either.

- Links only to outlets in `scripts/sources.json`. Official advice only from official sites.
- Texts with links, phone numbers, e-mail addresses, code, wallets or hidden characters are rejected.
- It can add and correct entries through the script, but not delete them. At most 15 new ones per night.
- A dot on the globe must lie in the country the entry names.
- The alert level is computed by code. Helplines and first aid steps are fixed in `docs/text.js`.
- The page shows data as plain text only.

What this does not stop: a false story published by a listed outlet, or a model that ignores NIGHTLY.md and skips the script. The live page keeps its earlier versions, so a bad night can be undone.

## The globe

`docs/globe.js` draws the Earth with one WebGL2 shader. Day and night follow the real position of the sun. Clouds and snow are typical pictures, not today's weather. A dot marks the head office of the victim, never the attacker.

- Ground and city lights: NASA Blue Marble and Black Marble, NASA Earth Observatory, tiles by FreeTiler.com
- Clouds, relief, water and snow: NASA pictures bundled with the npm packages `earth-visualization` and `three-globe` (MIT)
- Borders and country centres: Natural Earth, public domain
