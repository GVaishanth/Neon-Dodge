# NEON DODGE // PACKET FLIGHT

A standalone Three.js browser game about piloting a living data envelope through a twisting fibre-optic Ethernet tunnel. The envelope is the vehicle: the player steers its heading, pitches its nose, and rolls the whole packet while avoiding incoming traffic, keeping clear of the tunnel walls, and collecting data cores.

## Play online

GitHub Pages deployment: <https://gvaishanth.github.io/Neon-Dodge/>

## Run locally

Open the repository through a small local web server rather than `file://`:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.

## Flight controls

| Input | Action |
|---|---|
| **W / S** | Pitch the envelope forward / backward |
| **A / D** | Steer the heading left / right |
| **Q / E** | Roll clockwise / anticlockwise |
| **Arrow keys** | Pitch and heading aliases |
| **V** | Switch between first-person and third-person camera views |
| **H** or **HITBOXES** | Toggle collider outlines in third-person |

The envelope body and its collision volume are reduced by 10%. First-person view places the camera inside the packet and forces hitbox outlines on; the hitbox toggle is locked in that mode. Returning to third-person restores the previous hitbox setting. Use the large camera switch below the title or press V to change views. The HUD reports the active camera mode. Flight controls use acceleration, inertia, damping, and angular limits. The envelope continues moving through the tunnel while its orientation changes the direction of travel. On touchscreens, use the six on-screen flight keys.

## Environment and collision

- The tunnel uses a dark structural shell, modular curved wall panels, visible panel seams, structural ribs, embedded neon circuit traces, and wall lamps.
- Tunnel walls are real boundaries. The game checks the oriented envelope's projected extent against the inner tunnel radius.
- The envelope has a 3D oriented-box collider. Incoming packets use oriented-box collision checks against it.
- Collectible signal cores use sphere-vs-oriented-box collision checks.
- Press **H** or tap **HITBOXES** to inspect the envelope, obstacle, and core collision volumes.
- Collision and flight-control math are isolated in `collision.mjs` and `flight.mjs` and covered by Node's built-in test runner.

Run tests with:

```bash
node --test tests/*.test.mjs
```

## Publish with GitHub Pages

The repository's `.github/workflows/deploy.yml` publishes the root directory to GitHub Pages on each push to `main`. In repository settings, the Pages source must be set to **GitHub Actions**.

## Progress and dependencies

- Personal best is stored locally in the browser using `localStorage` (`nd-best`). It does not sync between devices.
- Three.js 0.160.0 is loaded from jsDelivr through an import map, so an internet connection is needed when opening the game.
- No KUMODeck SDK, keys, cloud saves, or KUMODeck files are included.

## Flight handling

Pitch, heading, and roll use spring-assisted self-levelling. Holding a key applies steering torque; releasing it smoothly returns the envelope toward neutral instead of leaving it drifting toward a wall. Steering angles are bounded, and Q/E roll remains independent from heading.
