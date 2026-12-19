import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backendUrl = process.env.BACKEND_URL || 'http://127.0.0.1:8000';
const frontendPort = Number(process.env.FRONTEND_PORT || '5173');

export default defineConfig({
  plugins: [react()],
  define: {
    __LARABENCH_META__: JSON.stringify({
      backendId: process.env.LARABENCH_BACKEND_ID || 'unknown',
      backendLabel: process.env.LARABENCH_BACKEND_LABEL || 'Active Backend',
      workers: Number(process.env.BENCH_WORKERS || '4'),
      seedRows: Number(process.env.SEED_ROWS || '0'),
    }),
  },
  server: {
    host: '0.0.0.0',
    port: frontendPort,
    strictPort: true,
    proxy: {
      '/api': {
        target: backendUrl,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: frontendPort,
    strictPort: true,
    proxy: {
      '/api': {
        target: backendUrl,
        changeOrigin: true,
      },
    },
  },
});
