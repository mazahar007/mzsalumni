import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev` serves the React site on :5173 and forwards /admin to the Python admin panel on :5000
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/admin': 'http://127.0.0.1:5000' } },
  build: { chunkSizeWarningLimit: 700 }
});
