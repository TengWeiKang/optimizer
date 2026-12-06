# Optimizer Tools

A single-page set of optimisation tools that runs entirely in the browser: no build step, no server and no external libraries.

**Live site:** https://tengweikang.github.io/optimizer/

## Tools

### Tile Clear Solver
Draw an X × Y board of numbers (0–9) or letters (A–Z). Tapping a tile removes it and every identical tile connected to it (up, down, left, right), and the tiles above fall down. The solver finds the fewest taps that clear the board and shows every step.

### Target Optimizer
Enter a target value and the items you own (value, quantity and whether Boost applies). It finds the combination that reaches the target with the least waste above it, then the fewest items, or the other way round.

- Every item counts as `value × (1 + Global bonus)`.
- Items with Boost on count as `value × (1 + Global bonus) × (1 + Boost)`.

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
