const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../photo-journey.js'), 'utf8');

function journey() {
  const window = new EventTarget();
  const count = {};
  const counter = Object.assign(new EventTarget(), {
    hidden: true,
    querySelector: () => count,
    setAttribute(name, value) { this[name] = value; },
    contains: el => el === counter
  });
  const viewer = { querySelector() {}, addEventListener() {} };
  const document = new EventTarget();
  document.querySelector = id => id === '#photo-count' ? counter : viewer;
  vm.runInNewContext(src, { document, window, Event });
  return { ...window.photoJourney, count, counter, document };
}

test('each landmark counts once, including loss landscape and Snoopy', () => {
  const { open, count, counter } = journey();
  assert.equal(open('clock-reward'), false);
  assert.equal(counter.hidden, false);
  assert.equal(count.textContent, '1 / 7');
  assert.equal(counter['aria-label'], 'Show records, 1 of 7 found');
  const places = ['valley-hint', 'listener', 'hill-photo', 'lake-song', 'clock-reward', 'peak-photo'];
  places.forEach((id, i) => {
    assert.equal(open(id), true);
    open(id);
    assert.equal(counter.hidden, false);
    assert.equal(count.textContent, (i+2)+' / 7');
  });
});

test('review highlights only discoveries, never an unlocked but unseen clock', () => {
  const { open, counter, showing, document, count } = journey();
  open('lake-song');
  const toggle = () => counter.dispatchEvent(new Event('click'));
  assert.equal(showing('lake-song'), false);
  toggle();
  assert.equal(counter['aria-pressed'], 'true');
  assert.equal(showing('lake-song'), true);
  assert.equal(showing('clock-reward'), false);
  assert.equal(showing('listener'), false);
  toggle();
  assert.equal(showing('lake-song'), false);
  toggle();
  document.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(showing('lake-song'), false);
  toggle();
  document.dispatchEvent(new Event('click'));
  assert.equal(showing('lake-song'), false);
  assert.equal(count.textContent, '2 / 7');
});

test('the lake unlocks the clock once and later taps reopen the photo without winding', () => {
  const photoJourney = journey();
  const { document, count } = photoJourney;
  const clock = Object.assign(new EventTarget(), { focus() {} });
  const close = new EventTarget();
  const card = { setAttribute() {}, querySelector: () => close };
  document.createElement = () => card;
  document.createElementNS = () => ({ classList: { add() {} }, style: {}, append() {}, setAttribute() {} });
  document.body = { append() {} };
  document.querySelector = id => id === '#clock' ? clock : null;
  photoJourney.addFullscreen = () => {};
  photoJourney.preparePreview = () => () => {};
  const window = { photoJourney, melting: { getClockBounds: () => null } };
  const reward = require('node:fs').readFileSync(require('node:path').join(__dirname, '../clock-reward.js'), 'utf8');
  vm.runInNewContext(reward, { window, document, Event, requestAnimationFrame() {} });

  let plays = 0;
  document.addEventListener('clockreward', () => plays++);
  const fire = name => document.dispatchEvent(new Event(name));
  fire('clockwind');
  fire('clocktap');
  assert.equal(card.hidden, true);
  photoJourney.open('lake-song');
  fire('lakeactivate');
  fire('clockwind');
  fire('clocktap');
  assert.equal(card.hidden, false);
  assert.equal(plays, 1);

  close.dispatchEvent(new Event('click'));
  fire('clockwind');
  assert.equal(card.hidden, true);
  assert.equal(plays, 1);
  fire('clocktap');
  assert.equal(card.hidden, false);
  assert.equal(plays, 2);
  assert.equal(count.textContent, '3 / 7');
});

test('a preview starts on hover or focus and only after the clock is unlocked', () => {
  const {preparePreview,open}=journey();
  const trigger=new EventTarget();
  let decodes=0;
  const img={dataset:{full:'/assets/two-watches.webp'},decode(){decodes++;return Promise.resolve();}};
  const activate=preparePreview({id:'clock-reward',querySelector:()=>img},trigger);
  trigger.dispatchEvent(new Event('pointerenter'));
  assert.equal(img.src,undefined);
  open('lake-song');
  trigger.dispatchEvent(new Event('focus'));
  assert.equal(img.src,'/assets/preview/two-watches.webp');
  activate();
  assert.equal(decodes,1);
});
