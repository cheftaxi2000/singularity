# Nightwatch

A free morning report on major hacks: banks, governments and companies that hold personal data. English and German. Starts on 1 December 2026.

- **Today**: last night's report, one thing to do today, one dot per hack for the month, "Am I affected?"
- **Globus**: a photo-real 3D Earth with the major hacks, real daylight and city lights, playback since 1 December, helplines and official advice per country
- **Hacks**: weekly and monthly trend, searchable list with sources
- **Prepare**: supplies calculator, checklists, what to do when the internet is down, official advice
- **Help**: first aid after a hack, helplines, fake message quiz, glossary

## How it runs

Two scheduled Claude tasks, kept apart on purpose (times in Zurich):

1. **02:41, the editor.** A cheap model follows [NIGHTLY.md](NIGHTLY.md). It searches the news, writes a proposal, and `scripts/add.mjs` checks it. Then it updates the page on claude.ai, which holds the master copy of the data. It reads the open web, so it has no write access to this repository.
2. **03:23 and again 06:23, the courier.** Another session, which never reads the web, runs `scripts/sync.mjs`. The script checks the data once more and pushes the four files in `docs/data` to `main`, nothing else. GitHub Pages then serves them at <https://cheftaxi2000.github.io/singularity/>.

The site is plain HTML, CSS and JavaScript with no build step and no library. Any static host works: serve the `docs` folder. For GitHub Pages choose Settings, Pages, Deploy from a branch, `main`, `/docs`.

To take a wrong entry out, delete it here and on the page on claude.ai. Deleted in one place only, it comes back the next night.

```bash
python3 -m http.server --directory docs
```

After a change to a script or the styles in `docs`, stamp them, so that browsers never mix old and new files:

```bash
npm run stamp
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

Two fingers on a touchpad turn the globe, spreading them zooms in on the place under the pointer. A mouse wheel zooms, dragging turns, and plus, minus and the arrow keys work too.

`docs/globe.js` draws the Earth with one WebGL2 shader. Day and night follow the real position of the sun. Clouds and snow are typical pictures, not today's weather. A dot marks the head office of the victim, never the attacker.

- Ground and city lights: NASA Blue Marble and Black Marble, NASA Earth Observatory, tiles by FreeTiler.com
- Clouds, relief, water and snow: NASA pictures bundled with the npm packages `earth-visualization` and `three-globe` (MIT)
- Borders and country centres: Natural Earth, public domain
