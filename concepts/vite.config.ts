import { defineConfig } from 'vite';
import { resolve } from 'path';
export default defineConfig({ root: __dirname, base: './', publicDir: '../public',
  build: { outDir: '../dist-concepts', emptyOutDir: true, target: 'es2020', chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: resolve(__dirname, 'index.html'), forge: resolve(__dirname, 'forge/index.html') } } } });
