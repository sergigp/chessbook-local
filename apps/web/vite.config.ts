import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));

/** Only the lite single-threaded build (≈1.8 MB); never ship the 99 MB full nets. */
const STOCKFISH_FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

/** Copies the Stockfish worker + wasm from node_modules into public/stockfish/ (gitignored) before dev/build. */
function stockfishAssets(): Plugin {
  return {
    name: 'chessbook:stockfish-assets',
    buildStart() {
      const source = join(root, 'node_modules/stockfish/bin');
      const target = join(root, 'public/stockfish');
      mkdirSync(target, { recursive: true });
      STOCKFISH_FILES.forEach((file) => {
        const from = join(source, file);
        const to = join(target, file);
        if (!existsSync(to) || statSync(to).size !== statSync(from).size) copyFileSync(from, to);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), stockfishAssets()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4317' },
  },
});
