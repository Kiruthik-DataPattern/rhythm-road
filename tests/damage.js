'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(10);

const avoid = [
  'var next = rows.filter(r => !r.resolved).sort((a, b) => a.arrive - b.arrive)[0];',
  'if (next && next.arrive - elapsed < 0.35) {',
  '  player.lane = (next.gap + 1) % 3; player.x = LANES[player.lane];',
  '}'
].join('\n');

for (let frame = 0; frame < 60 * 60; frame++) {
  if (vm.runInContext('runState', h.sandbox) !== 'play') break;
  vm.runInContext(avoid, h.sandbox);
  h.tick(1);
}

const failed = vm.runInContext('({ run: runState, hearts, combo })', h.sandbox);
if (failed.run !== 'fail' || failed.hearts !== 0) {
  throw new Error('Three misses did not end the run: ' + JSON.stringify(failed));
}
if (!h.elements.get('message').textContent.includes('Press R to retry')) {
  throw new Error('Failure message missing: ' + h.elements.get('message').textContent);
}

vm.runInContext('restartLevel();', h.sandbox);
const recovered = vm.runInContext('({ run: runState, hearts, combo, lane: player.lane })', h.sandbox);
if (recovered.run !== 'play' || recovered.hearts !== 3 || recovered.combo !== 0 || recovered.lane !== 1) {
  throw new Error('Restart failed: ' + JSON.stringify(recovered));
}
console.log('damage ok - three misses fail, restart restores the run');
