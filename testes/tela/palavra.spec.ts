import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { diaCorrido } from '../../src/nucleo/calendario'
import { naGrade, type PalavraDoDia } from '../../src/nucleo/jogos'
import { conferir, doDia, letrasConhecidas } from '../../src/nucleo/palavra'
import { normalizar } from '../../src/nucleo/texto'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { palavrasInteiras, semSobraDeLado } from './palavras'
import { versiculo } from './texto'

const PALAVRAS = JSON.parse(readFileSync('conteudo/jogos/palavras.json', 'utf8')) as PalavraDoDia[]
const ACEITAS = JSON.parse(readFileSync('src/conteudo/palavras-aceitas.json', 'utf8')) as string[]
const CHAVE = 'graoagrao.palavra'
const MANHA = '2026-12-22T09:00:00-03:00'
/** A palavra de um dia, na data escrita: o computador do teste pode estar em outro fuso. */
const doDiaEm = (data: string) => doDia(PALAVRAS, diaCorrido(new Date(`${data.slice(0, 10)}T12:00:00`)))[0]
const HOJE = doDiaEm(MANHA)
const CERTA = naGrade(HOJE.palavra)
/** Palavras aceitas que não são a certa, sempre as mesmas. */
const ERRADAS = ACEITAS.filter((_, i) => i % 97 === 11).filter((x) => x !== CERTA)

const tecla = (page: Page, x: string) => page.getByRole('group', { name: 'Teclado' }).getByRole('button', { name: new RegExp(`^${x}(,|$)`) })
const botao = (page: Page) => page.getByRole('button', { name: 'Conferir' })
const linhas = (page: Page) => page.getByRole('list', { name: 'Tentativas' }).getByRole('listitem')
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const falou = (page: Page) => page.getByRole('main').getByRole('status').last()
const respiro = (page: Page) => page.waitForTimeout(400)

async function abrir(page: Page, quando: string | null = MANHA) {
  if (quando) await page.clock.setFixedTime(new Date(quando))
  await page.goto('/palavra-do-dia')
  await expect(tecla(page, 'Q').or(page.getByRole('button', { name: 'Mais uma palavra' }))).toBeVisible({ timeout: 25_000 })
}
/** Escreve pela tela e confere. */
async function tentar(page: Page, palavra: string) {
  for (const x of palavra) await tecla(page, x).click()
  await respiro(page)
  await botao(page).click()
}
async function verResultado(page: Page) {
  await respiro(page)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
}
const nomes = { certa: 'no lugar certo', perto: 'em outro lugar', fora: 'fora da palavra' }
const porEscrito = (t: string, p: string) => conferir(t, p).map((c, i) => `${t[i]} ${nomes[c]}`).join(', ')

const partidas = (page: Page) =>
  page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const r = pedido.result.transaction('partidas').objectStore('partidas').getAll()
    await new Promise((ok) => (r.onsuccess = ok))
    pedido.result.close()
    // As missões do dia entram na mesma tabela e têm os próprios testes.
    return (r.result as { jogo: string; modo: string; dia: number; pontos: number; certas: number; total: number }[]).filter((x) => x.jogo !== 'missao')
  })
const semear = (page: Page, tentativas: string[], mais: object = {}) =>
  page.addInitScript(
    ([k, v]) => {
      if (sessionStorage.getItem('semeado')) return
      sessionStorage.setItem('semeado', '1')
      localStorage.setItem(k, v)
    },
    [CHAVE, JSON.stringify({ modo: 'dia', em: Date.parse(MANHA), ...HOJE, tentativas, letras: '', vista: false, ...mais })] as const,
  )
const calmo = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' })

test('do primeiro erro à palavra: os estados em texto, os pontos, o versículo e uma vez por dia', async ({ page }) => {
  await calmo(page)
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Palavra do dia' })).toBeFocused()
  await expect(page.getByText('terça-feira, 22 de dezembro')).toBeVisible()
  await expect(page.getByText('Vale 40 pontos')).toBeVisible()
  await tentar(page, ERRADAS[0])
  await expect(linhas(page)).toHaveText([new RegExp(`^${porEscrito(ERRADAS[0], CERTA)}`)])
  await expect(falou(page)).toContainText(porEscrito(ERRADAS[0], CERTA))
  await expect(falou(page)).toContainText('Faltam 5 tentativas.')
  await expect(page.getByText('Vale 35 pontos')).toBeVisible()
  const casa = letrasConhecidas([ERRADAS[0]], CERTA).get(ERRADAS[0][0])!
  await expect(tecla(page, ERRADAS[0][0])).toHaveAccessibleName(new RegExp(nomes[casa]))

  await tentar(page, CERTA)
  await expect(resposta(page)).toContainText(`Isso! A palavra é ${HOJE.palavra}. Ela está em ${nomeTrecho(lerTrecho(HOJE.ref)!)}`)
  await expect(resposta(page)).toBeFocused()
  // Escrita sem acento, ela aparece com os acentos dela.
  expect((await page.locator('[data-certa="true"] [data-casa] b').allInnerTexts()).join('').toLocaleLowerCase('pt-BR')).toBe(HOJE.palavra.toLocaleLowerCase('pt-BR'))
  // Já valeu, antes de ver o resultado.
  await expect.poll(async () => (await partidas(page)).map(({ jogo, modo, pontos, certas, total, dia }) => ({ jogo, modo, pontos, certas, total, dia }))).toEqual([{ jogo: 'palavra', modo: 'dia', pontos: 35, certas: 1, total: 1, dia: diaCorrido(new Date('2026-12-22T12:00:00')) }])
  await verResultado(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^${HOJE.palavra}$`, 'i'))
  await expect(page.getByText('Você descobriu a palavra do dia em 2 de 6 tentativas e ganhou 35 pontos.')).toBeVisible()
  await expect(page.getByText('Amanhã tem outra palavra.')).toBeVisible()
  const { l, c, vs } = lerTrecho(HOJE.ref)!
  await expect(page.locator('blockquote')).toHaveText(versiculo(l, c, vs[0]))
  expect(normalizar((await page.locator('blockquote mark').first().textContent())!)).toBe(normalizar(HOJE.palavra))

  // Ir ler e voltar, recarregar e abrir de novo: o mesmo resultado, uma partida só.
  await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByRole('button', { name: 'Compartilhar resultado' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Compartilhar resultado' })).toBeVisible()
  await page.goto('/jogar')
  await page.goto('/palavra-do-dia')
  await expect(page.getByText(/em 2 de 6 tentativas/)).toBeVisible()
  await expect(tecla(page, 'Q')).toHaveCount(0)
  expect(await partidas(page)).toHaveLength(1)
})

test('palavra curta, desconhecida ou repetida: diz o que houve e não gasta tentativa', async ({ page }) => {
  await abrir(page)
  await tentar(page, 'PED')
  await expect(page.getByText('Escreva uma palavra de 5 letras.').first()).toBeVisible()
  for (let i = 0; i < 3; i++) await tecla(page, 'Apagar').click()
  await tentar(page, 'XQZWK')
  await expect(page.getByText('Essa palavra não está na lista.').first()).toBeVisible()
  await expect(falou(page)).toHaveText('Essa palavra não está na lista.')
  await expect(linhas(page)).toHaveCount(0)
  await expect(page.getByText('Vale 40 pontos')).toBeVisible()
  for (let i = 0; i < 5; i++) await tecla(page, 'Apagar').click()
  await tentar(page, ERRADAS[0])
  await expect(linhas(page)).toHaveCount(1)
  await tentar(page, ERRADAS[0])
  await expect(falou(page)).toHaveText('Essa você já tentou.')
  await expect(linhas(page)).toHaveCount(1)
})

test('toque duplo em Conferir conta um só, e letra dobrada se escreve com dois toques', async ({ page }) => {
  await abrir(page)
  const dobrada = ACEITAS.find((x) => /(.)\1/.test(x) && x !== CERTA)!
  for (const x of dobrada) await tecla(page, x).click({ delay: 0 })
  await respiro(page)
  await botao(page).dblclick()
  await expect(linhas(page)).toHaveText([new RegExp(`^${porEscrito(dobrada, CERTA)}`)])
  await expect(falou(page)).toContainText('Faltam 5 tentativas.')
})

test('com o teclado de verdade: acento e cedilha viram a letra, e Enter confere e segue', async ({ page }) => {
  await calmo(page)
  await abrir(page)
  // Um toque em uma tecla da tela não prende o Enter nela.
  await tecla(page, 'A').click()
  await page.keyboard.press('Backspace')
  for (const x of ERRADAS[1].toLowerCase()) await page.keyboard.press(x)
  await page.keyboard.press('Enter')
  await expect(linhas(page)).toHaveText([new RegExp(`^${porEscrito(ERRADAS[1], CERTA)}`)])
  for (const key of ['Ç', 'ã']) await page.evaluate((key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })), key)
  await expect(falou(page)).toHaveText('C A')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  for (const x of CERTA) await page.keyboard.press(x)
  await page.keyboard.press('Enter')
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Compartilhar resultado' })).toBeVisible()
})

test('sem descobrir nas 6: mostra a palavra, sem tom de derrota', async ({ page }) => {
  await calmo(page)
  await semear(page, ERRADAS.slice(0, 5))
  await abrir(page)
  await expect(page.getByText('Vale 15 pontos')).toBeVisible()
  await tentar(page, ERRADAS[5])
  await expect(resposta(page)).toContainText(`A palavra era ${HOJE.palavra}.`)
  await expect.poll(async () => (await partidas(page)).map(({ modo, pontos, certas }) => ({ modo, pontos, certas }))).toEqual([{ modo: 'dia', pontos: 0, certas: 0 }])
  await verResultado(page)
  await expect(page.getByText('Esta era a palavra de hoje. Veja onde ela aparece na Bíblia.')).toBeVisible()
  expect(await page.getByRole('main').innerText()).not.toMatch(/perdeu|errou|falhou|derrota|infelizmente|que pena|\b0 pontos/i)
})

test('compartilhar manda os quadradinhos, sem a palavra; onde não dá, copia', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { mandou: string[] }
    w.mandou = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (x: ShareData) => void w.mandou.push(x.text!) })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x: string) => void w.mandou.push(x) } })
  })
  await semear(page, [ERRADAS[0], ERRADAS[1], CERTA], { vista: true })
  await abrir(page)
  await page.getByRole('button', { name: 'Compartilhar resultado' }).click()
  const mandou = () => page.evaluate(() => (window as unknown as { mandou: string[] }).mandou)
  await expect.poll(mandou).toHaveLength(1)
  const [texto] = await mandou()
  expect(texto).toContain('Palavra do dia, 22 de dezembro')
  expect(texto).toContain('Descobri em 3 de 6 tentativas.')
  expect(texto).toContain('🟨🟨🟨🟨🟨')
  expect(texto).toContain('/palavra-do-dia')
  for (const x of [CERTA, ERRADAS[0], ERRADAS[1]]) expect(naGrade(texto)).not.toContain(x)
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await respiro(page)
  await page.getByRole('button', { name: 'Compartilhar resultado' }).click()
  await expect(page.getByText('Resultado copiado. É só colar na conversa.')).toBeVisible()
  expect((await mandou())[1]).toBe(texto)
})

test('fechar o app no meio e abrir de novo continua de onde estava', async ({ page, context }) => {
  await abrir(page)
  await tentar(page, ERRADAS[0])
  await expect(linhas(page)).toHaveCount(1)
  await tecla(page, 'P').click()
  await page.close()
  const outra = await context.newPage()
  await abrir(outra)
  await expect(linhas(outra)).toHaveText([new RegExp(`^${porEscrito(ERRADAS[0], CERTA)}`)])
  await expect(outra.locator('[data-vez="true"]')).toHaveText('P')
})

test('virar a meia-noite no meio não troca a palavra, e a de hoje fica à espera', async ({ page }) => {
  await calmo(page)
  await abrir(page, '2026-12-22T23:58:00-03:00')
  await tentar(page, ERRADAS[0])
  await expect(linhas(page)).toHaveCount(1)
  await page.clock.setFixedTime(new Date('2026-12-23T00:04:00-03:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('terça-feira, 22 de dezembro')).toBeVisible()
  await expect(linhas(page)).toHaveCount(1)
  await page.reload()
  await expect(linhas(page)).toHaveCount(1)
  await tentar(page, CERTA)
  await verResultado(page)
  await expect(page.getByText('Já tem palavra nova para hoje.')).toBeVisible()
  await expect.poll(async () => (await partidas(page)).map((x) => x.dia)).toEqual([diaCorrido(new Date('2026-12-22T12:00:00'))])
  await respiro(page)
  await page.getByRole('button', { name: 'Palavra de hoje' }).click()
  await expect(page.getByText('quarta-feira, 23 de dezembro')).toBeVisible()
  await expect(linhas(page)).toHaveCount(0)
  await tentar(page, naGrade(doDiaEm('2026-12-23').palavra))
  await expect(resposta(page)).toContainText('Isso!')
})

test('a que ficou no meio ontem dá lugar à de hoje; sem nenhuma letra, a virada do dia já troca', async ({ page }) => {
  await semear(page, [ERRADAS[0]])
  await abrir(page, '2026-12-23T08:00:00-03:00')
  await expect(page.getByText('quarta-feira, 23 de dezembro')).toBeVisible()
  await expect(linhas(page)).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-24T08:00:00-03:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('quinta-feira, 24 de dezembro')).toBeVisible()
})

test('mais uma palavra: vale 10, não repete a do dia e sobrevive à leitura', async ({ page }) => {
  await calmo(page)
  await semear(page, [CERTA], { vista: true })
  await abrir(page)
  await expect.poll(async () => (await partidas(page)).length).toBe(1)
  await page.getByRole('button', { name: 'Mais uma palavra' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mais uma palavra' })).toBeFocused()
  await expect(page.getByText('Vale 10 pontos')).toBeVisible()
  await tentar(page, ERRADAS[2])
  await page.reload()
  await expect(linhas(page)).toHaveCount(1)
  const treino = await page.evaluate((k) => JSON.parse(sessionStorage.getItem(`${k}.treino`)!) as PalavraDoDia, CHAVE)
  expect(treino.palavra).not.toBe(HOJE.palavra)
  await tentar(page, naGrade(treino.palavra))
  await verResultado(page)
  await expect(page.getByText('Você descobriu em 2 de 6 tentativas e ganhou 10 pontos.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Compartilhar resultado' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByText(/ganhou 10 pontos/)).toBeVisible()
  expect((await partidas(page)).map(({ modo, pontos }) => ({ modo, pontos }))).toEqual([
    { modo: 'dia', pontos: 40 },
    { modo: 'treino', pontos: 10 },
  ])
  // Quem sai para outra tela volta ao resultado do dia.
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'O que vamos jogar hoje?' })).toBeVisible()
  // A tela é largada um instante depois de a outra aparecer.
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(`${k}.treino`), CHAVE)).toBeNull()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Compartilhar resultado' })).toBeVisible()
})

test('feita em outro aparelho e trazida por backup: mostra o resultado, sem refazer', async ({ page }) => {
  await semear(page, [CERTA], { vista: true })
  await abrir(page)
  await expect.poll(async () => (await partidas(page)).length).toBe(1)
  await page.evaluate((k) => localStorage.removeItem(k), CHAVE)
  await page.reload()
  await expect(page.getByText('Você descobriu a palavra do dia em 1 de 6 tentativas e ganhou 40 pontos.')).toBeVisible()
  await expect(tecla(page, 'Q')).toHaveCount(0)
})

test('o cartão da tela Jogar: por fazer, no meio e feita, sem contar a palavra antes', async ({ page }) => {
  await calmo(page)
  await page.clock.setFixedTime(new Date(MANHA))
  await page.goto('/jogar')
  const cartao = page.getByRole('region', { name: 'Palavra do dia' })
  await expect(cartao.getByRole('link', { name: 'Começar' })).toBeVisible({ timeout: 25_000 })
  await cartao.getByRole('link', { name: 'Começar' }).click()
  await tentar(page, ERRADAS[0])
  await expect(linhas(page)).toHaveCount(1)
  await page.goto('/jogar')
  await expect(cartao).toContainText('Você já fez 1 de 6 tentativas.')
  expect(naGrade(await cartao.innerText())).not.toContain(CERTA)
  await cartao.getByRole('link', { name: 'Continuar' }).click()
  await tentar(page, CERTA)
  await expect(resposta(page)).toBeVisible()
  await page.goto('/jogar')
  await expect(cartao).toContainText('Descoberta hoje, em 2 de 6 tentativas. Amanhã tem outra.')
  await cartao.getByRole('link', { name: 'Ver a palavra do dia' }).click()
  await expect(page.getByRole('button', { name: 'Ver resultado' }).or(page.getByRole('button', { name: 'Compartilhar resultado' }))).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00-03:00'))
  await page.goto('/jogar')
  await expect(cartao.getByRole('link', { name: 'Começar' })).toBeVisible()
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  await calmo(page)
  await page.addInitScript(() => {
    const nao = () => {
      throw new DOMException('bloqueado', 'SecurityError')
    }
    IDBFactory.prototype.open = nao
    Storage.prototype.setItem = nao
  })
  await abrir(page)
  await tentar(page, CERTA)
  await verResultado(page)
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('o que ficou estragado no aparelho não trava a tela', async ({ page }) => {
  await semear(page, ['pedra'], { letras: 7 })
  await abrir(page)
  await expect(linhas(page)).toHaveCount(0)
})

for (const [width, height] of [[390, 844], [375, 667], [320, 568], [844, 390], [1280, 800]] as const)
  test(`cabe inteira em ${width}x${height}, com teclas altas, e nada anda ao conferir`, async ({ page }) => {
    await calmo(page)
    await page.setViewportSize({ width, height })
    await semear(page, ERRADAS.slice(0, 2))
    await abrir(page)
    await palavrasInteiras(page)
    // Tabuleiro, teclado e Conferir na mesma tela, sem rolar.
    expect((await botao(page).boundingBox())!.y + (await botao(page).boundingBox())!.height).toBeLessThanOrEqual(height + 1)
    for (const x of ['Q', 'M', 'Apagar']) {
      const b = (await tecla(page, x).boundingBox())!
      expect(b.height, x).toBeGreaterThanOrEqual(44)
      expect(b.width, x).toBeGreaterThanOrEqual(28)
    }
    const antes = await botao(page).boundingBox()
    await tentar(page, 'XQZWK')
    await expect(falou(page)).toHaveText('Essa palavra não está na lista.')
    expect(await botao(page).boundingBox()).toEqual(antes)
    await palavrasInteiras(page)
    for (let i = 0; i < 5; i++) await tecla(page, 'Apagar').click()
    await tentar(page, CERTA)
    const seguir = page.getByRole('button', { name: 'Ver resultado' })
    await expect(seguir).toBeInViewport({ ratio: 0.99 })
    await expect(page.locator('[data-certa="true"]')).toBeInViewport({ ratio: 0.99 })
    await palavrasInteiras(page)
    await verResultado(page)
    await expect(page.locator('blockquote')).toBeVisible()
    await palavrasInteiras(page)
  })

test('com a letra a 200%, nada sai da tela', async ({ page }) => {
  await calmo(page)
  await page.setViewportSize({ width: 195, height: 422 })
  await semear(page, ERRADAS.slice(0, 2), { letras: 'XQZWK' })
  await abrir(page)
  await botao(page).click()
  await palavrasInteiras(page)
  for (let i = 0; i < 5; i++) await tecla(page, 'Apagar').click()
  await tentar(page, CERTA)
  await verResultado(page)
  await expect(page.locator('blockquote')).toBeVisible()
  await semSobraDeLado(page)
})

test('os três estados se distinguem sem cor: sinal, forma e letra riscada', async ({ page }) => {
  await semear(page, ERRADAS.slice(0, 5))
  await abrir(page)
  const jeitos = await page.locator('[data-casa]:has(> b:not(:empty))').evaluateAll((l) =>
    l.map((e) => {
      const s = getComputedStyle(e)
      return { casa: (e as HTMLElement).dataset.casa, sinal: Boolean(e.querySelector('svg')), torto: s.transform !== 'none', risco: getComputedStyle(e.querySelector('b')!).textDecorationLine.includes('line-through') }
    }),
  )
  for (const j of jeitos) expect(j).toEqual({ casa: j.casa, sinal: j.casa !== 'fora', torto: j.casa === 'perto', risco: j.casa === 'fora' })
  expect(new Set(jeitos.map((j) => j.casa)).size).toBeGreaterThan(1)
  await expect(page.getByRole('list', { name: 'O que cada letra mostra' })).toContainText(/Lugar certo.*Outro lugar.*Fora/)
})

for (const tema of ['light', 'dark'] as const)
  test(`acessível e sem erros no tema ${tema}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const olhar = async () => {
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([])
    }
    await semear(page, ERRADAS.slice(0, 4))
    await abrir(page)
    await tecla(page, 'A').click()
    await olhar()
    await tecla(page, 'Apagar').click()
    await tentar(page, CERTA)
    await expect(resposta(page)).toBeVisible()
    await olhar()
    await verResultado(page)
    await expect(page.locator('blockquote')).toBeVisible()
    await olhar()
    expect(erros).toEqual([])
  })
