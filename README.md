# NEON DODGE

A Three.js 3D flight game where you pilot a data packet through a neon Ethernet tunnel, dodge dynamic hazards, and protect your packet's integrity.

**Play:** https://gvaishanth.github.io/Neon-Dodge/

## Overview

NEON DODGE is a browser-based 3D arcade flight game. You control a steerable data-envelope packet travelling through a fibre-optic Ethernet tunnel. Navigate incoming traffic and set-piece obstacles, avoid scraping the tunnel walls, collect data cores, and build combo rewards while keeping your integrity above zero.

## Features

- **3D packet flight:** Steer heading, pitch, and roll with acceleration, inertia, damping, and self-levelling controls.
- **First- and third-person views:** Switch camera perspectives during a run.
- **Integrity and wall scraping:** Integrity starts at 100%. Packet impacts and sustained wall contact cause damage; there is no automatic integrity regeneration.
- **Combo scoring:** Near misses, data-core collection, and clean obstacle passages build combo rewards, up to a 5× multiplier.
- **Obstacle encounters:**
  - Rotating data gates with roll-aligned apertures.
  - Timed laser barriers with active and safe phases.
  - Three-blade rotating turbines with a moving open sector.
  - Paired closing walls that change the available opening.
- **Encounter scheduling:** A shared spacing policy prevents set-piece encounters from spawning too close together.
- **Distance-based progression:** Five link tiers increase flight speed and hazard spawn pressure as the packet advances toward the 6 km destination.
- **Sector environments:** Five themed tunnel sectors progressively shift the tunnel's lighting, signal colours, and atmosphere with a short cross-fade at each distance boundary.
- **HDR neon bloom:** Emissive tunnel channels, packet details, and hazards receive a post-processing glow, with render quality selected from available device capabilities.
- **Selective real-time shadows:** A close-range directional shadow light adds depth to the tunnel cladding, envelope, incoming traffic, and selected solid hazard components, with tiered shadow-map budgets.
- **Run milestones and achievements:** Five route checkpoints, a live run objective, and six run-scoped achievements for collection, precision, hazard clears, clean travel, and route completion.
- **Run performance summary:** End-of-run statistics show distance, score, remaining integrity, collected cores, near misses, cleared encounters, checkpoints, and the full unlocked/locked achievement record.
- **Local career saves:** Versioned browser storage tracks total runs, completed links, career-best score, farthest distance, cumulative distance and event totals, and achievements unlocked across runs. Existing `nd-best` personal-best data is migrated automatically.
- **Warnings and hitbox debug:** Directional hazard cues and collider outlines help communicate and inspect collision geometry.
- **Pause and restart:** Pause or resume a run, or restart from the pause overlay.
- **Touch controls:** On-screen flight controls are available on touchscreens.

## Controls

| Input | Action |
|---|---|
| **W / S** | Pitch forward / backward |
| **A / D** | Steer heading left / right |
| **Q / E** | Roll clockwise / anticlockwise |
| **Arrow keys** | Pitch and heading aliases |
| **V** | Switch first-person / third-person view |
| **P / Escape** | Pause / resume |
| **H** | Toggle hitbox outlines in third-person |

On touchscreens, use the on-screen flight keys.

## Distance progression

The 6 km link is divided into five 1.2 km tiers: **HANDSHAKE** (0–1.2 km), **ROUTING** (1.2–2.4 km), **TRAFFIC** (2.4–3.6 km), **OVERDRIVE** (3.6–4.8 km), and **CORE LINK** (4.8–6.0 km). Flight speed and packet/set-piece hazard spawn pressure ramp continuously within each tier, with a tier notification at each boundary. The HUD shows the current tier, within-tier progress, and total link distance. Core reward frequency is unchanged.

## Run locally

The project uses browser ES modules. Serve the repository through a local web server rather than opening `index.html` directly with `file://`.

```bash
python -m http.server 8000
```

Open http://localhost:8000 in your browser.

## Run tests

The automated unit and regression suite uses Node.js's built-in test runner:

```bash
node --test tests/*.test.mjs
```

The suite covers flight and collision logic, obstacle behavior, encounter-spacing rules, progression and sector boundary continuity, run milestones/achievements, end-of-run summaries, local-save migration, corrupted data recovery, storage failures, and career-save round trips.

### Collision fairness and high-speed pass-through protection

Obstacle collision checks sweep the envelope between its previous and current frame positions using bounded spatial substeps. The broadphase range expands with frame travel so a fast frame cannot skip a thin encounter's narrow collision window. Regression tests cover a thin obstacle crossed between two non-overlapping endpoints and a path that safely misses beside it.

This is discrete swept-position sampling with the current frame orientation, not a full continuous rigid-body solver. It reduces translation tunneling at the game's bounded frame step; it does not replace manual collision validation across real devices.

### Collision impact feedback

Accepted collision damage triggers a brief severity-tinted screen flash. Light, medium, and heavy impacts use distinct peak intensities and fade durations; the response is driven by simulation delta time and does not alter collision detection, integrity loss, cooldowns, or handling. Unit tests cover severity thresholds, invalid inputs, retriggering, and fade completion.

### Gameplay feel regression baseline

The P04.1 baseline suite compares flight response and sustained wall-scrape damage at 30, 60, and 120 Hz. It checks bounded flight angles, self-levelling after input release, and near-equivalent damage over an equal one-second contact window. These checks protect deterministic behavior across common frame rates; they do not establish subjective handling quality or replace hands-on playtesting.

Run the complete suite with:

```bash
node --test tests/*.test.mjs
```

### Browser QA

The Chromium smoke suite checks WebGL 2 startup, camera and hitbox controls, pause/resume/restart, personal-best migration, desktop/tablet/mobile canvas sizing, horizontal overflow, and uncaught browser JavaScript errors. Regression tests also sweep progression multipliers and sector palette values across the full route and verify career-save round trips.

To run it locally, install Playwright and its Chromium browser:

```bash
npm install --no-save --package-lock=false playwright@1.56.1
./node_modules/.bin/playwright install chromium
python -m http.server 4173
```

In another terminal, run:

```bash
node --test tests/browser-smoke.mjs
```

GitHub Actions runs this browser suite alongside the unit tests on pushes and pull requests. The CI browser uses Chromium with SwiftShader; this is a headless smoke check, not a substitute for manual playtesting across real devices and GPUs.

## Technology

- JavaScript ES modules
- Three.js 0.160.0, loaded from jsDelivr through an import map
- Three.js post-processing via EffectComposer, UnrealBloomPass, and OutputPass
- Node.js built-in test runner
- Playwright with Chromium for browser smoke tests
- GitHub Actions for automated checks and GitHub Pages deployment

An internet connection is required to load Three.js from jsDelivr.

## Deployment

The game is published through GitHub Pages. The deployment workflow in `.github/workflows/deploy.yml` publishes the repository root when changes are pushed to `main`. Set the repository's Pages source to **GitHub Actions**.

## Saved progress

Career data is stored locally in the browser using versioned `localStorage` (`nd-save-v1`). Existing personal-best values in `nd-best` are migrated and kept in sync for compatibility. Career data does not sync across devices and is not uploaded to a server. If browser storage is unavailable, the current run continues but its results cannot be persisted.

## Project notes

- Collision and flight-control logic are kept separate from rendering.
- HDR bloom uses Three.js r160's HalfFloatType EffectComposer targets, UnrealBloomPass, and OutputPass so emissive radiance is preserved before the final ACES/output transform.
- The bloom path is enabled only when WebGL 2 exposes `EXT_color_buffer_float`; failed module loading or render initialization falls back to direct scene rendering.
- The composer pixel ratio is capped by a conservative hardware-aware profile. This is a resolution cap, not a measured GPU benchmark.
- HDR bloom and shadow mapping are presentation-only; they do not change collision geometry, simulation timing, or gameplay state.
- One player-following directional shadow light uses a tightly bounded orthographic camera. The kilometre-scale merged tunnel meshes are receiver-only to avoid expensive shadow-caster submissions.
- Shadow-map resolution and coverage scale with the graphics profile (512²/1024²/2048² maps).
- Solid envelope surfaces, incoming packet bodies, rotating gate rails, turbine blades/hub, and closing-wall panels cast shadows. Emissive linework, wire overlays, transparent effects, and the laser beam do not.
- Obstacle collision volumes are designed to follow their visible geometry.
- The game does not include KUMODeck SDK integration, cloud saves, or KUMODeck files.
