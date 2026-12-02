// Vite = the tool that runs the app while developing (npm run dev)
// and builds the final website files (npm run build).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // While developing, requests to /api go to our backend on port 3001.
    proxy: { '/api': 'http://localhost:3001' },
  },
  test: {
    environment: 'node', // settings for Vitest (npm test)
  },
});
