import { expect, test, type Page } from '@playwright/test'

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
