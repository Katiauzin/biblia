import { expect, test } from '@playwright/test'
import { desligar, ligar } from './servidor'
import { versiculo } from './texto'

test.use({ serviceWorkers: 'allow' })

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

test('versão nova avisa, espera a pessoa e só troca com o toque', async ({ page }) => {
  const porta = 4302
  const site = `http://localhost:${porta}`
  let servidor = await ligar(porta)
  await page.goto(site)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await expect(page.getByText('Nova versão disponível')).toHaveCount(0)

  await desligar(servidor)
  servidor = await ligar(porta, 'versao-2')
  let recargas = 0
  page.on('load', () => recargas++)
  await page.reload()
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 })
  expect(recargas).toBe(1)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(() => recargas).toBe(2)
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull()
  await desligar(servidor)
})
