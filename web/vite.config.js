import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The body tracker's own program files go next to the app, so nothing is fetched from the internet when it runs.
const tracker = { name: 'tracker-files', closeBundle() {
  const from = 'node_modules/@mediapipe/tasks-vision/wasm/', to = 'dist/track/wasm/'; fs.mkdirSync(to, { recursive: true });
  for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) fs.copyFileSync(from + f, to + f);
} };
export default defineConfig({ plugins: [react(), tracker], build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, server: { proxy: { '/api': 'http://127.0.0.1:5800' } } });
