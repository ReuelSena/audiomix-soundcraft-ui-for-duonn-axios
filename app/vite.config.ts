import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em dev, /ws é encaminhado para a ponte (porta padrão 8000, ajustável por AXM_BRIDGE).
const bridge = process.env.AXM_BRIDGE ?? 'localhost:8000';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/ws': { target: `ws://${bridge}`, ws: true } } },
});
