import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'browser-capture', 'extension-build');
const files = [
  ['browser-capture/manifest.json', 'manifest.json'],
  ['browser-capture/popup.html', 'popup.html'],
  ['browser-capture/popup.js', 'popup.js'],
  ['browser-capture/service-worker.js', 'service-worker.js'],
  ['browser-capture/popup.css', 'popup.css'],
  ['browser-capture/camera-permission.css', 'camera-permission.css'],
  ['browser-capture/camera-permission.js', 'camera-permission.js'],
  ['browser-capture/content-overlay.js', 'content-overlay.js'],
  ['browser-capture/content-overlay.css', 'content-overlay.css'],
  ['node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', 'vendor/mediapipe/wasm/vision_wasm_internal.js'],
  ['node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm', 'vendor/mediapipe/wasm/vision_wasm_internal.wasm'],
];

for (const [source, relativeDestination] of files) {
  const destination = join(output, relativeDestination);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(root, source), destination);
}
console.log(`Chrome extension packaged at ${output}`);
