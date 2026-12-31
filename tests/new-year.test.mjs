import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const intro = script.slice(script.indexOf('const newYear ='), script.indexOf('const editorialMasthead ='));

function visit(instant, hidden = false) {
  let now = Date.parse(instant);
  const card = Object.assign(new EventTarget(), { hidden: true, style: { setProperty() {} } });
  const document = Object.assign(new EventTarget(), { hidden, querySelector: () => card });
  const timers = new Map();
  const window = Object.assign(new EventTarget(), {
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const reduceMotionQuery = Object.assign(new EventTarget(), { matches: true });
  vm.runInNewContext(intro, {
    window, document, reduceMotionQuery, AbortController,
    Date: class extends Date { static now() { return now; } },
  });
  return { window, document, card, timers, setTime: date => { now = Date.parse(date); } };
}

test('the homepage celebrates Dec 31 through Jan 3 inclusive in Japan', () => {
  assert.equal(visit('2026-12-30T14:59:59.999Z').card.hidden, true);
  assert.equal(visit('2026-12-30T15:00:00Z').card.hidden, false);
  assert.equal(visit('2026-12-31T15:00:00Z').card.hidden, false);
  assert.equal(visit('2027-01-03T14:59:59.999Z').card.hidden, false);
  assert.equal(visit('2027-01-03T15:00:00Z').card.hidden, true);
  assert.equal(visit('2028-01-01T00:00:00Z').card.hidden, true);
});

test('the reduced-motion greeting waits for a visible tab and closes without animation events', () => {
  const { card, document, timers } = visit('2027-01-01T00:00:00Z', true);
  assert.equal(card.hidden, true);
  assert.equal(timers.size, 0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(card.hidden, false);
  const [[finish, duration]] = timers;
  assert.equal(duration, 1500);
  finish();
  assert.equal(card.hidden, true);
  assert.equal(timers.size, 0);
});

test('skipping releases the timer and returning from the back-forward cache rechecks the date', () => {
  const { card, window, timers, setTime } = visit('2027-01-03T12:00:00Z');
  const restore = () => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  for (const action of ['click', 'keydown', 'wheel', 'touchmove', 'pagehide']) {
    assert.equal(card.hidden, false);
    (action === 'click' ? card : window).dispatchEvent(new Event(action));
    assert.equal(card.hidden, true);
    assert.equal(timers.size, 0);
    restore();
  }
  window.dispatchEvent(new Event('pagehide'));
  setTime('2027-01-03T15:00:00Z');
  restore();
  assert.equal(card.hidden, true);
  assert.equal(timers.size, 0);
});
