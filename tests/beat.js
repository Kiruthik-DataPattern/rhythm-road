'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(5);

while (vm.runInContext('rows[0].arrive - elapsed', h.sandbox) > 0.9) h.tick(1);
vm.runInContext('setLane(0);', h.sandbox);
while (vm.runInContext('rows[0].arrive - elapsed', h.sandbox) > 0.08) h.tick(1);
vm.runInContext('switchLane(1);', h.sandbox);
for (let i = 0; i < 12; i++) {
  h.tick(1);
  if (vm.runInContext('resolvedCount', h.sandbox) > 0) break;
}
const graded = vm.runInContext('({ resolved: resolvedCount, score, combo })', h.sandbox);
if (graded.resolved !== 1) throw new Error('First row did not resolve: ' + JSON.stringify(graded));
if (graded.score !== 160 || graded.combo !== 1) {
  throw new Error('Perfect switch was not scored as expected: ' + JSON.stringify(graded));
}

vm.runInContext('loadLevel(1);', h.sandbox);
if (vm.runInContext('rows.length', h.sandbox) !== 23) throw new Error('Paired rows missing from Crossfade');

const steer = [
  'var next = rows.filter(r => !r.resolved).sort((a, b) => a.arrive - b.arrive)[0];',
  'if (next && next.arrive - elapsed < 0.35) { player.lane = next.gap; player.x = LANES[next.gap]; }'
].join('\n');

let shifted = false;
for (let frame = 0; frame < 60 * 30; frame++) {
  vm.runInContext(steer, h.sandbox);
  h.tick(1);
  if (vm.runInContext('rows.some(r => r.shifted)', h.sandbox)) {
    shifted = true;
    break;
  }
}
if (!shifted) throw new Error('Sliding gap never opened');
const slide = vm.runInContext('(function () { var r = rows.filter(x => x.shiftTo !== null)[0]; return { gap: r.gap, to: r.shiftTo, shifted: r.shifted }; })()', h.sandbox);
if (!slide.shifted || slide.gap !== slide.to) throw new Error('Sliding gap did not move: ' + JSON.stringify(slide));

console.log('beat ok - perfect timing scores, paired rows and sliding gaps behave');
