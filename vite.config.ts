import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

const useHttps = process.env.VITE_DISABLE_HTTPS !== '1';

export default defineConfig({
  plugins: useHttps ? [react(), basicSsl()] : [react()],
  base: process.env.VITE_BASE_PATH ?? '/',
  server: {
    host: true,
    port: 5173,
    open: false,
    proxy: {
      '/ws': {
        target: 'ws://127.0.0.1:8787',
        ws: true,
      },
    },
  },
  optimizeDeps: {
    include: ['three', '@react-three/fiber', '@react-three/drei', '@mediapipe/tasks-vision'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) return 'three';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react-vendor';
          if (id.includes('node_modules/@mediapipe/tasks-vision')) return 'mediapipe';
          return undefined;
        },
      },
    },
  },
});
