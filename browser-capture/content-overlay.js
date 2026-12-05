(() => {
  if (globalThis.__mindVaultPageOverlayInstalled) return;
  globalThis.__mindVaultPageOverlayInstalled = true;
  const OVERLAY_PROTOCOL_VERSION = '2.4.0';
  const SELECTABLE = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="button"], [tabindex]:not([tabindex="-1"])';
  let cursor = null;
  let pageToolBadge = null;
  let point = null;
  let mode = 'hand';
  let selectionEnabled = true;
  let drawEnabled = false;
  let drawingTool = 'freehand';
  let drawingColor = '#41e5dc';
  let drawingWidth = 4;
  let smartInk = false;
  let letterRecognition = false;
  let learnedLetterTemplates = {};
  let letterTrainingTarget = null;
  let circleSearchEnabled = false;
  let drawing = false;
  let previousStrokePoint = null;
  let lineStartPoint = null;
  let lineEndPoint = null;
  let strokePoints = [];
  let drawingCanvas = null;
  let drawingContext = null;
  let linePreviewCanvas = null;
  let linePreviewContext = null;
  let drawingResizeHandler = null;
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

  function effectStyle(element, values) {
    if (!element) return;
    for (const [property, value] of Object.entries(values)) element.style.setProperty(property, value, 'important');
  }

  function effectAnimate(element, frames, options) {
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches || !element.animate) return;
    element.animate(frames, options);
  }

  // Inline important styles and Web Animations make the visuals independent of host-page CSS.
  function presentEffect(root, effect) {
    effectStyle(root, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh', 'z-index': '2147483000',
      overflow: 'hidden', 'box-sizing': 'border-box', color: '#f5fbff', 'font-family': 'system-ui, sans-serif',
      isolation: 'isolate', 'pointer-events': effect === 'firewall' ? 'auto' : 'none',
    });
    const get = selector => root.querySelector(selector);
    const styleText = (element, size, color, spacing = '.22em') => effectStyle(element, {
      position: 'relative', margin: '12px 0 0', color, 'font-family': 'ui-monospace, monospace',
      'font-size': size, 'font-weight': '800', 'letter-spacing': spacing, 'line-height': '1.35', 'text-align': 'center',
      'text-shadow': '0 0 20px #68dfff',
    });
    if (effect === 'firewall') {
      effectStyle(root, { display: 'grid', 'place-items': 'center', padding: '20px', background: 'radial-gradient(ellipse at 50% 100%,#6f1e0b 0%,#0b0d17 72%)' });
      const panel = get('.mv-fire-wall__panel');
      effectStyle(panel, { position: 'relative', 'z-index': '2', width: 'min(100%,430px)', padding: 'clamp(22px,5vw,42px)', border: '1px solid #ffb34e88', 'border-radius': '24px', background: 'linear-gradient(145deg,#17121af2,#080b14f5)', 'box-shadow': '0 0 70px #ff531755,0 25px 80px #000', 'text-align': 'center', 'backdrop-filter': 'blur(16px)' });
      effectStyle(get('.mv-fire-wall__sigil'), { display: 'grid', 'place-items': 'center', width: '64px', height: '64px', margin: '0 auto 18px', border: '1px solid #ffcf7a', 'border-radius': '50%', color: '#ffd17c', 'font-size': '36px', 'box-shadow': '0 0 25px #ff6b1a66' });
      styleText(get('.mv-effect-eyebrow'), '11px', '#ffc278');
      effectStyle(get('.mv-fire-wall__panel h2'), { margin: '8px 0', color: '#fff', 'font-size': 'clamp(24px,5vw,36px)', 'font-weight': '900', 'text-align': 'center' });
      for (const element of [get('.mv-effect-copy'), get('.mv-effect-note')]) effectStyle(element, { color: '#e2e8f0', 'font-size': '14px', 'line-height': '1.6', 'text-align': 'center' });
      effectStyle(get('.mv-fire-wall__form'), { display: 'grid', gap: '12px', 'margin-top': '22px', 'text-align': 'left' });
      effectStyle(get('.mv-fire-wall__form label'), { color: '#fde5bf', 'font-size': '13px' });
      effectStyle(get('.mv-fire-wall__form input'), { width: '100%', padding: '13px', border: '1px solid #ffb34e', 'border-radius': '12px', background: '#090d18', color: '#fff', 'font-family': 'ui-monospace,monospace', 'font-size': '22px', 'text-align': 'center', 'letter-spacing': '.5em' });
      effectStyle(get('.mv-fire-wall__form button'), { padding: '13px', border: '0', 'border-radius': '12px', background: 'linear-gradient(90deg,#ed6b23,#ba2b2c)', color: '#fff', 'font-weight': '800', cursor: 'pointer' });
      const flames = root.querySelectorAll('.mv-fire-wall__flames i');
      flames.forEach((flame, index) => {
        effectStyle(flame, { position: 'absolute', bottom: '-25%', left: `${(index * 37 + 5) % 100}%`, width: `${42 + index % 4 * 18}px`, height: `${38 + index % 3 * 12}vh`, opacity: '0', 'border-radius': '65% 35% 55% 45%', background: 'radial-gradient(ellipse at 50% 75%,#fffde0 0 5%,#fff173 13%,#ffb52e 28%,#ff4b18 48%,#b81735 67%,transparent 73%)', filter: 'blur(3px) drop-shadow(0 0 22px #ff581eaa)' });
        effectAnimate(flame, [{ transform: 'translateY(0) scale(.65)', opacity: 0 }, { transform: 'translateY(-35vh) scale(1)', opacity: .9, offset: .35 }, { transform: 'translateY(-120vh) scale(1.45)', opacity: 0 }], { duration: 2100 + index % 5 * 240, delay: -(index % 9) * 210, iterations: Infinity, easing: 'ease-out' });
      });
      root.querySelectorAll('.mv-fire-wall__embers i').forEach((ember, index) => {
        effectStyle(ember, { position: 'absolute', left: `${(index * 53) % 100}%`, bottom: '-6%', width: '4px', height: '4px', 'border-radius': '50%', background: '#fff2aa', 'box-shadow': '0 0 10px 4px #ff7b22aa' });
        effectAnimate(ember, [{ transform: 'translateY(0) scale(.5)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'translate(2vw,-110vh) scale(0)', opacity: 0 }], { duration: 1800 + index % 6 * 350, delay: -(index % 12) * 230, iterations: Infinity, easing: 'linear' });
      });
      return;
    }
    if (effect === 'infinity') {
      effectStyle(root, { display: 'grid', 'place-content': 'center', 'justify-items': 'center', background: 'radial-gradient(ellipse at center,#1b416c,#101d3e 40%,#050812 82%)' });
      effectStyle(get('.mv-infinity__avatar'), { position: 'absolute', top: '29%', left: '50%', width: 'clamp(130px,22vw,230px)', height: 'clamp(170px,30vw,290px)', transform: 'translate(-50%,-50%)' });
      effectStyle(get('.mv-infinity__avatar i'), { position: 'absolute', zIndex: '2', top: '8%', left: '3%', width: '94%', height: '44%', background: 'linear-gradient(145deg,#e9faff,#fff 52%,#8ac7ee)', 'clip-path': 'polygon(3% 75%,9% 35%,22% 52%,28% 4%,43% 45%,54% 0,67% 40%,82% 12%,80% 48%,98% 72%,82% 93%,63% 77%,49% 100%,36% 76%,17% 93%)', filter: 'drop-shadow(0 0 14px #8beaff)' });
      effectStyle(get('.mv-infinity__avatar b'), { position: 'absolute', top: '31%', left: '12%', width: '76%', height: '68%', 'border-radius': '47%', background: 'linear-gradient(145deg,#f3d1bd,#b9867a)' });
      const blindfold = get('.mv-infinity__avatar span');
      effectStyle(blindfold, { position: 'absolute', zIndex: '3', top: '43%', left: '-8%', width: '116%', height: '13%', 'border-radius': '40%', background: 'linear-gradient(#131923,#05070d 55%,#232d3b)', 'box-shadow': '0 0 16px #91eaff,0 0 48px #48bfff88', transform: 'scaleX(0)', 'transform-origin': 'left' });
      effectAnimate(blindfold, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.08)', offset: .72 }, { transform: 'scaleX(1)' }], { duration: 900, delay: 350, fill: 'forwards', easing: 'cubic-bezier(.2,.8,.2,1)' });
      effectStyle(get('.mv-infinity__rings'), { position: 'absolute', width: 'min(84vmin,84vh)', height: 'min(84vmin,84vh)' });
      root.querySelectorAll('.mv-infinity__rings i').forEach((ring, index) => {
        effectStyle(ring, { position: 'absolute', inset: `${index * 9}%`, border: '1px solid #a7eaff99', 'border-radius': '50%', 'box-shadow': '0 0 26px #69d8ff55' });
        effectAnimate(ring, [{ transform: 'scale(1)', opacity: .8 }, { transform: 'scale(.88)', opacity: .32 }], { duration: 2400, delay: index * 250, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
      });
      const core = get('.mv-infinity__core');
      effectStyle(core, { position: 'relative', 'margin-top': 'clamp(90px,17vh,170px)', color: '#e5fbff', 'font-family': 'Georgia,serif', 'font-size': 'clamp(96px,18vw,192px)', 'line-height': '.8', 'text-shadow': '0 0 18px #8be9ff,0 0 65px #41a7ff' });
      effectAnimate(core, [{ transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(8deg)', filter: 'brightness(1.5)' }, { transform: 'scale(1)' }], { duration: 3000, iterations: Infinity, easing: 'ease-in-out' });
      styleText(get('.mv-infinity__title'), 'clamp(18px,3vw,32px)', '#f5fbff');
      styleText(get('.mv-infinity__caption'), '13px', '#b5d7ed', '.12em');
      return;
    }
    if (effect === 'kamehameha') {
      effectStyle(root, { display: 'block', background: 'radial-gradient(ellipse at 18% 55%,#124a8cdd,transparent 42%),linear-gradient(110deg,#020817f2,#03142de8 50%,#020817f4)' });
      const orb = get('.mv-kamehameha__orb');
      effectStyle(orb, { position: 'absolute', zIndex: '2', left: '8vw', top: '50%', width: 'clamp(80px,15vw,190px)', height: 'clamp(80px,15vw,190px)', 'border-radius': '50%', transform: 'translateY(-50%) scale(.2)', background: 'radial-gradient(circle,#fff 0 9%,#d9fdff 16%,#54dcff 30%,#1484ff66 55%,transparent 72%)', filter: 'drop-shadow(0 0 20px #5be6ff) drop-shadow(0 0 55px #168bff)' });
      effectAnimate(orb, [{ transform: 'translateY(-50%) scale(.2)' }, { transform: 'translateY(-50%) scale(1.12)', offset: .72 }, { transform: 'translateY(-50%) scale(.95)', filter: 'brightness(1.4)' }], { duration: 750, fill: 'forwards', easing: 'cubic-bezier(.16,1,.3,1)' });
      const beam = get('.mv-kamehameha__beam');
      effectStyle(beam, { position: 'absolute', zIndex: '1', left: '12vw', right: '-12%', top: '50%', height: 'clamp(35px,10vh,110px)', transform: 'translateY(-50%) scaleX(0)', 'transform-origin': 'left center', 'border-radius': '50%', background: 'linear-gradient(180deg,transparent,#67dcff66 14%,#d4fbff 34%,#fff 48%,#58d9ff 59%,#177bff99 82%,transparent)', filter: 'drop-shadow(0 0 20px #a8f4ff) drop-shadow(0 0 55px #188dff)' });
      effectAnimate(beam, [{ transform: 'translateY(-50%) scaleX(0)', opacity: .2 }, { transform: 'translateY(-50%) scaleX(1)', opacity: .95 }], { duration: 850, delay: 450, fill: 'forwards', easing: 'cubic-bezier(.12,.8,.22,1)' });
      styleText(get('.mv-kamehameha__title'), 'clamp(20px,4vw,42px)', '#effbff');
      effectStyle(get('.mv-kamehameha__title'), { position: 'absolute', left: '8vw', top: '68%', margin: '0', 'text-align': 'left' });
      styleText(get('.mv-kamehameha__caption'), '13px', '#b5eaff', '.12em');
      effectStyle(get('.mv-kamehameha__caption'), { position: 'absolute', left: '8vw', top: '76%', margin: '0', 'text-align': 'left' });
      return;
    }
    effectStyle(root, { display: 'grid', 'place-content': 'center', 'justify-items': 'center', background: 'radial-gradient(ellipse at 50% 55%,#8b3d0c,#1a0c08 42%,#03050d 78%)' });
    effectStyle(get('.mv-bajrang__storm'), { position: 'absolute', inset: '-50%', background: 'repeating-conic-gradient(from 0deg at 50% 50%,transparent 0 10deg,#ffc35b22 10.2deg 10.6deg,transparent 11deg 20deg)' });
    effectAnimate(get('.mv-bajrang__storm'), [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 5000, iterations: Infinity, easing: 'linear' });
    root.querySelectorAll('.mv-bajrang__shock i').forEach((ring, index) => {
      effectStyle(ring, { position: 'absolute', inset: '0', border: '3px solid #ffd783', 'border-radius': '50%', 'box-shadow': '0 0 25px #ff9b2f' });
      effectAnimate(ring, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(8)', opacity: 0 }], { duration: 1500, delay: index * 350, iterations: Infinity, easing: 'ease-out' });
    });
    const fist = get('.mv-bajrang__fist');
    effectStyle(fist, { position: 'relative', zIndex: '2', width: 'clamp(180px,54vw,650px)', height: 'auto', filter: 'drop-shadow(0 0 30px #ff9d36)' });
    effectAnimate(fist, [{ transform: 'translateX(70vw) scale(.3) rotate(-15deg)', opacity: 0 }, { transform: 'translateX(-3vw) scale(1.08) rotate(5deg)', opacity: 1, offset: .55 }, { transform: 'translateX(0) scale(1)' }], { duration: 1050, fill: 'forwards', easing: 'cubic-bezier(.16,1,.3,1)' });
    styleText(get('.mv-bajrang__title'), 'clamp(18px,3vw,32px)', '#ffe5aa');
    styleText(get('.mv-bajrang__caption'), 'clamp(24px,6vw,58px)', '#fff');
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
      presentEffect(root, effect);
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
    presentEffect(root, effect);
  }

  function ensureCursor() {
    if (cursor?.isConnected) return cursor;
    cursor = document.createElement('div');
    cursor.id = 'mindvault-access-pointer';
    cursor.setAttribute('aria-hidden', 'true');
    (document.documentElement || document.body).append(cursor);
    return cursor;
  }

  function updatePageToolLayer() {
    if (!drawEnabled && !circleSearchEnabled) {
      pageToolBadge?.remove();
      pageToolBadge = null;
      if (cursor) delete cursor.dataset.circleGuide;
      return;
    }
    if (!pageToolBadge?.isConnected) {
      pageToolBadge = document.createElement('div');
      pageToolBadge.id = 'mindvault-page-tool-badge';
      pageToolBadge.setAttribute('aria-hidden', 'true');
      Object.assign(pageToolBadge.style, {
        position: 'fixed', top: '12px', right: '12px', zIndex: '2147483646',
        padding: '9px 12px', border: '1px solid #41e5dc99', borderRadius: '999px',
        background: '#06101deF', color: '#c9fbf7', font: '600 12px/1.3 system-ui,sans-serif',
        letterSpacing: '.04em', boxShadow: '0 4px 24px #0008', pointerEvents: 'none',
      });
      (document.documentElement || document.body).append(pageToolBadge);
    }
    pageToolBadge.textContent = drawEnabled
      ? (drawingTool === 'line' ? 'MINDVAULT LINE TOOL · pinch, move, release' : 'MINDVAULT PEN · pinch and move')
      : 'CIRCLE GUIDE · trace around one word';
    if (drawEnabled) ensureDrawingCanvas();
    if (cursor) {
      if (circleSearchEnabled) cursor.dataset.circleGuide = 'true';
      else delete cursor.dataset.circleGuide;
    }
  }

  function ensureDrawingCanvas() {
    if (drawingCanvas?.isConnected) return drawingCanvas;
    drawingCanvas = document.createElement('canvas');
    linePreviewCanvas = document.createElement('canvas');
    drawingCanvas.id = 'mindvault-handwriting-layer';
    linePreviewCanvas.id = 'mindvault-line-preview-layer';
    drawingCanvas.setAttribute('aria-hidden', 'true');
    linePreviewCanvas.setAttribute('aria-hidden', 'true');
    for (const canvas of [drawingCanvas, linePreviewCanvas]) {
      Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '2147483646', pointerEvents: 'none' });
      canvas.style.setProperty('background', 'transparent', 'important');
      canvas.style.setProperty('background-color', 'transparent', 'important');
      canvas.style.setProperty('mix-blend-mode', 'normal', 'important');
      canvas.style.setProperty('filter', 'none', 'important');
      canvas.style.setProperty('display', 'block', 'important');
      canvas.style.setProperty('visibility', 'visible', 'important');
    }
    const resize = () => {
      if (!drawingCanvas) return;
      const scale = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      for (const canvas of [drawingCanvas, linePreviewCanvas]) {
        if (!canvas) continue;
        canvas.width = Math.round(innerWidth * scale);
        canvas.height = Math.round(innerHeight * scale);
      }
      drawingContext = drawingCanvas.getContext('2d');
      linePreviewContext = linePreviewCanvas.getContext('2d');
      drawingContext?.scale(scale, scale);
      linePreviewContext?.scale(scale, scale);
      for (const context of [drawingContext, linePreviewContext]) {
        if (!context) continue;
        context.strokeStyle = drawingColor;
        context.fillStyle = drawingColor;
        context.lineWidth = drawingWidth;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.shadowColor = '#22d3ee';
        context.shadowBlur = 7;
      }
      linePreviewContext?.setLineDash(smartInk && drawingTool === 'freehand' ? [] : [9, 7]);
    };
    (document.documentElement || document.body).append(drawingCanvas);
    (document.documentElement || document.body).append(linePreviewCanvas);
    resize();
    drawingResizeHandler = resize;
    window.addEventListener('resize', resize);
    return drawingCanvas;
  }

  function drawToPointer() {
    if (!drawEnabled || !drawing || !point || effectRoot) { previousStrokePoint = null; return; }
    ensureDrawingCanvas();
    const next = { x: point.x * innerWidth, y: point.y * innerHeight };
    if (drawingTool !== 'freehand') {
      lineEndPoint = next;
      if (lineStartPoint && linePreviewContext) {
        linePreviewContext.clearRect(0, 0, innerWidth, innerHeight);
        drawShape(linePreviewContext, drawingTool, lineStartPoint, next);
      }
      previousStrokePoint = null;
      return;
    }
    if (!drawingContext) return;
    if (smartInk) {
      const last = strokePoints[strokePoints.length - 1];
      if (!last || Math.hypot(last.x - next.x, last.y - next.y) >= 2) strokePoints.push(next);
      if (strokePoints.length > 600) strokePoints = strokePoints.filter((_point, index) => index % 2 === 0);
      linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
      drawStroke(linePreviewContext, strokePoints);
      return;
    }
    if (previousStrokePoint) {
      drawingContext.beginPath();
      drawingContext.moveTo(previousStrokePoint.x, previousStrokePoint.y);
      drawingContext.lineTo(next.x, next.y);
      drawingContext.stroke();
    }
    previousStrokePoint = next;
  }

  function drawStroke(context, points) {
    if (!context || points.length < 2) return;
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index++) context.lineTo(points[index].x, points[index].y);
    context.stroke();
  }

  function recognizeSmartShape(points) {
    if (points.length < 8) return null;
    const xs = points.map(item => item.x);
    const ys = points.map(item => item.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const width = right - left, height = bottom - top;
    const diagonal = Math.hypot(width, height);
    if (diagonal < 18) return null;
    let length = 0;
    for (let index = 1; index < points.length; index++) length += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    const direct = Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y);
    if (length / diagonal < 1.08) return 'line';
    if (direct / diagonal > 0.24 || width < 12 || height < 12) return null;
    const centerX = (left + right) / 2, centerY = (top + bottom) / 2;
    const radius = Math.max(1, Math.sqrt((width * width + height * height) / 8));
    const radialError = Math.sqrt(points.reduce((sum, item) => sum + (Math.hypot(item.x - centerX, item.y - centerY) - radius) ** 2, 0) / points.length) / radius;
    if (radialError < 0.17 && Math.min(width, height) / Math.max(width, height) > 0.48) return 'ellipse';
    const perimeterError = points.reduce((sum, item) => {
      const x = (item.x - left) / width, y = (item.y - top) / height;
      return sum + Math.min(Math.abs(x), Math.abs(1 - x), Math.abs(y), Math.abs(1 - y));
    }, 0) / points.length;
    if (perimeterError < 0.075) return 'rectangle';
    return null;
  }

  function resampleStroke(points, sampleCount = 32) {
    const lengths = [0];
    for (let index = 1; index < points.length; index++) lengths.push(lengths[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
    const total = lengths[lengths.length - 1];
    if (total < 1) return [];
    const sampled = [];
    for (let sample = 0; sample < sampleCount; sample++) {
      const target = total * sample / (sampleCount - 1);
      let index = 1;
      while (index < lengths.length - 1 && lengths[index] < target) index++;
      const span = lengths[index] - lengths[index - 1];
      const ratio = span > 0 ? (target - lengths[index - 1]) / span : 0;
      sampled.push({ x: points[index - 1].x + (points[index].x - points[index - 1].x) * ratio, y: points[index - 1].y + (points[index].y - points[index - 1].y) * ratio });
    }
    const xs = sampled.map(item => item.x), ys = sampled.map(item => item.y);
    const left = Math.min(...xs), top = Math.min(...ys), width = Math.max(...xs) - left, height = Math.max(...ys) - top;
    // Normalize width and height independently: people write the same letter
    // with very different proportions, especially when controlling a cursor.
    return sampled.map(item => ({
      x: width > 0 ? (item.x - left) / width : 0.5,
      y: height > 0 ? (item.y - top) / height : 0.5,
    }));
  }

  function letterTemplates() {
    const arc = (start, end, count = 25) => Array.from({ length: count }, (_, index) => {
      const angle = start + (end - start) * index / (count - 1);
      return { x: 0.5 + 0.46 * Math.cos(angle), y: 0.5 + 0.46 * Math.sin(angle) };
    });
    const sCurve = [{ x: 0.94, y: 0.06 }, { x: 0.62, y: 0.02 }, { x: 0.28, y: 0.06 }, { x: 0.08, y: 0.22 }, { x: 0.16, y: 0.39 }, { x: 0.5, y: 0.49 }, { x: 0.84, y: 0.6 }, { x: 0.94, y: 0.77 }, { x: 0.76, y: 0.93 }, { x: 0.4, y: 0.98 }, { x: 0.06, y: 0.94 }];
    const path = values => values.map(([x, y]) => ({ x, y }));
    const builtIns = [
      ['A', path([[.06,.98],[.5,.02],[.96,.98],[.75,.98],[.66,.68],[.32,.68],[.22,.93]])],
      ['B', path([[.08,.98],[.08,.03],[.56,.03],[.88,.12],[.94,.3],[.83,.46],[.1,.5],[.78,.5],[.94,.66],[.9,.86],[.62,.97],[.08,.98]])],
      ['C', arc(-Math.PI / 4, -7 * Math.PI / 4)],
      ['D', path([[.08,.98],[.08,.03],[.42,.03],[.77,.13],[.96,.34],[.98,.66],[.78,.88],[.45,.98],[.08,.98]])],
      ['E', path([[.9,.04],[.1,.04],[.1,.96],[.92,.96],[.1,.96],[.1,.52],[.76,.52]])],
      ['F', path([[.88,.04],[.1,.04],[.1,.96],[.1,.52],[.76,.52]])],
      ['G', path([[.9,.18],[.72,.04],[.4,.02],[.14,.2],[.04,.5],[.14,.82],[.42,.98],[.76,.94],[.94,.74],[.94,.56],[.58,.56]])],
      ['H', path([[.1,.03],[.1,.97],[.1,.52],[.9,.52],[.9,.03],[.9,.97]])],
      ['I', path([[.12,.04],[.88,.04],[.5,.04],[.5,.96],[.12,.96],[.88,.96]])],
      ['J', path([[.88,.03],[.88,.68],[.78,.9],[.55,.98],[.28,.92],[.12,.72]])],
      ['K', path([[.12,.03],[.12,.97],[.12,.53],[.9,.04],[.12,.53],[.92,.97]])],
      ['L', path([[.12,.03],[.12,.95],[.95,.95]])],
      ['M', path([[.06,.97],[.06,.04],[.5,.52],[.94,.04],[.94,.97]])],
      ['N', path([[.08,.97],[.08,.03],[.92,.97],[.92,.03]])],
      ['O', arc(-Math.PI / 2, 3 * Math.PI / 2)],
      ['P', path([[.12,.97],[.12,.03],[.58,.03],[.9,.12],[.94,.31],[.82,.46],[.12,.48]])],
      ['Q', [...arc(-Math.PI / 2, 3 * Math.PI / 2, 23), { x: .62, y: .62 }, { x: .96, y: .98 }]],
      ['R', path([[.1,.97],[.1,.03],[.56,.03],[.9,.12],[.94,.3],[.82,.46],[.1,.48],[.9,.97]])],
      ['S', sCurve],
      ['T', path([[.04,.04],[.96,.04],[.5,.04],[.5,.97]])],
      ['U', path([[.08,.02],[.08,.58],[.16,.84],[.36,.98],[.64,.98],[.84,.84],[.92,.58],[.92,.02]])],
      ['V', path([[.05,.02],[.5,.98],[.95,.02]])],
      ['W', path([[.04,.03],[.22,.97],[.5,.5],[.78,.97],[.96,.03]])],
      ['X', path([[.08,.03],[.92,.97],[.5,.5],[.92,.03],[.08,.97]])],
      ['Y', path([[.06,.03],[.5,.49],[.94,.03],[.5,.49],[.5,.97]])],
      ['Z', path([[.08,.08],[.92,.08],[.08,.92],[.92,.92]])],
    ];
    const personal = Object.entries(learnedLetterTemplates).flatMap(([letter, samples]) => samples.map(sample => [letter, sample]));
    return [...builtIns, ...personal];
  }

  function recognizeLetter(points) {
    const input = resampleStroke(points);
    if (input.length < 2) return null;
    const pointDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const elasticDistance = (first, second) => {
      const rows = first.length, columns = second.length;
      const costs = Array.from({ length: rows + 1 }, () => Array(columns + 1).fill(Infinity));
      costs[0][0] = 0;
      for (let row = 1; row <= rows; row++) {
        const from = Math.max(1, row - 7), to = Math.min(columns, row + 7);
        for (let column = from; column <= to; column++) {
          costs[row][column] = pointDistance(first[row - 1], second[column - 1]) + Math.min(costs[row - 1][column], costs[row][column - 1], costs[row - 1][column - 1]);
        }
      }
      return costs[rows][columns] / (rows + columns);
    };
    const cloudDistance = (first, second) => {
      const directed = (source, target) => source.reduce((sum, item) => sum + Math.min(...target.map(other => pointDistance(item, other))), 0) / source.length;
      return (directed(first, second) + directed(second, first)) / 2;
    };
    const pathDistance = (first, second) => 0.72 * elasticDistance(first, second) + 0.28 * cloudDistance(first, second);
    const candidateScores = new Map();
    for (const [letter, template] of letterTemplates()) {
      const normalized = resampleStroke(template);
      let score = Math.min(pathDistance(input, normalized), pathDistance(input, [...normalized].reverse()));
      // Closed letters can begin anywhere around the loop. Compare a few
      // rotated starts so the user's pen-down location doesn't decide O.
      if (letter === 'O') {
        for (let offset = 4; offset < normalized.length; offset += 4) {
          const rotated = [...normalized.slice(offset), ...normalized.slice(0, offset)];
          score = Math.min(score, pathDistance(input, rotated), pathDistance(input, [...rotated].reverse()));
        }
      }
      candidateScores.set(letter, Math.min(candidateScores.get(letter) ?? Infinity, score));
    }
    const candidates = [...candidateScores].map(([letter, score]) => ({ letter, score })).sort((first, second) => first.score - second.score);
    const best = candidates[0], runnerUp = candidates[1];
    return best && best.score < 0.15 && (!runnerUp || runnerUp.score - best.score > 0.022) ? best.letter : null;
  }

  function finishSmartStroke() {
    if (!smartInk || drawingTool !== 'freehand' || strokePoints.length < 2) {
      strokePoints = [];
      linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
      return;
    }
    if (letterTrainingTarget && strokePoints.length < 16) {
      letterTrainingTarget = null;
      drawStroke(drawingContext, strokePoints);
      chrome.runtime.sendMessage({ type: 'MV_LETTER_TRAINING_REJECTED' }).catch(() => {});
      strokePoints = [];
      linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
      return;
    }
    if (letterTrainingTarget) {
      const sample = resampleStroke(strokePoints, 48);
      const letter = letterTrainingTarget;
      letterTrainingTarget = null;
      drawStroke(drawingContext, strokePoints);
      chrome.runtime.sendMessage({ type: 'MV_LETTER_TRAINING_SAMPLE', letter, points: sample }).catch(() => {});
      strokePoints = [];
      linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
      return;
    }
    const corrected = recognizeSmartShape(strokePoints);
    const letter = letterRecognition ? recognizeLetter(strokePoints) : null;
    if (letter && drawingContext) {
      const xs = strokePoints.map(item => item.x), ys = strokePoints.map(item => item.y);
      const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys);
      drawingContext.save();
      drawingContext.shadowBlur = 0;
      drawingContext.fillStyle = drawingColor;
      drawingContext.textAlign = 'center';
      drawingContext.textBaseline = 'middle';
      drawingContext.font = `700 ${Math.max(18, Math.min(160, Math.max(width, height) * 0.88))}px system-ui,sans-serif`;
      drawingContext.fillText(letter, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      drawingContext.restore();
    } else if (corrected && drawingContext) {
      const xs = strokePoints.map(item => item.x), ys = strokePoints.map(item => item.y);
      const start = { x: Math.min(...xs), y: Math.min(...ys) };
      const end = { x: Math.max(...xs), y: Math.max(...ys) };
      if (corrected === 'line') {
        const first = strokePoints[0], last = strokePoints[strokePoints.length - 1];
        drawShape(drawingContext, 'line', first, last);
      } else drawShape(drawingContext, corrected, start, end);
    } else drawStroke(drawingContext, strokePoints);
    strokePoints = [];
    linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
  }

  function drawShape(context, shape, start, end) {
    const left = Math.min(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    context.beginPath();
    if (shape === 'rectangle') context.rect(left, top, width, height);
    else if (shape === 'ellipse') context.ellipse((start.x + end.x) / 2, (start.y + end.y) / 2, Math.max(1, width / 2), Math.max(1, height / 2), 0, 0, Math.PI * 2);
    else {
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      if (shape === 'arrow') {
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const head = Math.min(22, Math.max(10, Math.hypot(end.x - start.x, end.y - start.y) * 0.22));
        context.moveTo(end.x, end.y);
        context.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6));
        context.moveTo(end.x, end.y);
        context.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6));
      }
    }
    context.stroke();
  }

  function wordAtPoint(normalizedPoint) {
    if (!normalizedPoint || !Number.isFinite(normalizedPoint.x) || !Number.isFinite(normalizedPoint.y)) return '';
    const x = Math.min(innerWidth - 1, Math.max(0, normalizedPoint.x * innerWidth));
    const y = Math.min(innerHeight - 1, Math.max(0, normalizedPoint.y * innerHeight));
    const caretPosition = document.caretPositionFromPoint?.(x, y);
    const range = document.caretRangeFromPoint?.(x, y);
    const node = caretPosition?.offsetNode ?? range?.startContainer;
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent || '';
    const offset = caretPosition?.offset ?? range?.startOffset ?? 0;
    const wordMatches = text.matchAll(/[\p{L}\p{N}_'-]+/gu);
    for (const match of wordMatches) {
      const start = match.index ?? 0;
      if (offset >= start && offset <= start + match[0].length) {
        const sentenceMatch = [...text.matchAll(/[^.!?\n]+[.!?]?/g)].find(sentence => {
          const sentenceStart = sentence.index ?? 0;
          return offset >= sentenceStart && offset <= sentenceStart + sentence[0].length;
        });
        return { word: match[0], excerpt: (sentenceMatch?.[0] || text).trim().slice(0, 800) };
      }
    }
    return null;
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
      drawEnabled = message.drawEnabled === true;
      drawingTool = ['line', 'rectangle', 'ellipse', 'arrow'].includes(message.drawTool) ? message.drawTool : 'freehand';
      drawingColor = ['#41e5dc', '#ffd166', '#ff6b8a', '#ffffff'].includes(message.drawColor) ? message.drawColor : '#41e5dc';
      drawingWidth = Number.isFinite(message.drawWidth) ? Math.min(10, Math.max(2, message.drawWidth)) : 4;
      smartInk = message.smartInk === true;
      letterRecognition = message.letterRecognition === true;
      learnedLetterTemplates = {};
      if (message.learnedLetterTemplates && typeof message.learnedLetterTemplates === 'object') {
        for (const [letter, samples] of Object.entries(message.learnedLetterTemplates)) {
          if (!/^[A-Z]$/.test(letter) || !Array.isArray(samples)) continue;
          learnedLetterTemplates[letter] = samples.filter(sample => Array.isArray(sample) && sample.length >= 16 && sample.length <= 64
            && sample.every(item => item && Number.isFinite(item.x) && Number.isFinite(item.y) && item.x >= 0 && item.x <= 1 && item.y >= 0 && item.y <= 1)).slice(0, 3);
        }
      }
      if (drawingContext && linePreviewContext) {
        drawingContext.strokeStyle = drawingColor;
        drawingContext.fillStyle = drawingColor;
        drawingContext.lineWidth = drawingWidth;
        linePreviewContext.strokeStyle = drawingColor;
        linePreviewContext.lineWidth = drawingWidth;
        linePreviewContext.setLineDash(smartInk && drawingTool === 'freehand' ? [] : [9, 7]);
      }
      circleSearchEnabled = message.circleSearchEnabled === true;
      ensureCursor();
      updatePageToolLayer();
      sendResponse({ ready: true, protocolVersion: OVERLAY_PROTOCOL_VERSION });
      return false;
    }
    if (message.type === 'MV_ARM_LETTER_SAMPLE') {
      letterTrainingTarget = smartInk && letterRecognition && typeof message.letter === 'string' && /^[A-Z]$/.test(message.letter) ? message.letter : null;
      return false;
    }
    if (message.type === 'MV_POINTER') {
      const next = message.point;
      mode = message.mode === 'face' ? 'face' : 'hand';
      selectionEnabled = message.selectionEnabled === true;
      if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.y)) {
        point = null;
        if (cursor) cursor.style.display = 'none';
        drawing = false;
        previousStrokePoint = null;
        finishSmartStroke();
        lineStartPoint = null;
        lineEndPoint = null;
        linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
        clearDwell();
        return false;
      }
      point = { x: Math.min(1, Math.max(0, next.x)), y: Math.min(1, Math.max(0, next.y)) };
      const dot = ensureCursor();
      dot.style.left = `${point.x * innerWidth}px`;
      dot.style.top = `${point.y * innerHeight}px`;
      // Keep camera tracking alive during an effect, but don't draw the cursor over it.
      dot.style.display = effectRoot ? 'none' : 'block';
      drawToPointer();
      if (!dwellFrame && mode === 'face' && selectionEnabled) dwellFrame = requestAnimationFrame(runDwell);
      else if (mode !== 'face' || !selectionEnabled) clearDwell();
      return false;
    }
    if (message.type === 'MV_SCROLL') {
      scrollUnderPointer(message.normalizedDelta);
      return false;
    }
    if (message.type === 'MV_SELECT') {
      if (selectionEnabled && mode === 'hand' && !drawEnabled) clickTarget();
      return false;
    }
    if (message.type === 'MV_DRAW_STATE') {
      const nextDrawing = drawEnabled && message.active === true;
      const nextTool = ['line', 'rectangle', 'ellipse', 'arrow'].includes(message.tool) ? message.tool : drawingTool;
      if (!drawing && nextDrawing) {
        drawingTool = nextTool;
        ensureDrawingCanvas();
        const start = point ? { x: point.x * innerWidth, y: point.y * innerHeight } : null;
        lineStartPoint = drawingTool !== 'freehand' ? start : null;
        lineEndPoint = lineStartPoint;
        previousStrokePoint = drawingTool === 'freehand' ? start : null;
        strokePoints = smartInk && drawingTool === 'freehand' && start ? [start] : [];
        if (drawingTool === 'freehand' && start && drawingContext && !smartInk) {
          drawingContext.beginPath();
          drawingContext.arc(start.x, start.y, 2, 0, Math.PI * 2);
          drawingContext.fillStyle = drawingColor;
          drawingContext.fill();
        }
      } else if (drawing && !nextDrawing) {
        finishSmartStroke();
        if (drawingTool !== 'freehand' && lineStartPoint && lineEndPoint && drawingContext) {
          drawShape(drawingContext, drawingTool, lineStartPoint, lineEndPoint);
        }
        linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
        lineStartPoint = null;
        lineEndPoint = null;
        previousStrokePoint = null;
      }
      drawing = nextDrawing;
      return false;
    }
    if (message.type === 'MV_DRAW_CLEAR') {
      drawingContext?.clearRect(0, 0, innerWidth, innerHeight);
      linePreviewContext?.clearRect(0, 0, innerWidth, innerHeight);
      return false;
    }
    if (message.type === 'MV_SEARCH_WORD') {
      const passage = wordAtPoint(message.point);
      sendResponse(passage ? { ...passage, title: document.title, url: location.href, scrollY: window.scrollY } : null);
      return false;
    }
    if (message.type === 'MV_EFFECT') {
      showEffect(message.effect);
      return false;
    }
    if (message.type === 'MV_STOP') {
      point = null;
      drawing = false;
      previousStrokePoint = null;
      strokePoints = [];
      letterTrainingTarget = null;
      lineStartPoint = null;
      lineEndPoint = null;
      clearDwell();
      if (dwellFrame) cancelAnimationFrame(dwellFrame);
      dwellFrame = 0;
      cursor?.remove();
      cursor = null;
      pageToolBadge?.remove();
      pageToolBadge = null;
      drawingCanvas?.remove();
      linePreviewCanvas?.remove();
      if (drawingResizeHandler) window.removeEventListener('resize', drawingResizeHandler);
      drawingResizeHandler = null;
      drawingCanvas = null;
      drawingContext = null;
      linePreviewCanvas = null;
      linePreviewContext = null;
      lineStartPoint = null;
      lineEndPoint = null;
      clearEffect();
      return false;
    }
    return false;
  });
})();
