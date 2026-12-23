import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { falaSolta, type Fala } from '../../src/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { palavrasInteiras, respostaAVista, semSobraDeLado, teclaNaChegada } from './palavras'
import { livrosDa, versiculo } from './texto'

const TODAS = JSON.parse(readFileSync('conteudo/jogos/falas.json', 'utf8')) as Fala[]
const PONTOS = { facil: 10, medio: 15, dificil: 20 }
const porId = (id: string) => TODAS.find((f) => f.id === id)!
const nomeDaRef = (f: Fala) => nomeTrecho(lerTrecho(f.ref)!)
/** A fala como a tela mostra, tirada do texto importado. */
const fala = (f: Fala) => {
  const { l, c, vs } = lerTrecho(f.ref)!
  return `“${falaSolta(versiculo(l, c, vs[0]), f.de, f.ate)}”`
}

const nomes = (page: Page) => page.getByRole('group', { name: 'Quem disse?' }).getByRole('button')
const nome = (page: Page, n: string) => nomes(page).filter({ has: page.getByText(n, { exact: true }) })
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
/** O lugar embaixo do balão, onde entra o nome de quem disse. */
const assina = (page: Page) => page.locator('figcaption')
const respiro = (page: Page) => page.waitForTimeout(400)
const titulo = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

async function abrir(page: Page) {
  await page.goto('/quem-disse')
  await expect(nomes(page)).toHaveCount(4, { timeout: 25_000 })
}
/** As falas da partida desta aba, na ordem. */
const daPartida = async (page: Page) =>
  (await page.evaluate(() => (JSON.parse(sessionStorage.getItem('graoagrao.disse')!) as { itens: { id: string }[] }).itens.map((i) => i.id))).map(porId)
async function responder(page: Page, f: Fala, certo = true) {
  await respiro(page)
  await nome(page, certo ? f.quem : f.outros[0]).click()
  await expect(resposta(page)).toBeVisible()
}
async function seguir(page: Page, i = 0) {
  await respiro(page)
  await page.getByRole('button', { name: i < 7 ? 'Próxima' : 'Ver resultado', exact: true }).click()
}
/** Começa pelas falas pedidas, com o nome certo no lugar `onde`, sem trocar a partida que já está na aba. */
const partidaCom = (page: Page, l: Fala[], { onde = 2, ...mais }: { onde?: number; atual?: number; itens?: object[] } = {}) =>
  page.addInitScript(
    (p) => {
      if (!sessionStorage.getItem('graoagrao.disse')) sessionStorage.setItem('graoagrao.disse', JSON.stringify(p))
    },
    { inicio: Date.parse('2026-12-22T12:00:00Z'), atual: 0, itens: l.map((f) => ({ id: f.id, nomes: f.outros.toSpliced(onde, 0, f.quem) })), ...mais },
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
const daMaior = (medida: (f: Fala) => number) => [...TODAS].sort((a, b) => medida(b) - medida(a))
/** As falas mais compridas e, no meio delas, as de nomes mais compridos. */
const COMPRIDAS = daMaior((f) => fala(f).length).slice(0, 4)
const OITO = [...COMPRIDAS, ...daMaior((f) => [f.quem, ...f.outros].join('').length).filter((f) => !COMPRIDAS.includes(f)).slice(0, 4)]

test('uma partida inteira, com o texto da Bíblia do app', async ({ page }) => {
  test.setTimeout(60_000)
  await page.clock.setFixedTime(new Date('2026-12-22T09:00:00-03:00'))
  await abrir(page)
  const oito = await daPartida(page)
  expect(oito).toHaveLength(8)
  const ordem = ['facil', 'medio', 'dificil']
  expect(oito.map((f) => ordem.indexOf(f.nivel))).toEqual(oito.map((f) => ordem.indexOf(f.nivel)).sort())
  let pontos = 0
  const erradas = [1, 6]
  for (const [i, f] of oito.entries()) {
    const certo = !erradas.includes(i)
    await expect(titulo(page, 'Quem disse?')).toBeFocused()
    await expect(page.locator('blockquote')).toHaveText(fala(f))
    await expect(page.getByText(`vale ${PONTOS[f.nivel]} pontos`)).toBeVisible()
    // Antes da resposta, nem a referência nem o contexto aparecem.
    await expect(page.locator('main')).not.toContainText(nomeDaRef(f))
    await expect(page.locator('main')).not.toContainText(f.contexto)
    await expect(assina(page)).toHaveText('?')
    expect((await nomes(page).allTextContents()).sort()).toEqual([f.quem, ...f.outros].sort())

    await responder(page, f, certo)
    if (certo) pontos += PONTOS[f.nivel]
    await expect(assina(page)).toHaveText(f.quem)
    await expect(nome(page, f.quem)).toContainText(certo ? 'Certo' : 'Resposta')
    if (!certo) await expect(nome(page, f.outros[0])).toContainText('Não foi essa')
    await expect(resposta(page)).toContainText(certo ? 'Isso!' : 'Não foi essa. A resposta é ')
    await expect(resposta(page)).toContainText(`${f.contexto} ${nomeDaRef(f)}`)
    const { l, c, vs } = lerTrecho(f.ref)!
    await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', new RegExp(`l=${l}&c=${c}&v=${vs[0]}&de=quem-disse`))
    await expect(resposta(page)).toBeFocused()
    await expect(page.getByText(`${pontos} pontos`, { exact: true })).toBeVisible()
    // Quem vai ler e não volta não perde os pontos: na última resposta, a partida já é guardada.
    if (i === 7) await expect.poll(() => noBanco(page, 'partidas')).toHaveLength(1)
    await seguir(page, i)
  }
  await expect(titulo(page, 'Você acertou 6 de 8')).toBeFocused()
  await expect(page.getByText(`Você ganhou ${pontos} pontos.`)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(2)
  for (const i of erradas) {
    await expect(page.getByText(fala(oito[i]), { exact: true })).toBeVisible()
    await expect(page.getByText(`${oito[i].quem}. ${oito[i].contexto}`)).toBeVisible()
    await expect(page.getByRole('link', { name: `Ler ${nomeDaRef(oito[i])}`, exact: true })).toBeVisible()
  }

  await page.reload()
  await expect(titulo(page, 'Você acertou 6 de 8')).toBeVisible({ timeout: 25_000 })
  const dia = Date.UTC(2026, 11, 22) / 86_400_000
  expect(await noBanco(page, 'partidas')).toEqual([{ jogo: 'disse', em: expect.any(Number), dia, pontos, certas: 6, total: 8 }])
  expect((await noBanco(page, 'vistos')).map((x) => x.item).sort()).toEqual(oito.map((f) => `disse/${f.id}`).sort())

  await respiro(page)
  await page.getByRole('button', { name: 'Jogar de novo' }).click()
  await expect(nomes(page)).toHaveCount(4)
  expect((await daPartida(page)).filter((f) => oito.includes(f))).toEqual([])
})

test('ir ler, voltar, sair e recarregar mantém a partida, a ordem dos nomes e a resposta', async ({ page }) => {
  await abrir(page)
  const oito = await daPartida(page)
  await responder(page, oito[0])
  await seguir(page)
  await expect(page.locator('blockquote')).toHaveText(fala(oito[1]))
  const antes = await nomes(page).allTextContents()
  await page.reload()
  await expect(page.locator('blockquote')).toHaveText(fala(oito[1]), { timeout: 25_000 })
  expect(await nomes(page).allTextContents()).toEqual(antes)
  await responder(page, oito[1], false)
  await respiro(page)
  await resposta(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${lerTrecho(oito[1].ref)!.l}`))
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(resposta(page)).toContainText('Não foi essa.')
  await expect(assina(page)).toHaveText(oito[1].quem)
  await respiro(page)
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Quem disse?' }).click()
  await expect(resposta(page)).toContainText(nomeDaRef(oito[1]))
  expect(await daPartida(page)).toEqual(oito)
  // Quem saiu no meio não ganhou nem perdeu nada.
  expect(await noBanco(page, 'partidas')).toEqual([])
  await seguir(page)
  await expect(page.getByRole('img', { name: '2 de 8 respondidas' })).toBeVisible()
})

test('teclas 1 a 4 respondem e Enter segue, uma vez cada', async ({ page }) => {
  await partidaCom(page, OITO, { onde: 3 })
  await abrir(page)
  await page.keyboard.press('4')
  await expect(resposta(page)).toContainText('Isso!')
  // Outra tecla não troca a resposta.
  await page.keyboard.press('1')
  await expect(resposta(page)).toContainText('Isso!')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('img', { name: '1 de 8 respondidas' })).toBeVisible()
  await expect(resposta(page)).toHaveCount(0)
  await page.keyboard.press('5')
  await expect(resposta(page)).toHaveCount(0)
  await expect(titulo(page, 'Quem disse?')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(nomes(page).first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(resposta(page)).toContainText('Não foi essa.')
  await expect(resposta(page)).toBeFocused()
})

test('a tecla vale desde o instante em que os nomes aparecem', async ({ page }) => {
  await partidaCom(page, OITO, { onde: 3 })
  await teclaNaChegada(page, 'Quem disse?', '4')
  await page.goto('/quem-disse')
  await expect(resposta(page)).toContainText('Isso!')
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await partidaCom(page, OITO)
  await abrir(page)
  // O segundo toque cai em "Ler na Bíblia" ou "Próxima", que aparecem no mesmo lugar.
  for (const n of [2, 3]) {
    await respiro(page)
    const { x, y, width, height } = (await nomes(page).nth(n).boundingBox())!
    await page.mouse.dblclick(x + width / 2, y + height / 2, { delay: 40 })
    await expect(resposta(page)).toBeVisible()
    await respiro(page)
    await expect(page).toHaveURL(/\/quem-disse$/)
    await expect(page.getByRole('img', { name: `${n - 1} de 8 respondidas` })).toBeVisible()
    await seguir(page)
  }
  // E o de "Próxima" não responde a fala seguinte.
  await responder(page, OITO[2])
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
  test(`${width}x${height}: a fala mais comprida cabe quase sem rolar, e o nome de quem disse fica à vista`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height })
    await partidaCom(page, OITO, { onde: 3 })
    await abrir(page)
    for (const [i, f] of OITO.entries()) {
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), f.id).toBeLessThan(90)
      await responder(page, f, i % 3 > 0)
      await respostaAVista(page, f.id)
      const n = (await assina(page).boundingBox())!
      const r = (await resposta(page).boundingBox())!
      expect(n.y, f.id).toBeGreaterThanOrEqual(0)
      expect(n.y + n.height, f.id).toBeLessThanOrEqual(r.y)
      expect(r.y + r.height, f.id).toBeLessThanOrEqual(height + 1)
      await semSobraDeLado(page)
      await seguir(page, i)
    }
  })

test('com a letra a 200%, nenhuma palavra quebra no meio', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 195, height: 422 })
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir","letra":34}'))
  // As palavras mais largas, as mais largas para as letras que têm e os nomes mais compridos. m, w e maiúsculas ocupam mais, e i, l, t, f, r e j ocupam menos.
  const larga = (w: string) => w.length + (w.match(/[mwA-Z]/g)?.length ?? 0) * 0.5 - (w.match(/[iltfrj]/g)?.length ?? 0) * 0.4
  const maior = (s: string, medida = larga) => Math.max(...s.split(/[ -]/).map(medida))
  const oito: Fala[] = []
  for (const [medida, n] of [
    [(f: Fala) => maior(fala(f)), 3],
    [(f: Fala) => maior(fala(f)) / maior(fala(f), (w) => w.length), 3],
    [(f: Fala) => maior([f.quem, ...f.outros].join(' ')), 2],
  ] as const)
    oito.push(...daMaior(medida).filter((f) => !oito.includes(f)).slice(0, n))
  await partidaCom(page, oito)
  await abrir(page)
  for (const [i, f] of oito.entries()) {
    await palavrasInteiras(page)
    await responder(page, f, i % 2 === 0)
    await palavrasInteiras(page)
    await seguir(page, i)
  }
  await palavrasInteiras(page)
})

test('deitado: a fala, os nomes e a ação de seguir cabem sem cortar', async ({ page }) => {
  await partidaCom(page, OITO)
  for (const [width, height] of [
    [844, 390],
    [740, 360],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/jogar')
    await page.evaluate(() => sessionStorage.clear())
    await abrir(page)
    await expect(nomes(page).last()).toBeInViewport({ ratio: 1 })
    await expect(page.locator('blockquote')).toBeInViewport({ ratio: 1 })
    await responder(page, OITO[0])
    await page.waitForTimeout(600)
    await expect(page.getByRole('button', { name: 'Próxima' })).toBeInViewport({ ratio: 1 })
    await expect(assina(page)).toBeInViewport({ ratio: 1 })
    await semSobraDeLado(page)
  }
})

test('quem sai do resultado pelo gesto de voltar encontra outra partida', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/jogar')
  await page.getByRole('link', { name: 'Quem disse?' }).click()
  await expect(nomes(page)).toHaveCount(4)
  const oito = await daPartida(page)
  for (const [i, f] of oito.entries()) {
    await responder(page, f)
    await seguir(page, i)
  }
  await expect(titulo(page, 'Você acertou todas as 8')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  // Quem acabou de jogar o encontra duas vezes: em Jogar de novo e na lista.
  await page.getByRole('region', { name: 'Jogar de novo' }).getByRole('link', { name: 'Quem disse?' }).click()
  await expect(page.getByRole('img', { name: '0 de 8 respondidas' })).toBeVisible()
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

test('recarregar no instante em que a partida termina não a perde, e ela conta uma vez só', async ({ page }) => {
  // Completa na aba, sem nada guardado ainda, e com nenhuma resposta certa.
  await partidaCom(page, OITO, { atual: 8, itens: OITO.map((f) => ({ id: f.id, nomes: [f.quem, ...f.outros], escolhido: f.outros[1] })) })
  for (let i = 0; i < 2; i++) {
    await page.goto('/quem-disse')
    await expect(titulo(page, '8 falas para conhecer')).toBeVisible({ timeout: 25_000 })
    await expect.poll(() => noBanco(page, 'partidas')).toMatchObject([{ jogo: 'disse', pontos: 0, certas: 0, total: 8 }])
  }
  await expect(page.locator('main')).not.toContainText('Você ganhou')
})

test('partida estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('graoagrao.disse', '{"inicio":1,"atual":0,"itens":[{"id":"nenhuma"}]}'))
  await abrir(page)
  expect(await daPartida(page)).toHaveLength(8)
})

test('sem o livro e sem internet, explica e tenta de novo', async ({ page }) => {
  let cortada = true
  await page.route(livrosDa(), (r) => (cortada ? r.abort() : r.continue()))
  await page.goto('/quem-disse')
  await expect(titulo(page, 'Falta baixar o texto deste jogo')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: 'Escolher outro jogo' })).toBeVisible()
  cortada = false
  await respiro(page)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(nomes(page)).toHaveCount(4)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await partidaCom(page, OITO)
  await abrir(page)
  for (const [i, f] of OITO.entries()) {
    await responder(page, f)
    await seguir(page, i)
  }
  await expect(page.getByText(`Você ganhou ${OITO.reduce((s, f) => s + PONTOS[f.nivel], 0)} pontos.`)).toBeVisible()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('com "Reduzir animações", o nome entra sem se mover', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page)
  const [f] = await daPartida(page)
  await nome(page, f.quem).click()
  await expect(assina(page)).toHaveText(f.quem)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, letra: 34, animacoes: 'reduzir' })), tema)
    await partidaCom(page, OITO)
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
    await responder(page, OITO[0], false)
    await conferir()
    await seguir(page)
    for (let i = 1; i < 8; i++) {
      await responder(page, OITO[i])
      await seguir(page, i)
    }
    await expect(titulo(page, 'Você acertou 7 de 8')).toBeVisible()
    await conferir()
  })
