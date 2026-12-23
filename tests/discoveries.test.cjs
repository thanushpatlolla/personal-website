const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../photo-journey.js'), 'utf8');

function journey() {
  const window = {};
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
  assert.equal(counter.hidden, true);
  const places = ['valley-hint', 'listener', 'hill-photo', 'lake-song', 'clock-reward', 'peak-photo'];
  places.forEach((id, i) => {
    assert.equal(open(id), true);
    open(id);
    assert.equal(counter.hidden, false);
    assert.equal(count.textContent, (i+1)+' / 6');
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
  assert.equal(count.textContent, '1 / 6');
});
