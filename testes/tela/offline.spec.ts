import { expect, test } from '@playwright/test'
import { desligar, desligarTodos, ligar } from './servidor'
import { versiculo } from './texto'

test.use({ serviceWorkers: 'allow' })
test.afterEach(async () => void (await desligarTodos()))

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
  await page.getByRole('link', { name: 'Bíblia', exact: true }).click()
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
  // a busca usa um arquivo à parte, que também precisa estar guardado
  await page.goto(`${site}/biblia?q=videira+verdadeira`)
  await expect(page.getByRole('list', { name: 'Versículos achados' })).toContainText('João 15:1')
  for (const rota of ['/guardados', '/guardados?ver=anotacoes', '/voce', '/sobre']) {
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
  // outro aviso passa na frente, e o da versão nova volta depois
  await page.getByRole('button', { name: 'Favoritar' }).first().click()
  await expect(page.getByText('Guardado nos favoritos')).toBeVisible()
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 10_000 })
  expect(recargas).toBe(1)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(() => recargas).toBe(2)
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull()
  await desligar(servidor)
})

test('na primeira visita, sem abrir a página de novo, Atualizar também traz a versão nova', async ({ page }) => {
  const porta = 4303
  let cargas = 0
  page.on('load', () => cargas++)
  let servidor = await ligar(porta)
  await page.goto(`http://localhost:${porta}`)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true)
  // A primeira instalação não mexe na página.
  expect(cargas).toBe(1)

  await desligar(servidor)
  servidor = await ligar(porta, 'versao-2')
  // Quem deixou o app aberto volta para ele.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 })
  expect(cargas).toBe(1)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(() => cargas).toBe(2)
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await expect(page.getByText('Nova versão disponível')).toHaveCount(0)
})

// Foi o defeito do endereço público em 22/12/2026: tocar em um versículo abria "Qual livro você quer ler?".
for (const [quando, outra] of [
  ['com o app guardado no aparelho', ''],
  ['quando as telas guardadas são de outra publicação', '1'],
])
  test(`tocar em um versículo leva até ele, ${quando}`, async ({ page }) => {
    const porta = outra ? 4305 : 4304
    const site = `http://localhost:${porta}`
    const servidor = await ligar(porta, '', outra)
    await page.goto(site)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true)
    let cargas = 0
    page.on('load', () => cargas++)
    for (const [tela, link] of [
      ['/', page.getByRole('link', { name: 'Ler na Bíblia' }).first()],
      ['/', page.getByRole('link', { name: /^Marcos/ }).first()],
      ['/biblia?q=videira+verdadeira', page.getByRole('list', { name: 'Versículos achados' }).getByRole('link').first()],
    ] as const) {
      await page.goto(site + tela)
      const destino = await link.getAttribute('href')
      expect(destino).toMatch(/^\/ler\?l=/)
      cargas = 0
      await link.click()
      await expect(page).toHaveURL(site + destino)
      await expect(page.locator('main [data-v]').first()).toBeVisible()
      // Na mesma publicação, trocar de tela não recarrega o app.
      if (!outra) expect(cargas).toBe(0)
    }
    await desligar(servidor)
  })
