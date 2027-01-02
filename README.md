# The Prickly Gardener

A free browser game. A hungry hedgehog looks after a garden of twelve rooms. Fill its belly with seeds and save the garden from slugs and other pests before they eat it all. Burst diamonds to clear the mushrooms and find the hidden burrow.

Made by a human and AI: the ideas, choices and play-testing are human, and the code, drawings and music were written with Claude, an AI model. The one recorded sound is listed below.

## Play

**[Play in your browser](https://dzilinec.github.io/prickly-gardener/)**

You can also download the project and open `index.html`. There is nothing to install.

| Keys | |
|---|---|
| Arrows | Move. Tap the same arrow twice and hold it to sprint |
| Space | Plant a diamond |
| X | Set off a diamond, if you have the trigger |
| P or Esc | Pause |
| M, N | All sound, music only |

On a phone or tablet, press the ring on the left to move and use the button to plant. The garden fills the screen and the picture follows the hedgehog. On an iPhone, tap Share and then Add to Home Screen to play without the browser bars. Touch play has not been tested on many devices yet, so reports are welcome.

The game has no ads and no accounts, and it does not track players. Progress is stored only in your browser. The one thing counted is how many times the game was shared: after you share it, the game sends one request to the free counter [Abacus](https://abacus.jasoncameron.dev), which adds one to a number. The game sends no details about you, though the counter's server sees your internet address, as any server does.

## Changing the game

It is a hobby project that anyone may improve for fun. There is no pay and no obligation. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to suggest a change.

The game is plain JavaScript with no libraries and no build step.

| File | What it holds |
|---|---|
| `levels.js` | The twelve rooms and the difficulty settings |
| `rules.js` | How the game works, without any drawing |
| `view.js` | Drawing, menus, sound effects and the main loop |
| `touch.js` | Touch controls and the status bar |
| `music.js` | Music and animal sounds |
| `hoho.js` | The mayor's laugh: a CC0 recording by Joseph Sardin, from [BigSoundBank](https://bigsoundbank.com) |
| `tests/` | Automatic tests |

A new room in `levels.js` is the easiest place to start. Add `?test` to the address and the menu lets you start any room directly, without saving anything.

## Plans

Better play on phones and tablets first, then apps for Android and iPhone.

## Licence

You may play, share and change the game for any noncommercial purpose under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Selling it, or publishing it to earn money, is not allowed.
