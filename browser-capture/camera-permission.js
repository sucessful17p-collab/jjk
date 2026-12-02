const grantButton = document.querySelector('#grant');
const settingsButton = document.querySelector('#settings');
const returnButton = document.querySelector('#return');
const status = document.querySelector('#status');

grantButton.addEventListener('click', async () => {
  grantButton.disabled = true;
  status.textContent = 'Waiting for Chrome camera permission…';
  let stream;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this Chrome page.');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    status.textContent = 'Camera permission granted. The temporary camera stream is being stopped now.';
    stream.getTracks().forEach(track => track.stop());
    stream = null;
    grantButton.hidden = true;
    returnButton.hidden = false;
  } catch (error) {
    if (stream) stream.getTracks().forEach(track => track.stop());
    const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
    status.textContent = name === 'NotAllowedError' || name === 'PermissionDeniedError'
      ? 'Chrome still denied or dismissed access. Open Chrome camera settings, allow MindVault, then return here and try again.'
      : `Could not request the camera: ${error instanceof Error ? error.message : String(error)}`;
    grantButton.disabled = false;
  }
});

settingsButton.addEventListener('click', () => {
  void chrome.tabs.create({ url: 'chrome://settings/content/camera', active: true });
});

returnButton.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) await chrome.tabs.remove(tab.id);
  else window.close();
});
