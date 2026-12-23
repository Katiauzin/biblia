import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Par } from '../../src/nucleo/jogos'
import { infoLivro } from '../../src/nucleo/livros'
import { bancoLento } from './lento'

const PARES = JSON.parse(readFileSync('conteudo/jogos/pares.json', 'utf8')) as Par[]
const par = (id: string) => PARES.find((p) => p.id === id)!
const CHAVE = 'graoagrao.memoria'
/** GEN.6.14,17 vira "Gênesis 6:14, 17" e o endereço do versículo 14. A conta é feita aqui, à parte do código do app. */
function onde(ref: string) {
  const [l, c, vs] = ref.split('.')
  return { nome: `${infoLivro(l)!.singular} ${c}:${vs.replaceAll(',', ', ')}`, href: `/ler?l=${l}&c=${c}&v=${vs}&de=memoria` }
}
type Carta = { par: string; lado: 'personagem' | 'acontecimento'; texto: string }

/** O jogo na lista de Jogar. Quem já jogou também tem ele em "Jogar de novo". */
const oJogo = (page: Page) => page.getByRole('region', { name: 'Memória e ordem' }).getByRole('link', { name: 'Memória' })
const cartas = (page: Page) => page.getByRole('button', { name: /^Carta \d/ })
const carta = (page: Page, i: number) => cartas(page).nth(i)
/** O nome da carta aberta diz tudo o que está escrito nela. */
const LADO = { personagem: 'Quem', acontecimento: 'O que viveu' }
const aberta = (m: Carta[], i: number, par = 0) => `Carta ${i + 1}, ${par ? `Par ${par}` : LADO[m[i].lado]}: ${m[i].texto}`
const falou = (page: Page) => page.getByRole('main').getByRole('status')
const fechadas = (page: Page) => page.getByRole('button', { name: /, fechada$/ })
const noDestaque = (page: Page, texto: string | RegExp) => page.locator('main').getByText(texto).last()

async function abrir(page: Page) {
  await page.goto('/memoria')
  await expect(fechadas(page)).toHaveCount(12, { timeout: 25_000 })
}
const mesaDe = (page: Page) => page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)!).cartas as Carta[], CHAVE)
const lugares = (m: Carta[], id: string) => m.flatMap((c, i) => (c.par === id ? [i] : []))
const ids = (m: Carta[]) => [...new Set(m.map((c) => c.par))]

async function achar(page: Page, m: Carta[], quais: string[]) {
  for (const id of quais)
    for (const i of lugares(m, id)) {
      await carta(page, i).click()
      await expect(carta(page, i)).toHaveAccessibleName(new RegExp(`^Carta ${i + 1}, (Quem|O que viveu|Par \\d): `))
    }
}
/** Abre duas que não combinam. */
async function errar(page: Page, m: Carta[]) {
  const [a, b] = ids(m)
  const duas = [lugares(m, a)[0], lugares(m, b)[0]]
  for (const i of duas) await carta(page, i).click()
  return duas
}

const tabela = (page: Page, nome: string) =>
  page.evaluate(async (nome) => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const r = pedido.result.transaction(nome).objectStore(nome).getAll()
    await new Promise((ok) => (r.onsuccess = ok))
    pedido.result.close()
    // As missões do dia entram na mesma tabela e têm os próprios testes.
    return (r.result as Record<string, unknown>[]).filter((x) => x.jogo !== 'missao')
  }, nome)

test('carta fechada não entrega o que está escrito, nem na página', async ({ page }) => {
  await abrir(page)
  const tudo = await page.locator('main').innerHTML()
  for (const c of await mesaDe(page)) expect(tudo).not.toContain(c.texto)
  await expect(carta(page, 4)).toHaveAccessibleName('Carta 5, fechada')
  const [a, b] = await errar(page, await mesaDe(page))
  const m = await mesaDe(page)
  await expect(carta(page, a)).toHaveAccessibleName(aberta(m, a))
  await expect(fechadas(page)).toHaveCount(12)
  for (const i of [a, b]) await expect(page.locator('main ul')).not.toContainText(m[i].texto)
})

test('joga até o fim, guarda uma vez e leva à leitura dos 6 pares', async ({ page }) => {
  await abrir(page)
  const m = await mesaDe(page)
  for (const c of m) expect(par(c.par)[c.lado]).toBe(c.texto)
  // Cinco enganos e seis pares: 11 jogadas, 29 pontos.
  for (let n = 1; n <= 5; n++) {
    await errar(page, m)
    await expect(page.getByText(`${n} jogada${n > 1 ? 's' : ''}`, { exact: true })).toBeVisible()
    await expect(fechadas(page)).toHaveCount(12)
  }
  const [primeiro, ...outros] = ids(m)
  await achar(page, m, [primeiro])
  await expect(falou(page)).toContainText(`Formam um par. ${par(primeiro).personagem}: ${par(primeiro).acontecimento}.`)
  await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', onde(par(primeiro).ref).href)
  for (const i of lugares(m, primeiro)) await expect(carta(page, i)).toHaveAccessibleName(aberta(m, i, 1))
  expect(await tabela(page, 'partidas')).toEqual([])
  await achar(page, m, outros)

  const ver = page.getByRole('button', { name: 'Ver resultado' })
  await expect(ver).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Você achou os 6 pares')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByText('Foram 11 jogadas. Você ganhou 29 pontos.')).toBeVisible()
  await expect.poll(() => tabela(page, 'partidas')).toMatchObject([{ jogo: 'memoria', pontos: 29, certas: 6, total: 6 }])
  expect((await tabela(page, 'vistos')).map((x) => x.item).sort()).toEqual(ids(m).map((id) => `memoria/${id}`).sort())

  for (const id of ids(m)) {
    const { personagem, acontecimento, ref } = par(id)
    await expect(page.getByRole('link', { name: `${personagem} ${acontecimento} Ler ${onde(ref).nome}` })).toHaveAttribute('href', onde(ref).href)
  }

  // Ler e voltar mostra o mesmo resultado, e recarregar não conta de novo.
  await page.getByRole('link', { name: new RegExp(par(primeiro).acontecimento) }).click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click({ timeout: 25_000 })
  await expect(page.getByText('Foram 11 jogadas. Você ganhou 29 pontos.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Foram 11 jogadas. Você ganhou 29 pontos.')).toBeVisible({ timeout: 25_000 })
  expect(await tabela(page, 'partidas')).toHaveLength(1)

  await page.getByRole('button', { name: 'Jogar de novo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ache os 6 pares' })).toBeFocused()
  await expect(fechadas(page)).toHaveCount(12)
  // Os pares novos vêm antes dos que já apareceram.
  expect(ids(await mesaDe(page)).filter((id) => ids(m).includes(id))).toEqual([])
})

test('as duas que não combinam ficam o tempo de ler, e o próximo toque não espera', async ({ page }) => {
  await abrir(page)
  const m = await mesaDe(page)
  const [a, b] = await errar(page, m)
  await expect(noDestaque(page, 'Estas duas não formam um par.')).toBeVisible()
  await page.waitForTimeout(900)
  for (const i of [a, b]) await expect(carta(page, i)).toHaveAccessibleName(aberta(m, i))
  await expect(fechadas(page)).toHaveCount(12)

  await errar(page, m)
  await page.waitForTimeout(450)
  const outra = m.findIndex((_, i) => i !== a && i !== b)
  await carta(page, outra).click()
  await expect(fechadas(page)).toHaveCount(11)
  await expect(carta(page, outra)).toHaveAccessibleName(aberta(m, outra))
})

test('toque duplo conta um só', async ({ page }) => {
  await abrir(page)
  const m = await mesaDe(page)
  const [a, b] = [lugares(m, ids(m)[0])[0], lugares(m, ids(m)[1])[0]]
  await carta(page, a).dblclick()
  await expect(carta(page, a)).toHaveAccessibleName(aberta(m, a))
  await expect(page.getByText('0 jogadas')).toBeVisible()
  await carta(page, b).dblclick()
  await expect(page.getByText('1 jogada', { exact: true })).toBeVisible()
  await expect(fechadas(page)).toHaveCount(10)
})

test('ir ler no meio e voltar continua a mesma mesa, e tocar em um par mostra ele de novo', async ({ page }) => {
  await abrir(page)
  const m = await mesaDe(page)
  const [a, b] = ids(m)
  await achar(page, m, [a, b])
  await carta(page, lugares(m, a)[0]).click()
  await expect(noDestaque(page, par(a).acontecimento)).toBeVisible()
  await expect(page.getByText('2 jogadas')).toBeVisible()
  await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click({ timeout: 25_000 })
  await expect(page.getByText('2 jogadas')).toBeVisible()
  await expect(fechadas(page)).toHaveCount(8)
  expect(await mesaDe(page)).toEqual(m)
})

test('sair do resultado para outra tela começa outra partida na volta', async ({ page }) => {
  await abrir(page)
  await achar(page, await mesaDe(page), ids(await mesaDe(page)))
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await oJogo(page).click({ timeout: 25_000 })
  await expect(fechadas(page)).toHaveCount(12)
})

for (const resultado of [true, false])
  test(`com o voltar do aparelho ${resultado ? 'no resultado' : 'com os 6 pares na mesa'}, o jogo abre outra partida`, async ({ page }) => {
    await page.goto('/jogar')
    const jogo = oJogo(page)
    await jogo.click({ timeout: 25_000 })
    await expect(fechadas(page)).toHaveCount(12, { timeout: 25_000 })
    await achar(page, await mesaDe(page), ids(await mesaDe(page)))
    if (resultado) await page.getByRole('button', { name: 'Ver resultado' }).click()
    await page.goBack()
    await expect(page).toHaveURL(/\/jogar$/)
    await jogo.click()
    await expect(fechadas(page)).toHaveCount(12)
    expect(await tabela(page, 'partidas')).toHaveLength(1)
  })

test('em aparelho lento, sair antes de a partida ser guardada também leva a outra partida', async ({ page }) => {
  await bancoLento(page)
  await page.goto('/jogar')
  const jogo = oJogo(page)
  await jogo.click({ timeout: 25_000 })
  await expect(fechadas(page)).toHaveCount(12, { timeout: 25_000 })
  await achar(page, await mesaDe(page), ids(await mesaDe(page)))
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.waitForTimeout(1500)
  await jogo.click()
  await expect(fechadas(page)).toHaveCount(12)
})

test('pelo teclado, o jogo abre com o foco no título', async ({ page }) => {
  await page.goto('/jogar')
  await oJogo(page).press('Enter', { timeout: 25_000 })
  await expect(fechadas(page)).toHaveCount(12, { timeout: 25_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Ache os 6 pares' })).toBeFocused()
})

test('o verso é um pano, igual em todas as cartas', async ({ page }) => {
  await abrir(page)
  const versos = await cartas(page).evaluateAll((l) => l.map((b) => getComputedStyle(b.querySelector('span > span')!).background))
  expect(new Set(versos).size).toBe(1)
  expect(versos[0]).toContain('/pano/trama.png')
})

test('sair do jogo com os 6 pares na mesa: na volta, outra partida', async ({ page }) => {
  await abrir(page)
  await achar(page, await mesaDe(page), ids(await mesaDe(page)))
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await oJogo(page).click({ timeout: 25_000 })
  await expect(fechadas(page)).toHaveCount(12)
  expect(await tabela(page, 'partidas')).toHaveLength(1)
})

test('sair no meio: a mesa espera', async ({ page }) => {
  await abrir(page)
  const m = await mesaDe(page)
  await achar(page, m, ids(m).slice(0, 1))
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await oJogo(page).click({ timeout: 25_000 })
  await expect(fechadas(page)).toHaveCount(10)
  expect(await mesaDe(page)).toEqual(m)
})

test('dois toques em "Ver resultado" não abrem o trecho que aparece no lugar do botão', async ({ page }) => {
  await abrir(page)
  await achar(page, await mesaDe(page), ids(await mesaDe(page)))
  await page.getByRole('button', { name: 'Ver resultado' }).dblclick()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Você achou os 6 pares')
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/memoria$/)
})

test('pelo teclado: setas andam na mesa, mesmo com as cartas ainda chegando, e Enter vira', async ({ page }) => {
  await abrir(page)
  // Congela as cartas no meio do caminho: cada uma está em uma altura.
  await page.evaluate(() => document.getAnimations().forEach((a) => (a.pause(), (a.currentTime = 200))))
  await carta(page, 0).focus()
  await page.keyboard.press('ArrowDown')
  await expect(carta(page, 3)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(carta(page, 4)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(carta(page, 1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(falou(page)).toHaveText(`Carta 2: ${(await mesaDe(page))[1].texto}.`)
  await expect(carta(page, 1)).toBeFocused()
})

test('partida de uma versão antiga do app é trocada por outra', async ({ page }) => {
  await page.addInitScript((k) => sessionStorage.getItem(k) ?? sessionStorage.setItem(k, '{"cartas":[{"par":"antigo","lado":"personagem","texto":"X"}],"abertas":[],"achados":[],"jogadas":3}'), CHAVE)
  await abrir(page)
  await expect(page.getByText('0 jogadas')).toBeVisible()
})

test('sem acesso ao banco do aparelho, joga do mesmo jeito', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Bloqueado', 'SecurityError')
    }
  })
  await abrir(page)
  const m = await mesaDe(page)
  await achar(page, m, ids(m))
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('a mesa inteira cabe na tela do celular', async ({ page }) => {
  await abrir(page)
  // No celular de mentira, innerWidth cresce junto com o que sobra. Vale a largura pedida.
  const base = await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth])
  expect(base).toEqual([0, 390])
  const ultima = (await carta(page, 11).boundingBox())!
  const destaque = (await page.getByText('Vire duas cartas').boundingBox())!
  expect(ultima.y + ultima.height).toBeLessThan(destaque.y)
})

// 195 é a tela de 390 com a letra a 200%.
for (const [largura, altura] of [[320, 568], [390, 844], [844, 390], [1280, 800], [195, 422]] as const) {
  test(`todo par é lido inteiro em ${largura}x${altura}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await abrir(page)
    for (let n = 0; n < PARES.length; n += 6) {
      const seis = [...PARES.slice(n, n + 6), ...PARES].slice(0, 6)
      const cs = seis.flatMap((p) => (['personagem', 'acontecimento'] as const).map((lado) => ({ par: p.id, lado, texto: p[lado] })))
      await page.evaluate(([k, x]) => sessionStorage.setItem(k, x), [CHAVE, JSON.stringify({ cartas: cs, abertas: [], achados: seis.map((p) => p.id), jogadas: 6, inicio: 1, fim: false })])
      await page.reload()
      await expect(fechadas(page)).toHaveCount(0, { timeout: 25_000 })
      await expect(cartas(page)).toHaveCount(12)
      const problemas = await cartas(page).evaluateAll((l) =>
        l.flatMap((b) => {
          const face = b.querySelector('small')!.parentElement!
          const no = face.querySelector('small + span')!.firstChild!
          // Uma palavra partida ocupa mais de uma linha.
          const partida = [...no.textContent!.matchAll(/\S+/g)].some((w) => {
            const r = document.createRange()
            r.setStart(no, w.index)
            r.setEnd(no, w.index + w[0].length)
            return r.getClientRects().length > 1
          })
          return partida || face.scrollHeight > face.clientHeight || face.scrollWidth > face.clientWidth ? [no.textContent] : []
        }),
      )
      expect(problemas).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(largura)
    }
  })
}

for (const tema of ['light', 'dark'] as const) {
  test(`acessível e sem erros no tema ${tema}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    await abrir(page)
    const olhar = async () => expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    const m = await mesaDe(page)
    await achar(page, m, ids(m).slice(0, 2))
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await olhar()
    await achar(page, m, ids(m).slice(2))
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await olhar()
    expect(erros).toEqual([])
  })
}
