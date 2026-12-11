# When the Mountain Calls

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/recx82-ship-it/when-the-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/recx82-ship-it/when-the-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike, built for the make.fun bounty
["When the Mountain Calls: The ASCII Roguelike"](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?r=17s3abg9)
($8 pot, winner-take-all, free entry).

One adventurer, shown as `@`, crosses a seeded mountain pass of nine connected
regions, one keyboard turn at a time. Each seed sets a single quest — recover a
relic, break a curse, or drive out a beast — and a true clue, read from a
weathered signpost in the Pinewood, points the way. The gear you find opens the
way: rope crosses the chasm, a lantern lights the Dark Hollow, climbing gear
scales the Cliff Face, a short bow shoots at range, and herbs heal. Turn back
through a region you have left and the pass has changed behind you: rockfall
blocks the old way and something new stirs. Death ends the run.

## Play

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
dependencies, no network requests — the game is pure ASCII and CSS drawn on a
canvas, and it plays offline.

- **Move:** arrow keys, or `h j k l` / `y u b n` (diagonals included)
- **Fight:** bump a foe to strike it with your blade
- **Shoot:** `f` then a direction — loose an arrow (the bow shoots in any of
  the eight directions)
- **Heal:** `q` — eat a herb (+5 HP)
- **Wait:** `.`
- **Help:** `?`
- **Restart:** `R` (same seed) · **New mountain:** `M` (new seed)
- **Space / Enter:** begin, and climb again after a run ends

Every run is seeded (mulberry32), so `?seed=30` always plays the same mountain.
Your best run is kept in the browser.

## The mountain

Nine regions, Low Meadow to The Summit, each with its own terrain and temper:
pinewood, goat track, scree, a chasm crossed only by rope, an old shrine, a
cliff face only climbing gear can scale, a dark hollow only a lantern lights,
and the summit. The foes behave differently and the choice is the game:
mountain goats charge, grey wolves run you down two steps a turn,
stone-throwers hold their range and hurl stones, cave bats hide in the dark
until your lantern finds them, wardens guard the high ground, and the beast
waits at the top. Positioning and choke points matter; so does knowing when to
shoot from range, when to spend a herb, and when to turn back.

## Files

- `game/` — the playable game (static files: `index.html` + `src/*.js`)
  - `game/src/config.js` — constants: regions, enemies, gear, quests
  - `game/src/random.js` — seeded RNG (mulberry32)
  - `game/src/world.js` — the rules: generation, movement, combat, quests,
    the pass changing behind you (no DOM in this file)
  - `game/src/render.js` — the canvas ASCII renderer and side panel
  - `game/src/input.js` — the turn-based keyboard queue
  - `game/src/shots.js` — deterministic scene staging for the screenshots
  - `game/src/main.js` — boot, screens, shot mode
- `screenshots/` — four renders of the game's own code, seed 30: title, a
  live encounter, the changed pass on the way back, and the run's end
- `main.ts` — the make.fun program (Node 22, stdlib only): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the vendored make.fun library, unchanged
- `serve.ts` — local static server for play-testing
- `shots.json` — the four screenshot scenes and their fixed seeds

## Art

Original ASCII only. No external assets, no fonts, no network requests.
MIT licensed (see `LICENSE`).
