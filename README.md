# Optimizer Tools

A small set of optimisation tools that run entirely in the browser: no build step, no server and no external libraries.

**Live site:** https://tengweikang.github.io/optimizer/

## Tools

### Tile Clear Solver
Draw an X × Y board of numbers (0–9) or letters (A–Z). Tapping a tile removes it and every identical tile connected to it (up, down, left, right), and the tiles above fall down. The solver finds the fewest taps that clear the board and shows every step.

### Target Optimizer
Enter a target value and the items you own (value, quantity and whether Boost applies). It finds the combination that reaches the target with the least waste above it, then the fewest items, or the other way round.

- Every item counts as `value × (1 + Global bonus)`.
- Items with Boost on count as `value × (1 + Global bonus) × (1 + Boost)`.

### TT2 Skill Tree Optimizer
For Tap Titans 2. Paste the stats export from the game (or use **Paste from clipboard**), choose the damage type (Clan Ship, Pet, Heavenly Strike, Shadow Clone, Dagger or Gold Gun) and the gold type (Fairy, Heart of Gold or Chesterson), then press **Calculate**.

- It finds the skill tree with the best balance of **damage**, **gold**, **push speed** (titan skip and stage skip) and **mana** for your skill points. It checks every valid tree, following the tier SP requirements, parent skills and stage requirements.
- **Balance** sets how much gold and push speed count next to damage: **Damage only**, **Balanced** (gold 0.7, push 0.5) or **Pushing** (gold 0.3, push 1.5), or type your own weights. Fill in **Mana now** (your mana as a % of what your spells need) to make it keep your spells up.
- It shows what to change from your current tree. It can plan a full respec, or spend only your unspent SP.
- **Copy JSON** copies the result as `{"Version": "…", "Skills": {"TapDmg": 2, …}}`, listing every skill above level 0.
- Damage and gold use the community's build weights (the ones [rawrzcookie's Skill Tree Builder](https://tt2.rawrzcookie.com/spopti) uses), checked against the [TT2 wiki](https://tap-titans-2.fandom.com/wiki/Builds)'s build descriptions. Push speed and mana are worked out from the game's titan skip, stage skip, spell mana and multi-cast data, with a few estimates the data does not give. The page's **Model** section shows every formula, weight and estimate.
- Skill costs, tiers and bonus values (game version 8.2.0) are the game's skill table, as published in rawrzcookie's Skill Tree Builder and checked against the game's data files.
- Checks: `node tests/tt2-check.js` (no packages needed) checks the skill table, compares the solver with a brute-force search, and checks the model and the solver's proven bound on full-size trees.

## Run locally
Open `index.html` in any modern browser.

## Publish with GitHub Pages
The site is served straight from the `main` branch:

1. Push this repository to GitHub. The repository must be public on a free GitHub plan.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, then click **Save**.
4. After a minute or two the site is live at the URL above. Every later push to `main` updates it automatically.

`.nojekyll` tells GitHub Pages to serve the files as they are, without running Jekyll.

## Search engines
The site asks every search engine not to list it. `index.html` contains:

```html
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
```

- There is deliberately **no `robots.txt` that blocks crawlers**. A crawler that is blocked never reads the page, so it never sees `noindex`, and the URL can still be listed if another site links to it. Also, a `robots.txt` in this repository would be served at `/optimizer/robots.txt`, and search engines only read the one at the domain root.
- GitHub Pages cannot send an `X-Robots-Tag` header, so the meta tag is the only control available.
- `noindex` hides the site from search results. It does not make the site private: anyone with the link can still open it.
