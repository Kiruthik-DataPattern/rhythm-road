# Headless checks

Run from the project root with Node (no packages required):

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
node tests/beat.js
```

`harness.js` stubs the DOM and canvas and runs the real fixed-step update loop.
The progression check steers into each upcoming gap on both levels, including
the sliding and paired rows. The damage check records three misses, confirms the
failure state, and restarts the run. The beat check scores a perfect switch and
verifies the Crossfade row layout.
