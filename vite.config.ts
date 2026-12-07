/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// GitHub Pages が「ブランチ直下」をそのまま公開する設定のため、
// ソースの index.html は app/ に置き、ビルド結果（index.html と assets/）をリポジトリ直下に出力する。
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [react()],
  server: {
    fs: { allow: [repoRoot] },
  },
  build: {
    outDir: repoRoot,
    emptyOutDir: false,
    assetsDir: 'assets',
  },
  test: {
    root: repoRoot,
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
