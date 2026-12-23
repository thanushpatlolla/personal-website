const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../photo-journey.js'), 'utf8');

test('only unique photos count, with the lake unlocking the clock', () => {
  const window = {};
  const counter = { hidden: true, setAttribute() {} };
  const viewer = { querySelector() {}, addEventListener() {} };
  const document = {
    querySelector: id => id === '#photo-count' ? counter : viewer,
    dispatchEvent() {}
  };
  vm.runInNewContext(src, { document, window, Event });
  const { open } = window.photoJourney;
  assert.equal(open('clock-reward'), false);
  open('valley-hint');
  assert.equal(counter.hidden, true);
  open('hill-photo');
  open('hill-photo');
  assert.equal(counter.hidden, false);
  assert.equal(counter.textContent, '1 / 4');
  open('lake-song');
  assert.equal(open('clock-reward'), true);
  assert.equal(counter.textContent, '3 / 4');
  open('peak-photo');
  assert.equal(counter.textContent, '4 / 4');
});
