import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || '/',
  build: {
    target: ['chrome87', 'safari15.4', 'ios15.4', 'firefox78', 'edge88'],
    cssTarget: 'chrome80',
  },
});
