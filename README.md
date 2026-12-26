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
```

- `base.css` and `nav.js` are the same in every category. Each folder has its own copy, so a change to one has to be copied to the others.
- A category does not lead back to the first page. Its pages have no link to it, and the first page opens a category with `location.replace`, so the browser's Back button skips it too.
- To add a tool to a category, add a tab button and a `<section class="tool">` with the same `data-tool` id to its `index.html`, plus its own files in `css/` and `js/`.
- To add a category, create its folder and add a link to the first page.
- Every HTML file must have the `noindex` tag described under [Search engines](#search-engines).

## Run locally
Open `index.html` in any modern browser.

## Publish with GitHub Pages
The site is served straight from the `main` branch:

1. Push this repository to GitHub. The repository must be public on a free GitHub plan.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, then click **Save**.
4. After a minute or two the site is live, and the same page shows its address. Every later push to `main` updates it automatically.

`.nojekyll` tells GitHub Pages to serve the files as they are, without running Jekyll.

## Search engines
The site asks every search engine not to list it. Every HTML file, in every folder, must contain this tag in its `<head>`:

```html
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
```

- There is deliberately **no `robots.txt` that blocks crawlers**. A crawler that is blocked never reads the page, so it never sees `noindex`, and the URL can still be listed if another site links to it. Also, a `robots.txt` in this repository would be served at `/optimizer/robots.txt`, and search engines only read the one at the domain root.
- GitHub Pages cannot send an `X-Robots-Tag` header, so the meta tag is the only control available. A page without it can be listed.
- `noindex` hides the site from search results. It does not make the site private: anyone with the link can still open it.
