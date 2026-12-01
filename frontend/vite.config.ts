import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // The built bundle is served by the Laravel application under its package asset path. The dev
  // server (`ADMIN_VITE_DEV_URL`) serves from its own root instead.
  base: command === 'build' ? '/vendor/laravel-rust-admin/' : '/',
  publicDir: false,
  build: {
    outDir: '../crates/laravel-rust-admin/dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/main.tsx',
      output: {
        entryFileNames: 'app.js',
        inlineDynamicImports: true,
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names?.[0] ?? assetInfo.name ?? '';
          if (name.endsWith('.css')) {
            return 'style.css';
          }
          return '[name][extname]';
        },
      },
    },
  },
  server: {
    port: 5173,
    cors: true,
  },
}));
