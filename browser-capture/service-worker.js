const FOCUS_ALARM = 'mindvault-focus-block-expiry';
const FOCUS_RULE_IDS_KEY = 'mindvault-focus-rule-ids';

async function clearFocusBlocks() {
  try {
    const saved = await chrome.storage.local.get([FOCUS_RULE_IDS_KEY]);
    const ids = Array.isArray(saved[FOCUS_RULE_IDS_KEY]) ? saved[FOCUS_RULE_IDS_KEY] : [];
    if (ids.length) await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids });
    await chrome.storage.local.set({ [FOCUS_RULE_IDS_KEY]: [] });
    await chrome.alarms.clear(FOCUS_ALARM);
  } catch (error) {
    console.warn('Could not clear the temporary focus blocks.', error);
  }
}

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === FOCUS_ALARM) void clearFocusBlocks();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'MV_FOCUS_BLOCK_CLEAR') {
    void clearFocusBlocks().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type !== 'MV_FOCUS_BLOCK_START') return false;
  const hosts = Array.isArray(message.hosts) ? [...new Set(message.hosts.filter(host => typeof host === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)))] : [];
  const durationMs = Number.isFinite(message.durationMs) ? Math.max(60_000, Math.min(2 * 60 * 60 * 1000, message.durationMs)) : 25 * 60 * 1000;
  void (async () => {
    try {
      await clearFocusBlocks();
      const rules = hosts.slice(0, 80).map((host, index) => ({
        id: 41000 + index,
        priority: 1,
        action: { type: 'block' },
        condition: { urlFilter: `||${host}^`, resourceTypes: ['main_frame'] },
      }));
      if (rules.length) await chrome.declarativeNetRequest.updateSessionRules({ addRules: rules });
      await chrome.storage.local.set({ [FOCUS_RULE_IDS_KEY]: rules.map(rule => rule.id) });
      chrome.alarms.create(FOCUS_ALARM, { when: Date.now() + durationMs });
      sendResponse({ ok: true, blockedSites: rules.length });
    } catch {
      await clearFocusBlocks();
      sendResponse({ ok: false, error: 'Chrome could not apply the temporary site blocks.' });
    }
  })();
  return true;
});
