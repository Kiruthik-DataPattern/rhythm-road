'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(10);

const steer = [
  'var next = rows.filter(r => !r.resolved).sort((a, b) => a.arrive - b.arrive)[0];',
  'if (next && next.arrive - elapsed < 0.35) {',
  '  player.lane = next.gap; player.x = LANES[next.gap];',
  '}'
].join('\n');

function advance(stopAtLevelTwo) {
  for (let frame = 0; frame < 60 * 120; frame++) {
    const state = vm.runInContext('({ run: runState, level: levelIndex })', h.sandbox);
    if (state.run !== 'play') return state;
    if (stopAtLevelTwo && state.level === 1) return state;
    vm.runInContext(steer, h.sandbox);
    h.tick(1);
  }
  throw new Error('Run did not finish in time');
}

advance(true);
if (h.elements.get('level').textContent !== '2 / 2') {
  throw new Error('Level 1 did not clear: ' + h.elements.get('message').textContent);
}

const final = advance(false);
if (final.run !== 'win') throw new Error('Level 2 did not clear: ' + JSON.stringify(final));
if (!h.elements.get('message').textContent.includes('Run complete')) {
  throw new Error('Completion message missing: ' + h.elements.get('message').textContent);
}
const score = vm.runInContext('score', h.sandbox);
if (score <= 0) throw new Error('No score awarded');
console.log('progression ok - both runs cleared, completion reached');
