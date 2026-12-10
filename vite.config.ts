import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  plugins: [react()],
  base: basePath.endsWith('/') ? basePath : `${basePath}/`,
  build: {
    target: ['chrome87', 'safari15.4', 'ios15.4', 'firefox78', 'edge88'],
    cssTarget: 'chrome80',
  },
});
