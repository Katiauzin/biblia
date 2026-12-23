import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { chegarAosExercicios, deixarFeitas, LICOES, PRIMEIRAS, revisao, UNIDADES } from './licoes'
import { palavrasInteiras, semSobraDeLado } from './palavras'

const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
const [U, V] = UNIDADES
const N = LICOES.length
const parte = (page: Page, titulo: string) => page.getByRole('region', { name: titulo, exact: true })
const retalho = (page: Page) => page.locator('li').filter({ has: page.getByRole('heading', { level: 3 }) })

async function abrir(page: Page) {
  await page.goto('/trilha')
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 25_000 })
}

test('na primeira vez: a história inteira à vista, e a primeira lição pronta para começar', async ({ page }) => {
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trilha')
  await expect(page.getByText(`0 de ${N} lições`)).toBeVisible()
  await expect(page.locator('main')).toContainText(`A primeira é ${U.licoes[0].titulo}`)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(UNIDADES.map((u) => u.titulo))
  for (const u of UNIDADES) {
    const p = parte(page, u.titulo)
    await expect(p).toContainText(u.resumo)
    for (const l of u.licoes) await expect(p).toContainText(`${l.titulo}${nome(l.ref)}`)
    // Dentro da parte vai na ordem: só a primeira se abre. Entre as partes, qualquer uma.
    await expect(p.getByRole('link')).toHaveCount(1)
    await expect(p.getByRole('link')).toHaveAttribute('href', `/licao?l=${u.licoes[0].id}`)
    await expect(p).toContainText(`Abre com as ${u.licoes.length} lições feitas`)
  }
  await expect(retalho(page)).toHaveCount(1)
  await retalho(page).getByRole('link', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: U.licoes[0].titulo })).toBeVisible()
})

test('com lições feitas: os fios ganhos, e a tela abre perto da lição de agora', async ({ page }) => {
  await deixarFeitas(page, [...U.licoes.map((l, i) => [l.id, [10, 7, 2][i % 3]] as const), [V.licoes[0].id, 9]])
  await abrir(page)
  await expect(page.getByText(`${U.licoes.length + 1} de ${N} lições`)).toBeVisible()
  const feitas = parte(page, U.titulo).getByRole('list', { name: 'Lições feitas' })
  for (const [i, l] of U.licoes.entries()) await expect(feitas.getByRole('link').nth(i)).toHaveText(`${l.titulo}${nome(l.ref)}${['3 fios', '2 fios', '1 fio'][i % 3]}`)

  // A de agora já está na tela, inteira, entre o alto e o menu.
  const agora = retalho(page)
  await expect(agora).toContainText(V.licoes[1].titulo)
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200)
  const caixa = (await agora.boundingBox())!
  const alto = (await page.locator('[data-topo]').boundingBox())!
  expect(caixa.y).toBeGreaterThanOrEqual(alto.y + alto.height)
  expect(caixa.y + caixa.height).toBeLessThan(844 - 74)

  // A revisão da primeira parte abriu. A da segunda, não.
  await expect(parte(page, U.titulo).getByRole('link', { name: /^Revisão/ })).toHaveAttribute('href', `/licao?l=${revisao(U)}`)
  await expect(parte(page, V.titulo).getByRole('link', { name: /^Revisão/ })).toHaveCount(0)
  await agora.getByRole('link', { name: 'Começar' }).click()
  await expect(page).toHaveURL(new RegExp(`/licao\\?l=${V.licoes[1].id}$`))
})

test('quem vai longe tem como voltar à próxima', async ({ page }) => {
  await abrir(page)
  const volta = page.getByRole('button', { name: `Próxima: ${U.licoes[0].titulo}` })
  await expect(volta).toHaveCount(0)
  await page.evaluate(() => scrollTo({ top: 5000, behavior: 'instant' }))
  await volta.click()
  await expect(retalho(page)).toBeInViewport({ ratio: 1 })
  await expect(volta).toHaveCount(0)
})

test('a lição pela metade diz Continuar, também quando não é a próxima', async ({ page }) => {
  const outra = PRIMEIRAS[2]
  for (const l of [PRIMEIRAS[0], outra]) await chegarAosExercicios(page, l.id)
  await abrir(page)
  await expect(retalho(page).getByRole('link', { name: 'Continuar' })).toBeVisible()
  await expect(page.locator(`a[href="/licao?l=${outra.id}"]`)).toContainText('Continuar')
  await expect(page.locator(`a[href="/licao?l=${PRIMEIRAS[1].id}"]`)).toContainText('Começar')
})

test('com tudo feito, cada parte está completa e qualquer lição pode ser refeita', async ({ page }) => {
  await deixarFeitas(page, [...LICOES.map((l) => [l.id, 10] as const), ...UNIDADES.map((u) => [revisao(u), 6] as const)])
  await abrir(page)
  await expect(page.getByText(`${N} de ${N} lições`)).toBeVisible()
  await expect(page.getByText('Você fez todas as lições.', { exact: false })).toBeVisible()
  await expect(retalho(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Próxima/ })).toHaveCount(0)
  await expect(page.locator('section').getByRole('link')).toHaveCount(N + UNIDADES.length)
  await expect(page.getByRole('link', { name: /Revisão Esta parte está completa 2 fios/ })).toHaveCount(UNIDADES.length)
})

test('se o aparelho não guarda, a Trilha abre do começo', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await abrir(page)
  await expect(retalho(page).getByRole('link', { name: 'Começar' })).toBeVisible()
})

for (const tema of ['claro', 'escuro'])
  test(`acessível em todos os tamanhos, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    // Pano com faixas e pano só com o começo em todas as cores.
    await deixarFeitas(page, UNIDADES.flatMap((u, i) => u.licoes.slice(0, i % 2 ? 2 : u.licoes.length).map((l, k) => [l.id, [10, 7, 2][k % 3]] as const)))
    await abrir(page)
    expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [1280, 800],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      await palavrasInteiras(page)
      const baixos = await page.locator('main :is(a, button)').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent))
      expect(baixos).toEqual([])
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    }
  })

test('com a letra do navegador a 200%, nenhuma palavra quebra', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 })
  await deixarFeitas(page, U.licoes.slice(0, 2).map((l) => [l.id, 7]))
  await abrir(page)
  await palavrasInteiras(page)
  await semSobraDeLado(page)
})
