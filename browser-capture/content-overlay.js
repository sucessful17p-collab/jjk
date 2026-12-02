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
      root.innerHTML = `<div class="mv-bajrang__storm"></div><div class="mv-bajrang__shock"><i></i><i></i><i></i></div><svg class="mv-bajrang__fist" viewBox="0 0 400 320" aria-hidden="true"><defs><linearGradient id="mv-fist-fill" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffbe1"/><stop offset=".38" stop-color="#ffd56a"/><stop offset=".76" stop-color="#ff9b2f"/><stop offset="1" stop-color="#c94125"/></linearGradient><radialGradient id="mv-fist-glow"><stop stop-color="#fff9d9" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a27" stop-opacity="0"/></radialGradient></defs><ellipse cx="218" cy="178" rx="190" ry="146" fill="url(#mv-fist-glow)"/><g stroke="#6a2419" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"><path fill="#f5a03b" d="M22 193 133 170l48 77-120 41-42-39z"/><path fill="url(#mv-fist-fill)" d="M69 211 155 185l18-56q5-17 21-15l13 2 4-48q2-20 21-19 20 1 19 21l-2 50 16-54q6-18 25-12 19 7 11 26l-17 52 27-39q11-15 27-5 16 11 5 28l-24 39 24-21q15-12 28 1 13 15-1 29l-46 48q-23 23-57 29l-81 14-86 34z"/><path fill="none" stroke="#fff3c1" stroke-width="6" d="m204 119 40 6m-35 16 49 8m-17-31 42 9m-22 16 39 7m-49 23 62 9"/><path fill="none" stroke="#a84a24" stroke-width="5" d="m107 220 48-15m-31 46 45-18"/></g></svg><p class="mv-bajrang__title">GOMU GOMU NO</p><p class="mv-bajrang__caption">BAJRANG GUN</p>`;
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
      // Keep camera tracking alive during an effect, but don't draw the cursor over it.
      dot.style.display = effectRoot ? 'none' : 'block';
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
