import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  oxc: { jsx: { runtime: 'automatic' } },
  test: { include: ['testes/unidade/**/*.test.{ts,tsx}'], setupFiles: ['testes/unidade/preparo.ts'] },
})
