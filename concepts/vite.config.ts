import { defineConfig } from 'vite';
export default defineConfig({ root: __dirname, base: './', publicDir: '../public', build: { outDir: '../dist-concepts', emptyOutDir: true, target: 'es2020', chunkSizeWarningLimit: 900 } });
