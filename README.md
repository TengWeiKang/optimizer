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
All 175 heroes as picture cards. Search by hero, weapon or skill, filter by element, role, rarity, form or costume, the state a chain skill starts from, your collection, equipment and party buff, and tick the ones you own. All filters are in one panel behind the Filters button, and as many options as you like can be ticked: a hero has to fit one of the ticked options in every group that has any. What is ticked is listed next to the number of results. While the list is filtered by party buffs, every card shows how strong they are. Exclusive weapons and the choice of heroes and weapons for a party have the same panel. Opening a hero shows the moving portrait, stats, skills, compatible equipment and exclusive weapon, with their ascent form, myth form and costumes. In those forms every change from the standard one is marked where it happens, such as `300% → 360%`, or with a plus sign when something is new. The address names the open hero (`?hero=...`), so it can be bookmarked.

- The stats and texts are the game's own, read from its screens in December 2026. Nothing is added to them from anywhere else. The collaboration heroes Alicia, Dai, Fern, Frieren, Klen, Maam, Milim, Nelluru, Popp, Rimuru, Shuna, Stark and Xellos have short notes instead and no stats, because there were no screenshots of them.
- The filters for heroes are listed in `heroGroups` in `store.js`. The party buffs to choose from are read from the heroes in `data.js`, so a new one appears by itself. Nothing in the filter bar may appear or change its size while filtering, and the panel lies over the list, so that nothing ever moves.
- Fei and Mei are one hero, and so are the Female and the Male Knight: one card, one tick and one place in a party. A switch in the details and in the party chooses which of the two is shown. In `data.js` the second one is a short entry with `"of"`.
- How changes are written in the texts of `data.js`: `{300%>360%}` for a new value, `{+words}` for something added and `{-words}` for something gone.

### Weapons
The 162 exclusive weapons with type, DPS and the state their skill causes, on tiles like the game's own: green for Epic, gold for Legendary, and pink with six stars for the 44 myth forms, which are listed next to the standard ones. The myth forms of Alicia's, Klen's and Nelluru's weapons have the standard picture, because the game files have no other. The stars are green for Epic and gold for Legendary. The same tiles are used for a hero's weapon and in the parties. Ordinary weapons have a plain tile, because their grade isn't known.

### Parties
Four heroes and their weapons per party, as many parties as you like. The page works out how far their chain skills connect, and while you choose it marks the heroes that make the chain longer. Heroes are only offered weapons they can equip; a saved party with a weapon that doesn't fit is marked, and such a weapon doesn't start a chain.

- The collection and parties are saved in the browser (`localStorage`, key `gt-party-builder`). **Collection → Save a backup file** moves them to another browser.
- Backup files from the old `party_builder.html` page load here too, and the other way round.

### Raid
The four bosses of a raid season with their element and fever day, and up to 12 parties against each. Every hero has a weapon, an accessory, a card stat, an option of the relic and, if they can carry one, a shield; the relic and the merch are the same for the whole party. Heroes and weapons are always shown in their highest form: a hero with the picture of their myth form or ascent, if the game has one, and a weapon with six stars, if it has a myth form. The page shows the chain skills and party buffs, and what is still missing from your collection.

- **Summary image** draws the plan as one picture to share: all parties, the open party of each boss or only one boss, with your own text at the bottom. It is saved as a PNG, or as a JPEG if a PNG would be too large for many chats.
- **Raid file** saves and loads the raid seasons only. It is separate from the backup of the collection: loading one never changes the other. A raid file replaces only the seasons that are in it. A backup from the old page can be loaded in both places, and each takes its own part.
- To add a season, put it first in `seasons` in `guardian-tales/js/raid-data.js`: its number, its scene, and each boss with the element and the fever day. A new boss needs an entry in `boss` and a picture in `images/raid/boss/`.
- When the site is opened from a folder, the browser doesn't let a page save an image made from picture files, so the summary image takes its pictures from `guardian-tales/images/disk.js` (5 MB). The live site never loads that file. After adding or changing a hero, a weapon or anything in `images/raid/`, run `python disk.py` in `guardian-tales/images/` to make it again (it needs Pillow).

### Spoilers
A new hero and their exclusive weapon can be covered until they are out. The lists then show a mosaic with a countdown, and it goes away by itself at the set time, also on a page that is already open. Clicking the mosaic asks first and then shows both right away; the browser remembers that, and **Hide it again** in the hero's details takes it back.

- To cover a hero, add a line with their id and the time to `UNTIL` at the top of `guardian-tales/js/spoiler.js`, for example `bridge_chef: '2027-01-05T13:00+08:00'`. A line whose time has passed can be deleted.
- Search, filters, counts and links don't give a covered hero away, and the weapon is left out of the party's weapon list, because being offered there would tell its type.
- Whoever owns the hero or has them in a party sees them without the mosaic.
- It is a cover, not a secret: the names, texts and pictures are in the site's files and in this repository. The time comes from the visitor's own clock.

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
  css/                  base.css, signs.css (the game's element, role and star signs), guardian.css, raid.css
  js/                   nav.js, data.js (all heroes and weapons), store.js (saved collection and shared pieces),
                        spoiler.js (heroes covered until a set time), texts.js (skill texts with their changes marked),
                        collection.js (Heroes, Weapons), detail.js (one hero), party.js (Parties),
                        team.js (what Parties and Raid share: choosing, chains, buffs), raid.js (Raid),
                        raid-data.js (seasons, bosses and equipment), raid-store.js (saved plan and raid file),
                        raid-image.js (summary image),
                        chain-engine.js (chain skills), portrait-engine.js (moving portraits)
  images/               art/ (whole portraits), card/ (cut around the face), face/ (the hero icons), char/ (the characters
                        seen in the game, 64 x 64 pixels with the feet at the bottom), weapon/, raid/ (bosses, scenes and equipment),
                        disk.js (the same pictures for the summary image, made by disk.py)
  portraits/            the moving portraits, one file each, loaded when a hero is opened
```

- `base.css` and `nav.js` are the same in every category. Each folder has its own copy, so a change to one has to be copied to the others.
- `guardian-tales/portraits/` is about 160 MB, most of this repository. The page works without it: every hero then shows the still picture.
- Marina's portrait is `admiral_default.js`, not `admiral.js`, because ad blockers block that name (`FILE` in `detail.js`). If a portrait stands still only on the live site, look for `ERR_BLOCKED_BY_CLIENT` in the browser console.
- A category does not lead back to the first page. Its pages have no link to it, and the first page opens a category with `location.replace`, so the browser's Back button skips it too.
- To add a tool to a category, add a tab button and a `<section class="tool">` with the same `data-tool` id to its `index.html`, plus its own files in `css/` and `js/`.
- To add a category, create its folder and add a link to the folder (`name/`, without `index.html`) to the first page.
- Addresses on the site do not show `index.html`. The links name the folder, and a page opened by an old address that ends in `index.html` shortens it (`nav.js`, and the script of the first page). Opened from a disk, where no server finds the page in a folder, the first page adds `index.html` to its links.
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
