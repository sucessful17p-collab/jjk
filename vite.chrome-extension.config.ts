import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: resolve(root, 'browser-capture'),
  base: './',
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: resolve(root, 'browser-capture/extension-build'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: resolve(root, 'browser-capture/sidepanel.html'),
        handsfree: resolve(root, 'browser-capture/handsfree.html'),
        cameraPermission: resolve(root, 'browser-capture/camera-permission.html'),
        studyCoach: resolve(root, 'browser-capture/study-coach.html'),
        studyDesk: resolve(root, 'browser-capture/study-desk.html'),
      },
    },
  },
});
