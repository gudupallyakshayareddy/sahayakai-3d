import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const clientRoot = fileURLToPath(new URL('./client', import.meta.url));
const outDir = fileURLToPath(new URL('./dist', import.meta.url));

export default defineConfig({
  root: clientRoot,
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    // The 3D engine is intentionally split into its own lazy chunks (see below).
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const p = id.replace(/\\/g, '/');
          // Keep Vite's preload helper in its own tiny chunk; otherwise Rollup
          // folds it into a 3D chunk and the entry would eagerly load three.js.
          if (p.includes('preload-helper')) return 'vite-preload';
          if (!p.includes('/node_modules/')) return undefined;
          // React core lives in its own eagerly-loaded chunk so Rollup never
          // folds it into the lazy 3D chunks.
          if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run\/router)\//.test(p)) {
            return 'react-vendor';
          }
          // three.js core — the single biggest dependency, shared by both scenes.
          if (/\/node_modules\/three\//.test(p)) return 'three-core';
          // react-three-fiber renderer.
          if (/\/node_modules\/@react-three\/fiber\//.test(p) || /\/node_modules\/react-reconciler\//.test(p)) return 'r3f';
          // drei helpers + the three-stdlib it pulls in.
          if (/\/node_modules\/@react-three\/drei\//.test(p) || /\/node_modules\/three-stdlib\//.test(p)) return 'drei';
          return undefined;
        },
      },
    },
  },
});
