import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'web-dist', target: 'safari16' },
  esbuild: { jsx: 'automatic' },
})
