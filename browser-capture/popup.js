const MAX_EXCERPT_CHARS = 8000;
const button = document.querySelector('#capture');
const reasonField = document.querySelector('#reason');
const status = document.querySelector('#status');
const handsFreeButton = document.querySelector('#hands-free');
const signBridgeButton = document.querySelector('#sign-bridge');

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
    status.textContent = 'Copied. Open MindVault and choose “Import web capture from clipboard” to review and save it.';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Capture failed. Check browser access and try again.';
  } finally {
    button.disabled = false;
  }
});
