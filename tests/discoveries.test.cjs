const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../photo-journey.js'), 'utf8');

function journey(hash='') {
  const window = Object.assign(new EventTarget(), {
    location: { hash },
    history: { replaceState(_, title, next) { window.location.hash=next; } }
  });
  const count = {};
  const counter = Object.assign(new EventTarget(), {
    hidden: true,
    querySelector: () => count,
    setAttribute(name, value) { this[name] = value; },
    contains: el => el === counter
  });
  const share = Object.assign(new EventTarget(), { contains: el => el === share });
  const viewer = { querySelector() {}, addEventListener() {} };
  const document = new EventTarget();
  document.querySelector = id => id === '#photo-count' ? counter : id === '#share-order' ? share : viewer;
  vm.runInNewContext(src, { document, window, Event });
  return { ...window.photoJourney, count, counter, document, window, share };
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
    if(i<5)assert.equal(count.textContent, (i+1)+' / 6');
    else assert.match(count.textContent,/^\d+°$/);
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
  assert.equal(count.textContent, '2 / 6');
});

test('every legal path gets a unique, reversible angle and the original track order', () => {
  const tracks = {'peak-photo':'peak','hill-photo':'valley',listener:'avalanches',
    'valley-hint':'minimum','lake-song':'weird','clock-reward':'daft'};
  const paths=new Set();
  function visit(order, remaining) {
    if(remaining.length) {
      for(const id of remaining) {
        if(id==='clock-reward'&&remaining.includes('lake-song'))continue;
        visit([...order,id],remaining.filter(other=>other!==id));
      }
      return;
    }
    const {open,window,count}=journey();
    order.forEach(open);
    const hash=window.location.hash;
    if(!paths.size)assert.equal(hash,'#348');
    assert.equal(count.textContent,hash.slice(1)+'°');
    paths.add(hash);
    open(order[0]);
    assert.equal(window.location.hash,hash);
    const restored=journey(hash);
    assert.equal(restored.share.hidden,false);
    assert.equal(restored.showing('clock-reward'),true);
    assert.deepEqual(Array.from(restored.playlist),order.map(id=>tracks[id]));
  }
  visit([], Object.keys(tracks));
  assert.equal(paths.size,360);
  for(let i=0;i<360;i++)assert.ok(paths.has('#'+i));
});

test('ordinary or malformed anchors do not unlock any discoveries', () => {
  for(const hash of ['','#about','#-1','#00','#360','#4.5','#3e1']) {
    const {counter,playlist}=journey(hash);
    assert.equal(counter.hidden,true);
    assert.equal(playlist.length,0);
  }
});
