import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  server: {
    port: 5173,
    open: false,
  },
  optimizeDeps: {
    include: ['phaser', '@mediapipe/tasks-vision'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) return 'phaser';
          if (id.includes('node_modules/@mediapipe/tasks-vision')) return 'mediapipe';
          return undefined;
        },
      },
    },
  },
});
