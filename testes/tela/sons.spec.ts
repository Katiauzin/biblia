import { expect, test, type Page } from '@playwright/test'

/** Os sons de resposta pela duração, que é diferente em cada um. */
const CERTO = 0.75
const QUASE = 0.8

/** Anota a duração de cada som que começa e cada arquivo de som pedido. */
async function escutar(page: Page, ajustes: object = {}) {
  const pedidos: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/sons/')) pedidos.push(new URL(r.url()).pathname)
  })
  await page.addInitScript((a) => {
    if (!localStorage.getItem('graoagrao.ajustes')) localStorage.setItem('graoagrao.ajustes', JSON.stringify(a))
    const tocados: number[] = []
    Object.assign(window, { tocados })
    const comeca = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...x) {
      tocados.push(Math.round(this.buffer!.duration * 100) / 100)
      return comeca.apply(this, x)
    }
  }, ajustes)
  return pedidos
}
const tocados = (page: Page) => page.evaluate(() => (window as unknown as { tocados: number[] }).tocados)
const botoes = (page: Page) => page.getByRole('group', { name: 'A frase é' }).getByRole('button')

/** Responde a frase da vez e devolve o som que combina com o resultado. */
async function responder(page: Page) {
  await expect(botoes(page)).toHaveCount(2, { timeout: 25_000 })
  await page.waitForTimeout(400)
  await botoes(page).first().click()
  await expect(page.getByRole('group', { name: 'Resposta' })).toBeVisible()
  return (await page.getByText('Não foi essa').count()) ? QUASE : CERTO
}

/** Um toque colado na resposta é tratado como toque duplo, e o app o ignora. */
async function proxima(page: Page) {
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Próxima', exact: true }).click()
}

test('cada resposta toca um som só, o do resultado', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(String(e)))
  await escutar(page)
  await page.goto('/verdadeiro-ou-falso')
  // O primeiro toque libera o áudio e baixa os sons. O primeiro som pode chegar tarde e não tocar.
  await responder(page)
  await page.waitForTimeout(1500)
  const antes = (await tocados(page)).length
  for (let i = 0; i < 3; i++) {
    await proxima(page)
    const som = await responder(page)
    await expect.poll(async () => (await tocados(page)).slice(antes)).toHaveLength(i + 1)
    expect((await tocados(page)).at(-1)).toBe(som)
  }
  expect(erros).toEqual([])
})

test('com os sons desligados, nada toca e nada baixa', async ({ page }) => {
  const pedidos = await escutar(page, { sons: false })
  await page.goto('/verdadeiro-ou-falso')
  await responder(page)
  await proxima(page)
  await responder(page)
  await page.waitForTimeout(800)
  expect(await tocados(page)).toEqual([])
  expect(pedidos).toEqual([])
})

test('em Ajustes, dá para desligar e ligar, e ligar já mostra como é', async ({ page }) => {
  await escutar(page)
  await page.goto('/ajustes')
  const chave = page.getByRole('switch', { name: /^Sons/ }).or(page.getByRole('checkbox', { name: /^Sons/ }))
  await expect(chave).toBeChecked({ timeout: 25_000 })
  await chave.click()
  await expect(chave).not.toBeChecked()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('graoagrao.ajustes')!).sons)).toBe(false)
  expect(await tocados(page)).toEqual([])
  // O áudio já foi liberado pelo toque anterior: agora o som sai na hora.
  await chave.click()
  await expect(chave).toBeChecked()
  await page.waitForTimeout(1500)
  await chave.click()
  await chave.click()
  await expect.poll(async () => (await tocados(page)).includes(CERTO)).toBe(true)
})

test('ler e virar o capítulo não têm som', async ({ page }) => {
  await escutar(page)
  await page.goto('/ler?l=PSA&c=117')
  await page.getByRole('link', { name: 'Salmo 118' }).click({ timeout: 25_000 })
  await expect(page).toHaveURL(/c=118/)
  await page.waitForTimeout(1000)
  expect(await tocados(page)).toEqual([])
})
