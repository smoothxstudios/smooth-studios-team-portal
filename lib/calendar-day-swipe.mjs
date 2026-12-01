/** Track the finger directly; choose one adjacent day only after release.
 * Native vertical scrolling/pinch zoom and ordinary card taps remain intact. */
export function attachCalendarDaySwipe(root, { onMove, onRelease, canStart = () => true }) {
  const doc = root.ownerDocument, win = doc.defaultView;
  let gesture = null, suppressUntil = 0;
  const releaseCapture = current => {
    if (current?.target.hasPointerCapture?.(current.id)) current.target.releasePointerCapture(current.id);
  };
  const cancel = () => {
    const current = gesture; gesture = null;
    releaseCapture(current);
    if (current?.horizontal) { suppressUntil = Date.now() + 700; onRelease(0, current.dx); }
  };
  const start = event => {
    if (event.isPrimary === false) { cancel(); return; }
    if (gesture) cancel();
    suppressUntil = 0;
    if (event.defaultPrevented || event.button !== 0 || !win || !canStart() || (win.visualViewport?.scale ?? 1) > 1.05) return;
    if (event.target.closest?.('input, textarea, select, a, [contenteditable="true"], [data-day-swipe="ignore"]')) return;
    const target = event.target.closest?.('button') ?? root;
    gesture = { id: event.pointerId, target, x: event.clientX, y: event.clientY, dx: 0, horizontal: false };
  };
  const move = event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (event.defaultPrevented) return cancel();
    const dx = event.clientX - gesture.x, dy = Math.abs(event.clientY - gesture.y);
    if (!gesture.horizontal) {
      if (Math.max(Math.abs(dx), dy) < 10) return;
      if (Math.abs(dx) < dy * 1.4) { gesture = null; return; }
      gesture.horizontal = true;
      try { gesture.target.setPointerCapture?.(gesture.id); } catch { return cancel(); }
    }
    gesture.dx = Math.max(-root.clientWidth, Math.min(root.clientWidth, dx));
    suppressUntil = Date.now() + 700;
    if (event.cancelable) event.preventDefault();
    onMove(gesture.dx);
  };
  const end = event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const current = gesture; gesture = null;
    releaseCapture(current);
    if (!current.horizontal) return;
    suppressUntil = Date.now() + 700;
    const dx = Math.max(-root.clientWidth, Math.min(root.clientWidth, event.clientX - current.x));
    const threshold = Math.min(96, Math.max(48, root.clientWidth * .18));
    const direction = !event.defaultPrevented && Math.abs(dx) >= threshold ? (dx < 0 ? 1 : -1) : 0;
    if (event.cancelable) event.preventDefault();
    onRelease(direction, dx);
  };
  const extraPointer = event => { if (gesture && event.pointerId !== gesture.id) cancel(); };
  const lostCapture = event => { if (gesture?.id === event.pointerId) cancel(); };
  const click = event => {
    if (event.detail !== 0 && Date.now() < suppressUntil) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
  root.addEventListener('pointerdown', start);
  // Document capture also receives release after the dashboard's scroll-tap guard.
  doc.addEventListener('pointerdown', extraPointer, { capture: true, passive: true });
  doc.addEventListener('pointermove', move, { capture: true, passive: false });
  doc.addEventListener('pointerup', end, { capture: true });
  doc.addEventListener('pointercancel', cancel, { capture: true });
  root.addEventListener('lostpointercapture', lostCapture);
  root.addEventListener('click', click, { capture: true });
  win?.addEventListener('resize', cancel); win?.addEventListener('blur', cancel);
  return () => {
    const current = gesture; gesture = null; releaseCapture(current); onMove(0);
    root.removeEventListener('pointerdown', start);
    doc.removeEventListener('pointerdown', extraPointer, { capture: true });
    doc.removeEventListener('pointermove', move, { capture: true });
    doc.removeEventListener('pointerup', end, { capture: true });
    doc.removeEventListener('pointercancel', cancel, { capture: true });
    root.removeEventListener('lostpointercapture', lostCapture);
    root.removeEventListener('click', click, { capture: true });
    win?.removeEventListener('resize', cancel); win?.removeEventListener('blur', cancel);
  };
}
