import { type ChildProcess, spawn } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { versiculo } from './texto'

test.use({ serviceWorkers: 'allow' })

/** Servidor só deste teste, para poder desligar de verdade. */
async function ligar(porta: number): Promise<ChildProcess> {
  const p = spawn('node', ['scripts/servir.mjs', String(porta)], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((ok) => p.stdout!.once('data', () => ok()))
  return p
}
const desligar = (p: ChildProcess) =>
  new Promise<void>((ok) => {
    p.once('exit', () => ok())
    p.kill()
  })

test('com o servidor desligado, o app abre e a Bíblia inteira está no aparelho', async ({ page }) => {
  const porta = 4301
  const servidor = await ligar(porta)
  const site = `http://localhost:${porta}`
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(String(e)))

  await page.goto(site)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const nome = (await caches.keys()).find((n) => n.startsWith('biblia-blivre-'))
          return nome ? (await (await caches.open(nome)).keys()).length : 0
        }),
      { timeout: 20_000 },
    )
    .toBe(66)

  await desligar(servidor)
  await expect(fetch(site)).rejects.toThrow()

  // recarregar, seguir um link e abrir endereços direto, com parâmetros
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await page.getByRole('link', { name: 'Bíblia' }).click()
  await expect(page).toHaveURL(`${site}/biblia`)
  for (const [l, c, v] of [
    ['GEN', 1, 1],
    ['PSA', 119, 105],
    ['JHN', 3, 16],
    ['REV', 22, 21],
  ] as const) {
    await page.goto(`${site}/ler?l=${l}&c=${c}`)
    await expect(page.locator('main')).toContainText(versiculo(l, c, v))
  }
  for (const rota of ['/guardados', '/voce', '/sobre']) {
    await page.goto(site + rota)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(erros).toEqual([])
})
