# Optimizer Tools

A set of optimisation tools that run entirely in the browser: no build step, no server and no external libraries. The first page lets you choose a category, and each category has its own page.

## Mini Game

### Tile Clear Solver
Draw an X × Y board of numbers (0–9) or letters (A–Z). Tapping a tile removes it and every identical tile connected to it (up, down, left, right), and the tiles above fall down. The solver finds the fewest taps that clear the board. Follow the solution one step at a time on a large board, or see all the steps at once.

- **Undo** (or Ctrl+Z) takes back the last change to the board, including New board, Random fill and Clear all.

## Tower of Saviors

### Target Optimizer
Enter a target value and the items you own (value, quantity and whether Boost applies). It finds the combination that reaches the target with the least waste above it, then the fewest items, or the other way round.

- Every item counts as `value × (1 + Global bonus)`.
- Items with Boost on count as `value × (1 + Global bonus) × (1 + Boost)`.
- Removing an item or resetting the list can be undone for 10 seconds.

## Guardian Tales

### Heroes
All 176 heroes as picture cards. Search by hero, weapon or skill, filter by element, role or the state a chain skill starts from, and tick the ones you own. Opening a hero shows the moving portrait, skills, compatible equipment and exclusive weapon, with their ascent form, myth form and costumes. The address names the open hero (`?hero=...`), so it can be bookmarked.

### Weapons
The 161 exclusive weapons with type, DPS and the state their skill causes, on tiles like the game's own: green for Epic, gold for Legendary, and pink with six stars for the 40 myth forms, which are listed next to the standard ones. The same tiles are used for a hero's weapon and in the parties. Ordinary weapons have a plain tile, because their grade isn't known.

### Parties
Four heroes and their weapons per party, as many parties as you like. The page works out how far their chain skills connect, and while you choose it marks the heroes that make the chain longer. Heroes are only offered weapons they can equip; a saved party with a weapon that doesn't fit is marked, and such a weapon doesn't start a chain.

- The collection and parties are saved in the browser (`localStorage`, key `gt-party-builder`). **Collection → Save a backup file** moves them to another browser.
- Backup files from the old `party_builder.html` page load here too, and the other way round.

## Folders
Each category is a folder that holds everything it needs, and uses no file outside it:

```
index.html              choose a category
mini-game/              Mini Game
  index.html
  css/                  base.css (page shell and controls), tile-clear.css
  js/                   nav.js (tool tabs), tile-clear-engine.js (solver), tile-clear.js (page)
  images/
tower-of-saviors/       Tower of Saviors
  index.html
  css/                  base.css, target.css
  js/                   nav.js, target-engine.js, target.js
  images/
guardian-tales/         Guardian Tales
  index.html
  css/                  base.css, signs.css (the game's element, role and star signs), guardian.css
  js/                   nav.js, data.js (all heroes and weapons), store.js (saved collection and shared pieces),
                        collection.js (Heroes, Weapons), detail.js (one hero), party.js (Parties),
                        chain-engine.js (chain skills), portrait-engine.js (moving portraits)
  images/               art/ (whole portraits), card/ (cut around the face), face/ (small), weapon/
  portraits/            the moving portraits, one file each, loaded when a hero is opened
```

- `base.css` and `nav.js` are the same in every category. Each folder has its own copy, so a change to one has to be copied to the others.
- `guardian-tales/portraits/` is about 160 MB, most of this repository. The page works without it: every hero then shows the still picture.
- Marina's portrait is `admiral_default.js`, not `admiral.js`, because ad blockers block that name (`FILE` in `detail.js`). If a portrait stands still only on the live site, look for `ERR_BLOCKED_BY_CLIENT` in the browser console.
- A category does not lead back to the first page. Its pages have no link to it, and the first page opens a category with `location.replace`, so the browser's Back button skips it too.
- To add a tool to a category, add a tab button and a `<section class="tool">` with the same `data-tool` id to its `index.html`, plus its own files in `css/` and `js/`.
- To add a category, create its folder and add a link to the first page.
- Every HTML file must have the `noindex` tag described under [Search engines](#search-engines).

## Run locally
Open `index.html` in any modern browser.

## Publish with GitHub Pages
A GitHub Actions workflow, `.github/workflows/static.yml`, publishes the `main` branch. To set it up:

1. Push this repository to GitHub. The repository must be public on a free GitHub plan.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Open the **Actions** tab, choose **Deploy static content to Pages** and click **Run workflow**. After about a minute the site is live, and **Settings → Pages** shows its address.

Every later push to `main` updates the site automatically.

- When a deployment fails, the same run waits 30 seconds and tries once more, because GitHub sometimes lists the uploaded site a moment late ("Found 0 artifact(s)").
- If the run still fails, start a new one with **Run workflow**, not **Re-run**. A rerun uploads the site a second time under the same name, and the deploy step stops when it finds two.
- `.nojekyll` has no effect here, since the workflow never runs Jekyll. It only matters if **Source** is set to **Deploy from a branch**.

## Search engines
The site asks every search engine not to list it. Every HTML file, in every folder, must contain this tag in its `<head>`:

```html
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
```

- There is deliberately **no `robots.txt` that blocks crawlers**. A crawler that is blocked never reads the page, so it never sees `noindex`, and the URL can still be listed if another site links to it. Also, a `robots.txt` in this repository would be served at `/optimizer/robots.txt`, and search engines only read the one at the domain root.
- GitHub Pages cannot send an `X-Robots-Tag` header, so the meta tag is the only control available. A page without it can be listed.
- `noindex` hides the site from search results. It does not make the site private: anyone with the link can still open it.
