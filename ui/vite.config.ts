import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs keep working when a proxy serves the UI under a sub-path.
  base: './',
  plugins: [tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: '../dist/ui', emptyOutDir: true },
  // For development: run the server on port 3000 next to `vite ui`.
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
});
