import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { AMIGOS, DE_COR, PARTES as SO_JOGOS } from '../../src/componentes/jogar/lista'
import { palavrasInteiras, semSobraDeLado } from './palavras'

/** O que a tela mostra em cada parte: os jogos e, na dos versículos, Guardar de cor antes deles. */
const PARTES = SO_JOGOS.map((p) => ({ ...p, jogos: [...(p.titulo === 'Versículos' ? [DE_COR] : []), ...p.jogos] }))
const TODOS = [...AMIGOS, ...PARTES.flatMap((p) => p.jogos)]

async function abrir(page: Page) {
  await page.goto('/jogar')
  await expect(page.getByRole('heading', { level: 1, name: 'O que vamos jogar hoje?' })).toBeVisible({ timeout: 25_000 })
  // Os dois de hoje leem o aparelho antes de aparecer.
  for (const nome of ['Desafio do dia', 'Palavra do dia']) await expect(page.getByRole('region', { name: nome }).getByRole('link')).toBeVisible({ timeout: 25_000 })
}
const parte = (page: Page, nome: string) => page.getByRole('region', { name: nome, exact: true })
const lugar = async (page: Page, nome: string) => (await parte(page, nome).boundingBox())!

test('primeiro o de hoje, depois os amigos, depois os jogos em partes', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('main').getByRole('heading', { level: 2 })).toHaveText(['Desafio do dia', 'Palavra do dia', 'Com amigos', ...PARTES.map((p) => p.titulo)])
  const amigos = parte(page, 'Com amigos').getByRole('link')
  await expect(amigos).toHaveCount(2)
  await expect(amigos.nth(0)).toHaveAccessibleName('Sala pela internet Cada um no próprio celular')
  await expect(amigos.nth(1)).toHaveAccessibleName('Modo grupo Em equipes, no mesmo aparelho')
  await expect(page.getByText('Jogue quanto quiser. Aqui não tem vidas, espera nem anúncio.')).toBeVisible()
  await expect(parte(page, 'Jogar de novo')).toHaveCount(0)
  for (const { titulo, jogos } of PARTES) {
    const links = parte(page, titulo).getByRole('link')
    await expect(links).toHaveCount(jogos.length)
    for (const [i, j] of jogos.entries()) {
      await expect(links.nth(i)).toHaveAccessibleName('como' in j ? `${j.nome} ${j.como}` : j.nome)
      await expect(links.nth(i)).toHaveAttribute('href', j.href)
    }
  }
  // O de hoje e os dois caminhos com amigos aparecem sem rolar.
  await expect(amigos.nth(0).getByText('Sala pela internet')).toBeInViewport({ ratio: 1 })
  await expect(amigos.nth(1).getByText('Modo grupo')).toBeInViewport({ ratio: 1 })
})

for (const { nome, href } of TODOS)
  test(`${nome} abre a tela dele, e voltar traz a tela Jogar`, async ({ page }) => {
    await abrir(page)
    await page.locator(`main section ul a[href="${href}"]`).click()
    await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: 20_000 })
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 25_000 })
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: 'O que vamos jogar hoje?' })).toBeVisible()
  })

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 800],
])
  test(`em ${width}x${height}: as fileiras se completam, e nenhuma cor ou capa encosta em outra igual`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await abrir(page)
    await semSobraDeLado(page)
    const partes = await page.locator('main section:has(ul)').evaluateAll((l) =>
      l.map((s) =>
        [...s.querySelectorAll('a')].map((a) => {
          const r = a.getBoundingClientRect()
          const capa = [...a.querySelectorAll('svg')].find((e) => e.getClientRects().length)!
          return { nome: a.textContent!, x: r.left, y: r.top + scrollY, w: r.width, h: r.height, cor: getComputedStyle(a).backgroundColor, capa: getComputedStyle(capa.querySelector('rect')!).fill, alto: capa.getBoundingClientRect().height }
        }),
      ),
    )
    const cartoes = partes.flat()
    expect(cartoes).toHaveLength(TODOS.length)
    for (const p of partes) {
      const direita = Math.max(...p.map((c) => c.x + c.w))
      // A última fileira vai até a ponta: não sobra um buraco ao lado.
      expect(Math.abs(p.at(-1)!.x + p.at(-1)!.w - direita)).toBeLessThanOrEqual(1)
      const fileiras = new Set(p.map((c) => Math.round(c.y)))
      for (const y of fileiras) {
        const f = p.filter((c) => Math.round(c.y) === y)
        expect(new Set(f.map((c) => Math.round(c.h))).size, 'cartões da mesma fileira com a mesma altura').toBe(1)
        expect(Math.max(...f.map((c) => c.alto)) - Math.min(...f.map((c) => c.alto)), 'capas da mesma fileira com a mesma altura').toBeLessThanOrEqual(2)
      }
    }
    const iguais: string[] = []
    for (const a of cartoes)
      for (const b of cartoes) {
        // Entre duas partes há um título no meio, e a cor também não se repete ali.
        const ladoALado = Math.abs(a.y - b.y) < 2 && b.x > a.x && b.x - (a.x + a.w) < 30
        const embaixo = b.y > a.y && b.y - (a.y + a.h) < 110 && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 4
        if ((ladoALado || embaixo) && (a.cor === b.cor || a.capa === b.capa)) iguais.push(`${a.nome} e ${b.nome}`)
        if (a === b && a.cor === a.capa) iguais.push(a.nome)
      }
    expect(iguais).toEqual([])
  })

test('em tela larga, o de hoje e os amigos ficam lado a lado, e os jogos em quatro colunas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await abrir(page)
  const [desafio, palavra] = [await lugar(page, 'Desafio do dia'), await lugar(page, 'Palavra do dia')]
  expect(palavra.y).toBe(desafio.y)
  expect(palavra.height).toBe(desafio.height)
  expect(palavra.x).toBeGreaterThanOrEqual(desafio.x + desafio.width - 1)
  const [sala, grupo] = await parte(page, 'Com amigos').getByRole('link').evaluateAll((l) => l.map((a) => a.getBoundingClientRect().toJSON() as DOMRect))
  expect(sala.top).toBe(grupo.top)
  expect(sala.width).toBeGreaterThan(400)
  const tops = await parte(page, PARTES[0].titulo).getByRole('link').evaluateAll((l) => l.map((a) => Math.round(a.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
})

test('pelo teclado, na mesma ordem da tela, com o foco visível', async ({ page }) => {
  await abrir(page)
  const esperado = ['/quiz?modo=dia', '/palavra-do-dia', ...TODOS.map((j) => j.href)]
  await page.locator('h1').evaluate((e) => {
    e.tabIndex = -1
    e.focus()
  })
  for (const href of esperado) {
    await page.keyboard.press('Tab')
    const foco = await page.evaluate(() => ({ href: document.activeElement!.getAttribute('href'), contorno: getComputedStyle(document.activeElement!).outlineStyle }))
    expect(foco).toEqual({ href, contorno: 'solid' })
  }
})

for (const width of [160, 195, 260])
  test(`com a letra ampliada, em ${width} px, nenhuma palavra se parte`, async ({ page }) => {
    await page.setViewportSize({ width, height: 422 })
    await abrir(page)
    await palavrasInteiras(page)
  })

for (const tema of ['claro', 'escuro'])
  test(`acessível, com alvos de bom tamanho, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await abrir(page)
    for (const [width, height] of [
      [390, 844],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height })
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
      expect(await page.locator('main a').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent))).toEqual([])
    }
  })

/** Partidas já terminadas, da mais antiga para a mais nova. */
async function jogou(page: Page, partidas: [jogo: string, modo?: string][]) {
  await abrir(page)
  await page.evaluate(async (l) => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const t = r.result.transaction('partidas', 'readwrite')
    l.forEach(([jogo, modo], i) => t.objectStore('partidas').put({ jogo, modo, em: 1000 + i, dia: 1, pontos: 10, certas: 1, total: 1 }))
    await new Promise((ok) => (t.oncomplete = ok))
    r.result.close()
  }, partidas)
  await page.reload()
  await expect(parte(page, 'Jogar de novo')).toBeVisible({ timeout: 25_000 })
}

test.describe('jogar de novo', () => {
  test('no alto, os dois últimos jogos da pessoa, o mais novo primeiro', async ({ page }) => {
    await jogou(page, [['caca'], ['memoria'], ['vf'], ['memoria'], ['licao', 'comeco-1-luz'], ['quiz', 'dia']])
    const links = parte(page, 'Jogar de novo').getByRole('link')
    await expect(links).toHaveText(['Memória', 'Verdadeiro ou falso'])
    await expect(page.locator('main').getByRole('heading', { level: 2 }).first()).toHaveText('Jogar de novo')
    for (const l of await links.all()) await expect(l).toBeInViewport({ ratio: 1 })
    await links.first().click()
    await expect(page).toHaveURL(/\/memoria$/, { timeout: 20_000 })
    // Na volta pelo app, eles já estão lá, sem empurrar nada.
    await page.goBack()
    await expect(links).toHaveText(['Memória', 'Verdadeiro ou falso'])
  })

  for (const tema of ['claro', 'escuro'])
    test(`acessível, inteiro em todos os tamanhos, tema ${tema}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
      await jogou(page, [['vf'], ['embaralhado']])
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
      for (const [width, height] of [
        [160, 422],
        [195, 422],
        [260, 422],
        [320, 568],
        [844, 390],
        [1280, 800],
      ]) {
        await page.setViewportSize({ width, height })
        await palavrasInteiras(page)
        await semSobraDeLado(page)
        const cortados = await parte(page, 'Jogar de novo').getByRole('link').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 44).map((e) => e.textContent))
        expect(cortados, `${width}x${height}`).toEqual([])
      }
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    })
})
