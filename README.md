# Number Memory

A minimalistic, zero-dependency number memorization tool ready to host on GitHub Pages.

## How It Works

1. Choose a memorization duration (`5`, `10`, or `15` minutes) and press **Start**.
2. After a `3, 2, 1` countdown, a borderless `10 × 40` table of random digits appears with a remaining-time countdown inside the **Done** button and a slim depleting progress bar along the bottom edge of the screen.
   - Click any digit during memorization to toggle a subtle grey highlight on its 4-digit group (click again to revert).
   - Scroll down past the bottom to append more rows on demand.
   - Each session uses a deterministic URL seed (`?seed=<value>`), so sharing or reopening the exact same URL reproduces the identical table (including scrolled-in rows) with any timer (`5`, `10`, or `15` minutes).
3. When time runs out (or you press **Done**), the digits disappear and an empty editable grid of the same size appears with a 15-minute recall timer shown inside **Done** and on the bottom progress bar. Entering a digit automatically advances focus to the next empty cell (left-to-right, top-to-bottom).
4. Press **Done** (or wait for the 15-minute timer to expire) to grade your recall: correct digits are green, wrong or missed digits are red, rows score `40` (0 mistakes), `20` (1 mistake), or `0` (2+ mistakes), and the results screen shows the time taken for memorization and recall.
5. Press **Retry** to start another round.

## Publish on GitHub Pages

1. Push this directory to a GitHub repository (with `index.html` and `.nojekyll` at the repository root).
2. In your repository on GitHub, go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose branch `main` and folder `/ (root)`, and click **Save**.

## Tests

```bash
node --test tests/logic.test.js
```

## Offline & Install (PWA)

Includes a web app manifest (`manifest.webmanifest`), PNG/SVG icons (`icons/`), and a network-first service worker (`sw.js`) scoped strictly to `./`, so when hosted on GitHub Pages it installs and launches directly at your repository subpath (e.g. `https://<user>.github.io/<repo>/`) and works offline.
