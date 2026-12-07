# Rhythm Road

A two-level night-drive rhythm game. Barrier rows rush toward the car and block
two of three lanes. Read the beat, slide into the open gap, and hold your combo
through sliding hazards and paired rows.

## Run it

Open `index.html` in a browser. No build step, dependencies or network access.

## Controls

| Action | Input |
| --- | --- |
| Switch one lane | `A` / `D` or `&larr;` / `&rarr;` |
| Jump straight to a lane | `1` / `2` / `3` |
| Mute the metronome | `M` |
| Restart the run | `R` or the restart button |

Touch controls appear on narrow screens.

## How a run works

- The road has three lanes. Every barrier row blocks two of them and leaves one
  open gap, marked with a chevron.
- Rows arrive on the beat. The four squares at the top of the road pulse with
  the metronome; the next row is visible about two seconds before it reaches the
  car.
- Be in the open lane when the row crosses the car. You can switch at any time.
- A clean row is **GOOD** (100 points). Switching within 0.3 seconds before the
  crossing is **PERFECT** (150 points).
- Combo adds 10 points per row, capped at 8 rows. A miss resets the combo.
- The side panel and the strip under the road name the next open gap.
- Three misses empty the groove meter and end the run.

## Levels

**Two-Step** — sixteen static rows on a steady beat. The gaps alternate so you
learn to move one lane at a time and read the chevrons.

**Crossfade** — twenty rows at a faster beat. Some gaps slide to a new lane 0.8
seconds before impact; the opening lane is telegraphed with a dashed gold box.
Three paired rows arrive 0.6 seconds apart and demand two quick switches.

## Scoring

- 100 per clean row, 150 for a perfect.
- Up to 80 combo bonus per row.
- 500 for clearing Two-Step, 1000 for clearing Crossfade.
- 25 per point of best combo at the end.
- Best score is saved in the browser.

The run fails when the groove meter reaches zero. Clear both levels to win.

## Playing tips

- Watch the mint chevron and the strip under the road, not the barrier stripes.
  The gap is the only lane that matters.
- Switch one lane at a time; the direct keys `1` `2` `3` are there for panic
  saves across two lanes.
- On Crossfade, the dashed gold box marks the lane that is about to open. Move
  after the box becomes the chevron.
- The perfect window is the last 0.3 seconds before the row crosses the car.
  Switching early still clears the row and keeps the combo.

## Tests

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
node tests/beat.js
```

Built with plain HTML, CSS and JavaScript. No assets or libraries.
