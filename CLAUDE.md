# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**The Prickly Gardener**: a free, noncommercial browser game that children play. Plain JavaScript, canvas and Web Audio, with no libraries and no build step. It must keep running straight from `file://`.

## Commands

    python tests/run.py                                   # all tests (about 30-60 s), needs Python 3 and Chrome or Edge
    python tests/run.py fx.html#mayor fx.html#Tmenu@812,375   # also save screenshots, optionally at a window size

There is no linter and no option to run a single test. Screenshots go to `hedgehog-tests/` in the system temp folder. Scenes are `fx.html#<name>` (see `tests/fx.js`) and `shot.html#<room index>,<mode>` (`tests/shot.js`).

The output starts with `ok: N failed: M`. The `INFO` lines, the six fuzz results (`"bad":[]` expected) and the thirteen audio renders (`"nan":0` expected) are not counted there, so read them too. Fuzz win counts come from a random bot and only show relative difficulty.

To play, open `index.html`. Adding `?test` to the address turns on "Test a room" in the menu (`?test=off` turns it off). The flag is stored per origin, so the local copy and the public site need it separately.

## Architecture

Scripts are classic (not modules) and share one global scope. `index.html` loads them in dependency order: `levels.js`, `rules.js`, `hoho.js`, `music.js`, `touch.js`, `view.js`.

- **`rules.js`** has no DOM access. `Game.step(dt, dirs, runs)` advances the simulation and reports what happened by pushing to `game.events` with `emit(type, x, y, kind)`.
- **`view.js`** runs the loop: `tick` steps the game, `effects` turns events into particles and sounds, `draw` paints. A new thing that should be seen or heard usually means an `emit` in the rules and a handler in `effects`.
- **`levels.js`**: each map is the left half plus the middle column and is mirrored. `level.time` and the foe counts are scaled by `MODES`, so a change there affects all difficulties.
- **`music.js`** synthesises everything at run time. `TUNES` is indexed like `LEVELS`, with the duel tune last. The mayor's laugh is a separate looping layer beside his tune, so it can be muted once he is beaten.
- **`hoho.js`** is a recording stored as base64 16-bit PCM (24 kHz mono). Do not print the file.
- **`touch.js`** loads before `view.js` and uses game objects only after the first touch.

Randomness in the rules comes from the seeded `rnd()`, with separate seeds for extras such as the ladybird, so that adding one does not change how a room is laid out. A finished room can be revisited from its seed.

Saved data is in `localStorage` under the `prasivka-` prefix (the game's former name); renaming it would lose players' progress.

## Tests

`tests/run.py` copies the game scripts into a temp folder and injects one test script into `index.html`. A new game script has to be added to both `index.html` and the copy list in `run.py`. Unit tests in `tests/unit.js` call the game's globals directly, using `mk()` to build a bare room. When a rule changes on purpose, update its test.

## Design rules

- No blood or cruelty, and nothing that kills the hedgehog without a fair warning.
- Dangers look like part of the garden; no frames or flashing markers that look like an error.
- Only original art, music, rooms and names. Third-party assets must be free to reuse and listed in `README.md`.
- Every control needs a touch equivalent.
- No ads, tracking or downloads from other sites. The one exception is the share counter, which is described in `README.md`.
- Text in the game is simple English.

## Publishing

Pushing to `main` publishes the game through GitHub Pages at https://dzilinec.github.io/prickly-gardener/, so ask for approval before every push. Commit with the repository's own git identity, not the global one.

The files in the working copy use CRLF line endings; keep them (`sed -i` may rewrite them).
