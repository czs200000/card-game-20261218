# Emberfall — Lantern Duels

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/czs200000/card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/czs200000/card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A complete, original card duel that runs offline in a desktop browser from
plain static files. You are the Lantern Keeper; across three shrine lanes
sits the Owl Warden, who telegraphs its intent — **Assault, Ward or Ritual** —
every round and always keeps its word. Read it, counter it, and gutter its
lantern before yours goes dark.

Bounty: https://make.fun/bounty/best-card-game-20261218-0000

## How to play

- **Goal.** Reduce the Warden's life to 0 before it does the same to you.
  Three difficulties: Novice (26 life), Adept (30), Master (34).
- **Ember.** Your energy grows by 1 each round (2, 3, 4 … 10) and refills.
  Cards cost Ember, shown in the orange pip.
- **Three shrine lanes.** One creature per lane per side. A creature standing
  on its own family's shrine hits for +1 Attack; shrines rotate every round,
  so the best lane keeps moving.
- **Attacking.** Click a gold-ringed creature: it strikes straight across —
  the creature opposite, or the rival hero if that lane is empty. A **Guard**
  creature steps across and intercepts hero strikes.
- **Four families.** Ember ▲ burns Grove ◆, Grove drinks Tide ●, Tide douses
  Ember — a favoured attacker deals +1. Gale ✦ is wild and always Swift.
- **Resonance.** Your second card of a family in one turn costs 1 less; the
  third costs 1 less and draws a card. Committing to a suit pays.
- **Keywords.** Swift (attacks at once), Guard (intercepts), Drain (heals
  your hero), Shield (blocks one hit), Thorns (bites back), Surge (on play).
- **Intent.** The Warden announces Assault (+1 Attack), Ward (Shield for its
  frailest creature) or Ritual (heal 2) a round ahead. Trade, race or save
  removal accordingly — its choices are readable and counterable.
- **Fatigue.** Drawing from an empty deck costs growing life. Finish it.

Controls: mouse, or keyboard — `1`–`8` select a card, `Q`/`W`/`E` choose a
lane or attack, `Space` ends the turn, `H` rules, `M` mute, `Esc` cancels.
All sound is synthesized with WebAudio; there are no external assets and the
game makes no network requests.

## Layout

- `game/index.html` — page shell; `game/style.css` — lantern-lit table,
  card faces, animations (deal, lunge, hit, float numbers).
- `game/src/cards.js` — the 23-card catalogue: four families, creatures,
  spells, keywords, deck list.
- `game/src/engine.js` — pure duel state and rules (Ember, shrines,
  Resonance, combat, Guard intercepts, intent) plus the Warden's brain:
  greedy play scoring with shrine/trade/lethal awareness and attack values.
- `game/src/render.js` — DOM renderer: hero rows, lanes, hand, log, ember
  meter, floating combat numbers, drifting ember-mote sky.
- `game/src/audio.js` — generated WebAudio effects, pentatonic resonance
  chimes, win/loss stingers.
- `game/src/main.js` — input, turn flow, the Warden's animated turn,
  title/help/victory/defeat overlays, keyboard play.
- `game/src/shots.js` — deterministic showcase states for screenshots
  (`?shot=title|table|win|loss`), built from real engine pieces.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
  vendored `vendor/makefun-game.ts`.
- `screenshots/` — title, mid-duel table, victory and defeat, real renders.

Run locally with any static server, e.g. `python3 -m http.server -d game`,
then open the page. Verify the hand-in with
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see `LICENSE`.
