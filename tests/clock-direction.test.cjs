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

function close(actual, expected) {
  assert(Math.abs(actual-expected)<1e-9, actual+' should be near '+expected);
}

test('forward from night restores daylight before melting, including on touch', () => {
  for (const touch of [false,true]) {
    const turn = clock(touch);
    const half = touch ? .75 : 1.5;
    close(turn(-half).charge,.5);
    close(turn(-half).night,0);
    const midnight = turn(-half);
    close(midnight.charge,1);
    close(midnight.night,1);
    const dawn = turn(half/2);
    close(dawn.charge,1);
    close(dawn.night,.5);
    const daylight = turn(half/2);
    close(daylight.charge,1);
    close(daylight.night,0);
    close(turn(half).charge,.5);
    close(turn(half).charge,0);
  }
});

test('a single turn can cross daylight and apply only the remainder to the melt', () => {
  const turn = clock();
  close(turn(-3.75).night,.5);
  const reversed = turn(1.5);
  close(reversed.charge,.75);
  close(reversed.night,0);
});

test('reversing past maximum blur unwinds the light first, then blur, then melt', () => {
  const turn = clock();
  const soft = turn(.5);
  close(soft.defocus,1/6);
  close(soft.night,0);
  close(turn(.75).night,.5);
  const reversed = turn(-.75);
  close(reversed.night,0);
  close(reversed.defocus,soft.defocus);
  close(turn(-.5).defocus,0);
  close(turn(-1.5).charge,.5);
});

test('equal and opposite detents retrace whole day cycles', () => {
  const turn = clock();
  for(let i=0;i<48*6;i++)turn(-1/48);
  close(turn(0).night,0);
  close(turn(1.5).night,1);
  for(let i=0;i<48*4.5;i++)turn(1/48);
  const initial = turn(0);
  close(initial.night,0);
  close(initial.charge,0);
  close(initial.defocus,0);
});
