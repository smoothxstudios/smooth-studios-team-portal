import test from 'node:test';
import assert from 'node:assert/strict';
import { attachCalendarDaySwipe } from '../lib/calendar-day-swipe.mjs';

function fixture() {
  const doc = new EventTarget(), win = new EventTarget(), root = new EventTarget();
  doc.defaultView = win; win.visualViewport = { scale: 1 }; root.ownerDocument = doc; root.clientWidth = 360;
  const captured = new Set();
  const button = { closest: selector => selector === 'button' ? button : null,
    setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id), releasePointerCapture: id => captured.delete(id) };
  const moves = [], releases = [];
  const cleanup = attachCalendarDaySwipe(root, { onMove: x => moves.push(x), onRelease: (direction, x) => releases.push({ direction, x }) });
  const send = (type, x = 200, y = 300, options = {}) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, Object.fromEntries(Object.entries({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, target: button, detail: 1, ...options }).map(([k, value]) => [k, { value }])));
    (['pointerdown', 'click', 'lostpointercapture'].includes(type) ? root : doc).dispatchEvent(event);
    return event;
  };
  return { root, doc, win, moves, releases, send, cleanup };
}

test('left and right drags track directly and choose one day only on release', () => {
  for (const [x, direction] of [[90, 1], [310, -1]]) {
    const f = fixture(); f.send('pointerdown');
    assert.equal(f.send('pointermove', x).defaultPrevented, true);
    assert.deepEqual(f.moves, [x - 200]); assert.deepEqual(f.releases, []);
    f.send('pointerup', x); assert.deepEqual(f.releases, [{ direction, x: x - 200 }]);
    f.send('pointerup', x); assert.equal(f.releases.length, 1);
    assert.equal(f.send('click').defaultPrevented, true, 'a dragged booking must not open');
    assert.equal(f.send('click', undefined, undefined, { detail: 0 }).defaultPrevented, false);
    f.cleanup();
  }
});

test('vertical scrolling, taps, short drags and reversing to the start do not change days', () => {
  const f = fixture(); f.send('pointerdown');
  assert.equal(f.send('pointermove', 205, 340).defaultPrevented, false);
  f.send('pointerup', 205, 340); assert.deepEqual(f.releases, []);
  f.send('pointerdown'); f.send('pointerup'); assert.equal(f.send('click').defaultPrevented, false);
  f.send('pointerdown'); f.send('pointermove', 175); f.send('pointerup', 175);
  assert.deepEqual(f.releases.at(-1), { direction: 0, x: -25 });
  f.send('pointerdown'); f.send('pointermove', 70); f.send('pointermove', 198); f.send('pointerup', 198);
  assert.deepEqual(f.releases.at(-1), { direction: 0, x: -2 }); f.cleanup();
});

test('cancellation, extra fingers, resize and zoom never navigate', () => {
  for (const cancel of [
    f => f.send('pointercancel'), f => f.send('lostpointercapture'),
    f => f.win.dispatchEvent(new Event('resize')), f => f.win.dispatchEvent(new Event('blur')),
    f => f.send('pointerdown', 100, 300, { pointerId: 2, isPrimary: false }),
  ]) {
    const f = fixture(); f.send('pointerdown'); f.send('pointermove', 90); cancel(f); f.send('pointerup', 90);
    assert.deepEqual(f.releases.map(x => x.direction), [0]); f.cleanup();
  }
  const f = fixture(); f.win.visualViewport.scale = 2; f.send('pointerdown'); f.send('pointermove', 90); f.send('pointerup', 90);
  assert.deepEqual(f.moves, []); assert.deepEqual(f.releases, []); f.cleanup();
});

test('cleanup removes handlers and an independent new tap remains usable after a swipe', () => {
  const f = fixture(); f.send('pointerdown'); f.send('pointermove', 90); f.send('pointerup', 90);
  f.send('pointerdown'); f.send('pointerup'); assert.equal(f.send('click').defaultPrevented, false);
  f.cleanup(); f.send('pointerdown'); f.send('pointermove', 310); f.send('pointerup', 310);
  assert.equal(f.releases.length, 1);
});
