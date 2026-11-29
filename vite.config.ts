import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function offlineShellManifest(): Plugin {
  return {
    name: 'mindvault-offline-shell-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const cachedAssets = Object.keys(bundle)
        .filter(file => /\.(?:js|css|woff2?|png|svg|webp)$/.test(file))
        .map(file => `/${file}`);
      const manifest = ['/', '/index.html', '/manifest.webmanifest', '/mindvault-icon.svg', '/mindvault-icon-192.png', '/mindvault-icon-512.png', ...cachedAssets];
      this.emitFile({ type: 'asset', fileName: 'precache-manifest.json', source: JSON.stringify(manifest) });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineShellManifest()],
  server: {
    port: 5173,
    host: true,
  },
  preview: {
    host: true,
    allowedHosts: ['jjk-4ice.onrender.com'],
  },
  define: {
    // Prevent environment crashes in browser
    'process.env': {}
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) {
            return 'react-vendor';
          }
          if (id.includes('/node_modules/lucide-react/')) {
            return 'icons-vendor';
          }
        },
      },
    },
  },
});
