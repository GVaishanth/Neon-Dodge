# NEON DODGE // PACKET RUN

A standalone browser game: race through a twisting fibre-optic ethernet cable, dodge incoming data packets, and collect glowing data cores.

## Run locally

Open `index.html` in a modern browser. For best results, use a small local web server instead of `file://`:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.

## Publish with GitHub Pages

1. Create a GitHub repository, for example `neon-dodge`.
2. Upload `index.html`, `game.js`, and this `README.md` to the repository root.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose `main` and `/(root)`, then save.
6. Wait for GitHub Pages to publish the site. The URL will be `https://YOUR-USERNAME.github.io/neon-dodge/`.

## Controls

- **A / D** or **Left / Right**: move sideways.
- **W / S** or **Up / Down**: move vertically.
- On touchscreens, use the on-screen directional buttons.

## Progress and dependencies

- Personal best is stored locally in the browser using `localStorage` (`nd-best`). It does not sync between devices.
- Three.js is loaded from jsDelivr through an import map, so an internet connection is needed when opening the game.
- No KUMODeck SDK, keys, cloud saves, or KUMODeck files are included.
