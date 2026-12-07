'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(30);

if (vm.runInContext('player.lane', h.sandbox) !== 1) throw new Error('Did not start in the centre lane');
vm.runInContext('switchLane(-1);', h.sandbox);
if (vm.runInContext('player.lane', h.sandbox) !== 0) throw new Error('Left switch failed');
vm.runInContext('setLane(2);', h.sandbox);
if (vm.runInContext('player.lane', h.sandbox) !== 2) throw new Error('Direct lane switch failed');
h.tick(10);
if (vm.runInContext('player.x', h.sandbox) <= 480) throw new Error('Lane position did not animate');

vm.runInContext('restartLevel();', h.sandbox);
h.tick(2);
const state = vm.runInContext('({ level: levelIndex, lane: player.lane, hearts, run: runState, elapsed })', h.sandbox);
if (state.level !== 0 || state.lane !== 1 || state.hearts !== 3 || state.run !== 'play' || state.elapsed > 0.1) {
  throw new Error('Restart failed: ' + JSON.stringify(state));
}
console.log('smoke ok - lane switching, animation and restart');
