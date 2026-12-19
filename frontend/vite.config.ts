/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // 5500 es el origen local permitido en CORS y en las URL de retorno de Cognito.
  server: { port: 5500, strictPort: true },
  preview: { port: 5500, strictPort: true },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
});
