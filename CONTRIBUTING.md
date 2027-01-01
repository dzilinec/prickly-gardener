# Contributing

If you enjoy the game and want to make something better, you are welcome to. This is a hobby project, so nobody is paid for contributions, and replies may take a while.

## How a change gets into the game

1. For anything bigger than a small fix, open an issue first and describe the idea. That way you do not spend an evening on something that does not fit.
2. Fork the project, make your change and run the tests.
3. Open a pull request that says what changes for the player. Add a screenshot if it changes how the game looks.
4. The author tries it out and decides. Nothing is added without the author's approval, and some good ideas will still be turned down because they do not suit the game.

## What suits the game

- **Children play it.** No blood, no cruelty and nothing that kills the hedgehog without a fair warning.
- **Dangers look like part of the garden.** A little puffball sleeps before it wakes up, for example. Avoid frames and flashing markers that look like an error.
- **Only original work.** Do not copy art, music, rooms or names from other games.
- **It works by touch.** Every new control needs a way to use it on a phone.
- **It stays light.** No libraries, ads, tracking or downloads from other sites.
- Text in the game is in simple English.

AI tools are fine. Say in the pull request that you used one, and test the result yourself.

## Tests

You need Python 3 and Chrome or Edge.

    python tests/run.py

The first line shows how many checks passed and failed. If you change a rule on purpose, update its test in `tests/unit.js` too.

## Rights to your contribution

By opening a pull request you confirm that the work is yours to give. You keep your copyright, and you let the author of The Prickly Gardener use, change and publish your contribution as part of the game, under any licence and without payment. This includes app store versions, even if those are one day paid.

If you do not agree with that, please do not open a pull request. You may still change your own copy under the [licence](LICENSE.md).
