const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scene.js'), 'utf8');

function clock(touch = false) {
  const state = { charge: 0 };
  vm.runInNewContext(src.slice(src.indexOf('  const DETENT='), src.indexOf('  function ratchetStep')) + `
    windingGain = ${touch ? 2 : 1};
    this.turn = (turns, releasedSeconds = 0) => {
      advanceClock(turns);
      if (releasedSeconds) settleClock(releasedSeconds);
      return { charge, defocus, night: nightAmount(), windingOffset, lightSeconds };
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
    const gain = touch ? 2 : 1;
    const half = 1.5/gain;
    close(turn(-half).charge,.5);
    close(turn(-half).night,0);
    const midnight = turn(-4/gain);
    close(midnight.charge,1);
    close(midnight.night,1);
    const dawn = turn(2/gain);
    close(dawn.charge,1);
    close(dawn.night,.5);
    const daylight = turn(2/gain);
    close(daylight.charge,1);
    close(daylight.night,0);
    close(turn(half).charge,.5);
    close(turn(half).charge,0);
  }
});

test('a single turn can cross daylight and apply only the remainder to the melt', () => {
  const turn = clock();
  close(turn(-5).night,.5);
  const reversed = turn(2.75);
  close(reversed.charge,.75);
  close(reversed.night,0);
});

test('reversing past maximum blur unwinds the light first, then blur, then melt', () => {
  const turn = clock();
  const soft = turn(.5);
  close(soft.defocus,1/6);
  close(soft.night,0);
  close(turn(2).night,.5);
  const reversed = turn(-2);
  close(reversed.night,0);
  close(reversed.defocus,soft.defocus);
  close(turn(-.5).defocus,0);
  close(turn(-1.5).charge,.5);
});

test('equal and opposite detents retrace whole day cycles', () => {
  const turn = clock();
  for(let i=0;i<48*11;i++)turn(-1/48);
  close(turn(0).night,0);
  close(turn(4).night,1);
  for(let i=0;i<48*7;i++)turn(1/48);
  const initial = turn(0);
  close(initial.night,0);
  close(initial.charge,0);
  close(initial.defocus,0);
});

test('releasing at dusk fades only the extra blur, even across gestures', () => {
  for (const touch of [false,true]) {
    const turn = clock(touch);
    const gain = touch ? 2 : 1;
    const dusk = turn(2.5/gain);
    close(dusk.night,.5);
    close(dusk.defocus,1/6);
    const fading = turn(0,.75);
    assert(fading.defocus>0 && fading.defocus<dusk.defocus);
    close(fading.night,dusk.night);
    const settled = turn(0,2);
    close(settled.charge,0);
    close(settled.defocus,0);
    close(settled.night,dusk.night);
    const reverse = turn(-1/gain);
    assert(reverse.night>0 && reverse.night<dusk.night);
    close(reverse.defocus,0);
    close(reverse.charge,0);
    const day = turn(-1/gain);
    close(day.night,0);
    close(day.defocus,0);
    close(turn(-1.5/gain).charge,.5);
  }
});

test('releasing at night melts back to normal and keeps the chosen light', () => {
  for (const touch of [false,true]) {
    const turn=clock(touch),gain=touch?2:1;
    const held=turn(-7/gain);
    close(held.night,1);
    close(held.charge,1);
    const halfway=turn(0,2.75);
    close(halfway.night,1);
    close(halfway.charge,.5);
    const settled=turn(0,2.75);
    close(settled.night,1);
    close(settled.charge,0);
    close(settled.defocus,0);
    const reverse=turn(2/gain);
    close(reverse.night,.5);
    close(reverse.charge,0);
    close(reverse.defocus,0);
  }
});

test('one full light cycle equals exactly 24 hours on the dial at either end', () => {
  for (const touch of [false,true]) {
    for (const direction of [-1,1]) {
      const turn=clock(touch), gain=touch?2:1;
      const start=turn((direction<0?-3:.5)/gain);
      for(let hour=1;hour<=24;hour++){
        let state;
        for(let i=0;i<16/gain;i++)state=turn(direction/48);
        close(state.windingOffset-start.windingOffset,direction*hour*3600);
        close(state.lightSeconds,direction*hour*3600);
        close(state.night,(1-Math.cos(2*Math.PI*hour/24))/2);
      }
    }
  }
});
