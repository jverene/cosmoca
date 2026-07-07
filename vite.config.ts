import { defineConfig } from 'vite';

// STRATA — Vite config
// Static SPA build, deployable to Vercel as-is.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    open: true,
  },
});
