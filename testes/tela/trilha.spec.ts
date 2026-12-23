import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { chegarAosExercicios, deixarFeitas, LICOES, PRIMEIRAS, responder, revisao, seguir, UNIDADES } from './licoes'
import { palavrasInteiras, semSobraDeLado } from './palavras'

const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
const [U, V] = UNIDADES
const N = LICOES.length
const parte = (page: Page, titulo: string) => page.getByRole('region', { name: titulo, exact: true })
const retalho = (page: Page) => page.locator('li').filter({ has: page.getByRole('heading', { level: 3 }) })

const faixa = (page: Page, titulo: string) => parte(page, titulo).getByRole('heading', { level: 2 }).getByRole('button')
const abertas = (page: Page) => page.locator('main section[data-aberta="true"]').evaluateAll((l) => l.map((e) => e.id))

async function abrir(page: Page, rota = '/trilha') {
  await page.goto(rota)
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 25_000 })
}

test('na primeira vez: o nome de todas as partes à vista, só a primeira aberta, com a lição pronta para começar', async ({ page }) => {
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trilha')
  await expect(page.getByText(`0 de ${N} lições`)).toBeVisible()
  await expect(page.locator('main')).toContainText(`A primeira é ${U.licoes[0].titulo}`)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(UNIDADES.map((u, i) => `Parte ${i + 1} ${u.titulo}${i ? ` ${u.licoes.length} lições` : ' '}`))
  expect(await abertas(page)).toEqual([U.id])
  for (const u of UNIDADES) {
    const p = parte(page, u.titulo)
    if (u !== U) {
      await expect(p.getByRole('link')).toHaveCount(0)
      await faixa(page, u.titulo).click()
    }
    await expect(faixa(page, u.titulo)).toHaveAttribute('aria-expanded', 'true')
    await expect(p).toContainText(u.resumo)
    for (const l of u.licoes) await expect(p).toContainText(`${l.titulo}${nome(l.ref)}`)
    // Dentro da parte vai na ordem: só a primeira se abre. Entre as partes, qualquer uma.
    await expect(p.getByRole('link')).toHaveCount(1)
    await expect(p.getByRole('link')).toHaveAttribute('href', `/licao?l=${u.licoes[0].id}`)
    await expect(p).toContainText(`Abre com as ${u.licoes.length} lições feitas`)
  }
  await expect(retalho(page)).toHaveCount(1)
  await faixa(page, V.titulo).click()
  await expect(parte(page, V.titulo).getByRole('link')).toHaveCount(0)
  await retalho(page).getByRole('link', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: U.licoes[0].titulo })).toBeVisible()
})

test('com lições feitas: os fios ganhos, e a tela abre perto da lição de agora', async ({ page }) => {
  await deixarFeitas(page, [...U.licoes.map((l, i) => [l.id, [10, 7, 2][i % 3]] as const), [V.licoes[0].id, 9]])
  await abrir(page)
  await expect(page.getByText(`${U.licoes.length + 1} de ${N} lições`)).toBeVisible()
  // Aberta, só a parte da vez. A outra diz quantos fios já tem.
  expect(await abertas(page)).toEqual([V.id])
  await expect(faixa(page, U.titulo)).toHaveText(`Parte 1 ${U.titulo}A revisão já abriu ${U.licoes.reduce((n, _, i) => n + [3, 2, 1][i % 3], 0)} fios`)

  // A de agora já está na tela, inteira, entre o alto e o menu.
  const agora = retalho(page)
  await expect(agora).toContainText(V.licoes[1].titulo)
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200)
  const caixa = (await agora.boundingBox())!
  const alto = (await page.locator('[data-topo]').boundingBox())!
  expect(caixa.y).toBeGreaterThanOrEqual(alto.y + alto.height)
  expect(caixa.y + caixa.height).toBeLessThan(844 - 74)

  await faixa(page, U.titulo).click()
  const feitas = parte(page, U.titulo).getByRole('list', { name: 'Lições feitas' })
  for (const [i, l] of U.licoes.entries()) await expect(feitas.getByRole('link').nth(i)).toHaveText(`${l.titulo}${nome(l.ref)}${['3 fios', '2 fios', '1 fio'][i % 3]}`)
  // A revisão da primeira parte abriu. A da segunda, não.
  await expect(parte(page, U.titulo).getByRole('link', { name: /^Revisão/ })).toHaveAttribute('href', `/licao?l=${revisao(U)}`)
  await expect(parte(page, V.titulo).getByRole('link', { name: /^Revisão/ })).toHaveCount(0)
  await agora.getByRole('link', { name: 'Começar' }).click()
  await expect(page).toHaveURL(new RegExp(`/licao\\?l=${V.licoes[1].id}$`))
})

for (const [width, height] of [
  [390, 844],
  [390, 664],
  [320, 568],
  [844, 390],
])
  test(`em ${width}x${height}, o nome da parte nunca fica pela metade embaixo da barra do alto`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height })
    // A primeira lição de uma parte, com a de antes inteira, e as do meio, com faixas já feitas entre o nome e ela.
    for (const [n, feitas] of [
      [1, 0],
      [4, 0],
      [8, 0],
      [8, 1],
      [8, 2],
    ]) {
      await page.goto('/sobre')
      await deixarFeitas(page, [...UNIDADES.slice(0, n).flatMap((u) => u.licoes), ...UNIDADES[n].licoes.slice(0, feitas)].map((l) => [l.id, 9] as const))
      await abrir(page)
      const qual = `parte ${n + 1}, com ${feitas} feitas`
      await expect(retalho(page), qual).toContainText(UNIDADES[n].licoes[feitas].titulo)
      const barra = await page.locator('[data-topo]').evaluate((e) => e.getBoundingClientRect().bottom)
      const nomeDaParte = await faixa(page, UNIDADES[n].titulo)
        .locator('span')
        .first()
        .evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect)
      expect(nomeDaParte.top >= barra || nomeDaParte.bottom <= barra, `${qual}: de ${nomeDaParte.top} a ${nomeDaParte.bottom}, barra em ${barra}`).toBe(true)
      // Em um celular comum, na primeira lição da parte, o nome e o botão aparecem juntos.
      if (!feitas && height > 800) expect(nomeDaParte.top, qual).toBeGreaterThanOrEqual(barra)
      await expect(retalho(page).getByRole('link', { name: 'Começar' }), qual).toBeInViewport({ ratio: 1 })
    }
  })

test('quem vai longe tem como voltar à próxima', async ({ page }) => {
  await abrir(page)
  const volta = page.getByRole('button', { name: `Próxima: ${U.licoes[0].titulo}` })
  await expect(volta).toHaveCount(0)
  await page.evaluate(() => scrollTo({ top: 5000, behavior: 'instant' }))
  await volta.click()
  await expect(retalho(page)).toBeInViewport({ ratio: 1 })
  await expect(volta).toHaveCount(0)
  // Com a parte dela recolhida, o mesmo botão abre a parte e chega lá.
  await faixa(page, U.titulo).click()
  await expect(retalho(page)).toHaveCount(0)
  await page.evaluate(() => scrollTo({ top: 5000, behavior: 'instant' }))
  await volta.click()
  await expect(retalho(page)).toBeInViewport({ ratio: 1 })
})

test('quem chega por um link cai na parte certa, já aberta', async ({ page }) => {
  const [longe, outra] = [UNIDADES[6], UNIDADES[9]]
  for (const rota of [`/trilha?ver=${longe.id}#${longe.id}`, `/trilha#${longe.id}`, `/trilha?ver=${longe.licoes[2].id}`]) {
    await page.goto('/sobre')
    await abrir(page, rota)
    expect(await abertas(page)).toEqual([U.id, longe.id])
    await expect(faixa(page, longe.titulo)).toBeInViewport({ ratio: 1 })
    const alto = (await page.locator('[data-topo]').boundingBox())!
    expect((await faixa(page, longe.titulo).boundingBox())!.y, rota).toBeGreaterThanOrEqual(alto.y + alto.height - 1)
  }
  // Com a tela já aberta.
  await page.evaluate((id) => (location.hash = id), outra.id)
  await expect(faixa(page, outra.titulo)).toHaveAttribute('aria-expanded', 'true')
  // Um endereço que não existe não atrapalha.
  await page.goto('/sobre')
  await abrir(page, '/trilha?ver=nada#nada')
  expect(await abertas(page)).toEqual([U.id])
})

test('quem abre uma lição de outra parte e volta encontra a mesma parte aberta, uma vez', async ({ page }) => {
  await abrir(page)
  const longe = UNIDADES[7]
  await faixa(page, longe.titulo).click()
  await parte(page, longe.titulo).getByRole('link').click()
  await page.getByRole('link', { name: 'Voltar à Trilha' }).click({ timeout: 25_000 })
  await expect(faixa(page, longe.titulo)).toBeInViewport({ ratio: 1, timeout: 25_000 })
  expect(await abertas(page)).toEqual([U.id, longe.id])
  const menu = page.getByRole('navigation', { name: /./ }).last()
  await menu.getByRole('link', { name: 'Jogar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'O que vamos jogar hoje?' })).toBeVisible({ timeout: 25_000 })
  await menu.getByRole('link', { name: 'Trilha' }).click()
  await expect(retalho(page)).toBeInViewport({ timeout: 25_000 })
  expect(await abertas(page)).toEqual([U.id])
})

test('pelo teclado: cada faixa abre e recolhe, com o foco sempre à vista', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrir(page)
  await faixa(page, U.titulo).focus()
  const passos: (string | null)[] = []
  for (let i = 0; i < 13; i++) {
    const foco = page.locator(':focus')
    await expect(foco).toHaveCSS('outline-style', 'solid')
    await expect(foco).toBeInViewport({ ratio: 1 })
    passos.push(await foco.getAttribute('aria-expanded'))
    if (i === 2) {
      await page.keyboard.press('Enter')
      await expect(foco).toHaveAttribute('aria-expanded', 'true')
      await page.keyboard.press('Space')
      await expect(foco).toHaveAttribute('aria-expanded', 'false')
    }
    await page.keyboard.press('Tab')
  }
  // A primeira parte aberta, o botão da lição dela, e as outras onze.
  expect(passos).toEqual(['true', null, ...Array(11).fill('false')])
})

test('a lição pela metade diz Continuar, também quando não é a próxima', async ({ page }) => {
  const outra = PRIMEIRAS[2]
  for (const l of [PRIMEIRAS[0], outra]) await chegarAosExercicios(page, l.id)
  await abrir(page)
  await expect(retalho(page).getByRole('link', { name: 'Continuar' })).toBeVisible()
  // Recolhida, a faixa já conta que há uma lição começada ali.
  await expect(faixa(page, UNIDADES[2].titulo)).toContainText('Você começou uma lição daqui')
  for (const u of [V, UNIDADES[2]]) await faixa(page, u.titulo).click()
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
  // Não há mais parte da vez: todas recolhidas, cada uma com os fios que ganhou.
  expect(await abertas(page)).toEqual([])
  for (const u of UNIDADES) {
    await expect(faixa(page, u.titulo)).toContainText(/\d+ fios$/)
    await faixa(page, u.titulo).click()
  }
  await expect(page.locator('section').getByRole('link')).toHaveCount(N + UNIDADES.length)
  await expect(page.getByRole('link', { name: /Revisão Esta parte está completa 2 fios/ })).toHaveCount(UNIDADES.length)
})

test('na lição, as alternativas ficam perto da pergunta', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Das que já estão abertas, a que tem mais exercícios de tocar.
  const deTocar = (l: (typeof LICOES)[number]) => l.passos.filter((p) => p.t !== 'ordem' && p.t !== 'pares').length
  const l = PRIMEIRAS.reduce((a, b) => (deTocar(b) > deTocar(a) ? b : a))
  await chegarAosExercicios(page, l.id)
  const opcoes = page.getByRole('group', { name: 'Alternativas' })
  let vistos = 0
  for (let i = 0; i < l.passos.length; i++) {
    if (await opcoes.count())
      for (const height of [844, 932]) {
        await page.setViewportSize({ width: 390, height })
        const vazio = await opcoes.evaluate((g) => g.getBoundingClientRect().top - Math.max(...[...g.closest('main')!.querySelectorAll('h1, h1 ~ *')].filter((e) => !e.contains(g) && !e.closest('[aria-hidden="true"]')).map((e) => e.getBoundingClientRect().bottom)))
        expect(vazio, `exercício ${i + 1} em 390x${height}`).toBeLessThanOrEqual(180)
        expect(vazio).toBeGreaterThan(0)
        vistos++
      }
    await responder(page, [l])
    if (i < l.passos.length - 1) await seguir(page)
  }
  expect(vistos).toBeGreaterThanOrEqual(8)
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
    // Recolhidas e depois abertas.
    for (const u of UNIDADES) if ((await faixa(page, u.titulo).getAttribute('aria-expanded')) === 'false') await faixa(page, u.titulo).click()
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
  await faixa(page, UNIDADES[8].titulo).click()
  await palavrasInteiras(page)
  await semSobraDeLado(page)
})
