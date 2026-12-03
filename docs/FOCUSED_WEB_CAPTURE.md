# Focused Web Capture

MindVault's browser capture flow saves a passage the user intentionally highlights, along with its source page and the user's reason for keeping it. It uses a small Chrome Manifest V3 extension that runs only after the user clicks its toolbar action; it does not monitor tabs or collect browsing history.

## Install the extension

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. From the repository root, run `npm run build:chrome-extension`.
3. Choose **Load unpacked** and select `browser-capture/extension-build`. Do not load the `browser-capture` source folder; its side-panel page is not bundled for Chrome.
4. Pin **MindVault Focus Capture** in the toolbar if desired. The extension requests `activeTab` and `scripting` access so it can read the active page only after a user click, plus `clipboardWrite` to stage the capture for MindVault.

## Capture a source excerpt

1. Highlight the passage you want to remember on a web page.
2. Click the extension, enter a short reason it matters, and choose **Capture highlighted passage**.
3. Return to the unlocked MindVault app and choose **Import web capture from clipboard** in Smart Capture. Review the source, reason, excerpt, local summary, and suggested tags; edit them if needed, then save.

The clipboard temporarily contains the selected excerpt, source URL/title, timestamp, and reason. MindVault reads it only when its import button is pressed. The capture stays a draft until the user saves it; saved memory content and provenance are encrypted by the existing vault. The original excerpt remains available separately from the on-device summary so later answers can cite source text. A passage is limited to 8,000 characters in the extension; the saved record indicates when truncation occurred.

Summary and tag extraction use MindVault's `LOCAL_ONLY` route. No page content is sent to cloud by the extension or local analysis. If the user later wants cross-document cloud reasoning, they must choose excerpts in the existing Private Context Capsule and approve transmission. The face/hand pointer and dwell-to-select can operate MindVault's import and save controls after capture; browser page selection itself remains an explicit highlight plus extension click.

Keyboard navigation and the ordinary Smart Capture form remain available if the extension or clipboard API is unavailable.
