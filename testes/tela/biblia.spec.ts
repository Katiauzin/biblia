import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { LIVROS } from '../../src/nucleo/livros'
import type { Livro, Traducao } from '../../src/nucleo/tipos'
import { versiculo } from './texto'

const { versao, livros: fichas } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao
const capitulos = new Map(fichas.map((l) => [l.id, l.versiculos.length]))

/** As palavras de cada versículo, lidas do JSON sem passar pela busca do app. */
const palavras = LIVROS.flatMap((l) =>
  (JSON.parse(readFileSync(`public/biblia/blivre/${versao}/${l.id}.json`, 'utf8')) as Livro).capitulos.flatMap((c) =>
    c.versos.map((v) => ({
      testamento: l.testamento,
      l: l.id,
      texto: v.p.map((p) => (typeof p === 'string' ? p : 'a' in p ? p.a : '')).join(''),
      w: v.p
        .map((p) => (typeof p === 'string' ? p : 'a' in p ? p.a : ''))
        .join('')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u),
    })),
  ),
)
const conta = (inicio: string) => palavras.filter((x) => x.w.some((w) => w.startsWith(inicio)))
const total = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'versículo' : 'versículos'}`

const campo = (p: Page) => p.getByRole('searchbox', { name: 'Buscar na Bíblia' })
/** O total da busca por palavra. O outro aviso, que vem antes dele, fala das referências. */
const estado = (p: Page) => p.locator('main').getByRole('status').last()
const aviso = (p: Page) => p.locator('main').getByRole('status').first()
const achados = (p: Page) => p.getByRole('list', { name: 'Versículos achados' }).getByRole('link')
const livro = (p: Page, nome: string) => p.getByRole('button', { name: new RegExp(`^${nome} \\d+ capítulo`) })
const capitulo = (p: Page, n: number) => p.getByRole('button', { name: new RegExp(`^Capítulo ${n}( lido)?$`) })
/** Quanto a página passa da tela. innerWidth não serve: ele cresce junto com o que sobra. */
const sobraNaLargura = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width
const naTela = (p: Page, l: ReturnType<typeof livro>) => expect(l).toBeInViewport()

/** Põe linhas direto no banco do aparelho, como se fossem de outro dia. */
async function semear(page: Page, linhas: Record<string, object[]>) {
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'graoagrao' && d.version! >= 10))).toBe(true)
  await page.evaluate(
    (linhas) =>
      new Promise<void>((ok) => {
        const q = indexedDB.open('graoagrao')
        q.onsuccess = () => {
          const t = q.result.transaction(Object.keys(linhas), 'readwrite')
          for (const [tabela, todas] of Object.entries(linhas)) for (const x of todas) t.objectStore(tabela).put(x)
          t.oncomplete = () => (q.result.close(), ok())
        }
      }),
    linhas,
  )
}

/**
 * Corta a internet para alguns livros. `soltar` devolve, mas só depois de o app também ter tentado sozinho, uns instantes depois de abrir:
 * senão ele acharia os livros por conta própria e o botão de tentar de novo sairia da tela antes do toque.
 */
async function semLivros(page: Page, quais: RegExp, um: string) {
  let vezes = 0
  await page.context().route(quais, (r) => {
    if (r.request().url().endsWith(`/${um}.json`)) vezes++
    return r.abort()
  })
  return async () => {
    await expect.poll(() => vezes, { timeout: 20_000 }).toBeGreaterThan(1)
    await page.context().unroute(quais)
  }
}

test.setTimeout(90_000)

test.describe('navegar', () => {
  test('todos os 66 livros estão na tela, cada um com todos os capítulos', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/biblia')
    let soma = 0
    for (const l of LIVROS) {
      const n = capitulos.get(l.id)!
      soma += n
      const botao = page.getByRole('button', { name: `${l.nome} ${n} ${n === 1 ? 'capítulo' : 'capítulos'}`, exact: true })
      await expect(botao).toBeVisible()
      if (n === 1) continue
      await botao.click()
      await expect(page.getByRole('heading', { name: l.nome, exact: true, level: 2 })).toBeVisible()
      await expect(page.getByRole('list', { name: `Capítulos de ${l.nome}` }).getByRole('button')).toHaveCount(n)
    }
    expect(soma).toBe(1189)
    // livro de um capítulo só vai direto ao texto
    await livro(page, 'Judas').click()
    await expect(page).toHaveURL(/\/ler\?l=JUD&c=1$/)
  })

  test('livro, capítulo, leitura e o caminho de volta', async ({ page }) => {
    await page.goto('/biblia')
    await livro(page, 'João').scrollIntoViewIfNeeded()
    const antes = await page.evaluate(() => scrollY)
    await livro(page, 'João').click()
    await expect(page).toHaveURL(/\/biblia\?l=JHN$/)
    await expect(page.getByRole('heading', { name: 'João', exact: true })).toBeFocused()

    // o voltar da tela
    await page.getByRole('button', { name: 'Voltar aos livros' }).click()
    await expect(page).toHaveURL(/\/biblia$/)
    await expect(livro(page, 'João')).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(antes)

    await livro(page, 'João').click()
    await capitulo(page, 3).click()
    await expect(page).toHaveURL(/\/ler\?l=JHN&c=3$/)
    await expect(page.locator('main')).toContainText(versiculo('JHN', 3, 16))

    // o voltar do celular, passo a passo
    await page.goBack()
    await expect(page).toHaveURL(/\/biblia\?l=JHN$/)
    await expect(capitulo(page, 3)).toBeFocused()
    await page.goBack()
    await expect(page).toHaveURL(/\/biblia$/)
    await expect(livro(page, 'João')).toBeFocused()
    await naTela(page, livro(page, 'João'))
  })

  test('aberto direto em um livro, voltar leva à lista', async ({ page }) => {
    await page.goto('/biblia?l=PSA')
    await expect(capitulo(page, 150)).toBeVisible()
    await page.getByRole('button', { name: 'Voltar aos livros' }).click()
    await expect(page).toHaveURL(/\/biblia$/)
    await naTela(page, livro(page, 'Salmos'))
    // endereço estranho mostra a lista
    await page.goto('/biblia?l=XXX&c=abc')
    await expect(livro(page, 'Gênesis')).toBeVisible()
  })

  test('salta entre os testamentos', async ({ page }) => {
    await page.goto('/biblia')
    const novo = page.getByRole('button', { name: 'Novo Testamento' })
    await novo.click()
    await expect(page.getByRole('heading', { name: 'Novo Testamento' })).toBeFocused()
    await naTela(page, livro(page, 'Mateus'))
    await expect(novo).toHaveAttribute('aria-current', 'true')
    await page.getByRole('button', { name: 'Antigo Testamento' }).click()
    await naTela(page, livro(page, 'Gênesis'))
    await expect(novo).not.toHaveAttribute('aria-current', 'true')
  })

  test('escolher também o versículo', async ({ page }) => {
    await page.goto('/biblia?l=MRK')
    await page.getByRole('switch', { name: 'Escolher também o versículo' }).click()
    await capitulo(page, 5).click()
    await expect(page).toHaveURL(/l=MRK&c=5$/)
    await expect(page.getByRole('heading', { name: 'Marcos 5', exact: true })).toBeFocused()
    await expect(page.getByRole('list', { name: 'Versículos de Marcos 5' }).getByRole('button')).toHaveCount(43)
    await page.getByRole('button', { name: 'Voltar aos capítulos' }).click()
    await expect(capitulo(page, 5)).toBeFocused()
    await capitulo(page, 5).click()
    await page.getByRole('button', { name: 'Versículo 19', exact: true }).click()
    await expect(page).toHaveURL(/\/ler\?l=MRK&c=5&v=19$/)
  })

  test('capítulos lidos aparecem preenchidos', async ({ page }) => {
    await page.goto('/biblia')
    await expect(livro(page, 'João')).toBeVisible()
    await semear(page, { leituras: [1, 2, 15].map((c) => ({ cap: `JHN.${c}`, em: 1 })) })
    await page.reload()
    await page.getByRole('button', { name: 'João 21 capítulos, 3 lidos', exact: true }).click()
    await expect(page.getByRole('button', { name: /^Capítulo \d+ lido$/ })).toHaveText([/1/, /2/, /15/])
    const cor = (n: number) => capitulo(page, n).evaluate((e) => getComputedStyle(e).backgroundColor)
    expect(await cor(1)).not.toBe(await cor(3))
    // quem não distingue a cor vê o fio
    const fio = (n: number) => capitulo(page, n).evaluate((e) => getComputedStyle(e).borderBottomWidth)
    expect([await fio(1), await fio(3)]).toEqual(['4px', '0px'])
  })

  test('tudo pelo teclado', async ({ page }) => {
    await page.goto('/biblia')
    await livro(page, 'Gênesis').focus()
    await page.keyboard.press('ArrowRight')
    await expect(livro(page, 'Êxodo')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(livro(page, 'Números')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(livro(page, 'Deuteronômio')).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Levítico', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(capitulo(page, 1)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowLeft')
    await expect(capitulo(page, 6)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/ler\?l=LEV&c=6$/)
  })

  test('na folha da leitura, abre no capítulo atual e acha o livro pelo nome', async ({ page }) => {
    await page.goto('/ler?l=PSA&c=119')
    await page.getByRole('heading', { level: 1 }).getByRole('button').click()
    const folha = page.getByRole('dialog')
    await expect(capitulo(page, 119)).toHaveAttribute('aria-current', 'true')
    await naTela(page, capitulo(page, 119))
    // só a parte de baixo rola: o título e o X continuam na tela
    await naTela(page, folha.getByRole('button', { name: 'Fechar' }))
    await folha.getByRole('button', { name: 'Voltar aos livros' }).click()
    await naTela(page, livro(page, 'Salmos'))
    await folha.getByRole('searchbox').fill('corintios')
    await expect(folha.locator('[data-l]')).toHaveText([/^1 Coríntios/, /^2 Coríntios/])
    await folha.getByRole('searchbox').fill('xyz')
    await folha.getByRole('button', { name: 'Ver os 66 livros' }).click()
    await expect(folha.locator('[data-l]')).toHaveCount(66)
    await folha.getByRole('searchbox').fill('romanos')
    await folha.getByRole('searchbox').press('Enter')
    await capitulo(page, 8).click()
    await expect(page).toHaveURL(/l=ROM&c=8$/)
    await expect(folha).toBeHidden()
  })

  test('na folha da leitura, entende o texto como a tela Bíblia', async ({ page }) => {
    await page.goto('/ler?l=MRK&c=1')
    await page.getByRole('heading', { level: 1 }).getByRole('button').click()
    const folha = page.getByRole('dialog')
    const filtro = folha.getByRole('searchbox')
    const fala = folha.getByRole('status')
    await folha.getByRole('button', { name: 'Voltar aos livros' }).click()
    // o primeiro da lista é o que a tecla abre
    for (const [digitado, nome] of [
      ['jó', 'Jó'],
      ['jo', 'João'],
      ['II Reis', '2 Reis'],
    ]) {
      await filtro.fill(digitado)
      await expect(folha.locator('[data-l]').first()).toHaveText(new RegExp(`^${nome}\\d`))
      await filtro.press('Enter')
      await expect(folha.getByRole('heading', { name: nome, exact: true })).toBeFocused()
      await folha.getByRole('button', { name: 'Voltar aos livros' }).click()
    }
    await filtro.fill('zzz')
    await expect(fala).toHaveText('Nenhum livro começa com “zzz”.')
    await filtro.fill('joao 99')
    await expect(folha.getByText('João tem 21 capítulos.')).toBeVisible()
    await expect(folha.getByText('Nenhum livro')).toHaveCount(0)
    await folha.getByRole('button', { name: 'Ir para João', exact: true }).click()
    await expect(capitulo(page, 21)).toBeVisible()
    await folha.getByRole('button', { name: 'Voltar aos livros' }).click()
    await filtro.fill('corintios 13')
    await expect(fala).toHaveText('Ir para 1 Coríntios 13 ou 2 Coríntios 13')
    await folha.getByRole('button', { name: 'Ir para 2 Coríntios 13' }).click()
    await expect(page).toHaveURL(/l=2CO&c=13$/)
  })

  test('livro de um capítulo só também deixa escolher o versículo', async ({ page }) => {
    await page.goto('/biblia?l=JHN')
    await page.getByRole('switch', { name: 'Escolher também o versículo' }).click()
    await page.getByRole('button', { name: 'Voltar aos livros' }).click()
    await livro(page, 'Judas').click()
    await expect(page.getByRole('heading', { name: 'Judas 1', exact: true })).toBeFocused()
    await page.getByRole('button', { name: 'Voltar aos livros' }).click()
    await expect(livro(page, 'Judas')).toBeFocused()
    await livro(page, 'Judas').click()
    await page.getByRole('button', { name: 'Versículo 5', exact: true }).click()
    await expect(page).toHaveURL(/\/ler\?l=JUD&c=1&v=5$/)
  })

  test('cada grupo de livros é uma lista com nome', async ({ page }) => {
    await page.goto('/biblia')
    for (const g of new Set(LIVROS.map((l) => l.grupo))) await expect(page.getByRole('list', { name: g, exact: true })).toHaveCount(1)
  })

  test('leva às Anotações e aos Guardados, com as quantidades', async ({ page, context }) => {
    const caminhos = page.getByRole('navigation', { name: 'O que você guardou' }).getByRole('link')
    await page.goto('/biblia')
    await expect(caminhos).toHaveText(['Anotações ', 'Guardados '])
    await expect(livro(page, 'Gênesis')).toBeVisible()
    const semNada = await livro(page, 'Gênesis').boundingBox()
    await semear(page, {
      notas: Array.from({ length: 128 }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'x', em: i })),
      marcacoes: [1, 2, 3].map((v) => ({ ref: `GEN.1.${v}`, cor: 'verde', em: v })),
      favoritos: [1, 2].map((v) => ({ ref: `GEN.2.${v}`, em: v })),
    })
    await page.reload()
    await expect(caminhos).toHaveText(['Anotações 128', 'Guardados 5'])
    // os números não empurram nada
    expect(await livro(page, 'Gênesis').boundingBox()).toEqual(semNada)
    const ladoALado = async (width: number) => {
      await page.setViewportSize({ width, height: 640 })
      const [a, b] = [(await caminhos.nth(0).boundingBox())!, (await caminhos.nth(1).boundingBox())!]
      expect(a.y, `lado a lado em ${width}`).toBe(b.y)
      expect(Math.min(a.height, b.height)).toBeGreaterThanOrEqual(44)
      expect(b.x + b.width).toBeLessThanOrEqual(width - 24)
      await naTela(page, livro(page, 'Levítico'))
    }
    for (const width of [320, 360, 390, 1280]) await ladoALado(width)
    // o que muda em outra aba aparece aqui
    const outra = await context.newPage()
    await outra.goto('/ler?l=JHN&c=3')
    await outra.getByText(versiculo('JHN', 3, 16)).click()
    await outra.getByRole('button', { name: 'Favoritar' }).click()
    await expect(caminhos.nth(1)).toHaveText('Guardados 6')
    await outra.close()

    // quem guardou muito
    await semear(page, { marcacoes: Array.from({ length: 1200 }, (_, i) => ({ ref: `PSA.${1 + (i % 150)}.${1 + Math.floor(i / 150)}`, cor: 'azul', em: i })) })
    await page.reload()
    await expect(caminhos.nth(1)).toHaveText('Guardados 1.206')
    for (const width of [360, 390, 1280]) await ladoALado(width)

    await caminhos.nth(0).click()
    await expect(page).toHaveURL(/\/guardados\?ver=anotacoes$/)
    await page.goBack()
    await caminhos.nth(1).click()
    await expect(page).toHaveURL(/\/guardados$/)
  })

  test('sem acesso ao que está guardado, os dois caminhos continuam lá', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
    await page.goto('/biblia')
    await expect(page.locator('main').getByRole('link', { name: 'Guardados', exact: true })).toBeVisible()
    await page.locator('main').getByRole('link', { name: 'Anotações', exact: true }).click()
    await expect(page).toHaveURL(/ver=anotacoes$/)
    expect(erros).toEqual([])
  })
})

test.describe('buscar', () => {
  test('a contagem bate com o texto, com ou sem acento', async ({ page }) => {
    await page.goto('/biblia')
    for (const [digitado, inicio] of [
      ['amor', 'amor'],
      ['coração', 'coracao'],
      ['MISERICORDIA', 'misericordia'],
      ['água', 'agua'],
      ['jerusalem', 'jerusalem'],
    ]) {
      await campo(page).fill(digitado)
      await expect(estado(page)).toHaveText(total(conta(inicio).length))
      await expect(achados(page)).toHaveCount(30)
    }
    await expect(page).toHaveURL(/\?q=jerusalem$/)
    await page.reload()
    await expect(campo(page)).toHaveValue('jerusalem')
    await expect(estado(page)).toHaveText(total(conta('jerusalem').length))
  })

  test('destaca a palavra certa, com acento, e abre no versículo', async ({ page }) => {
    await page.goto('/biblia?q=coracao')
    await expect(estado(page)).toContainText('versículos')
    for (const m of await achados(page).locator('mark').allTextContents()) expect(m).toMatch(/^cora[çc]/i)
    const inicio = versiculo('GEN', 1, 1).split(' ').slice(0, 3).join(' ')
    await campo(page).fill(`"${inicio.toLowerCase()}"`)
    await expect(estado(page)).toHaveText('1 versículo')
    await expect(achados(page)).toContainText(versiculo('GEN', 1, 1))
    await expect(achados(page).locator('mark')).toHaveCount(1)
    await expect(achados(page).locator('mark')).toHaveText(inicio)
    await achados(page).click()
    await expect(page).toHaveURL(/\/ler\?l=GEN&c=1&v=1$/)
  })

  test('entre aspas é a frase exata', async ({ page }) => {
    const frase = palavras.filter(({ w }) => w.some((x, i) => x === 'reino' && w[i + 1] === 'de' && w[i + 2] === 'deus')).length
    await page.goto('/biblia')
    await campo(page).fill('“Reino de Deus”')
    await expect(estado(page)).toHaveText(total(frase))
    await campo(page).fill('reino de Deus')
    await expect(estado(page)).not.toHaveText(total(frase))
  })

  test('referência: abre com Enter e oferece o outro livro', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).fill('Jo 3')
    await expect(page.getByRole('button', { name: 'Ir para João 3' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ir para Jó 3' })).toBeVisible()
    await campo(page).fill('Jo 3.16')
    await expect(page.getByRole('button', { name: 'Ir para João 3:16' })).toBeVisible()
    await campo(page).press('Enter')
    await expect(page).toHaveURL(/\/ler\?l=JHN&c=3&v=16$/)
    await page.goBack()
    await expect(campo(page)).toHaveValue('Jo 3.16')
  })

  test('referência em outros jeitos de escrever e de falar', async ({ page }) => {
    await page.goto('/biblia')
    for (const [digitado, ...botoes] of [
      ['corintios 13', '1 Coríntios 13', '2 Coríntios 13'],
      ['timoteo 3:16', '1 Timóteo 3:16', '2 Timóteo 3:16'],
      ['João capítulo 3', 'João 3'],
      ['João 3 versículo 16', 'João 3:16'],
      ['Mateus 5 a 7', 'Mateus 5'],
      ['Salmo 23.', 'Salmo 23'],
      ['João 3:', 'João 3'],
    ]) {
      await campo(page).fill(digitado)
      await expect(page.locator('main').getByRole('button', { name: /^Ir para/ })).toHaveText(botoes.map((b) => `Ir para ${b}`))
      await expect(page.getByText('Nenhum versículo')).toHaveCount(0)
    }
  })

  test('o leitor de tela ouve a resposta, uma vez só', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).fill('a')
    await expect(aviso(page)).toHaveText('Digite pelo menos duas letras.')
    await campo(page).fill('joão 99')
    await expect(aviso(page)).toHaveText('João tem 21 capítulos.')
    await campo(page).fill('jo 3')
    await expect(aviso(page)).toHaveText('Ir para João 3 ou Jó 3')
    await campo(page).fill('amor')
    await expect(estado(page)).toHaveText(total(conta('amor').length))
    await expect(aviso(page)).toHaveText('')
  })

  test('a tecla de buscar abre o livro e fecha o teclado', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).fill('genesis')
    await expect(estado(page)).toHaveText(/^Nenhum versículo/)
    await campo(page).press('Enter')
    await expect(page).toHaveURL(/\/biblia\?l=GEN$/)
    await expect(page.getByRole('heading', { name: 'Gênesis', exact: true })).toBeFocused()
  })

  test('diz quantos têm a palavra igual e quantos só começam assim', async ({ page }) => {
    // "Fê-lo" é outra palavra: não conta como "fé" nem vem antes dela.
    const iguais = palavras.filter(({ texto }) => /(?<!\p{L})fé(?!\p{L})/iu.test(texto)).length
    expect(iguais).toBeLessThan(palavras.filter(({ w }) => w.includes('fe')).length)
    expect(iguais).toBeLessThan(conta('fe').length)
    await page.goto('/biblia?q=fé')
    await expect(estado(page)).toHaveText(total(conta('fe').length))
    await expect(page.getByText(`${iguais} com a palavra “fé”. Os outros têm palavras que começam assim.`)).toBeVisible()
    for (const t of await achados(page).locator('mark').allTextContents()) expect(t).not.toMatch(/^fê/i)
    // quando todos são iguais, o total já diz tudo
    await campo(page).fill('"reino de Deus"')
    await expect(estado(page)).not.toHaveText(total(conta('fe').length))
    await expect(page.getByText('começam assim')).toHaveCount(0)
  })

  test('Marcos 5:19 abre o bloco unido, que aparece uma vez só na busca', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).fill('Marcos 5:19')
    await campo(page).press('Enter')
    await expect(page).toHaveURL(/\/ler\?l=MRK&c=5&v=19$/)
    await page.goto('/biblia')
    await campo(page).fill(`"${versiculo('MRK', 5, 19).replace(/["“”]/g, ' ').split(/\s+/).slice(-6).join(' ')}"`)
    await expect(estado(page)).toHaveText('1 versículo')
    await expect(achados(page)).toContainText('Marcos 5:18-19')
  })

  test('fora do que existe: explica e leva ao livro', async ({ page }) => {
    await page.goto('/biblia?q=João 99')
    await expect(page.getByText('João tem 21 capítulos.')).toBeVisible()
    await page.getByRole('button', { name: 'Ir para João' }).click()
    await expect(page).toHaveURL(/\/biblia\?l=JHN$/)
    await expect(capitulo(page, 21)).toBeVisible()
    await expect(campo(page)).toHaveValue('')
    await page.goBack()
    await expect(campo(page)).toHaveValue('João 99')
  })

  test('nome de livro que também é palavra mostra os dois', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).fill('judas')
    await expect(page.getByRole('button', { name: 'Ir para Judas' })).toBeVisible()
    await expect(estado(page)).toHaveText(total(conta('judas').length))
    // com versículos na tela, Enter só fecha o teclado
    await campo(page).press('Enter')
    await expect(page).toHaveURL(/\/biblia\?q=judas$/)
    // quando a palavra não aparece no texto, Enter abre o livro
    expect(conta('eclesiastes')).toEqual([])
    await campo(page).fill('eclesiastes')
    await expect(estado(page)).toHaveText(/^Nenhum versículo/)
    await campo(page).press('Enter')
    await expect(page).toHaveURL(/\/biblia\?l=ECC$/)
  })

  test('filtra por testamento e por livro', async ({ page }) => {
    const luz = conta('luz')
    await page.goto('/biblia?q=luz')
    await expect(estado(page)).toHaveText(total(luz.length))
    const onde = page.getByRole('combobox', { name: 'Onde buscar' })
    await onde.selectOption('NT')
    await expect(estado(page)).toHaveText(total(luz.filter((x) => x.testamento === 'NT').length))
    const joao = luz.filter((x) => x.l === 'JHN').length
    await expect(onde.getByRole('option', { name: `João (${joao})`, exact: true })).toBeAttached()
    await onde.selectOption('JHN')
    await expect(estado(page)).toHaveText(total(joao))
    for (const t of await achados(page).allTextContents()) expect(t).toMatch(/^João \d/)
    await expect(page).toHaveURL(/q=luz&em=JHN$/)
    // sem nada no livro escolhido, oferece o resto
    const falta = ['arca', 'leao', 'camelo', 'cedro'].find((w) => conta(w).length > 1 && !conta(w).some((x) => x.l === 'JHN'))!
    await campo(page).fill(falta)
    await expect(estado(page)).toHaveText(`Nenhum versículo em João com “${falta}”`)
    await page.getByRole('button', { name: 'Buscar em toda a Bíblia' }).click()
    await expect(estado(page)).toHaveText(total(conta(falta).length))
  })

  test('voltar da leitura mantém busca, filtro, quantidade e rolagem', async ({ page }) => {
    await page.goto('/biblia?q=terra')
    await page.getByRole('combobox', { name: 'Onde buscar' }).selectOption('AT')
    await expect(estado(page)).toHaveText(total(conta('terra').filter((x) => x.testamento === 'AT').length))
    await page.getByRole('button', { name: 'Mostrar mais' }).click()
    await expect(achados(page)).toHaveCount(60)
    await expect(achados(page).nth(30)).toBeFocused()
    await achados(page).nth(44).scrollIntoViewIfNeeded()
    const antes = await page.evaluate(() => scrollY)
    expect(antes).toBeGreaterThan(1000)
    await achados(page).nth(44).click()
    await expect(page).toHaveURL(/\/ler\?/)
    await page.goBack()
    await expect(achados(page)).toHaveCount(60)
    await expect(campo(page)).toHaveValue('terra')
    await expect(page.getByRole('combobox', { name: 'Onde buscar' })).toHaveValue('AT')
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(antes)
  })

  test('digitando rápido, fica o resultado do último texto', async ({ page }) => {
    await page.goto('/biblia')
    await campo(page).pressSequentially('pastor de ovelhas', { delay: 5 })
    for (let i = 0; i < 'pastor de ovelhas'.length; i++) await campo(page).press('Backspace')
    await campo(page).pressSequentially('farinha', { delay: 5 })
    await expect(estado(page)).toHaveText(total(conta('farinha').length))
    await campo(page).fill('')
    await expect(livro(page, 'Gênesis')).toBeVisible()
    await expect(page).toHaveURL(/\/biblia$/)
    await expect(livro(page, 'Gênesis')).toBeVisible()
  })

  test('tocar em "Bíblia" no menu limpa a busca', async ({ page }) => {
    await page.goto('/biblia?q=luz&em=NT')
    await expect(estado(page)).toContainText('versículos')
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Bíblia' }).click()
    await expect(campo(page)).toHaveValue('')
    await expect(livro(page, 'Gênesis')).toBeVisible()
  })

  test('nome conhecido que não está no texto da Bíblia leva ao trecho', async ({ page }) => {
    const passagens = page.getByRole('list', { name: 'Passagens com esse nome' })
    await page.goto('/biblia')
    await campo(page).fill('parábola do filho pródigo')
    await expect(passagens.getByRole('heading')).toHaveText(['O filho pródigo'])
    await expect(aviso(page)).toHaveText('O filho pródigo')
    await campo(page).fill('filho pródigo')
    await expect(estado(page)).toHaveText('Nenhum versículo com “filho pródigo”')
    // só oferece palavra que acha alguma coisa
    await expect(page.getByRole('button', { name: /^Buscar só/ })).toHaveText(['Buscar só “filho”'])
    await passagens.getByRole('link', { name: 'Lucas 15:11-32' }).click()
    await expect(page).toHaveURL(/\/ler\?l=LUK&c=15&v=11-32$/)
    await expect(page.locator('[data-v="11"]')).toBeInViewport()
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(campo(page)).toHaveValue('filho pródigo')
    // o que está em mais de um lugar mostra todos, e os versículos continuam embaixo
    await campo(page).fill('pai nosso')
    await expect(passagens.getByRole('link')).toHaveText(['Mateus 6:9-13', 'Lucas 11:1-4'])
    await expect(achados(page)).toHaveCount(30)
    // palavra comum não vira passagem
    await campo(page).fill('jesus')
    await expect(estado(page)).toHaveText(total(conta('jesus').length))
    await expect(passagens).toHaveCount(0)
  })

  test('sem nenhuma palavra que ache, não oferece caminho que não leva a nada', async ({ page }) => {
    await page.goto('/biblia?q=xilofone violoncelo')
    await expect(estado(page)).toHaveText('Nenhum versículo com “xilofone violoncelo”')
    await expect(page.getByText('Tente outra palavra ou só o começo dela.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Buscar/ })).toHaveCount(0)
    await campo(page).fill('“amor deus”')
    await page.getByRole('button', { name: 'Buscar sem as aspas' }).click()
    await expect(campo(page)).toHaveValue('amor deus')
    await expect(achados(page).first()).toBeVisible()
  })

  test('texto estranho não quebra', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.goto('/biblia')
    for (const t of ['z', '<b>oi</b>', '"amor', '""', '***', 'e a o', '(', '\\', '%', '😀', 'x'.repeat(200)]) {
      await campo(page).fill(t)
      await expect(campo(page)).toHaveValue(t)
    }
    await expect(estado(page)).toContainText('Nenhum versículo')
    await campo(page).fill('z')
    await expect(page.getByText('Digite pelo menos duas letras.')).toBeVisible()
    await campo(page).fill('amor xilofone')
    await page.getByRole('button', { name: 'Buscar só “amor”' }).click()
    await expect(estado(page)).toHaveText(total(conta('amor').length))
    expect(erros).toEqual([])
  })

  test('sem todos os livros, busca nos que tem e diz quantos faltam', async ({ page }) => {
    const soltar = await semLivros(page, /\/(PSA|JHN)\.json$/, 'PSA')
    await page.goto('/biblia?q=luz')
    await expect(estado(page)).toHaveText(total(conta('luz').filter((x) => x.l !== 'PSA' && x.l !== 'JHN').length))
    await expect(page.getByText('2 livros ficaram de fora porque ainda não estão neste aparelho.')).toBeVisible()
    await soltar()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(estado(page)).toHaveText(total(conta('luz').length))
    await expect(page.getByText('ficaram de fora')).toBeHidden()
  })

  test('sem nenhum livro, explica e deixa tentar de novo', async ({ page }) => {
    const soltar = await semLivros(page, /\/biblia\/blivre\//, 'GEN')
    await page.goto('/biblia?q=luz')
    await expect(page.getByRole('heading', { name: 'A Bíblia ainda não está neste aparelho' })).toBeVisible()
    await soltar()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(estado(page)).toHaveText(total(conta('luz').length))
  })
})

test.describe('em economia de dados', () => {
  test.beforeEach(({ page }) => page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } })))
  /** Livros pedidos à internet. */
  const contarPedidos = (page: Page) => {
    const livros = new Set<string>()
    page.context().on('request', (r) => {
      const id = /\/([A-Z0-9]{3})\.json$/.exec(r.url())?.[1]
      if (id) livros.add(id)
    })
    return livros
  }

  test('buscar não baixa a Bíblia sem perguntar', async ({ page }) => {
    const pedidos = contarPedidos(page)
    await page.goto('/biblia')
    await campo(page).tap()
    await campo(page).fill('luz')
    await expect(page.getByRole('heading', { name: 'A Bíblia ainda não está neste aparelho' })).toBeVisible()
    await expect(page.getByText(/Seu aparelho está economizando dados.*São até \d MB\./)).toBeVisible()
    await page.waitForTimeout(2500)
    expect([...pedidos]).toEqual([])
    await page.getByRole('button', { name: 'Guardar agora' }).click()
    await expect(estado(page)).toHaveText(total(conta('luz').length), { timeout: 30_000 })
    expect(pedidos.size).toBe(66)
  })

  test('busca no que já está no aparelho e oferece o resto', async ({ page }) => {
    await page.goto('/ler?l=JHN&c=1')
    await expect(page.locator('main')).toContainText(versiculo('JHN', 1, 1))
    const pedidos = contarPedidos(page)
    await page.goto('/biblia?q=luz')
    await expect(estado(page)).toHaveText(total(conta('luz').filter((x) => x.l === 'JHN').length))
    await expect(page.getByText(/^65 livros ficaram de fora .* usa até \d MB\.$/)).toBeVisible()
    expect([...pedidos]).toEqual([])
    await page.getByRole('button', { name: 'Guardar agora' }).click()
    await expect(estado(page)).toHaveText(total(conta('luz').length), { timeout: 30_000 })
    await expect(page.getByText('ficaram de fora')).toBeHidden()
  })
})

test('com a letra do navegador a 200% e em celular pequeno, nada passa da largura e nenhum nome se parte', async ({ page }) => {
  for (const [width, height] of [
    [195, 422],
    [240, 426],
    [260, 563],
    [299, 600],
    [320, 568],
    [360, 640],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [endereco, pronto] of [
      ['/biblia', () => livro(page, 'Apocalipse')],
      ['/biblia?l=1TH', () => capitulo(page, 5)],
      ['/biblia?l=DEU', () => capitulo(page, 34)],
      ['/biblia?l=PSA', () => capitulo(page, 150)],
      ['/biblia?l=SNG&c=2', () => page.getByRole('button', { name: 'Versículo 1', exact: true })],
      ['/biblia?q=misericordia', () => achados(page).first()],
      ['/biblia?q=multiplicação dos pães', () => page.getByRole('link', { name: 'João 6:1-15' })],
    ] as const) {
      await page.goto(endereco)
      await expect(pronto()).toBeVisible()
      expect.soft(await sobraNaLargura(page), `${endereco} em ${width}`).toBeLessThanOrEqual(0)
      // Uma palavra em duas linhas tem mais de um retângulo. O texto da Bíblia tem as regras dele.
      const partidas = await page.locator('main').evaluate((m, largura) => {
        const ruins: string[] = []
        const nos = document.createTreeWalker(m, NodeFilter.SHOW_TEXT)
        for (let n = nos.nextNode(); n; n = nos.nextNode()) {
          const e = n.parentElement!
          if (!e.checkVisibility() || e.closest('.so, select, li a[href*="/ler"] > span:last-child')) continue
          for (const p of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
            const r = document.createRange()
            r.setStart(n, p.index)
            r.setEnd(n, p.index + p[0].length)
            const caixas = [...r.getClientRects()]
            if (new Set(caixas.map((c) => Math.round(c.top))).size > 1 || caixas.some((c) => c.right > largura + 0.5 && c.width > 1)) ruins.push(p[0])
          }
        }
        return [...new Set(ruins)]
      }, width)
      expect.soft(partidas, `${endereco} em ${width}`).toEqual([])
    }
  }
})

test('no alto contraste do aparelho, o campo e os capítulos continuam visíveis', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/biblia')
  await semear(page, { leituras: [{ cap: 'JHN.1', em: 1 }] })
  const caixa = campo(page).locator('..')
  await expect(caixa).toHaveCSS('border-top-width', '1px')
  await expect(caixa).toHaveCSS('outline-style', 'none')
  await campo(page).focus()
  await expect(caixa).toHaveCSS('outline-style', 'solid')
  await page.goto('/biblia?l=JHN')
  await expect(capitulo(page, 1)).toHaveCSS('border-bottom-width', '4px')
  await expect(capitulo(page, 2)).toHaveCSS('border-bottom-width', '1px')
})

for (const tema of ['claro', 'escuro'] as const) {
  test(`acessível no tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    for (const [endereco, pronto] of [
      ['/biblia', () => livro(page, 'Gênesis')],
      ['/biblia?l=JHN', () => capitulo(page, 21)],
      ['/biblia?l=JHN&c=3', () => page.getByRole('button', { name: 'Versículo 36', exact: true })],
      ['/biblia?q=judas', () => estado(page)],
      ['/biblia?q=amor&em=PSA', () => estado(page)],
      ['/biblia?q=Jo 3', () => page.getByRole('button', { name: 'Ir para Jó 3' })],
      ['/biblia?q=amor xilofone', () => estado(page)],
      ['/biblia?q=última ceia', () => estado(page)],
    ] as const) {
      await page.goto(endereco)
      await expect(pronto()).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-tema', tema)
      const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
      expect(violations.map((v) => `${endereco} ${v.id}: ${v.nodes[0].html}`)).toEqual([])
      expect(await sobraNaLargura(page), endereco).toBeLessThanOrEqual(0)
    }
  })
}
