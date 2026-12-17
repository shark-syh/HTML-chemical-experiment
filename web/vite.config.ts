import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(projectRoot, 'index.html'),
        feasibility: resolve(projectRoot, 'feasibility.html'),
      },
    },
  },
  // PHREEQC 的 Emscripten glue 是 ES module；Worker 也必须以 module 方式构建。
  worker: {
    format: 'es',
  },
})
