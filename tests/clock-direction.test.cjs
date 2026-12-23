const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scene.js'), 'utf8');

function clock(touch = false) {
  const state = { charge: 0 };
  vm.runInNewContext(src.slice(src.indexOf('  const DETENT='), src.indexOf('  function ratchetStep')) + `
    windingGain = ${touch ? 2 : 1};
    this.turn = turns => {
      advanceClock(turns);
      return { charge, defocus, night: (1 - Math.cos(lightPhase)) / 2 };
    };
  `, state);
  return state.turn;
}

test('rewinding clears before the light changes, then cycles through night and day', () => {
  for (const touch of [false, true]) {
    const turn = clock(touch);
    const half = touch ? .75 : 1.5;
    assert.equal(turn(-half).charge, .5);
    assert.equal(turn(-half).night, 0);
    const midnight = turn(-half);
    assert.equal(midnight.charge, 1);
    assert.equal(midnight.night, 1);
    assert.equal(turn(-half).night, 0);
    assert.equal(turn(half).charge, .5);
  }
});

test('forward from the automatic melt adds blur and carries surplus travel into dusk', () => {
  const turn = clock();
  const soft = turn(.5);
  assert(soft.defocus > 0);
  assert.equal(soft.night, 0);
  assert(Math.abs(turn(.75).night - .5) < 1e-9);
  const reversed = turn(-2);
  assert.equal(reversed.defocus, 0);
  assert.equal(reversed.charge, .5);
  assert(Math.abs(reversed.night - .5) < 1e-9);
});
