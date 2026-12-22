import { defineConfig } from '@playwright/test'

const porta = 4173
/** Para testar contra outro endereço: BASE=http://localhost:3000 */
const base = process.env.BASE

export default defineConfig({
  testDir: 'testes/tela',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: base ?? `http://localhost:${porta}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    // Cada teste liga o service worker só quando precisa. SW=1 liga em todos.
    serviceWorkers: process.env.SW ? 'allow' : 'block',
    trace: 'off',
  },
  webServer: base ? undefined : { command: `node scripts/servir.mjs ${porta}`, port: porta, reuseExistingServer: true },
})
