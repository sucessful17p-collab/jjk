const MAX_EXCERPT_CHARS = 8000;
const button = document.querySelector('#capture');
const reasonField = document.querySelector('#reason');
const status = document.querySelector('#status');
const handsFreeButton = document.querySelector('#hands-free');
const signBridgeButton = document.querySelector('#sign-bridge');
const solveQuestionButton = document.querySelector('#solve-question');
document.querySelector('#study-desk').addEventListener('click', async () => {
  await chrome.tabs.create({ url: chrome.runtime.getURL('study-desk.html') });
  window.close();
});

document.querySelector('#capture-page').addEventListener('click', async () => {
  const pageButton = document.querySelector('#capture-page');
  pageButton.disabled = true;
  status.textContent = 'Reading the active page for study…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('Could not identify the current page.');
    const [page] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ title: document.title, url: location.href, excerpt: document.body.innerText.trim().slice(0, 8000) }) });
    if (!page?.result?.excerpt) throw new Error('No readable page text was found.');
    const sources = await chrome.storage.local.get(['mindvault-source-trail-v1']);
    const trail = Array.isArray(sources['mindvault-source-trail-v1']) ? sources['mindvault-source-trail-v1'] : [];
    const record = { id: crypto.randomUUID(), title: String(page.result.title || 'Untitled page').slice(0, 300), url: String(page.result.url || ''), excerpt: String(page.result.excerpt), reason: 'Captured page for study.', capturedAt: Date.now() };
    await chrome.storage.local.set({ 'mindvault-source-trail-v1': [...trail, record].slice(-200) });
    status.textContent = 'Page text saved locally. Open Study Desk to make cards, questions, or a summary.';
  } catch (error) { status.textContent = error instanceof Error ? error.message : 'Could not capture page text.'; }
  finally { pageButton.disabled = false; }
});
const parkingThought = document.querySelector('#parking-thought');
const parkingList = document.querySelector('#parking-list');
const checkpointNote = document.querySelector('#checkpoint-note');
const checkpointList = document.querySelector('#checkpoint-list');
const trailQuery = document.querySelector('#trail-query');
const trailList = document.querySelector('#trail-list');
const PARKING_KEY = 'mindvault-distraction-parking-v1';
const CHECKPOINT_KEY = 'mindvault-reading-checkpoints-v1';
const SOURCE_TRAIL_KEY = 'mindvault-source-trail-v1';

function addText(parent, tag, text, className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function makeRow(list, title, detail = '') {
  const row = document.createElement('li');
  addText(row, 'strong', title);
  if (detail) addText(row, 'span', detail, 'detail');
  list.append(row);
  return row;
}

async function readList(key) {
  const value = (await chrome.storage.local.get([key]))[key];
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
}

function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

async function renderParking() {
  parkingList.replaceChildren();
  const items = await readList(PARKING_KEY);
  const open = items.filter(item => item.done !== true).slice(-12).reverse();
  for (const item of open) {
    const row = makeRow(parkingList, String(item.text || 'Parked thought'), new Date(Number(item.savedAt) || Date.now()).toLocaleString());
    const done = addText(row, 'button', 'Done');
    done.type = 'button'; done.className = 'tiny-action';
    const sourceUrl = safeWebUrl(item.sourceUrl);
    if (sourceUrl) {
      const source = addText(row, 'a', `Source: ${String(item.sourceTitle || 'saved page')}`);
      source.href = sourceUrl; source.target = '_blank'; source.rel = 'noreferrer';
    }
    done.addEventListener('click', async () => {
      await chrome.storage.local.set({ [PARKING_KEY]: items.map(entry => entry.id === item.id ? { ...entry, done: true } : entry) });
      await renderParking();
    });
  }
  if (!open.length) addText(parkingList, 'li', 'Nothing parked.');
}

async function renderCheckpoints() {
  checkpointList.replaceChildren();
  const items = (await readList(CHECKPOINT_KEY)).slice(-10).reverse();
  for (const item of items) {
    const row = makeRow(checkpointList, String(item.note || item.title || 'Reading checkpoint'), String(item.title || 'Saved page'));
    const source = safeWebUrl(item.url);
    const back = addText(row, 'button', 'Return');
    back.type = 'button'; back.className = 'tiny-action'; back.disabled = !source;
    back.addEventListener('click', async () => {
      back.disabled = true;
      status.textContent = 'Opening your reading checkpoint…';
      try {
        const tab = await chrome.tabs.create({ url: source, active: false });
        if (!tab.id) throw new Error('Chrome did not create a tab.');
        let loaded = false;
        for (let attempt = 0; attempt < 80; attempt++) {
          const current = await chrome.tabs.get(tab.id);
          if (current.status === 'complete') { loaded = true; break; }
          await new Promise(resolve => setTimeout(resolve, 150));
        }
        if (!loaded) throw new Error('The page is taking too long to load. You can still use the opened tab.');
        const result = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          args: [Number(item.scrollY) || 0, String(item.selection || '')],
          func: (scrollY, selectionText) => {
            let restored = false;
            const wanted = selectionText.trim().replace(/\s+/g, ' ');
            if (wanted) {
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
              let node;
              while ((node = walker.nextNode())) {
                const text = node.textContent || '';
                let normalized = '';
                const offsets = [];
                let previousWasSpace = true;
                for (let offset = 0; offset < text.length; offset++) {
                  const character = text[offset];
                  if (/\s/.test(character)) {
                    if (!previousWasSpace) { normalized += ' '; offsets.push(offset); }
                    previousWasSpace = true;
                  } else {
                    normalized += character; offsets.push(offset); previousWasSpace = false;
                  }
                }
                const index = normalized.indexOf(wanted);
                if (index >= 0 && node.textContent && offsets[index] !== undefined) {
                  const range = document.createRange();
                  const start = offsets[index];
                  const end = offsets[Math.min(index + wanted.length - 1, offsets.length - 1)] + 1;
                  range.setStart(node, start);
                  range.setEnd(node, end);
                  const selection = window.getSelection();
                  selection?.removeAllRanges(); selection?.addRange(range);
                  range.startContainer.parentElement?.scrollIntoView({ block: 'center' });
                  restored = true;
                  break;
                }
              }
            }
            if (!restored) window.scrollTo({ top: scrollY, behavior: 'auto' });
            return restored;
          },
        });
        await chrome.tabs.update(tab.id, { active: true });
        status.textContent = result[0]?.result ? 'Returned and highlighted the saved passage.' : 'Returned to the saved scroll position.';
        window.close();
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Could not return to this checkpoint.';
        back.disabled = false;
      }
    });
  }
  if (!items.length) addText(checkpointList, 'li', 'No checkpoints yet.');
}

async function renderSourceTrail() {
  trailList.replaceChildren();
  const items = (await readList(SOURCE_TRAIL_KEY)).slice().reverse();
  const query = trailQuery.value.trim().toLowerCase();
  const terms = query.split(/\s+/).filter(Boolean);
  const matches = items.filter(item => {
    const searchable = `${item.reason || ''} ${item.excerpt || ''} ${item.title || ''}`.toLowerCase();
    return terms.every(term => searchable.includes(term));
  }).slice(0, 12);
  for (const item of matches) {
    const row = makeRow(trailList, String(item.title || 'Saved source'), String(item.reason || 'Captured excerpt'));
    addText(row, 'span', `“${String(item.excerpt || '').slice(0, 260)}${String(item.excerpt || '').length > 260 ? '…' : ''}”`, 'detail quote');
    const url = safeWebUrl(item.url);
    if (url) {
      const link = addText(row, 'a', 'Open source');
      link.href = url; link.target = '_blank'; link.rel = 'noreferrer';
    }
  }
  if (!matches.length) addText(trailList, 'li', query ? 'No captured excerpts match that idea.' : 'Captured excerpts will appear here as your source trail.');
}

document.querySelector('#park-thought').addEventListener('click', async () => {
  const text = parkingThought.value.trim();
  if (!text) { status.textContent = 'Write a short thought to park first.'; parkingThought.focus(); return; }
  const items = await readList(PARKING_KEY);
  items.push({ id: crypto.randomUUID(), text: text.slice(0, 500), savedAt: Date.now(), done: false });
  await chrome.storage.local.set({ [PARKING_KEY]: items.slice(-100) });
  parkingThought.value = '';
  status.textContent = 'Thought parked on this device. Back to your page when you’re ready.';
  await renderParking();
});

document.querySelector('#save-checkpoint').addEventListener('click', async () => {
  const button = document.querySelector('#save-checkpoint');
  button.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('Could not identify the current page.');
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({ title: document.title, url: location.href, scrollY: window.scrollY, selection: window.getSelection()?.toString().trim() || '' }),
    });
    const saved = page?.result;
    const url = safeWebUrl(saved?.url || '');
    if (!url) throw new Error('Checkpoints need a regular HTTP or HTTPS webpage.');
    const items = await readList(CHECKPOINT_KEY);
    items.push({ id: crypto.randomUUID(), title: String(saved.title || 'Untitled page').slice(0, 300), url, scrollY: Math.max(0, Number(saved.scrollY) || 0), selection: String(saved.selection || '').slice(0, 600), note: checkpointNote.value.trim().slice(0, 180), savedAt: Date.now() });
    await chrome.storage.local.set({ [CHECKPOINT_KEY]: items.slice(-100) });
    checkpointNote.value = '';
    status.textContent = 'Reading checkpoint saved on this device.';
    await renderCheckpoints();
  } catch (error) { status.textContent = error instanceof Error ? error.message : 'Could not save this reading checkpoint.'; }
  finally { button.disabled = false; }
});

document.querySelector('#clear-checkpoints').addEventListener('click', async () => {
  await chrome.storage.local.set({ [CHECKPOINT_KEY]: [] });
  status.textContent = 'Reading checkpoints cleared from this browser.';
  await renderCheckpoints();
});

document.querySelector('#clear-trail').addEventListener('click', async () => {
  await chrome.storage.local.set({ [SOURCE_TRAIL_KEY]: [] });
  status.textContent = 'Captured source trail cleared from this browser.';
  await renderSourceTrail();
});

trailQuery.addEventListener('input', () => { void renderSourceTrail(); });
void renderParking();
void renderCheckpoints();
void renderSourceTrail();

solveQuestionButton.addEventListener('click', async () => {
  solveQuestionButton.disabled = true;
  status.textContent = 'Reading the selected question…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('Could not identify the current page.');
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({ title: document.title, url: location.href, question: window.getSelection()?.toString().trim() || '' }),
    });
    const selected = page?.result;
    if (!selected?.question) throw new Error('Highlight the question on the page first.');
    const item = {
      question: String(selected.question).slice(0, MAX_EXCERPT_CHARS),
      sourceTitle: String(selected.title || 'Untitled page').slice(0, 300),
      sourceUrl: String(selected.url || ''),
      savedAt: Date.now(),
      attempt: '',
      solution: null,
    };
    await chrome.storage.local.set({ 'mindvault-study-question-v1': item });
    await chrome.tabs.create({ url: chrome.runtime.getURL('study-coach.html') });
    window.close();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Could not save this question.';
    solveQuestionButton.disabled = false;
  }
});

handsFreeButton.addEventListener('click', async () => {
  handsFreeButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab is available.');
    await chrome.sidePanel.open({ tabId: tab.id });
    window.close();
  } catch {
    status.textContent = 'Could not open the hands-free side panel. Check that Chrome side panels are enabled, then reload the extension.';
    handsFreeButton.disabled = false;
  }
});

signBridgeButton.addEventListener('click', async () => {
  signBridgeButton.disabled = true;
  try {
    await chrome.tabs.create({ url: 'https://jjk-4ice.onrender.com/?mindvaultTab=sign-bridge' });
    window.close();
  } catch {
    status.textContent = 'Could not open MindVault Sign Bridge. Check your connection and try again.';
    signBridgeButton.disabled = false;
  }
});

button.addEventListener('click', async () => {
  const reason = reasonField.value.trim();
  if (!reason) {
    status.textContent = 'Add a short reason so future-you knows why this mattered.';
    reasonField.focus();
    return;
  }

  button.disabled = true;
  status.textContent = 'Reading the highlighted selection…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('Could not identify the current page.');
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        title: document.title,
        url: location.href,
        excerpt: window.getSelection()?.toString().trim() || '',
      }),
    });
    const selected = page?.result;
    if (!selected?.excerpt) throw new Error('Highlight a passage on the page before capturing it.');
    const payload = {
      kind: 'mindvault-web-capture',
      version: 1,
      sourceTitle: String(selected.title || 'Untitled page').slice(0, 300),
      sourceUrl: String(selected.url || ''),
      excerpt: String(selected.excerpt).slice(0, MAX_EXCERPT_CHARS),
      excerptTruncated: String(selected.excerpt).length > MAX_EXCERPT_CHARS,
      capturedAt: Date.now(),
      reason,
      captureSignal: 'highlighted_selection',
    };
    await navigator.clipboard.writeText(JSON.stringify(payload));
    const sources = await readList(SOURCE_TRAIL_KEY);
    sources.push({ id: crypto.randomUUID(), title: payload.sourceTitle, url: payload.sourceUrl, excerpt: payload.excerpt, reason: payload.reason, capturedAt: payload.capturedAt });
    await chrome.storage.local.set({ [SOURCE_TRAIL_KEY]: sources.slice(-200) });
    await renderSourceTrail();
    status.textContent = 'Copied. Open MindVault and choose “Import web capture from clipboard” to review and save it.';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Capture failed. Check browser access and try again.';
  } finally {
    button.disabled = false;
  }
});
