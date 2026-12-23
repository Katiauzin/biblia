import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Afirmacao } from '../../src/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { palavrasInteiras, respostaAVista, semSobraDeLado, teclaNaChegada } from './palavras'

const TODAS = JSON.parse(readFileSync('conteudo/jogos/afirmacoes.json', 'utf8')) as Afirmacao[]
const VALE = { facil: 5, medio: 8, dificil: 10 }
const porId = (id: string) => TODAS.find((a) => a.id === id)!
const nomeDaRef = (a: Afirmacao) => nomeTrecho(lerTrecho(a.ref)!)
const nome = (verdade: boolean) => (verdade ? 'Verdadeiro' : 'Falso')

const botoes = (page: Page) => page.getByRole('group', { name: 'A frase é' }).getByRole('button')
const botao = (page: Page, verdade: boolean) => botoes(page).nth(verdade ? 0 : 1)
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
/** O retalho com a frase, que a resposta costura. */
const retalho = (page: Page, a: Afirmacao) => page.locator('main div', { has: page.getByText(a.texto, { exact: true }) }).last()
const pesponto = (page: Page, a: Afirmacao) => retalho(page, a).locator('svg rect')
const respiro = (page: Page) => page.waitForTimeout(400)

async function abrir(page: Page) {
  await page.goto('/verdadeiro-ou-falso')
  await expect(botoes(page)).toHaveCount(2, { timeout: 25_000 })
}
/** As frases da partida desta aba, na ordem. */
const daPartida = async (page: Page) =>
  (await page.evaluate(() => (JSON.parse(sessionStorage.getItem('graoagrao.vf')!) as { itens: { id: string }[] }).itens.map((i) => i.id))).map(porId)
async function responder(page: Page, a: Afirmacao, certo = true) {
  await respiro(page)
  await botao(page, a.verdade === certo).click()
  await expect(resposta(page)).toBeVisible()
}
async function seguir(page: Page, i = 0) {
  await respiro(page)
  await page.getByRole('button', { name: i < 9 ? 'Próxima' : 'Ver resultado', exact: true }).click()
}
/** Começa pelas frases pedidas, sem trocar a partida que já está na aba. */
const partidaCom = (page: Page, l: Afirmacao[], mais: object = {}) =>
  page.addInitScript(
    (p) => {
      if (!sessionStorage.getItem('graoagrao.vf')) sessionStorage.setItem('graoagrao.vf', JSON.stringify(p))
    },
    { inicio: Date.parse('2026-12-22T12:00:00Z'), atual: 0, itens: l.map(({ id }) => ({ id })), ...mais },
  )
const noBanco = (page: Page, tabela: string) =>
  page.evaluate(
    (tabela) =>
      new Promise<Record<string, unknown>[]>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction(tabela).objectStore(tabela).getAll()
          t.onsuccess = () => {
            r.result.close()
            // As missões do dia entram na mesma tabela e têm os próprios testes.
            ok(t.result.filter((x: { jogo?: string }) => x.jogo !== 'missao'))
          }
        }
      }),
    tabela,
  )
const letras = (a: Afirmacao) => a.texto.length + a.explicacao.length
/** As que mais ocupam a tela, alternando os dois lados. */
const COMPRIDAS = [...TODAS].sort((a, b) => letras(b) - letras(a))
const DEZ = Array.from({ length: 10 }, (_, i) => COMPRIDAS.filter((a) => a.verdade === (i % 2 === 0))[i >> 1])
const titulo = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('uma partida inteira: das fáceis às difíceis, com a explicação de cada frase', async ({ page }) => {
  test.setTimeout(60_000)
  await page.clock.setFixedTime(new Date('2026-12-22T09:00:00-03:00'))
  await abrir(page)
  const dez = await daPartida(page)
  expect(dez).toHaveLength(10)
  const ordem = ['facil', 'medio', 'dificil']
  expect(dez.map((a) => ordem.indexOf(a.nivel))).toEqual(dez.map((a) => ordem.indexOf(a.nivel)).sort())
  const verdadeiras = dez.filter((a) => a.verdade).length
  expect(verdadeiras).toBeGreaterThanOrEqual(4)
  expect(verdadeiras).toBeLessThanOrEqual(6)
  let pontos = 0
  const erradas = [2, 7]
  for (const [i, a] of dez.entries()) {
    const certo = !erradas.includes(i)
    await expect(titulo(page, 'Verdadeiro ou falso')).toBeFocused()
    await expect(page.getByText(a.texto, { exact: true })).toBeVisible()
    await expect(page.getByText(`vale ${VALE[a.nivel]} pontos`)).toBeVisible()
    // Antes da resposta, o retalho está solto, e nem a referência nem a explicação aparecem.
    await expect(pesponto(page, a)).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(nomeDaRef(a))
    await expect(botoes(page)).toHaveText(['Verdadeiro', 'Falso'])

    await responder(page, a, certo)
    if (certo) pontos += VALE[a.nivel]
    await expect(pesponto(page, a)).toHaveCount(1)
    await expect(botao(page, a.verdade)).toHaveText(`${nome(a.verdade)}${certo ? 'Certo' : 'Resposta'}`)
    await expect(botao(page, !a.verdade)).toHaveText(`${nome(!a.verdade)}${certo ? '' : 'Não foi essa'}`)
    await expect(resposta(page)).toContainText(`${certo ? 'Isso!' : 'Não foi essa.'} A frase é ${a.verdade ? 'verdadeira' : 'falsa'}. ${a.explicacao} ${nomeDaRef(a)}`)
    const { l, c } = lerTrecho(a.ref)!
    await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', new RegExp(`l=${l}&c=${c}.*de=verdadeiro-ou-falso`))
    await expect(resposta(page)).toBeFocused()
    await expect(page.getByText(`${pontos} pontos`, { exact: true })).toBeVisible()
    // Quem vai ler e não volta não perde os pontos: na última resposta, a partida já é guardada.
    if (i === 9) await expect.poll(() => noBanco(page, 'partidas')).toHaveLength(1)
    await seguir(page, i)
  }
  await expect(titulo(page, 'Você acertou 8 de 10')).toBeFocused()
  await expect(page.getByText(`Você ganhou ${pontos} pontos.`)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(2)
  for (const i of erradas) {
    await expect(page.getByText(`${nome(dez[i].verdade)}. ${dez[i].explicacao}`)).toBeVisible()
    await expect(page.getByRole('link', { name: `Ler ${nomeDaRef(dez[i])}`, exact: true })).toBeVisible()
  }

  await page.reload()
  await expect(titulo(page, 'Você acertou 8 de 10')).toBeVisible({ timeout: 25_000 })
  const dia = Date.UTC(2026, 11, 22) / 86_400_000
  expect(await noBanco(page, 'partidas')).toEqual([{ jogo: 'vf', em: expect.any(Number), dia, pontos, certas: 8, total: 10 }])
  expect((await noBanco(page, 'vistos')).map((x) => x.item).sort()).toEqual(dez.map((a) => `vf/${a.id}`).sort())

  await respiro(page)
  await page.getByRole('button', { name: 'Jogar de novo' }).click()
  await expect(botoes(page)).toHaveCount(2)
  const outras = await daPartida(page)
  expect(outras.filter((a) => dez.includes(a))).toEqual([])
})

test('o retalho vai para o lado da resposta certa, e não do botão tocado', async ({ page }) => {
  await partidaCom(page, DEZ)
  await abrir(page)
  const meio = async (a: Afirmacao) => {
    const { x, width } = (await retalho(page, a).boundingBox())!
    return x + width / 2
  }
  for (const [i, a] of DEZ.slice(0, 4).entries()) {
    const antes = await meio(a)
    await responder(page, a, i % 3 === 0)
    await page.waitForTimeout(700)
    const andou = (await meio(a)) - antes
    expect(a.verdade ? -andou : andou, a.id).toBeGreaterThan(8)
    await seguir(page)
  }
})

test('ir ler, voltar, sair e recarregar mantém a partida e a resposta', async ({ page }) => {
  await abrir(page)
  const dez = await daPartida(page)
  await responder(page, dez[0])
  await seguir(page)
  await responder(page, dez[1], false)
  await respiro(page)
  await resposta(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${lerTrecho(dez[1].ref)!.l}`))
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(resposta(page)).toContainText(`Não foi essa. A frase é ${dez[1].verdade ? 'verdadeira' : 'falsa'}.`)
  await page.reload()
  await expect(resposta(page)).toContainText(nomeDaRef(dez[1]), { timeout: 25_000 })
  await respiro(page)
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Verdadeiro ou falso' }).click()
  await expect(resposta(page)).toContainText(nomeDaRef(dez[1]))
  expect(await daPartida(page)).toEqual(dez)
  // Quem saiu no meio não ganhou nem perdeu nada.
  expect(await noBanco(page, 'partidas')).toEqual([])
  await seguir(page)
  await expect(page.getByRole('img', { name: '2 de 10 respondidas' })).toBeVisible()
})

test('teclado: V e F, as setas e os números respondem, e Enter segue', async ({ page }) => {
  await partidaCom(page, DEZ)
  await abrir(page)
  for (const [i, [tecla, verdade]] of ([['v', true], ['F', false], ['ArrowLeft', true], ['ArrowRight', false], ['1', true], ['2', false]] as const).entries()) {
    await page.keyboard.press(tecla)
    await expect(botao(page, verdade), tecla).toHaveText(`${nome(verdade)}Certo`)
    // Outra tecla não troca a resposta.
    await page.keyboard.press(verdade ? 'f' : 'v')
    await expect(botao(page, verdade)).toHaveText(`${nome(verdade)}Certo`)
    await expect(resposta(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(resposta(page)).toHaveCount(0)
    await expect(page.getByRole('img', { name: `${i + 1} de 10 respondidas` })).toBeVisible()
  }
  // Atalhos do navegador e teclas sem uso não respondem.
  for (const t of ['Control+f', 'Alt+ArrowLeft', '3', 'x']) await page.evaluate((t) => dispatchEvent(new KeyboardEvent('keydown', { key: t.split('+').at(-1), ctrlKey: t.startsWith('Control'), altKey: t.startsWith('Alt') })), t)
  await expect(resposta(page)).toHaveCount(0)
  // Pelo Tab também.
  await expect(titulo(page, 'Verdadeiro ou falso')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(botao(page, true)).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(botao(page, true)).toHaveText('VerdadeiroResposta')
  await expect(resposta(page)).toBeFocused()
})

test('a tecla vale desde o instante em que os botões aparecem', async ({ page }) => {
  await partidaCom(page, DEZ)
  await teclaNaChegada(page, 'A frase é', 'v')
  await page.goto('/verdadeiro-ou-falso')
  await expect(resposta(page)).toContainText('Isso!')
})

test('os botões ficam sempre no mesmo lugar, na mesma ordem', async ({ page }) => {
  await partidaCom(page, DEZ.map((a, i) => (i % 2 ? a : [...TODAS].sort((x, y) => x.texto.length - y.texto.length).filter((x) => !DEZ.includes(x))[i])))
  await abrir(page)
  const onde = async () => [await botao(page, true).boundingBox(), await botao(page, false).boundingBox()]
  const lugar = await onde()
  expect(lugar[0]!.x).toBeLessThan(lugar[1]!.x)
  expect(lugar[0]!.y).toBe(lugar[1]!.y)
  for (const a of (await daPartida(page)).slice(0, 5)) {
    expect(await onde()).toEqual(lugar)
    await responder(page, a)
    await seguir(page)
    await expect(resposta(page)).toHaveCount(0)
  }
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await partidaCom(page, DEZ)
  await abrir(page)
  // O segundo toque cai em "Ler na Bíblia" ou "Próxima", que aparecem no mesmo lugar.
  for (const n of [0, 1]) {
    await respiro(page)
    const { x, y, width, height } = (await botoes(page).nth(n).boundingBox())!
    await page.mouse.dblclick(x + width / 2, y + height / 2, { delay: 40 })
    await expect(resposta(page)).toBeVisible()
    await respiro(page)
    await expect(page).toHaveURL(/\/verdadeiro-ou-falso$/)
    await expect(page.getByRole('img', { name: `${n + 1} de 10 respondidas` })).toBeVisible()
    await seguir(page)
  }
  // E o de "Próxima" não responde a frase seguinte.
  await responder(page, DEZ[2])
  await respiro(page)
  await page.getByRole('button', { name: 'Próxima', exact: true }).dblclick()
  await expect(resposta(page)).toHaveCount(0)
})

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [375, 553],
  [390, 664],
])
  test(`${width}x${height}: as frases mais compridas cabem, e a resposta fica à vista`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height })
    await partidaCom(page, DEZ)
    await abrir(page)
    for (const [i, a] of DEZ.entries()) {
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), a.id).toBeLessThanOrEqual(0)
      await responder(page, a, i % 3 > 0)
      await respostaAVista(page, a.id)
      const r = (await resposta(page).boundingBox())!
      expect(r.y + r.height, a.id).toBeLessThanOrEqual(height + 1)
      await semSobraDeLado(page)
      await seguir(page, i)
    }
  })

test('com a letra a 200%, nenhuma palavra quebra no meio', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 195, height: 422 })
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  // As palavras mais largas: m, w e maiúsculas ocupam mais, e i, l, t, f, r e j ocupam menos.
  const larga = (w: string) => w.length + (w.match(/[mwA-Z]/g)?.length ?? 0) * 0.5 - (w.match(/[iltfrj]/g)?.length ?? 0) * 0.4
  const maior = (a: Afirmacao) => Math.max(...a.texto.split(/[ -]/).map(larga))
  const dez = [...TODAS].sort((a, b) => maior(b) - maior(a)).slice(0, 10)
  await partidaCom(page, dez)
  await abrir(page)
  for (const [i, a] of dez.entries()) {
    await palavrasInteiras(page)
    await responder(page, a, i % 2 === 0)
    await palavrasInteiras(page)
    await seguir(page, i)
  }
  await palavrasInteiras(page)
})

test('deitado: a frase, os botões e a ação de seguir cabem sem cortar', async ({ page }) => {
  await partidaCom(page, DEZ)
  for (const [width, height] of [
    [844, 390],
    [740, 360],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/jogar')
    await page.evaluate(() => sessionStorage.clear())
    await abrir(page)
    await expect(botao(page, true)).toBeInViewport({ ratio: 1 })
    await expect(botao(page, false)).toBeInViewport({ ratio: 1 })
    await expect(page.getByText(DEZ[0].texto)).toBeInViewport({ ratio: 1 })
    await responder(page, DEZ[0])
    await page.waitForTimeout(500)
    await expect(page.getByRole('button', { name: 'Próxima' })).toBeInViewport({ ratio: 1 })
    await expect(botao(page, true)).toBeInViewport({ ratio: 1 })
    await semSobraDeLado(page)
  }
})

test('quem sai do resultado pelo gesto de voltar encontra outra partida', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/jogar')
  await page.getByRole('link', { name: 'Verdadeiro ou falso' }).click()
  await expect(botoes(page)).toHaveCount(2)
  const dez = await daPartida(page)
  for (const [i, a] of dez.entries()) {
    await responder(page, a)
    await seguir(page, i)
  }
  await expect(titulo(page, 'Você acertou todas as 10')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Verdadeiro ou falso' }).click()
  await expect(page.getByRole('img', { name: '0 de 10 respondidas' })).toBeVisible()
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

test('recarregar no instante em que a partida termina não a perde, e ela conta uma vez só', async ({ page }) => {
  // Completa na aba, sem nada guardado ainda, e com nenhuma resposta certa.
  await partidaCom(page, DEZ, { atual: 10, itens: DEZ.map((a) => ({ id: a.id, disse: !a.verdade })) })
  for (let i = 0; i < 2; i++) {
    await page.goto('/verdadeiro-ou-falso')
    await expect(titulo(page, '10 frases para conferir')).toBeVisible({ timeout: 25_000 })
    await expect.poll(() => noBanco(page, 'partidas')).toMatchObject([{ jogo: 'vf', pontos: 0, certas: 0, total: 10 }])
  }
  await expect(page.locator('main')).not.toContainText('Você ganhou')
})

test('partida estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('graoagrao.vf', '{"inicio":1,"atual":0,"itens":[{"id":"nenhuma"}]}'))
  await abrir(page)
  expect(await daPartida(page)).toHaveLength(10)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await partidaCom(page, DEZ)
  await abrir(page)
  for (const [i, a] of DEZ.entries()) {
    await responder(page, a)
    await seguir(page, i)
  }
  await expect(page.getByText(`Você ganhou ${DEZ.reduce((s, a) => s + VALE[a.nivel], 0)} pontos.`)).toBeVisible()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('com "Reduzir animações", o retalho já aparece costurado, sem se mover', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page)
  const [a] = await daPartida(page)
  await botao(page, a.verdade).click()
  await expect(pesponto(page, a)).toHaveCount(1)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, letra: 34, animacoes: 'reduzir' })), tema)
    await partidaCom(page, DEZ)
    await abrir(page)
    const conferir = async () => {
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
      }
    }
    await conferir()
    await responder(page, DEZ[0], false)
    await conferir()
    await seguir(page)
    for (let i = 1; i < 10; i++) {
      await responder(page, DEZ[i])
      await seguir(page, i)
    }
    await expect(titulo(page, 'Você acertou 9 de 10')).toBeVisible()
    await conferir()
  })
