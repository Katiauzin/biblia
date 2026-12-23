import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { pedacos, TRECHOS_DE_LIVROS, type Embaralhado, type Linha } from '../../src/nucleo/jogos'
import { infoLivro, LIVROS } from '../../src/nucleo/livros'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { bancoLento } from './lento'
import { livrosDa, versiculo } from './texto'
import { quieto } from './quieto'

const HISTORIAS = JSON.parse(readFileSync('conteudo/jogos/linhas.json', 'utf8')) as Linha[]
const ITENS = JSON.parse(readFileSync('conteudo/jogos/embaralhados.json', 'utf8')) as Embaralhado[]
const textoDo = (e: Embaralhado) => {
  const t = lerTrecho(e.ref)!
  return versiculo(t.l, t.c, t.vs[0])
}
const item = (id: string) => ITENS.find((e) => e.id === id)!
const partes = (id: string) => pedacos(textoDo(item(id)), item(id).cortes)
const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)

/** Tudo o que está em uma tabela do aparelho. */
const tabela = (page: Page, qual: string) =>
  page.evaluate(async (qual) => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const r = pedido.result.transaction(qual).objectStore(qual).getAll()
    await new Promise((ok) => (r.onsuccess = ok))
    pedido.result.close()
    // As missões do dia entram na mesma tabela e têm os próprios testes.
    return (r.result as Record<string, unknown>[]).filter((x) => x.jogo !== 'missao')
  }, qual)
const partidas = (page: Page) => tabela(page, 'partidas')

/** Começa em uma partida já montada, guardada na aba. */
const comPartida = (page: Page, chave: string, p: object) =>
  page.addInitScript(
    ([chave, p]) => {
      if (sessionStorage.getItem('semeado')) return
      sessionStorage.setItem('semeado', '1')
      sessionStorage.setItem(chave, p)
    },
    [`graoagrao.${chave}`, JSON.stringify(p)] as const,
  )
const noTema = (page: Page, tema: string) => page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
async function semFalhaDeAcesso(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([])
}
/** No celular de mentira, innerWidth cresce junto com o que sobra. Vale a largura pedida. */
const semRolarParaOLado = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
/** Palavras que quebram no meio ou saem do botão, contra a largura pedida. */
const quebradas = (page: Page) =>
  page.evaluate((largura) => {
    const ruins: string[] = []
    for (const e of document.querySelectorAll<HTMLElement>('main :is(h1, h2, p, button, a)')) {
      const caixa = e.matches('a, button') ? e.getBoundingClientRect() : { left: 0, right: largura }
      const passo = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
      for (let n = passo.nextNode(); n; n = passo.nextNode())
        for (const m of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
          const r = document.createRange()
          r.setStart(n, m.index)
          r.setEnd(n, m.index + m[0].length)
          const l = [...r.getClientRects()]
          if (new Set(l.map((x) => Math.round(x.top))).size > 1 || l.some((x) => x.left < caixa.left - 1 || x.right > Math.min(caixa.right, largura) + 1)) ruins.push(m[0])
        }
    }
    return ruins
  }, page.viewportSize()!.width)
/** Está na tela, inteiro e sem nada por cima no meio. */
const naVista = (l: Locator) =>
  l.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const alto = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return r.top >= 0 && r.bottom <= innerHeight && Boolean(alto && e.contains(alto))
  })

test.describe('linha do tempo', () => {
  const H = HISTORIAS.find((h) => h.id === 'jose')!
  const partida = (ordem: number[], mais = {}) => ({ id: H.id, ordem, em: Date.parse('2026-12-22T12:00:00Z'), ...mais })
  const acontecimentos = (page: Page) => page.getByRole('main').getByRole('listitem')
  const ordemNaTela = async (page: Page) => (await acontecimentos(page).allTextContents()).map((t) => H.eventos.findIndex((e) => t.includes(e.texto)))
  const botao = (page: Page, como: 'Subir' | 'Descer', evento: number) => page.getByRole('button', { name: `${como}: ${H.eventos[evento].texto}` })
  const abrir = async (page: Page) => {
    await page.goto('/linha-do-tempo')
    await expect(page.getByRole('button', { name: 'Conferir ordem' })).toBeVisible({ timeout: 25_000 })
  }

  test('sorteia a história menos vista, e a pessoa pode escolher outra', async ({ page }) => {
    await page.goto('/linha-do-tempo')
    const comecar = page.getByRole('button', { name: 'Começar' })
    await expect(comecar).toBeVisible({ timeout: 25_000 })
    // Todas vistas, menos uma.
    const falta = HISTORIAS[4]
    await page.evaluate(async (ids) => {
      const pedido = indexedDB.open('graoagrao')
      await new Promise((ok) => (pedido.onsuccess = ok))
      const t = pedido.result.transaction('vistos', 'readwrite')
      ids.forEach((id) => t.objectStore('vistos').put({ item: `linha/${id}`, em: 1 }))
      await new Promise((ok) => (t.oncomplete = ok))
      pedido.result.close()
    }, HISTORIAS.filter((h) => h !== falta).map((h) => h.id))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(falta.titulo)
    await expect(page.getByText('Já vista')).toHaveCount(HISTORIAS.length - 1)
    await page.getByRole('button', { name: new RegExp(H.titulo) }).click()
    await expect(page.getByRole('heading', { level: 1, name: H.titulo })).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(acontecimentos(page)).toHaveCount(H.eventos.length)
    const o = await ordemNaTela(page)
    expect([...o].sort()).toEqual(H.eventos.map((_, i) => i))
    expect(o).not.toEqual(H.eventos.map((_, i) => i))
    await expect(page.getByText(H.fonte)).toHaveCount(0)
  })

  test('pelo teclado: o foco acompanha, a posição é dita, e a primeira conferida vale os pontos', async ({ page }) => {
    await comPartida(page, 'linha', partida([1, 2, 0, 3, 4, 5, 6]))
    await abrir(page)
    await page.getByRole('button', { name: 'Conferir ordem' }).click()
    await expect(page.getByText('4 de 7 no lugar. Mova os outros e confira de novo.')).toBeVisible()
    await expect(page.getByText('No lugar', { exact: true })).toHaveCount(4)

    await botao(page, 'Subir', 0).press('Enter')
    await expect.poll(() => ordemNaTela(page)).toEqual([1, 0, 2, 3, 4, 5, 6])
    await expect(botao(page, 'Subir', 0)).toBeFocused()
    await expect(page.getByText(`Agora no lugar 2 de 7: ${H.eventos[0].texto}`)).toBeAttached()
    await page.keyboard.press('Enter')
    // No alto não há mais para onde subir: o foco fica no outro botão do mesmo acontecimento.
    await expect(botao(page, 'Descer', 0)).toBeFocused()
    await expect(botao(page, 'Subir', 0)).toBeDisabled()
    expect(await partidas(page)).toEqual([])

    await page.getByRole('button', { name: 'Conferir ordem' }).press('Enter')
    await expect(page.getByRole('group', { name: 'Resposta' })).toBeFocused()
    await expect(page.getByText(`Tudo na ordem, ${H.fonte.replace('C', 'c')}`)).toBeVisible()
    for (const e of H.eventos) await expect(page.getByRole('link', { name: `${e.texto} ${nome(e.ref)}` })).toBeVisible()
    await expect.poll(() => partidas(page)).toMatchObject([{ jogo: 'linha', pontos: 9, certas: 4, total: 7 }])

    // Ir ler e voltar, e recarregar: a mesma partida, contada uma vez.
    await page.getByRole('link', { name: H.eventos[2].texto }).click()
    await expect(page).toHaveURL(/\/ler\?.*de=linha-do-tempo/)
    await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
    await expect(page.getByText(/^Tudo na ordem/)).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Você pôs a história em ordem' })).toBeFocused()
    await expect(page.getByText(/4 de 7 estavam no lugar, e a ordem valeu 9 pontos/)).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Você pôs a história em ordem' })).toBeVisible()
    expect(await partidas(page)).toHaveLength(1)
    await page.getByRole('button', { name: 'Jogar outra história' }).click()
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible()
  })

  test('arrasta pelo número com o mouse, sem mexer na página', async ({ page }) => {
    await comPartida(page, 'linha', partida([6, 5, 4, 3, 2, 1, 0]))
    await abrir(page)
    const n = await acontecimentos(page).nth(5).locator('span').first().boundingBox()
    const alvo = await acontecimentos(page).nth(1).boundingBox()
    await page.mouse.move(n!.x + 20, n!.y + 20)
    await page.mouse.down()
    await page.mouse.move(n!.x + 20, alvo!.y + 60, { steps: 8 })
    await page.mouse.move(n!.x + 20, alvo!.y + 20, { steps: 4 })
    // Os números dizem o lugar de cada um mesmo no meio do caminho.
    await expect.poll(() => acontecimentos(page).locator('> span').allTextContents()).toEqual(['1', '3', '4', '5', '6', '2', '7'])
    await page.mouse.up()
    await expect.poll(() => ordemNaTela(page)).toEqual([6, 1, 5, 4, 3, 2, 0])
  })

  test('arrasta com o dedo até o fim da lista em tela baixa: a página rola junto', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await comPartida(page, 'linha', partida([6, 5, 4, 3, 2, 1, 0]))
    await abrir(page)
    const c = await page.context().newCDPSession(page)
    const n = await acontecimentos(page).first().locator('span').first().boundingBox()
    const [x, y] = [n!.x + 20, n!.y + 20]
    const dedo = (type: 'touchStart' | 'touchMove' | 'touchEnd', y = 0) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await dedo('touchStart', y)
    for (let k = 1; k <= 12; k++) await dedo('touchMove', y + ((430 - y) * k) / 12)
    await expect.poll(() => acontecimentos(page).first().locator('> span').textContent()).toBe('7')
    await dedo('touchEnd')
    await expect.poll(() => ordemNaTela(page)).toEqual([5, 4, 3, 2, 1, 0, 6])
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100)
  })

  test('dois toques rápidos no mesmo lugar movem uma vez só', async ({ page }) => {
    await comPartida(page, 'linha', partida([6, 5, 4, 3, 2, 1, 0]))
    await abrir(page)
    await botao(page, 'Descer', 5).dblclick()
    await expect.poll(() => ordemNaTela(page)).toEqual([6, 4, 5, 3, 2, 1, 0])
  })

  test('ver a ordem encerra com os pontos da primeira conferida', async ({ page }) => {
    await comPartida(page, 'linha', partida([6, 5, 4, 2, 3, 1, 0]))
    await abrir(page)
    await expect(page.getByRole('button', { name: 'Ver a ordem' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Conferir ordem' }).click()
    await expect(page.getByText('Nenhum no lugar ainda.')).toBeVisible()
    await page.getByRole('button', { name: 'Ver a ordem' }).click()
    await expect(page.getByText(`Esta é a ordem, ${H.fonte.replace('C', 'c')}`)).toBeVisible()
    expect(await ordemNaTela(page)).toEqual([0, 1, 2, 3, 4, 5, 6])
    await expect.poll(() => partidas(page)).toMatchObject([{ pontos: 0, certas: 0, total: 7 }])
  })

  test('partida guardada por outra versão começa de novo', async ({ page }) => {
    await comPartida(page, 'linha', { id: H.id, ordem: [0, 0, 1], em: 1 })
    await page.goto('/linha-do-tempo')
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible({ timeout: 25_000 })
  })
})

test.describe('ordem dos livros', () => {
  const opcoes = (page: Page) => page.getByRole('group', { name: 'Livros para pôr na estante' }).getByRole('button')
  const ordemDe = (n: string) => LIVROS.findIndex((l) => l.nome === n)
  const nomes = async (page: Page) => (await opcoes(page).evaluateAll((l) => l.map((b) => (b as HTMLElement).dataset.livro!))).map((id) => infoLivro(id)!.nome)
  const naOrdem = async (page: Page) => (await nomes(page)).sort((a, b) => ordemDe(a) - ordemDe(b))
  const opcao = (page: Page, n: string) => page.locator(`button[data-livro="${LIVROS[ordemDe(n)].id}"]`)
  const parte = (page: Page) => page.getByRole('heading', { level: 1 }).textContent()
  async function abrir(page: Page, modo: RegExp) {
    await page.goto('/ordem-dos-livros')
    await page.getByRole('button', { name: modo }).click({ timeout: 25_000 })
    await expect(page.getByText('Qual destes vem primeiro?')).toBeVisible()
  }

  test('sem relógio: 5 grupos de partes diferentes, e o engano vale metade', async ({ page }) => {
    await abrir(page, /Sem relógio/)
    const vistas: string[] = []
    for (let g = 0; g < 5; g++) {
      const p = (await parte(page))!
      expect(TRECHOS_DE_LIVROS.map((t) => t.nome as string)).toContain(p)
      vistas.push(p)
      const certos = await naOrdem(page)
      expect(await nomes(page)).not.toEqual(certos)
      if (g === 1) {
        const parada = (n: string) => opcao(page, n).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)))
        await parada(certos.at(-1)!)
        const lugar = await opcao(page, certos.at(-1)!).boundingBox()
        await opcao(page, certos.at(-1)!).click()
        await expect(page.getByText('Ainda não. Qual destes vem primeiro?')).toBeVisible()
        await expect(opcao(page, certos.at(-1)!)).toContainText('Ainda não')
        // Depois do balanço, o botão está no mesmo lugar e do mesmo tamanho.
        await parada(certos.at(-1)!)
        expect(await opcao(page, certos.at(-1)!).boundingBox()).toEqual(lugar)
        await expect(opcoes(page)).toHaveCount(certos.length)
      }
      for (const [i, n] of certos.entries()) {
        await opcao(page, n).click()
        await expect(page.getByRole('list', { name: 'Estante' }).getByRole('listitem').nth(i)).toHaveText(n)
        if (i + 1 < certos.length) await expect(page.getByText(`Qual vem depois de ${n}?`)).toBeVisible()
      }
      if (g < 4) await expect.poll(() => parte(page)).not.toBe(p)
    }
    expect(new Set(vistas).size).toBe(5)
    await expect(page.getByRole('heading', { level: 1, name: 'Você completou 5 grupos' })).toBeFocused()
    await expect(page.getByText('Você ganhou 45 pontos.')).toBeVisible()
    await expect(page.getByText(/A ordem que faltou/)).toHaveCount(0)
    await expect.poll(() => partidas(page)).toMatchObject([{ jogo: 'livros', modo: 'livre', pontos: 45, certas: 5, total: 5 }])
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Você completou 5 grupos' })).toBeVisible()
    expect(await partidas(page)).toHaveLength(1)
  })

  // Os nomes que ocupam duas linhas são os que faziam o botão crescer.
  for (const [largura, altura] of [[360, 640], [320, 568], [390, 844], [195, 422]] as const)
    test(`errar não tira nada do lugar em ${largura}x${altura}, nem com os nomes mais compridos`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura })
      for (const livros of [['PHP', 'COL', '1TH', '2TH', '1TI', '2TI'], ['PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER']]) {
        const g = { parte: 'paulo', livros, opcoes: [...livros].reverse(), postos: 0, engano: false }
        await page.goto('/sobre')
        await page.evaluate((p) => sessionStorage.setItem('graoagrao.livros', p), JSON.stringify({ modo: 'livre', fila: TRECHOS_DE_LIVROS.map((t) => t.id), grupos: [g], resta: 90_000, em: 1 }))
        await page.goto('/ordem-dos-livros')
        await expect(opcoes(page)).toHaveCount(6, { timeout: 25_000 })
        const lugares = () => page.locator('main :is([aria-label="Estante"], button)').evaluateAll((l) => (l as HTMLElement[]).map((e) => [e.offsetTop, e.offsetHeight].join()))
        await quieto(page)
        const antes = await lugares()
        for (const l of livros.slice(1)) {
          await page.locator(`button[data-livro="${l}"]`).click()
          await expect(page.locator(`button[data-livro="${l}"]`)).toContainText('Ainda não')
          await quieto(page)
          expect(await lugares(), l).toEqual(antes)
        }
        expect(await quebradas(page)).toEqual([])
        await semRolarParaOLado(page)
      }
    })

  test('contra o tempo: para com o app escondido, acaba aos 90 segundos e mostra a ordem que faltou', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-22T09:00:00-03:00') })
    await abrir(page, /Contra o tempo/)
    const certos = await naOrdem(page)
    for (const n of certos) await opcao(page, n).click()
    // Enquanto a estante cheia aparece, o relógio espera.
    const relogio = page.getByRole('timer')
    const antes = await relogio.textContent()
    await page.clock.runFor(900)
    await expect(relogio).toHaveText(antes!)
    await page.clock.runFor(300)
    await expect(page.getByText('Qual destes vem primeiro?')).toBeVisible()

    const esconder = (como: string) =>
      page.evaluate((como) => {
        Object.defineProperty(document, 'visibilityState', { value: como, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }, como)
    await esconder('hidden')
    const parado = await relogio.textContent()
    await page.clock.runFor(30_000)
    await expect(relogio).toHaveText(parado!)
    await esconder('visible')

    const resto = await naOrdem(page)
    await opcao(page, resto[0]).click()
    await page.clock.runFor(60_000)
    // Recarregar não devolve o tempo.
    const quase = await relogio.textContent()
    await page.reload()
    await expect(relogio).toHaveText(quase!)
    await page.clock.runFor(32_000)
    await expect(page.getByRole('heading', { level: 1, name: 'Você completou 1 grupo' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem')).toHaveText(resto)
    await expect.poll(() => partidas(page)).toMatchObject([{ jogo: 'livros', modo: 'tempo', pontos: 10, certas: 1, total: 2 }])
  })

  test('deixar o relógio correr sem jogar não vira partida', async ({ page }) => {
    await page.clock.install()
    await abrir(page, /Contra o tempo/)
    await page.clock.runFor(92_000)
    await expect(page.getByRole('heading', { level: 1, name: 'O tempo acabou' })).toBeVisible()
    expect(await partidas(page)).toEqual([])
  })

  test('teclas de 1 a 6, e o foco segue nos livros que restam', async ({ page }) => {
    await abrir(page, /Sem relógio/)
    const naTela = await nomes(page)
    const certos = await naOrdem(page)
    await page.keyboard.press(String(naTela.indexOf(certos[0]) + 1))
    await expect(page.getByText(`Qual vem depois de ${certos[0]}?`)).toBeVisible()
    await opcao(page, certos[1]).press('Enter')
    await expect(page.getByText(`Qual vem depois de ${certos[1]}?`)).toBeVisible()
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.livro)).toBeTruthy()
    for (const n of certos.slice(2)) await page.keyboard.press(String(naTela.indexOf(n) + 1))
    await expect.poll(async () => (await opcoes(page).count()) && (await naOrdem(page))[0]).not.toBe(certos[0])
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })
})

test.describe('versículo embaralhado', () => {
  const IDS = ['gen-1-1', 'mat-5-9', 'pro-4-23', 'mrk-4-39', 'jhn-3-16']
  const virada = (id: string) => partes(id).map((_, i, l) => l.length - 1 - i)
  const partida = (vez = 0, respostas: string[] = [], ids = IDS) => ({ ids, ordem: virada(ids[vez]), postos: [], firmes: 0, conferiu: false, tentou: false, respostas, vez, em: Date.parse('2026-12-22T12:00:00Z') })
  const banco = (page: Page) => page.getByRole('group', { name: 'Pedaços do versículo' }).getByRole('button')
  const linha = (page: Page) => page.getByRole('list', { name: 'Linha do versículo' }).getByRole('listitem')
  const conferir = (page: Page) => page.getByRole('button', { name: 'Conferir' })
  async function montar(page: Page, l: readonly string[]) {
    // O teclado não tem a trava contra o toque repetido no mesmo lugar.
    for (const t of l) await page.getByRole('group', { name: 'Pedaços do versículo' }).getByRole('button', { name: t, exact: true }).press('Enter')
  }
  async function abrir(page: Page) {
    await page.goto('/embaralhado')
    await expect(conferir(page)).toBeVisible({ timeout: 25_000 })
  }

  test('a partida inteira: 5 versículos, a referência só depois, e uma gravação só', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida())
    await abrir(page)
    for (const [i, id] of IDS.entries()) {
      const p = partes(id)
      await expect(banco(page)).toHaveCount(p.length)
      expect([...(await banco(page).allTextContents())].sort()).toEqual([...p].sort())
      await expect(page.getByText(nome(item(id).ref))).toHaveCount(0)
      await expect(conferir(page)).toBeDisabled()
      await montar(page, p)
      await expect(linha(page)).toHaveText(p)
      await expect(conferir(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('blockquote')).toHaveText(textoDo(item(id)))
      await expect(page.getByText(nome(item(id).ref), { exact: true })).toBeVisible()
      await expect(page.getByRole('group', { name: 'Resposta' })).toBeFocused()
      if (i < 4) {
        await page.getByRole('button', { name: 'Próximo' }).press('Enter')
        await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
      }
    }
    // Guardada na última resposta: quem sai daqui para ler não perde os pontos.
    await expect.poll(() => partidas(page)).toMatchObject([{ jogo: 'embaralhado', pontos: 70, certas: 5, total: 5 }])
    await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
    await expect(page).toHaveURL(/\/ler\?.*de=embaralhado/)
    await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Você montou 5 de 5' })).toBeVisible()
    await page.reload()
    await expect(page.getByText('Você ganhou 70 pontos.')).toBeVisible()
    expect(await partidas(page)).toHaveLength(1)
    expect((await tabela(page, 'vistos')).map((v) => v.item).sort()).toEqual(IDS.map((id) => `embaralhado/${id}`).sort())
    await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
    await expect(page).toHaveURL(/\/jogar$/)
    await page.getByRole('region', { name: 'Versículos' }).getByRole('link', { name: 'Versículo embaralhado' }).click()
    await expect(page.getByText('0 pontos')).toBeVisible()
  })

  test('não deu: mantém o começo certo, devolve o resto, e depois vale metade', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida(4, ['primeira', 'primeira', 'primeira', 'primeira']))
    await abrir(page)
    const p = partes('jhn-3-16')
    const trocado = [...p.slice(0, 3), p[4], p[3], ...p.slice(5)]
    await montar(page, trocado)
    await conferir(page).click()
    await expect(page.getByText('Ainda não. Os 3 primeiros já estão certos. Continue daí.')).toBeVisible()
    await expect(linha(page)).toHaveText(p.slice(0, 3))
    await expect(banco(page)).toHaveCount(p.length - 3)
    // Tocar em um pedaço da linha o devolve.
    await page.getByRole('button', { name: `Tirar: ${p[2]}` }).press('Enter')
    await expect(linha(page)).toHaveText(p.slice(0, 2))
    await expect(page.getByRole('button', { name: p[2], exact: true })).toBeFocused()
    // Recarregar não devolve o "de primeira".
    await page.reload()
    await expect(linha(page)).toHaveText(p.slice(0, 2))
    await montar(page, p.slice(2))
    await conferir(page).click()
    await expect(page.getByText('Isso! Agora está na ordem.')).toBeVisible()
    await expect.poll(() => partidas(page)).toMatchObject([{ pontos: 10 + 10 + 15 + 15 + 10, certas: 5 }])
  })

  test('ver o versículo: sem pontos, e ele fica para reler', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida(4, ['primeira', 'depois', 'viu', 'viu']))
    await abrir(page)
    await expect(page.getByRole('button', { name: 'Ver o versículo' })).toHaveCount(0)
    await montar(page, [...partes('jhn-3-16')].reverse())
    await conferir(page).click()
    await expect(page.getByText('Ainda não. Tente outro começo.')).toBeVisible()
    await expect(linha(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Ver o versículo' }).click()
    await expect(page.getByRole('blockquote')).toHaveText(textoDo(item('jhn-3-16')))
    await expect.poll(() => partidas(page)).toMatchObject([{ pontos: 15, certas: 2, total: 5 }])
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('link', { name: /^Ler / })).toHaveText(IDS.slice(1).map((id) => `Ler ${nome(item(id).ref)}`))
    await expect(page.getByText(textoDo(item('mat-5-9')))).toBeVisible()
  })

  test('outra ordem que também vale é aceita', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida(2, ['primeira', 'primeira']))
    await abrir(page)
    const p = partes('pro-4-23')
    await montar(page, item('pro-4-23').tambem![0].map((i) => p[i]))
    await conferir(page).click()
    await expect(page.getByText(/A sua ordem também vale/)).toBeVisible()
    await expect(page.getByRole('blockquote')).toHaveText(textoDo(item('pro-4-23')))
  })

  test('os pedaços ficam logo abaixo da linha, e não andam enquanto a pessoa monta', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida())
    await abrir(page)
    const p = partes('gen-1-1')
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      await page.setViewportSize({ width, height })
      const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!
      const primeiro = (await banco(page).first().boundingBox())!
      expect(primeiro.y - titulo.y - titulo.height, `${width}`).toBeLessThan(230)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    // A tela se acomoda à largura nova no quadro seguinte. O que não pode andar é depois disso.
    await page.waitForTimeout(150)
    const ultimo = page.getByRole('button', { name: p[3], exact: true })
    const antes = await ultimo.boundingBox()
    await montar(page, p.slice(0, 3))
    await page.waitForTimeout(400)
    expect(await ultimo.boundingBox()).toEqual(antes)
  })

  test('o versículo mais comprido começa inteiro na tela, com os botões', async ({ page }) => {
    const id = [...ITENS].sort((a, b) => textoDo(b).length - textoDo(a).length)[0].id
    await comPartida(page, 'embaralhado', partida(0, [], [id, ...IDS.filter((x) => x !== id)].slice(0, 5)))
    await abrir(page)
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
    // Montado, a linha cresce o que for preciso, e nada passa por cima de nada.
    await montar(page, partes(id))
    const fim = (await linha(page).last().boundingBox())!
    expect(fim.y + fim.height).toBeLessThan((await page.getByRole('group', { name: 'Pedaços do versículo' }).boundingBox())!.y + 24)
  })

  test('sem o livro no aparelho e sem internet: explica e tenta de novo', async ({ page }) => {
    await comPartida(page, 'embaralhado', partida())
    await page.route(livrosDa(), (r) => r.abort())
    await page.goto('/embaralhado')
    await expect(page.getByText(/ainda não está no aparelho/)).toBeVisible({ timeout: 25_000 })
    await page.unroute(livrosDa())
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(banco(page)).toHaveCount(4)
  })

  test('os mais compridos cabem em 320 px, com o alvo de 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    for (const id of [...ITENS].sort((a, b) => Math.max(...partes(b.id).map((x) => x.length)) - Math.max(...partes(a.id).map((x) => x.length))).slice(0, 6).map((e) => e.id)) {
      await page.goto('/sobre')
      await page.evaluate((p) => sessionStorage.setItem('graoagrao.embaralhado', p), JSON.stringify(partida(0, [], [id, ...IDS.filter((x) => x !== id).slice(0, 4)])))
      await abrir(page)
      await semRolarParaOLado(page)
      await montar(page, partes(id))
      await expect(linha(page)).toHaveCount(partes(id).length)
      await semRolarParaOLado(page)
      for (const b of await linha(page).getByRole('button').all()) {
        const r = (await b.boundingBox())!
        // O navegador devolve 43,99998 para 44.
        expect(Math.round(r.height * 100) / 100).toBeGreaterThanOrEqual(44)
        expect(r.x + r.width).toBeLessThanOrEqual(320)
      }
      expect(await naVista(conferir(page))).toBe(true)
    }
  })
})

for (const tema of ['claro', 'escuro'])
  test(`acesso no tema ${tema}, nas telas de cada jogo`, async ({ page }) => {
    test.setTimeout(90_000)
    await noTema(page, tema)
    await page.goto('/linha-do-tempo')
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible({ timeout: 25_000 })
    await semFalhaDeAcesso(page)
    await page.getByRole('button', { name: 'Começar' }).click()
    await page.getByRole('button', { name: 'Conferir ordem' }).click()
    await semFalhaDeAcesso(page)
    await page.getByRole('button', { name: 'Ver a ordem' }).click()
    await semFalhaDeAcesso(page)
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await semFalhaDeAcesso(page)

    await page.goto('/ordem-dos-livros')
    await expect(page.getByRole('button', { name: /Sem relógio/ })).toBeVisible({ timeout: 25_000 })
    await semFalhaDeAcesso(page)
    await page.getByRole('button', { name: /Contra o tempo/ }).click()
    for (let i = 0; i < 9; i++) await page.keyboard.press(String((i % 6) + 1))
    await semFalhaDeAcesso(page)

    await page.goto('/embaralhado')
    await expect(page.getByRole('button', { name: 'Conferir' })).toBeVisible({ timeout: 25_000 })
    const banco = page.getByRole('group', { name: 'Pedaços do versículo' }).getByRole('button')
    await banco.first().press('Enter')
    await semFalhaDeAcesso(page)
    while (await banco.count()) await banco.first().press('Enter')
    await page.getByRole('button', { name: 'Conferir' }).click()
    await page.getByRole('button', { name: 'Ver o versículo' }).click()
    await semFalhaDeAcesso(page)
  })

test('nenhuma das telas rola para o lado em 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/linha-do-tempo')
  for (const h of HISTORIAS) {
    // A sorteada não está na lista.
    const naLista = page.getByRole('button', { name: new RegExp(`^${h.titulo}`) })
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible({ timeout: 25_000 })
    await ((await naLista.count()) ? naLista : page.getByRole('button', { name: 'Começar' })).click()
    await expect(page.getByRole('button', { name: 'Conferir ordem' })).toBeVisible()
    await semRolarParaOLado(page)
    await page.evaluate(() => sessionStorage.removeItem('graoagrao.linha'))
    await page.reload()
  }
  await page.goto('/ordem-dos-livros')
  await page.getByRole('button', { name: /Sem relógio/ }).click({ timeout: 25_000 })
  for (let i = 0; i < 18; i++) await page.keyboard.press(String((i % 6) + 1))
  await semRolarParaOLado(page)
})

// O resultado foi a primeira coisa a aparecer: a pessoa recarregou, ou voltou da leitura.
const comeco = TRECHOS_DE_LIVROS.map((t) => t.id)
const grupo = { parte: 'evangelhos', livros: ['MAT', 'MRK', 'LUK', 'JHN', 'ACT'], opcoes: ['ACT', 'JHN', 'LUK', 'MRK', 'MAT'], postos: 5, engano: false }
for (const [rota, jogo, chave, p] of [
  ['linha-do-tempo', 'Linha do tempo', 'linha', { id: 'jose', ordem: [0, 1, 2, 3, 4, 5, 6], primeira: [6, 5, 4, 3, 2, 1, 0], conferida: [6, 5, 4, 3, 2, 1, 0], fim: 'viu', resultado: true, em: 1 }],
  ['ordem-dos-livros', 'Ordem dos livros', 'livros', { modo: 'livre', fila: comeco, grupos: [grupo], resta: 90_000, fim: true, em: 1 }],
  ['embaralhado', 'Versículo embaralhado', 'embaralhado', { ids: ITENS.slice(0, 5).map((e) => e.id), ordem: ITENS[4].cortes.concat(0).map((_, i) => i), postos: [], firmes: 0, conferiu: false, tentou: false, respostas: Array(5).fill('viu'), vez: 4, fim: true, em: 1 }],
] as const) {
  test(`${rota}: jogar outra a partir do resultado reaberto leva o foco ao título novo`, async ({ page }) => {
    await comPartida(page, chave, p)
    await page.goto(`/${rota}`)
    const h1 = page.getByRole('heading', { level: 1 })
    await expect(h1).toBeFocused({ timeout: 25_000 })
    const antes = await h1.textContent()
    await page.getByRole('button', { name: /^Jogar/ }).click()
    await expect(h1).not.toHaveText(antes!)
    await expect(h1).toBeFocused()
  })

  test(`${rota}: com o voltar do aparelho no resultado, o jogo abre outra partida`, async ({ page }) => {
    await comPartida(page, chave, p)
    await page.goto('/jogar')
    const abrir = page.getByRole('link', { name: jogo }).last() // o da lista: depois de jogar, há outro em Jogar de novo
    await abrir.click({ timeout: 25_000 })
    await expect(page.getByRole('link', { name: 'Escolher outro jogo' })).toBeVisible({ timeout: 25_000 })
    const antes = await page.getByRole('heading', { level: 1 }).textContent()
    await page.goBack()
    await expect(page).toHaveURL(/\/jogar$/)
    await abrir.click()
    await expect(page).toHaveURL(new RegExp(`/${rota}$`))
    await expect(page.getByRole('link', { name: 'Sair do jogo' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(antes!)
    await expect(page.getByRole('link', { name: 'Escolher outro jogo' })).toHaveCount(0)
  })

  if ('resultado' in p || 'respostas' in p)
    test(`${rota}: acabou, e a pessoa volta antes de ver o resultado: na próxima, outra partida`, async ({ page }) => {
      await comPartida(page, chave, { ...p, resultado: false, ...(chave === 'embaralhado' && { fim: false }) })
      await page.goto('/jogar')
      const abrir = page.getByRole('link', { name: jogo }).last() // o da lista: depois de jogar, há outro em Jogar de novo
      await abrir.click({ timeout: 25_000 })
      await expect(page.getByRole('button', { name: 'Ver resultado' })).toBeVisible({ timeout: 25_000 })
      await page.goBack()
      await expect(page).toHaveURL(/\/jogar$/)
      await abrir.click()
      await expect(page.getByRole('button', { name: /^(Começar|Conferir)$/ })).toBeVisible()
    })

  test(`${rota}: pelo teclado, o jogo abre com o foco no título`, async ({ page }) => {
    await page.goto('/jogar')
    await page.getByRole('link', { name: jogo }).press('Enter', { timeout: 25_000 })
    await expect(page).toHaveURL(new RegExp(`/${rota}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test(`${rota}: no fim, o tecido ocupa o lugar que sobra`, async ({ page }) => {
    await comPartida(page, chave, chave === 'linha' ? { ...p, primeira: p.ordem } : chave === 'embaralhado' ? { ...p, respostas: Array(5).fill('primeira') } : p)
    await page.goto(`/${rota}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused({ timeout: 25_000 })
    expect((await page.getByRole('heading', { level: 1 }).boundingBox())!.y).toBeGreaterThan(300)
  })
}

for (const [jogo, chave, p, acabar, acabou, outra] of [
  ['Linha do tempo', 'linha', { id: 'jose', ordem: [0, 1, 2, 3, 4, 5, 6], em: 1 }, 'Conferir ordem', 'Ver resultado', 'Começar'],
  ['Ordem dos livros', 'livros', { modo: 'livre', fila: comeco, grupos: [...Array(4).fill(grupo), { ...grupo, postos: 4 }], resta: 90_000, em: 1 }, 'Atos', 'Jogar de novo', /Sem relógio/],
  ['Versículo embaralhado', 'embaralhado', { ids: ITENS.slice(0, 5).map((e) => e.id), ordem: ITENS[4].cortes.concat(0).map((_, i) => i), postos: [], firmes: 0, conferiu: true, tentou: true, respostas: Array(4).fill('viu'), vez: 4, em: 1 }, 'Ver o versículo', 'Ver resultado', 'Conferir'],
] as const)
  test(`${jogo}: em aparelho lento, sair antes de a partida ser guardada também abre outra`, async ({ page }) => {
    await bancoLento(page)
    await comPartida(page, chave, p)
    await page.goto('/jogar')
    const abrir = page.getByRole('link', { name: jogo }).last() // o da lista: depois de jogar, há outro em Jogar de novo
    await abrir.click({ timeout: 25_000 })
    await page.getByRole('button', { name: acabar }).click({ timeout: 25_000 })
    await expect(page.getByRole('button', { name: acabou })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/jogar$/)
    await page.waitForTimeout(1500)
    await abrir.click()
    await expect(page.getByRole('button', { name: outra })).toBeVisible()
    await expect(page.getByRole('button', { name: acabou })).toHaveCount(0)
  })

// 195 é a tela de 390 com a letra a 200%.
test('com a letra a 200%, os três jogos continuam jogáveis', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 })
  /** Rolando até ele, dá para tocar: nada preso na tela fica por cima. */
  const alcanca = async (l: Locator) => {
    await l.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    expect(await naVista(l)).toBe(true)
  }
  await page.goto('/linha-do-tempo')
  await page.getByRole('button', { name: 'Começar' }).click({ timeout: 25_000 })
  for (const b of await page.getByRole('button', { name: /^(Subir|Descer)/ }).all()) await alcanca(b)
  await alcanca(page.getByRole('button', { name: 'Conferir ordem' }))
  await page.getByRole('button', { name: 'Conferir ordem' }).click()
  await alcanca(page.getByRole('button', { name: 'Ver a ordem' }))
  await semRolarParaOLado(page)
  expect(await quebradas(page)).toEqual([])

  await page.goto('/ordem-dos-livros')
  await page.getByRole('button', { name: /Sem relógio/ }).click({ timeout: 25_000 })
  await semRolarParaOLado(page)
  for (const l of await page.getByRole('list', { name: 'Estante' }).getByRole('listitem').all()) {
    const r = (await l.boundingBox())!
    expect(r.x + r.width).toBeLessThanOrEqual(195)
  }
  for (const b of await page.getByRole('group', { name: 'Livros para pôr na estante' }).getByRole('button').all()) await alcanca(b)

  await page.goto('/embaralhado')
  await expect(page.getByRole('button', { name: 'Conferir' })).toBeVisible({ timeout: 25_000 })
  for (const b of await page.getByRole('group', { name: 'Pedaços do versículo' }).getByRole('button').all()) await alcanca(b)
  await alcanca(page.getByRole('button', { name: 'Conferir' }))
  await semRolarParaOLado(page)
  expect(await quebradas(page)).toEqual([])
})
