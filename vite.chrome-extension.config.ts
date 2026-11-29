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
    rollupOptions: { input: resolve(root, 'browser-capture/sidepanel.html') },
  },
});
