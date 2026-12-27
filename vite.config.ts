import { defineConfig } from 'vite';
import { renderBody, head } from './src/render';

export default defineConfig({
  plugins: [{
    name: 'prerender',
    transformIndexHtml: (html) =>
      html.replace('<!--BODY-->', renderBody())
        .replaceAll('%TITLE%', head.title).replaceAll('%DESC%', head.description).replaceAll('%URL%', head.url),
  }],
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
});
