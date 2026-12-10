import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// base './' keeps every path relative, so the same dist/ works on GitHub Pages
// (https://<user>.github.io/<repo>/), Hugging Face static Spaces, or any static host.
// The JS/CSS bundle is inlined into index.html; data files stay in dist/data/.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
});
