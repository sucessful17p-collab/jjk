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
  let effectRoot = null;
  let effectTimer = 0;

  function clearEffect() {
    if (effectTimer) clearTimeout(effectTimer);
    effectTimer = 0;
    effectRoot?.remove();
    effectRoot = null;
  }

  function showEffect(effect) {
    if (!['firewall', 'infinity', 'kamehameha', 'bajrang-gun'].includes(effect)) return;
    clearEffect();
    point = null;
    clearDwell();
    if (cursor) cursor.style.display = 'none';
    const root = document.createElement('div');
    root.id = 'mindvault-gesture-effect';
    root.setAttribute('aria-live', effect === 'firewall' ? 'polite' : 'off');
    root.setAttribute('aria-label', effect === 'firewall' ? 'Firewall Jutsu visual screen' : `${effect} visual effect`);
    const particles = (className, count, tag = 'i') => `<div class="${className}" aria-hidden="true">${Array.from({ length: count }, (_, i) => `<${tag} style="--i:${i};--x:${(i * 47 + 8) % 96}%;--delay:${-((i * 13) % 24) / 10}s"></${tag}>`).join('')}</div>`;
    if (effect === 'firewall') {
      root.className = 'mv-fire-wall';
      root.innerHTML = `${particles('mv-fire-wall__flames', 22, 'i')}${particles('mv-fire-wall__embers', 36)}<div class="mv-fire-wall__panel" role="dialog" aria-modal="true" aria-labelledby="mv-fire-wall-title"><span class="mv-fire-wall__sigil" aria-hidden="true">火</span><p class="mv-effect-eyebrow">MINDVAULT · HAND GESTURE</p><h2 id="mv-fire-wall-title">FIREWALL JUTSU</h2><p class="mv-effect-copy">Screen sealed · enter the visual code to dismiss</p><form class="mv-fire-wall__form"><label for="mv-fire-wall-pin">Visual code</label><input id="mv-fire-wall-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" placeholder="••••" required><button type="submit">Open screen</button><p class="mv-fire-wall__error" role="status" aria-live="polite"></p></form><p class="mv-effect-note">Playful screen effect only. This does not protect account or vault data.</p></div>`;
      const form = root.querySelector('form');
      const pin = root.querySelector('input');
      const error = root.querySelector('.mv-fire-wall__error');
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (pin.value === '1234') clearEffect();
        else { error.textContent = 'Code not recognized. Try again.'; pin.value = ''; pin.focus(); }
      });
      document.documentElement.append(root);
      effectRoot = root;
      pin.focus({ preventScroll: true });
      return;
    }
    if (effect === 'infinity') {
      root.className = 'mv-infinity';
      root.innerHTML = `<div class="mv-infinity__avatar" aria-hidden="true"><i></i><b></b><span></span></div><div class="mv-infinity__rings" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="mv-infinity__core" aria-hidden="true">∞</div><p class="mv-infinity__title">INFINITY</p><p class="mv-infinity__caption">DOMAIN EXPANSION</p>`;
      effectTimer = setTimeout(clearEffect, 7600);
    } else if (effect === 'kamehameha') {
      root.className = 'mv-kamehameha';
      root.innerHTML = `<div class="mv-kamehameha__orb"><i></i><i></i><i></i></div><div class="mv-kamehameha__beam"><i></i><i></i></div><div class="mv-kamehameha__impact"></div><p class="mv-kamehameha__title">KAMEHAMEHA</p><p class="mv-kamehameha__caption">CHARGED · RELEASED</p>`;
      effectTimer = setTimeout(clearEffect, 3400);
    } else {
      root.className = 'mv-bajrang';
      root.innerHTML = `<div class="mv-bajrang__storm"></div><div class="mv-bajrang__shock"><i></i><i></i><i></i></div><div class="mv-bajrang__fist" aria-hidden="true">👊</div><p class="mv-bajrang__title">GOMU GOMU NO</p><p class="mv-bajrang__caption">BAJRANG GUN</p>`;
      effectTimer = setTimeout(clearEffect, 3900);
    }
    document.documentElement.append(root);
    effectRoot = root;
  }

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
    if (message.type === 'MV_EFFECT') {
      showEffect(message.effect);
      return false;
    }
    if (message.type === 'MV_STOP') {
      point = null;
      clearDwell();
      if (dwellFrame) cancelAnimationFrame(dwellFrame);
      dwellFrame = 0;
      cursor?.remove();
      cursor = null;
      clearEffect();
      return false;
    }
    return false;
  });
})();
