import { expect, test, type Page } from '@playwright/test'
import { desligar, desligarTodos, ligar } from './servidor'

/**
 * Em 22/12/2026, quem abriu o app no instante em que uma versão nova entrava no ar recebeu a página da versão antiga,
 * e uma peça dela já não existia: a tela ficava parada. Abrir de novo resolve, e o app faz isso sozinho.
 */
test.use({ serviceWorkers: 'block' })

/** Cada peça pedida entre a primeira e a de número `ate` falta no servidor. Devolve quantas vezes a página abriu. */
async function semPecas(page: Page, ate: number) {
  const conta = { paginas: 0, faltas: 0 }
  await page.route('**/_next/static/chunks/*.js', (r) => (conta.faltas < ate ? (conta.faltas++, r.fulfill({ status: 404, contentType: 'text/html', body: 'não achei' })) : r.continue()))
  page.on('request', (r) => r.isNavigationRequest() && conta.paginas++)
  return conta
}

test('uma peça do app que não carrega: a tela abre de novo sozinha e funciona', async ({ page }) => {
  const conta = await semPecas(page, 1)
  await page.goto('/planos')
  await page.getByRole('button', { name: 'Começar Bíblia em 1 ano' }).click()
  await expect(page.getByText('Dia 1 de 365')).toBeVisible()
  expect(conta).toEqual({ paginas: 2, faltas: 1 })
})

test('se a peça continua faltando, a página não fica abrindo sem parar', async ({ page }) => {
  const conta = await semPecas(page, Infinity)
  await page.goto('/planos').catch(() => {})
  await expect.poll(() => conta.paginas).toBe(2)
  await page.waitForTimeout(2000)
  expect(conta.paginas).toBe(2)
})

test.describe('sem internet, com o app guardado no aparelho', () => {
  test.use({ serviceWorkers: 'allow' })
  test.afterEach(async () => void (await desligarTodos()))

  test('uma peça que falta também faz a tela abrir de novo, e só uma vez', async ({ page }) => {
    const servidor = await ligar(4391)
    const site = 'http://localhost:4391'
    await page.goto(site)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.ready.then(() => Boolean(navigator.serviceWorker.controller)))).toBe(true)
    // Tira do aparelho uma peça da tela, como fica na troca quando a página ainda é da versão antiga.
    const peca = await page.evaluate(async () => {
      const src = [...document.scripts].map((s) => s.src).find((s) => s.includes('/_next/static/chunks/')) ?? ''
      for (const nome of await caches.keys()) if (!nome.startsWith('biblia-')) await (await caches.open(nome)).delete(src, { ignoreSearch: true })
      return src
    })
    expect(peca).not.toBe('')
    await desligar(servidor)
    await page.context().setOffline(true)
    let paginas = 0
    page.on('framenavigated', (f) => f === page.mainFrame() && paginas++)
    await page.goto(`${site}/planos`).catch(() => {})
    await expect.poll(() => paginas).toBe(2)
    await page.waitForTimeout(1500)
    expect(paginas).toBe(2)
  })
})
