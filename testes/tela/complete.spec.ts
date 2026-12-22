import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Lacuna } from '../../src/nucleo/jogos'
import { infoLivro } from '../../src/nucleo/livros'
import { palavrasInteiras, respostaAVista, semSobraDeLado, teclaNaChegada } from './palavras'
import { versiculo } from './texto'

const TODAS = JSON.parse(readFileSync('conteudo/jogos/lacunas.json', 'utf8')) as Lacuna[]
const PONTOS = { facil: 10, medio: 15, dificil: 20 }
const porId = (id: string) => TODAS.find((l) => l.id === id)!
const partes = (l: Lacuna) => l.ref.split('.') as [string, string, string]
const nomeDaRef = (l: Lacuna) => `${infoLivro(partes(l)[0])!.singular} ${partes(l)[1]}:${partes(l)[2]}`
const texto = (l: Lacuna) => versiculo(partes(l)[0], Number(partes(l)[1]), Number(partes(l)[2])).split(/\s+/).join(' ')

const palavras = (page: Page) => page.getByRole('group', { name: 'Palavras' }).getByRole('button')
const palavra = (page: Page, p: string) => palavras(page).filter({ has: page.getByText(p, { exact: true }) })
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const verso = (page: Page) => page.locator('p', { has: page.locator('[data-cheio]') })
const respiro = (page: Page) => page.waitForTimeout(400)

async function abrir(page: Page) {
  await page.goto('/complete')
  await expect(palavras(page)).toHaveCount(4, { timeout: 25_000 })
}
/** Os versículos da partida desta aba, na ordem. */
const daPartida = async (page: Page) =>
  (await page.evaluate(() => (JSON.parse(sessionStorage.getItem('graoagrao.complete')!) as { itens: { id: string }[] }).itens.map((i) => i.id))).map(porId)
async function responder(page: Page, l: Lacuna, certo = true) {
  await respiro(page)
  await palavra(page, certo ? l.palavra : l.outras[0]).click()
  await expect(resposta(page)).toBeVisible()
}
async function seguir(page: Page, qual = 'Próximo') {
  await respiro(page)
  await page.getByRole('button', { name: qual, exact: true }).click()
}
/** Começa pelos versículos pedidos, com a certa no lugar `onde`. */
const partidaCom = (page: Page, ids: string[], onde = 2) =>
  page.addInitScript(
    (p) => {
      if (!sessionStorage.getItem('graoagrao.complete')) sessionStorage.setItem('graoagrao.complete', JSON.stringify(p))
    },
    { inicio: Date.parse('2026-12-22T12:00:00Z'), atual: 0, itens: ids.map((id) => ({ id, palavras: porId(id).outras.toSpliced(onde, 0, porId(id).palavra) })) },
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
const COMPRIDOS = [...TODAS].sort((a, b) => texto(b).length - texto(a).length)
const SEIS = (['facil', 'medio', 'dificil'] as const).flatMap((n) => COMPRIDOS.filter((l) => l.nivel === n).slice(0, 2))

test('uma partida inteira, com o texto da Bíblia do app', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T09:00:00-03:00'))
  await abrir(page)
  const seis = await daPartida(page)
  expect(seis.map((l) => l.nivel)).toEqual(['facil', 'facil', 'medio', 'medio', 'dificil', 'dificil'])
  let pontos = 0
  for (const [i, l] of seis.entries()) {
    const certo = i !== 1 && i !== 4
    await expect(page.getByRole('heading', { level: 1, name: 'Complete o versículo' })).toBeFocused()
    await expect(page.getByText(`vale ${PONTOS[l.nivel]} pontos`)).toBeVisible()
    // Antes da resposta, nem a referência nem a palavra aparecem.
    await expect(page.locator('main')).not.toContainText(nomeDaRef(l))
    await expect(page.locator('[data-certo]')).toBeHidden()
    expect((await palavras(page).allTextContents()).sort()).toEqual([l.palavra, ...l.outras].sort())
    await expect(verso(page)).toContainText('(palavra que falta)')

    await responder(page, l, certo)
    if (certo) pontos += PONTOS[l.nivel]
    await expect(verso(page)).toHaveText(texto(l))
    await expect(palavra(page, l.palavra)).toContainText(certo ? 'Certo' : 'Resposta')
    if (!certo) await expect(palavra(page, l.outras[0])).toContainText('Não foi essa')
    await expect(resposta(page)).toContainText(`${certo ? 'Isso!' : 'Não foi essa.'} O versículo diz “${l.palavra}”. ${nomeDaRef(l)}`)
    await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', new RegExp(`l=${partes(l)[0]}&c=${partes(l)[1]}&v=${partes(l)[2]}&de=complete`))
    await expect(resposta(page)).toBeFocused()
    await expect(page.getByText(`${pontos} pontos`, { exact: true })).toBeVisible()
    await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Você completou 4 de 6' })).toBeFocused()
  await expect(page.getByText(`Você ganhou ${pontos} pontos.`)).toBeVisible()
  for (const [i, l] of seis.entries()) await expect(page.getByRole('link', { name: `Ler ${nomeDaRef(l)}`, exact: true })).toHaveCount(i === 1 || i === 4 ? 1 : 0)
  await expect(page.getByText(texto(seis[4]))).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Você completou 4 de 6' })).toBeVisible({ timeout: 25_000 })
  const dia = Date.UTC(2026, 11, 22) / 86_400_000
  expect(await noBanco(page, 'partidas')).toEqual([{ jogo: 'lacuna', em: expect.any(Number), dia, pontos, certas: 4, total: 6 }])
  expect((await noBanco(page, 'vistos')).map((x) => x.item).sort()).toEqual(seis.map((l) => `lacuna/${l.id}`).sort())

  await seguir(page, 'Jogar de novo')
  await expect(palavras(page)).toHaveCount(4)
  const outros = (await daPartida(page)).map((l) => l.id)
  expect(outros.filter((id) => seis.some((l) => l.id === id))).toEqual([])
})

test('ir ler, voltar e recarregar mantém a partida e a resposta', async ({ page }) => {
  await abrir(page)
  const seis = await daPartida(page)
  await responder(page, seis[0])
  await seguir(page)
  await responder(page, seis[1], false)
  await respiro(page)
  await resposta(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${partes(seis[1])[0]}`))
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(resposta(page)).toContainText(`Não foi essa. O versículo diz “${seis[1].palavra}”.`)
  await page.reload()
  await expect(resposta(page)).toContainText(nomeDaRef(seis[1]), { timeout: 25_000 })
  expect(await daPartida(page)).toEqual(seis)
  expect(await noBanco(page, 'partidas')).toEqual([])
  await seguir(page)
  await expect(page.getByRole('img', { name: '2 de 6 respondidas' })).toBeVisible()
})

test('teclas 1 a 4 respondem e Enter segue, uma vez cada', async ({ page }) => {
  await partidaCom(page, SEIS.map((l) => l.id), 3)
  await abrir(page)
  await page.keyboard.press('4')
  await expect(resposta(page)).toContainText('Isso!')
  // Outra tecla não troca a resposta.
  await page.keyboard.press('1')
  await expect(resposta(page)).toContainText('Isso!')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('img', { name: '1 de 6 respondidas' })).toBeVisible()
  await expect(resposta(page)).toHaveCount(0)
  await page.keyboard.press('5')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('img', { name: '1 de 6 respondidas' })).toBeVisible()
  // Pelo Tab também: a peça com foco responde e o foco vai para o retorno.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(palavras(page).first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(resposta(page)).toContainText('Não foi essa.')
  await expect(resposta(page)).toBeFocused()
})

test('a tecla vale desde o instante em que as palavras aparecem', async ({ page }) => {
  await partidaCom(page, SEIS.map((l) => l.id), 3)
  await teclaNaChegada(page, 'Palavras', '4')
  await page.goto('/complete')
  await expect(resposta(page)).toContainText('Isso!')
})

test('quem sai do resultado pelo gesto de voltar encontra outra partida', async ({ page }) => {
  await page.goto('/jogar')
  await page.getByRole('link', { name: 'Complete o versículo' }).click()
  await expect(palavras(page)).toHaveCount(4)
  const seis = await daPartida(page)
  for (const [i, l] of seis.entries()) {
    await responder(page, l)
    await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Você completou os seis' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Complete o versículo' }).click()
  await expect(page.getByRole('img', { name: '0 de 6 respondidas' })).toBeVisible()
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

for (const [width, height] of [
  [320, 568],
  [195, 422], // 390 com a letra a 200%
])
  test(`as palavras mais compridas ficam inteiras em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
    const maiores = (n: string) => [...TODAS].filter((l) => l.nivel === n).sort((a, b) => b.palavra.length - a.palavra.length)
    const seis = (['facil', 'medio', 'dificil'] as const).flatMap((n) => maiores(n).slice(0, 2))
    await partidaCom(page, seis.map((l) => l.id))
    await abrir(page)
    for (const [i, l] of seis.entries()) {
      await palavrasInteiras(page)
      await responder(page, l, i % 2 === 0)
      await palavrasInteiras(page)
      await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
    }
    await palavrasInteiras(page)
  })

test('dois toques rápidos contam um só', async ({ page }) => {
  await partidaCom(page, SEIS.map((l) => l.id))
  await abrir(page)
  // O segundo toque cai em cima de "Ler na Bíblia" ou "Próximo", que aparecem no mesmo lugar.
  for (const n of [2, 3]) {
    await respiro(page)
    const { x, y, width, height } = (await palavras(page).nth(n).boundingBox())!
    await page.mouse.dblclick(x + width / 2, y + height / 2, { delay: 40 })
    await expect(resposta(page)).toBeVisible()
    await page.waitForTimeout(400)
    await expect(page).toHaveURL(/\/complete$/)
    await expect(page.getByRole('img', { name: `${n - 1} de 6 respondidas` })).toBeVisible()
    await seguir(page)
  }
  // E o de "Próximo" não responde o versículo seguinte.
  await responder(page, SEIS[2])
  await respiro(page)
  await page.getByRole('button', { name: 'Próximo', exact: true }).dblclick()
  await expect(resposta(page)).toHaveCount(0)
})

test('o versículo mais comprido cabe em 320 px, e a palavra que entrou fica à vista', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await partidaCom(page, SEIS.map((l) => l.id))
  await abrir(page)
  for (let i = 0; i < 6; i++) {
    await expect(palavras(page).last()).toBeEnabled()
    const altura = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    expect(altura).toBeLessThan(60)
    await responder(page, SEIS[i], i % 2 === 0)
    await page.waitForTimeout(600)
    const p = (await page.locator('[data-certo]').boundingBox())!
    const r = (await resposta(page).boundingBox())!
    expect(p.y).toBeGreaterThanOrEqual(0)
    expect(p.y + p.height).toBeLessThanOrEqual(r.y)
    expect(r.y + r.height).toBeLessThanOrEqual(569)
    await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
  }
})

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [375, 553],
  [390, 664],
])
  test(`${width}x${height}: a palavra escolhida e a certa ficam à vista depois da resposta`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await partidaCom(page, SEIS.map((l) => l.id), 3)
    await abrir(page)
    for (const [i, l] of SEIS.entries()) {
      await responder(page, l, false)
      await respostaAVista(page, l.id)
      const p = (await page.locator('[data-certo]').boundingBox())!
      expect(p.y, l.id).toBeGreaterThanOrEqual(0)
      expect(p.y + p.height, l.id).toBeLessThanOrEqual((await resposta(page).boundingBox())!.y)
      await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
    }
  })

test('o vão tem a largura da palavra, e nenhuma linha muda quando ela entra', async ({ page }) => {
  await abrir(page)
  const [l] = await daPartida(page)
  const antes = await verso(page).boundingBox()
  const vao = await page.locator('[data-cheio]').first().boundingBox()
  await responder(page, l)
  await page.waitForTimeout(700)
  expect((await verso(page).boundingBox())!.height).toBe(antes!.height)
  expect((await page.locator('[data-certo]').boundingBox())!.width).toBeCloseTo(vao!.width, 0)
})

test('sem o livro e sem internet, explica e tenta de novo', async ({ page }) => {
  let cortada = true
  await page.route('**/biblia/blivre/**', (r) => (cortada ? r.abort() : r.continue()))
  await page.goto('/complete')
  await expect(page.getByRole('heading', { level: 1, name: 'Falta baixar o texto deste jogo' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: 'Escolher outro jogo' })).toBeVisible()
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('button', { name: 'Procurando...' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
  cortada = false
  await respiro(page)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(palavras(page)).toHaveCount(4)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await partidaCom(page, SEIS.map((l) => l.id))
  await abrir(page)
  for (let i = 0; i < 6; i++) {
    await responder(page, SEIS[i])
    await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Você completou os seis' })).toBeVisible()
  await expect(page.getByText('Você ganhou 90 pontos.')).toBeVisible()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('com "Reduzir animações", a palavra entra sem se mover', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page)
  const [l] = await daPartida(page)
  await palavra(page, l.palavra).click()
  await expect(resposta(page)).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, letra: 34, animacoes: 'reduzir' })), tema)
    await partidaCom(page, SEIS.map((l) => l.id))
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
        await semSobraDeLado(page)
        const fora = await page.locator('main :is(a, button, [data-cheio])').evaluateAll((l, largura) => l.filter((e) => e.getBoundingClientRect().right > largura || (e.matches('a, button') && e.getBoundingClientRect().height < 44)).map((e) => e.textContent), width)
        expect(fora).toEqual([])
      }
    }
    await conferir()
    await responder(page, SEIS[0], false)
    await conferir()
    await seguir(page)
    for (let i = 1; i < 6; i++) {
      await responder(page, SEIS[i])
      await seguir(page, i < 5 ? 'Próximo' : 'Ver resultado')
    }
    await conferir()
  })
