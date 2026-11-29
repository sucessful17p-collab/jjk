(() => {
  if (globalThis.__mindVaultPageOverlayInstalled) return;
  globalThis.__mindVaultPageOverlayInstalled = true;
  const SELECTABLE = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="button"], [tabindex]:not([tabindex="-1"])';
  let cursor = null;
  let point = null;
  let mode = 'hand';
  let selectionEnabled = true;
  let target = null;
  let dwellSince = 0;
  let dwellFrame = 0;
  let lastDwelled = null;

  function ensureCursor() {
    if (cursor?.isConnected) return cursor;
    cursor = document.createElement('div');
    cursor.id = 'mindvault-access-pointer';
    cursor.setAttribute('aria-hidden', 'true');
    (document.documentElement || document.body).append(cursor);
    return cursor;
  }

  function hitTarget() {
    if (!point) return null;
    return document.elementFromPoint(point.x * innerWidth, point.y * innerHeight)?.closest(SELECTABLE) || null;
  }

  function clickTarget() {
    const element = hitTarget();
    if (!(element instanceof HTMLElement) || element.closest('#mindvault-access-pointer')) return false;
    element.focus({ preventScroll: true });
    element.click();
    return true;
  }

  function clearDwell() {
    target = null;
    dwellSince = 0;
    if (cursor) cursor.dataset.dwell = 'false';
  }

  function runDwell() {
    dwellFrame = 0;
    if (!cursor?.isConnected || !point || mode !== 'face' || !selectionEnabled) {
      clearDwell();
      return;
    }
    const next = hitTarget();
    if (next !== target) {
      target = next;
      dwellSince = performance.now();
      cursor.dataset.dwell = next ? 'true' : 'false';
      lastDwelled = null;
    }
    if (target && performance.now() - dwellSince >= 1400 && target !== lastDwelled) {
      lastDwelled = target;
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        target.click();
      }
    }
    if (target) dwellFrame = requestAnimationFrame(runDwell);
  }

  function scrollUnderPointer(normalizedDelta) {
    if (!point || !Number.isFinite(normalizedDelta)) return;
    const delta = Math.max(-0.12, Math.min(0.12, normalizedDelta)) * innerHeight;
    let node = document.elementFromPoint(point.x * innerWidth, point.y * innerHeight);
    while (node && node !== document.body && node !== document.documentElement) {
      if (node instanceof HTMLElement) {
        const overflowY = getComputedStyle(node).overflowY;
        if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight + 1) {
          const before = node.scrollTop;
          node.scrollBy({ top: delta, behavior: 'auto' });
          if (node.scrollTop !== before) return;
        }
      }
      node = node.parentElement;
    }
    window.scrollBy({ top: delta, behavior: 'auto' });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return false;
    if (message.type === 'MV_CONFIGURE') {
      mode = message.mode === 'face' ? 'face' : 'hand';
      selectionEnabled = message.selectionEnabled === true;
      ensureCursor();
      sendResponse({ ready: true });
      return false;
    }
    if (message.type === 'MV_POINTER') {
      const next = message.point;
      mode = message.mode === 'face' ? 'face' : 'hand';
      selectionEnabled = message.selectionEnabled === true;
      if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.y)) {
        point = null;
        if (cursor) cursor.style.display = 'none';
        clearDwell();
        return false;
      }
      point = { x: Math.min(1, Math.max(0, next.x)), y: Math.min(1, Math.max(0, next.y)) };
      const dot = ensureCursor();
      dot.style.left = `${point.x * innerWidth}px`;
      dot.style.top = `${point.y * innerHeight}px`;
      dot.style.display = 'block';
      if (!dwellFrame && mode === 'face' && selectionEnabled) dwellFrame = requestAnimationFrame(runDwell);
      else if (mode !== 'face' || !selectionEnabled) clearDwell();
      return false;
    }
    if (message.type === 'MV_SCROLL') {
      scrollUnderPointer(message.normalizedDelta);
      return false;
    }
    if (message.type === 'MV_SELECT') {
      if (selectionEnabled && mode === 'hand') clickTarget();
      return false;
    }
    if (message.type === 'MV_STOP') {
      point = null;
      clearDwell();
      if (dwellFrame) cancelAnimationFrame(dwellFrame);
      dwellFrame = 0;
      cursor?.remove();
      cursor = null;
      return false;
    }
    return false;
  });
})();
