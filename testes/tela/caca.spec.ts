import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { naGrade, type TemaDaGrade } from '../../src/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { bancoLento } from './lento'

const TEMAS = JSON.parse(readFileSync('conteudo/jogos/temas.json', 'utf8')) as TemaDaGrade[]
const T = TEMAS.find((t) => t.id === 'lugares-de-jesus')!
const CHAVE = 'graoagrao.caca'
const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
const refDe = (texto: string, t = T) => t.palavras.find((w) => w.texto === texto)!.ref
type Partida = { semente: number; inicio: number; achadas: string[]; dicas: string[]; etapa: string }

const casas = (page: Page) => page.getByRole('gridcell')
const casa = (page: Page, k: number) => page.locator(`[data-k="${k}"]`)
/** O jogo na lista de Jogar. Quem já jogou também tem ele em "Jogar de novo". */
const oJogo = (page: Page) => page.getByRole('region', { name: 'Palavras' }).getByRole('link', { name: 'Caça-palavras' })
const faltam = (page: Page) => page.getByRole('button', { name: /^(Dica|Vale 1)/ })
const falou = (page: Page) => page.getByRole('main').getByRole('status')

/** Todos os lugares da grade em que a palavra aparece, nas 8 direções. A procura é feita aqui, à parte do código do app. */
async function lugares(page: Page, palavra: string): Promise<number[][]> {
  const letras = await casas(page).allTextContents()
  const w = [...naGrade(palavra)]
  return letras.flatMap((_, k) =>
    [-1, 0, 1].flatMap((dl) =>
      [-1, 0, 1].flatMap((dc) => {
        const ks = w.map((_, i) => [Math.floor(k / 10) + dl * i, (k % 10) + dc * i]).filter(([l, c]) => l >= 0 && l < 10 && c >= 0 && c < 10)
        const linha = ks.map(([l, c]) => l * 10 + c)
        return (dl || dc) && linha.length === w.length && linha.every((k, i) => letras[k] === w[i]) ? [linha] : []
      }),
    ),
  )
}
const onde = async (page: Page, palavra: string) => (await lugares(page, palavra))[0]
const palavras = (page: Page) => page.getByRole('main').getByRole('listitem').evaluateAll((l) => l.map((x) => x.querySelector('span')!.textContent!))

async function semear(page: Page, mais: Partial<Partida> = {}, t = T) {
  await page.addInitScript(
    ([k, v]) => {
      if (sessionStorage.getItem('semeado')) return
      sessionStorage.setItem('semeado', '1')
      sessionStorage.setItem(k, v)
    },
    [CHAVE, JSON.stringify({ tema: t.id, partidas: { [t.id]: { semente: 7, inicio: Date.parse('2026-12-22T12:00:00Z'), achadas: [], dicas: [], etapa: 'jogo', ...mais } } })] as const,
  )
}
async function abrir(page: Page) {
  await page.goto('/caca-palavras')
  await grade(page)
}
/** Dois toques no mesmo lugar em menos de um terço de segundo contam um só: o robô espera como uma pessoa. */
const respirar = (page: Page) => page.waitForTimeout(400)
const grade = (page: Page) => expect(casa(page, 99)).toHaveText(/^[A-Z]$/, { timeout: 25_000 })
async function tocar(page: Page, palavra: string) {
  const ks = await onde(page, palavra)
  await casa(page, ks[0]).tap()
  await casa(page, ks.at(-1)!).tap()
}
const meio = async (l: Locator) => {
  const r = (await l.boundingBox())!
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
/** Arrasta com o dedo de verdade, para o navegador decidir se a página rola. */
async function arrastar(page: Page, de: { x: number; y: number }, ate: { x: number; y: number }, soltar = true) {
  const c = await page.context().newCDPSession(page)
  const dedo = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
  await dedo('touchStart', de)
  for (let i = 1; i <= 10; i++) await dedo('touchMove', { x: de.x + ((ate.x - de.x) * i) / 10, y: de.y + ((ate.y - de.y) * i) / 10 })
  if (soltar) await dedo('touchEnd')
  return () => dedo('touchEnd')
}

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

test('escolher um tema: 8 palavras dele, cada uma uma vez só na grade, e o foco no título', async ({ page }) => {
  await page.goto('/caca-palavras')
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(TEMAS.length)
  for (const t of TEMAS) {
    await respirar(page)
    await page.getByRole('button', { name: t.titulo, exact: true }).click()
    await grade(page)
    await expect(page.getByRole('heading', { level: 1, name: t.titulo })).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const l = await palavras(page)
    expect(l).toHaveLength(8)
    expect(new Set(l).size).toBe(8)
    for (const w of l) {
      expect(t.palavras.map((x) => x.texto)).toContain(w)
      expect(await lugares(page, w), w).toHaveLength(1)
    }
    await expect(page.getByText('0 de 8')).toBeVisible()
    await page.getByRole('button', { name: 'Trocar de tema' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeFocused()
  }
})

test('tocar na primeira e na última letra, em qualquer sentido', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const [a, b] = await palavras(page)
  const ks = await onde(page, a)
  await casa(page, ks[0]).tap()
  await expect(casa(page, ks[0])).toHaveAttribute('aria-selected', 'true')
  await expect(falou(page)).toHaveText(`Começo na letra ${naGrade(a)[0]}, linha ${Math.floor(ks[0] / 10) + 1}, coluna ${(ks[0] % 10) + 1}.`)
  await casa(page, ks.at(-1)!).tap()
  await expect(page.getByText('1 de 8')).toBeVisible()
  await expect(falou(page)).toHaveText(`Isso! ${a} está em ${nome(refDe(a))}. Faltam 7.`)
  // A palavra achada vira o caminho para o texto, e as letras dela dizem de quem são.
  await expect(page.getByRole('link', { name: `${a}, ${nome(refDe(a))}, achada. Ler na Bíblia` })).toBeVisible()
  await expect(casa(page, ks[0])).toHaveAccessibleName(`${naGrade(a)[0]}, de ${a}`)

  const outra = await onde(page, b)
  await casa(page, outra.at(-1)!).tap()
  await casa(page, outra[0]).tap()
  await expect(page.getByText('2 de 8')).toBeVisible()
  // A mesma palavra de novo não conta outra vez.
  await tocar(page, a)
  await expect(falou(page)).toHaveText(`${a} você já achou.`)
  await expect(page.getByText('2 de 8')).toBeVisible()
  expect(await tabela(page, 'partidas')).toEqual([])
})

test('uma parte da palavra não vale, e fora de linha a segunda letra passa a ser a primeira', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const ks = await onde(page, (await palavras(page)).sort((a, b) => b.length - a.length)[0])
  await casa(page, ks[0]).tap()
  await casa(page, ks.at(-2)!).tap()
  await expect(falou(page)).toHaveText('Essa não está na lista. Tente outra.')
  await expect(page.getByText('0 de 8')).toBeVisible()
  await casa(page, 0).tap()
  await casa(page, 12).tap()
  await expect(casa(page, 0)).toHaveAttribute('aria-selected', 'false')
  await expect(casa(page, 12)).toHaveAttribute('aria-selected', 'true')
})

test('toque duplo conta um só: a letra continua marcada, e trocar de tema não escolhe outro', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const [a] = await palavras(page)
  const ks = await onde(page, a)
  await casa(page, ks[0]).dblclick()
  await expect(casa(page, ks[0])).toHaveAttribute('aria-selected', 'true')
  await casa(page, ks.at(-1)!).dblclick()
  await expect(page.getByText('1 de 8')).toBeVisible()
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Trocar de tema' }).dblclick()
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
  await expect(page.getByText('Continuar, 1 de 8')).toBeVisible()
})

for (const [largura, altura] of [[390, 844], [320, 568]] as const)
  test(`arrastar com o dedo em ${largura}x${altura} marca a palavra sem rolar a página`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    await semear(page)
    await abrir(page)
    // A página já um pouco rolada, para poder andar para os dois lados.
    await page.evaluate(() => scrollTo(0, 60))
    const alto = await page.evaluate(() => scrollY)
    expect(alto).toBeGreaterThan(30)
    for (const [i, w] of (await palavras(page)).slice(0, 4).entries()) {
      const ks = await onde(page, w)
      const [de, ate] = [await meio(casa(page, ks[0])), await meio(casa(page, ks.at(-1)!))]
      // Um pouco torto, como faz a mão.
      const soltar = await arrastar(page, { x: de.x + 5, y: de.y - 5 }, { x: ate.x - 6, y: ate.y + 6 }, false)
      await expect(page.getByText(naGrade(w), { exact: true })).toBeVisible()
      await soltar()
      await expect(page.getByText(`${i + 1} de 8`)).toBeVisible()
      expect(await page.evaluate(() => scrollY)).toBe(alto)
    }
    // Fora da grade, o dedo rola a página como sempre.
    const lista = await meio(page.getByRole('button', { name: /^Dica/ }).first())
    await arrastar(page, { x: lista.x - 60, y: Math.min(lista.y, altura - 30) }, { x: lista.x - 60, y: Math.min(lista.y, altura - 30) - 150 })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(alto + 40)
  })

test('arrastar com o mouse, também de trás para a frente e soltando fora da grade', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await semear(page)
  await abrir(page)
  const naBorda = async () => {
    for (const w of await palavras(page)) {
      const ks = await onde(page, w)
      const [l, c] = [Math.floor(ks.at(-1)! / 10), ks.at(-1)! % 10]
      if (l === 9 && ks.every((k) => k % 10 === c)) return { ks, dx: 0, dy: 90 }
      if (c === 9 && ks.every((k) => Math.floor(k / 10) === l)) return { ks, dx: 90, dy: 0 }
    }
  }
  const [a] = await palavras(page)
  const ks = await onde(page, a)
  const [de, ate] = [await meio(casa(page, ks.at(-1)!)), await meio(casa(page, ks[0]))]
  await page.mouse.move(de.x, de.y)
  await page.mouse.down()
  await page.mouse.move(ate.x, ate.y, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByText('1 de 8')).toBeVisible()
  // O clique que o navegador manda depois do arrasto não marca letra nenhuma.
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0)

  const b = await naBorda()
  expect(b).toBeTruthy()
  const [p, f] = [await meio(casa(page, b!.ks[0])), await meio(casa(page, b!.ks.at(-1)!))]
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(f.x + b!.dx, f.y + b!.dy, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByText(/^[12] de 8/)).toBeVisible()
  await expect(casa(page, b!.ks[0])).toHaveAccessibleName(/, de /)
})

test('pelo teclado: setas, Home e End, Enter nas duas pontas e Esc desmarca', async ({ page }) => {
  await semear(page)
  await abrir(page)
  await casa(page, 0).focus()
  // Só uma casa recebe o Tab.
  await expect(page.locator('[data-k][tabindex="0"]')).toHaveCount(1)
  await page.keyboard.press('End')
  await expect(casa(page, 9)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(casa(page, 9)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Home')
  await expect(casa(page, 10)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(casa(page, 0)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Escape')
  await expect(casa(page, 0)).toHaveAttribute('aria-selected', 'false')

  const ir = async (de: number, ate: number) => {
    const [dl, dc] = [Math.floor(ate / 10) - Math.floor(de / 10), (ate % 10) - (de % 10)]
    for (let i = 0; i < Math.abs(dl); i++) await page.keyboard.press(dl > 0 ? 'ArrowDown' : 'ArrowUp')
    for (let i = 0; i < Math.abs(dc); i++) await page.keyboard.press(dc > 0 ? 'ArrowRight' : 'ArrowLeft')
    await expect(casa(page, ate)).toBeFocused()
  }
  let aqui = 0
  const l = await palavras(page)
  for (const [i, w] of l.entries()) {
    const ks = await onde(page, w)
    await ir(aqui, ks[0])
    await page.keyboard.press('Enter')
    await ir(ks[0], ks.at(-1)!)
    await page.keyboard.press('Enter')
    aqui = ks.at(-1)!
    await expect(page.getByText(`${i + 1} de 8`)).toBeVisible()
  }
  await expect(page.getByRole('group', { name: 'Resposta' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou as 8 palavras' })).toBeFocused()
})

test('a dica marca a primeira letra, e a palavra passa a valer 1', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const l = await palavras(page)
  const ks = await onde(page, l[2])
  await page.getByRole('button', { name: `Dica de ${l[2]}` }).click()
  await expect(falou(page)).toHaveText(`${l[2]} começa na linha ${Math.floor(ks[0] / 10) + 1}, coluna ${(ks[0] % 10) + 1}.`)
  await expect(casa(page, ks[0])).toHaveAccessibleName(`${naGrade(l[2])[0]}, dica`)
  await expect(page.locator('[aria-label$=", dica"]')).toHaveCount(1)
  // Pedir de novo mostra outra vez, sem custar mais. A letra marcada está na tela.
  await page.getByRole('button', { name: `Vale 1. Ver de novo a dica de ${l[2]}` }).click()
  await expect(casa(page, ks[0])).toBeInViewport()
  for (const w of l) await tocar(page, w)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText('Você ganhou 22 pontos.')).toBeVisible()
  await expect.poll(() => tabela(page, 'partidas')).toMatchObject([{ jogo: 'caca', pontos: 22, certas: 8, total: 8 }])
})

test('achar todas: guarda uma vez, e ir ler, voltar e recarregar não contam de novo', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const l = await palavras(page)
  for (const w of l.slice(0, 3)) await tocar(page, w)

  // Ir ler no meio e voltar: a mesma grade, com o que já foi achado.
  const antes = await casas(page).allTextContents()
  await page.getByRole('link', { name: `${l[0]}, ${nome(refDe(l[0]))}, achada. Ler na Bíblia` }).click()
  await expect(page).toHaveURL(/\/ler\?.*de=caca-palavras/)
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click({ timeout: 25_000 })
  await grade(page)
  expect(await casas(page).allTextContents()).toEqual(antes)
  await expect(page.getByText('3 de 8')).toBeVisible()
  await page.reload()
  await grade(page)
  expect(await casas(page).allTextContents()).toEqual(antes)
  await expect(page.getByText('3 de 8')).toBeVisible()
  expect(await tabela(page, 'partidas')).toEqual([])

  for (const w of l.slice(3)) await tocar(page, w)
  await expect(falou(page).filter({ hasText: 'Você achou as 8 palavras.' })).toBeVisible()
  await expect.poll(() => tabela(page, 'partidas')).toMatchObject([{ jogo: 'caca', pontos: 24, certas: 8, total: 8 }])
  await page.reload()
  await page.getByRole('button', { name: 'Ver resultado' }).click({ timeout: 25_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou as 8 palavras' })).toBeFocused()
  await expect(page.getByText('Você ganhou 24 pontos.')).toBeVisible()
  for (const w of l) await expect(page.getByRole('link', { name: `${w} Ler ${nome(refDe(w))}` })).toBeVisible()

  await page.getByRole('link', { name: `${l[1]} Ler ${nome(refDe(l[1]))}` }).click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click({ timeout: 25_000 })
  await expect(page.getByText('Você ganhou 24 pontos.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Você ganhou 24 pontos.')).toBeVisible({ timeout: 25_000 })
  expect(await tabela(page, 'partidas')).toHaveLength(1)
  expect((await tabela(page, 'vistos')).map((v) => v.item)).toEqual([`caca/${T.id}`])

  // O tema jogado vai para o fim da lista, com a marca de já jogado.
  await page.getByRole('button', { name: 'Jogar outro tema' }).click()
  await expect(page.getByRole('main').getByRole('listitem').last()).toHaveText(new RegExp(`${T.titulo}.*Já jogou`))
  await respirar(page)
  await page.getByRole('button', { name: new RegExp(T.titulo) }).click()
  await grade(page)
  await expect(page.getByText('0 de 8')).toBeVisible()
})

test('mostrar o que falta termina com o que a pessoa achou', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const l = await palavras(page)
  await tocar(page, l[0])
  await page.getByRole('button', { name: `Dica de ${l[1]}` }).click()
  await tocar(page, l[1])
  await page.getByRole('button', { name: 'Mostrar o que falta' }).click()
  await expect(page.getByText('Faltavam 6 palavras. Elas aparecem na grade com a borda tracejada.')).toBeVisible()
  await expect(faltam(page)).toHaveCount(0)
  for (const w of l) await expect(casa(page, (await onde(page, w))[0])).toHaveAccessibleName(new RegExp(`, de .*${w}`))
  // A grade parada não marca mais nada.
  await casa(page, 0).tap()
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0)
  await expect.poll(() => tabela(page, 'partidas')).toMatchObject([{ pontos: 4, certas: 2, total: 8 }])
  // Dois toques em seguida em "Ver resultado" não abrem o trecho que aparece no lugar do botão.
  await page.getByRole('button', { name: 'Ver resultado' }).dblclick()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou 2 de 8 palavras' })).toBeVisible()
  await expect(page.getByText('Você ganhou 4 pontos.')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/caca-palavras$/)
  expect(await tabela(page, 'partidas')).toHaveLength(1)

  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await oJogo(page).click({ timeout: 25_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
})

test('sair com a grade completa na tela: na volta, outra partida', async ({ page }) => {
  await semear(page)
  await abrir(page)
  await tocar(page, (await palavras(page))[0])
  await page.getByRole('button', { name: 'Mostrar o que falta' }).click()
  await expect(page.getByRole('button', { name: 'Ver resultado' })).toBeVisible()
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await oJogo(page).click({ timeout: 25_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
  expect(await tabela(page, 'partidas')).toHaveLength(1)
})

for (const etapa of ['fim', 'resultado'] as const)
  test(`com o voltar do aparelho ${etapa === 'fim' ? 'com a grade completa' : 'no resultado'}, o jogo abre nos temas`, async ({ page }) => {
    await semear(page, { etapa })
    await page.goto('/jogar')
    const jogo = oJogo(page)
    await jogo.click({ timeout: 25_000 })
    await expect(etapa === 'fim' ? page.getByRole('button', { name: 'Ver resultado' }) : page.getByRole('link', { name: 'Escolher outro jogo' })).toBeVisible({ timeout: 25_000 })
    await page.goBack()
    await expect(page).toHaveURL(/\/jogar$/)
    await jogo.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
  })

test('em aparelho lento, sair antes de a partida ser guardada também volta aos temas', async ({ page }) => {
  await bancoLento(page)
  await semear(page)
  await page.goto('/jogar')
  const jogo = oJogo(page)
  await jogo.click({ timeout: 25_000 })
  await grade(page)
  await tocar(page, (await palavras(page))[0])
  await page.getByRole('button', { name: 'Mostrar o que falta' }).click()
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.waitForTimeout(1500)
  await jogo.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible()
})

test('pedir para ver as palavras sem ter jogado não vira partida', async ({ page }) => {
  await semear(page)
  await abrir(page)
  await page.getByRole('button', { name: 'Mostrar o que falta' }).click()
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Aqui estão as 8 palavras' })).toBeFocused()
  await expect(page.getByText('Boa hora para ler onde cada uma aparece.')).toBeVisible()
  expect(await tabela(page, 'partidas')).toEqual([])
})

test('trocar de tema não perde o que já foi achado', async ({ page }) => {
  await semear(page)
  await abrir(page)
  const l = await palavras(page)
  await tocar(page, l[0])
  await page.getByRole('button', { name: 'Trocar de tema' }).click()
  await respirar(page)
  await page.getByRole('button', { name: TEMAS[0].titulo, exact: true }).click()
  await grade(page)
  await expect(page.getByText('0 de 8')).toBeVisible()
  await page.getByRole('button', { name: 'Trocar de tema' }).click()
  await respirar(page)
  await page.getByRole('button', { name: `${T.titulo} Continuar, 1 de 8` }).click()
  await grade(page)
  await expect(page.getByText('1 de 8')).toBeVisible()
  expect(await palavras(page)).toEqual(l)
})

test('partida de uma versão antiga do app começa de novo', async ({ page }) => {
  await semear(page, { achadas: ['Palavra que saiu'] })
  await page.goto('/caca-palavras')
  await expect(page.getByRole('heading', { level: 1, name: 'Escolha um tema' })).toBeVisible({ timeout: 25_000 })
})

test('sem acesso ao banco do aparelho, joga do mesmo jeito', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Bloqueado', 'SecurityError')
    }
  })
  await page.goto('/caca-palavras')
  await page.getByRole('button', { name: T.titulo }).click({ timeout: 25_000 })
  await grade(page)
  for (const w of await palavras(page)) await tocar(page, w)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

// 195 é a tela de 390 com a letra a 200%.
for (const [largura, altura] of [[320, 568], [390, 844], [844, 390], [1280, 800], [195, 422]] as const)
  test(`nada passa por cima de nada em ${largura}x${altura}`, async ({ page }) => {
    // Três grades por tema: o prazo cresce com o conteúdo.
    test.setTimeout(30_000 + TEMAS.length * 5_000)
    await page.setViewportSize({ width: largura, height: altura })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/sobre')
    for (const t of TEMAS) {
      // As palavras mais compridas do tema entram em alguma destas grades.
      for (const semente of [1, 2, 3]) {
        const p = { semente, inicio: 1, achadas: [], dicas: semente === 2 ? t.palavras.map((w) => w.texto) : [], etapa: semente === 3 ? 'fim' : 'jogo' }
        await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [CHAVE, JSON.stringify({ tema: t.id, partidas: { [t.id]: p } })])
        await page.goto('/caca-palavras')
        await grade(page)
        const ruins = await page.getByRole('main').getByRole('listitem').evaluateAll((l) =>
          l.flatMap((li) => {
            const r = document.createRange()
            r.selectNodeContents(li.querySelector('span')!)
            const [texto, caixa, botao] = [r.getBoundingClientRect(), li.getBoundingClientRect(), li.querySelector('button')?.getBoundingClientRect()]
            const cabe = texto.right <= (botao?.left ?? caixa.right) - 2 && texto.bottom <= caixa.bottom && texto.top >= caixa.top
            const alvo = botao ?? li.querySelector('a')!.getBoundingClientRect()
            return cabe && alvo.width >= 44 && alvo.height >= 44 ? [] : [li.textContent]
          }),
        )
        expect(ruins, `${t.id} ${semente}`).toEqual([])
        // No celular de mentira, innerWidth cresce junto com o que sobra. Vale a largura pedida.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura)
      }
    }
    // A grade inteira cabe na tela de uma vez.
    const g = (await page.getByRole('grid').boundingBox())!
    expect(g.height).toBeLessThanOrEqual(altura)
    expect(g.width).toBeLessThanOrEqual(largura)
  })

test('com a letra ampliada só no texto, as linhas da grade não saem do lugar e a dica não cobre a palavra', async ({ page }) => {
  await semear(page)
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>html { text-size-adjust: 200% !important }</style>')))
  await abrir(page)
  const pano = (await page.getByRole('grid').boundingBox())!
  for (const k of [0, 44, 90, 99]) {
    const r = (await casa(page, k).boundingBox())!
    expect(r.y + r.height / 2).toBeCloseTo(pano.y + ((Math.floor(k / 10) + 0.5) * pano.height) / 10, 0)
  }
  const ruins = await page.getByRole('main').getByRole('listitem').evaluateAll((l) =>
    l.flatMap((li) => {
      const r = document.createRange()
      r.selectNodeContents(li.querySelector('span')!)
      const [a, b] = [r.getBoundingClientRect(), li.querySelector('button')!.getBoundingClientRect()]
      // A caixa da letra é uns pixels maior que a letra.
      return a.right > b.left && a.bottom > b.top + 8 ? [li.textContent] : []
    }),
  )
  expect(ruins).toEqual([])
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
    await page.goto('/caca-palavras')
    await expect(page.getByRole('button', { name: T.titulo })).toBeVisible({ timeout: 25_000 })
    await olhar()
    await page.getByRole('button', { name: T.titulo }).click()
    await grade(page)
    const l = await palavras(page)
    await page.getByRole('button', { name: `Dica de ${l[1]}` }).click()
    await tocar(page, l[0])
    await casa(page, 0).tap()
    await olhar()
    await page.getByRole('button', { name: 'Mostrar o que falta' }).click()
    await expect(page.getByRole('button', { name: 'Ver resultado' })).toBeVisible()
    await olhar()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Você achou 1 de 8 palavras' })).toBeVisible()
    await olhar()
    expect(erros).toEqual([])
  })
