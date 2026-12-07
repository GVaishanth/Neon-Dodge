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
4. Under **Build and deployment**, set the source to **GitHub Actions**.
5. The workflow in `.github/workflows/deploy.yml` publishes the repository root automatically on every push to `main`.
6. The published URL is `https://GVaishanth.github.io/Neon-Dodge/`.

## Controls

- **A / D** or **Left / Right**: move sideways.
- **W / S** or **Up / Down**: move vertically.
- On touchscreens, use the on-screen directional buttons.
- **H** or the **HITBOXES** button: toggle collision-volume debug outlines.

## Collision geometry

- Packets use box hitboxes with their actual width, height, and depth.
- Data cores use a sphere hitbox enclosing the visible core and halo.
- The player uses a camera-centred POV box in the cable's path-local coordinate frame.
- Movement is clamped so the POV box remains within the cable interior.
- Press **H** or tap **HITBOXES** to inspect the player box, packet boxes, and core spheres.
- The collision math is isolated in `collision.mjs` and covered by Node's built-in test runner.

Run tests with:

```bash
node --test tests/*.test.mjs
```

## Progress and dependencies

- Personal best is stored locally in the browser using `localStorage` (`nd-best`). It does not sync between devices.
- Three.js is loaded from jsDelivr through an import map, so an internet connection is needed when opening the game.
- No KUMODeck SDK, keys, cloud saves, or KUMODeck files are included.
