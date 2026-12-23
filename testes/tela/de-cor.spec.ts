import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { cortes, daParte, partes } from '../../src/nucleo/decor'
import { palavrasDe, pedacos } from '../../src/nucleo/jogos'
import { formatar, lerCodigo } from '../../src/nucleo/referencia'
import type { Revisao } from '../../src/nucleo/rever'
import { BASE, EXTRAS, type IdVersao } from '../../src/nucleo/versoes'
import { versiculo } from './texto'

const texto = (ref: string, v?: IdVersao) => {
  const r = lerCodigo(ref)!
  return versiculo(r.l, r.c, r.v, v)
}
const sugestoes = JSON.parse(readFileSync('src/conteudo/sugestoes-de-cor.json', 'utf8')) as string[]
const CURTO = 'PSA.23.1'
const COMPRIDO = 'JHN.15.16'
const OUTRA = EXTRAS[0].id

const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const botao = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name, exact: typeof name === 'string' })
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })

const guardados = (page: Page): Promise<Revisao[]> =>
  page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const r = pedido.result.transaction('rever').objectStore('rever').getAll()
    await new Promise((ok) => (r.onsuccess = ok))
    pedido.result.close()
    return r.result
  })
const semear = (page: Page, lista: Revisao[]) =>
  page.evaluate(async (lista) => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const t = pedido.result.transaction('rever', 'readwrite')
    for (const x of lista) t.objectStore('rever').put(x)
    await new Promise((ok) => (t.oncomplete = ok))
    pedido.result.close()
  }, lista)
const deCor = (ref: string, feito: number, mais: Partial<NonNullable<Revisao['decor']>> = {}, em = 1): Revisao => ({ item: `decor/${ref}`, passo: 0, vence: 1, em, decor: { feito, versao: BASE, ...mais }, ...(feito < 4 && { fora: true as const }) })
const ajustes = (page: Page, a: object) => page.addInitScript((a) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', a), JSON.stringify({ animacoes: 'reduzir', ...a }))

async function aLista(page: Page) {
  await page.goto('/de-cor')
  await expect(page.getByRole('region', { name: 'Para começar' })).toBeVisible({ timeout: 25_000 })
}
async function abrir(page: Page, ref: string) {
  await page.goto(`/de-cor?ref=${ref}`)
  await expect(h1(page)).toHaveText(formatar(lerCodigo(ref)!), { timeout: 25_000 })
}
/** Dá um toque ou aperta Enter, conforme quem está usando. */
type Tocar = (l: Locator) => Promise<void>
const dedo: Tocar = async (l) => {
  await l.click()
  // O app conta dois toques rápidos no mesmo ponto como um só.
  await l.page().waitForTimeout(360)
}
const enter: Tocar = async (l) => {
  await l.press('Enter')
}

const daVez = (page: Page) => page.locator('[data-vez="true"]').evaluate((e) => e.lastElementChild!.textContent!)
const soltas = (page: Page) => page.getByRole('group', { name: 'Palavras' }).getByRole('button')
async function completar(page: Page, tocar = dedo) {
  await expect(h1(page)).toHaveText('Complete o versículo')
  for (let n = await soltas(page).count(); n; n--) {
    await tocar(soltas(page).and(botao(page, await daVez(page))).first())
    await expect(n > 1 ? soltas(page) : resposta(page)).toHaveCount(n > 1 ? n - 1 : 1)
  }
}
async function montar(page: Page, t: string, tocar = dedo) {
  await expect(h1(page)).toHaveText('Ponha o versículo na ordem')
  for (const p of pedacos(t, cortes(t))) await tocar(page.getByRole('group', { name: 'Pedaços do versículo' }).getByRole('button', { name: p, exact: true }).first())
  await tocar(botao(page, 'Conferir'))
  await expect(h1(page)).toHaveText('O versículo está na ordem')
}
const letras = (page: Page) => page.getByRole('main').getByRole('button', { name: /^Começa com / })
async function levantar(page: Page, t: string, tocar = dedo) {
  await expect(h1(page)).toHaveText('Diga o versículo de cor')
  await tocar(botao(page, 'Levantar o pano'))
  for (let i = pedacos(t, cortes(t)).length - 1; i; i--) await tocar(botao(page, 'Levantar mais um pedaço'))
}

async function semFalhaDeAcesso(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([])
}
/** No celular de mentira, innerWidth cresce junto com o que sobra. Vale a largura pedida. */
const semRolarParaOLado = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
/** O que se toca e é menor que um dedo. */
const pequenos = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main :is(button, a, label)')].flatMap((e) => {
      const r = e.getBoundingClientRect()
      return r.width && (r.width < 43.5 || r.height < 43.5) ? [`${e.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`] : []
    }),
  )

test('do começo ao fim: quatro passos, e o versículo volta amanhã', async ({ page }) => {
  const t = texto(CURTO)
  await abrir(page, CURTO)
  await expect(h1(page)).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveText(t)
  await expect(page.getByText('Leia uma vez, em voz alta se puder.')).toBeVisible()
  await expect(botao(page, 'Ouvir')).toBeVisible()
  await dedo(botao(page, 'Começar'))

  await expect(h1(page)).toBeFocused()
  await completar(page)
  await expect(resposta(page)).toBeFocused()
  await expect(resposta(page)).toContainText('As palavras voltaram para o lugar')
  await expect.poll(() => guardados(page)).toMatchObject([{ item: `decor/${CURTO}`, fora: true, decor: { feito: 1, versao: BASE } }])
  await dedo(botao(page, 'Próximo passo'))

  await montar(page, t)
  await dedo(botao(page, 'Próximo passo'))

  await expect(h1(page)).toHaveText('Diga o versículo')
  await expect(botao(page, 'Lembrei de todas')).toBeVisible()
  // As palavras de uma letra não têm o que esconder.
  await expect(letras(page)).toHaveCount(palavrasDe(t).filter((p) => p.replace(/[^\p{L}]/gu, '').length > 1).length)
  await dedo(letras(page).first())
  await expect(botao(page, 'Precisei ver 1 palavra')).toBeVisible()
  await dedo(letras(page).first())
  await dedo(botao(page, 'Precisei ver 2 palavras'))
  await expect(resposta(page)).toContainText('Você viu 2 palavras e disse as outras.')
  await dedo(botao(page, 'Próximo passo'))

  const linhas = page.getByRole('main').getByRole('listitem')
  // Coberto, o texto não existe nem para o leitor de tela.
  await expect(linhas.first()).toHaveText('', { useInnerText: true })
  await levantar(page, t)
  await expect(linhas).toHaveText(pedacos(t, cortes(t)))
  await expect(page.getByText(/ponto|%/)).toHaveCount(0)
  await dedo(botao(page, 'Lembrei'))

  await expect(h1(page)).toHaveText('Guardado de cor')
  await expect(h1(page)).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveText(t)
  await expect(page.getByText('Ele volta amanhã, para você lembrar.')).toBeVisible()
  const [r] = await guardados(page)
  expect(r).toMatchObject({ passo: 0, decor: { feito: 4, versao: BASE } })
  expect(r.fora).toBeUndefined()

  // Ler e voltar não desfaz o fim.
  await link(page, 'Ler o capítulo').click()
  await expect(page).toHaveURL(/\/ler\?l=PSA&c=23&v=1&de=de-cor/)
  await botao(page, 'Voltar ao versículo').click()
  await expect(h1(page)).toHaveText('Guardado de cor')
  await expect(link(page, 'Compartilhar')).toHaveAttribute('href', `/compartilhar?ref=${CURTO}`)

  // Quem volta a ele por outro caminho começa pela abertura, e nada do que fez se perde.
  await link(page, 'Ver meus versículos').click()
  await page.getByRole('region', { name: 'Seus versículos' }).getByRole('link').click()
  await expect(page.getByText('Este você já guardou. Dá para treinar sempre que quiser.')).toBeVisible()
  await dedo(botao(page, 'Dizer de cor'))
  await expect(h1(page)).toHaveText('Diga o versículo de cor')
})

test('completar: a palavra errada volta, e depois de dois enganos a certa ganha uma borda', async ({ page }) => {
  await abrir(page, CURTO)
  await dedo(botao(page, 'Começar'))
  const certa = await daVez(page)
  const errada = soltas(page).filter({ hasNotText: certa }).first()
  const n = await soltas(page).count()
  await dedo(errada)
  await expect(page.getByText('Ainda não é essa. Tente outra.')).toBeVisible()
  await expect(soltas(page)).toHaveCount(n)
  await expect(page.locator('[data-dica="true"]')).toHaveCount(0)
  await dedo(errada)
  // Quem ouve a tela não vê a borda: a frase diz qual é a palavra.
  await expect(page.getByRole('status').filter({ hasText: `A palavra é “${certa}”. Ela está com uma borda.` })).toBeVisible()
  await expect(page.locator('[data-dica="true"]')).toHaveText(certa)
  // Espiar o versículo não muda nada do que já foi feito.
  await dedo(botao(page, 'Ver o versículo'))
  await expect(page.getByRole('dialog').getByRole('blockquote')).toHaveText(texto(CURTO))
  await page.keyboard.press('Escape')
  await expect(soltas(page)).toHaveCount(n)
  await dedo(botao(page, certa))
  await expect(page.locator('[data-dica="true"]')).toHaveCount(0)
})

test('montar: o que está fora do lugar volta, e o começo certo fica', async ({ page }) => {
  const t = texto('ROM.12.21')
  const p = pedacos(t, cortes(t))
  await abrir(page, 'ROM.12.21')
  await dedo(botao(page, 'Começar'))
  await completar(page)
  await dedo(botao(page, 'Próximo passo'))
  await expect(botao(page, 'Conferir')).toBeDisabled()
  for (const x of [p[0], ...p.slice(1).reverse()]) await dedo(botao(page, x))
  await dedo(botao(page, 'Conferir'))
  await expect(page.getByText('Ainda não. O primeiro pedaço já está certo. Continue daí.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Linha do versículo' }).getByRole('listitem')).toHaveText([p[0]])
})

test('parar no meio e voltar outro dia: continua do passo certo', async ({ page }) => {
  await page.goto('/de-cor')
  await page.getByRole('region', { name: 'Para começar' }).getByRole('link', { name: /Salmo 23:1/ }).click({ timeout: 25_000 })
  await dedo(botao(page, 'Começar'))
  await dedo(soltas(page).and(botao(page, await daVez(page))).first())
  const faltam = await soltas(page).count()
  // Recarregar no meio de um passo não perde o que já foi posto.
  await page.reload()
  await expect(soltas(page)).toHaveCount(faltam, { timeout: 25_000 })
  await completar(page)
  await expect.poll(async () => (await guardados(page))[0]?.decor?.feito).toBe(1)
  await dedo(botao(page, 'Parar aqui'))
  // De volta à lista de onde veio, com o bordado e o passo.
  await expect(h1(page)).toHaveText('Guardar de cor')
  const meu = page.getByRole('region', { name: 'Seus versículos' }).getByRole('link')
  await expect(meu).toContainText('Próximo passo: 2 de 4')
  await expect(page.getByRole('region', { name: 'Para começar' }).getByRole('link')).toHaveCount(6)

  // Outro dia, a aba é outra.
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await meu.click({ timeout: 25_000 })
  await expect(page.getByText('Você já fez 1 dos 4 passos. Dá para continuar de onde parou.')).toBeVisible()
  await dedo(botao(page, 'Continuar'))
  // O número é o mesmo que a pessoa vê no alto do passo.
  await expect(page.getByText('Passo 2 de 4', { exact: true })).toBeVisible()
  await expect(h1(page)).toHaveText('Ponha o versículo na ordem')
})

test('quero treinar mais volta um passo e não tira nada', async ({ page }) => {
  await aLista(page)
  await semear(page, [deCor(CURTO, 3)])
  await abrir(page, CURTO)
  await dedo(botao(page, 'Continuar'))
  await levantar(page, texto(CURTO))
  await dedo(botao(page, 'Quero treinar mais'))
  await expect(h1(page)).toHaveText('Diga o versículo')
  await expect(h1(page)).toBeFocused()
  expect((await guardados(page))[0].decor!.feito).toBe(3)
  await dedo(botao(page, 'Lembrei de todas'))
  await expect(resposta(page)).toContainText('Só com as primeiras letras!')
  await dedo(botao(page, 'Próximo passo'))
  // O pano voltou a cobrir tudo.
  await expect(botao(page, 'Levantar o pano')).toBeVisible()
})

test('dois toques rápidos não pulam um passo', async ({ page }) => {
  await abrir(page, CURTO)
  await botao(page, 'Começar').dblclick()
  await completar(page)
  await botao(page, 'Próximo passo').dblclick()
  await expect(h1(page)).toHaveText('Ponha o versículo na ordem')
  await expect(page.getByRole('list', { name: 'Linha do versículo' }).getByRole('listitem')).toHaveCount(0)
})

test('só com o teclado, do começo ao fim', async ({ page }) => {
  const t = texto(CURTO)
  await abrir(page, CURTO)
  await enter(botao(page, 'Começar'))
  await expect(h1(page)).toBeFocused()
  // Depois de cada palavra, o foco está na próxima solta.
  await enter(soltas(page).and(botao(page, await daVez(page))).first())
  await expect(soltas(page).and(page.locator(':focus'))).toHaveCount(1)
  await completar(page, enter)
  await expect(resposta(page)).toBeFocused()
  await enter(botao(page, 'Próximo passo'))
  await expect(h1(page)).toBeFocused()
  await montar(page, t, enter)
  await enter(botao(page, 'Próximo passo'))
  await enter(letras(page).first())
  await expect(page.locator(':focus')).toHaveAttribute('aria-disabled', 'true')
  await enter(botao(page, 'Precisei ver 1 palavra'))
  await expect(resposta(page)).toBeFocused()
  await enter(botao(page, 'Próximo passo'))
  await levantar(page, t, enter)
  // O botão de levantar deu lugar aos dois do fim, e o foco não se perdeu.
  await expect(botao(page, 'Lembrei')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(h1(page)).toHaveText('Guardado de cor')
  await expect(h1(page)).toBeFocused()
})

test('um versículo comprido vem em partes, e a escolhida fica guardada', async ({ page }) => {
  const t = texto(COMPRIDO)
  const p = partes(t)
  await abrir(page, COMPRIDO)
  await expect(page.getByText('Ele é comprido. Escolha a parte que você quer guardar')).toBeVisible()
  const escolhas = page.getByRole('radio')
  await expect(escolhas).toHaveCount(p.length)
  await expect(escolhas.first()).toBeChecked()
  await escolhas.last().press(' ')
  await expect(escolhas.last()).toBeChecked()
  await dedo(botao(page, 'Começar'))
  await completar(page)
  const parte = daParte(t, p.at(-1))
  await expect(page.getByRole('main')).toContainText(parte)
  await expect.poll(() => guardados(page)).toMatchObject([{ decor: { feito: 1, ...p.at(-1) } }])
  await dedo(botao(page, 'Próximo passo'))
  await montar(page, parte)
  // Na lista, só a parte dela.
  await page.goto('/de-cor')
  await expect(page.getByRole('region', { name: 'Seus versículos' }).getByRole('link')).toContainText(parte, { timeout: 25_000 })
})

test('cada parte de um versículo comprido tem o seu treino', async ({ page }) => {
  const t = texto(COMPRIDO)
  const p = partes(t)
  await aLista(page)
  await semear(page, [{ ...deCor(COMPRIDO, 4, p[0]), item: `decor/${COMPRIDO}/${p[0].de}-${p[0].ate}` }])
  await abrir(page, COMPRIDO)
  // A primeira já está guardada: a escolhida é a próxima.
  await expect(page.getByRole('radio').nth(1)).toBeChecked()
  await expect(page.locator('label').first()).toContainText('Guardado de cor')
  // Tocar no texto da parte vale como tocar na bolinha.
  await dedo(page.locator('label span').first())
  await expect(page.getByRole('radio').first()).toBeChecked()
  await expect(page.getByText('Esta parte você já guardou.')).toBeVisible()
  await dedo(page.locator('label span').nth(1))
  await dedo(botao(page, 'Começar'))
  await completar(page)
  await expect.poll(async () => (await guardados(page)).map((r) => r.decor?.feito).sort()).toEqual([1, 4])
  // Na lista, as duas; cada uma abre no seu ponto.
  await page.goto('/de-cor')
  const meus = page.getByRole('region', { name: 'Seus versículos' }).getByRole('link')
  await expect(meus).toHaveCount(2, { timeout: 25_000 })
  await meus.filter({ hasText: 'Guardado de cor' }).click()
  await expect(page.getByRole('radio').first()).toBeChecked()
  await expect(botao(page, 'Dizer de cor')).toBeVisible()
})

test('versículo com uma frase de uma palavra só: o passo de montar abre', async ({ page }) => {
  await abrir(page, 'MAT.20.12')
  await dedo(botao(page, 'Começar'))
  await completar(page)
  await dedo(botao(page, 'Próximo passo'))
  await expect(page.getByText('Passo 2 de 4')).toBeVisible()
})

test('treina na versão que a pessoa lê, e continua nela', async ({ page }) => {
  await ajustes(page, { versao: OUTRA })
  await abrir(page, CURTO)
  await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO, OUTRA))
  await dedo(botao(page, 'Começar'))
  await completar(page)
  await expect.poll(() => guardados(page)).toMatchObject([{ decor: { feito: 1, versao: OUTRA } }])

  // Passou a ler em outra: o treino continua no texto que ela já sabe, com a troca à mão.
  await page.evaluate((versao) => {
    sessionStorage.clear()
    localStorage.setItem('graoagrao.ajustes', JSON.stringify({ versao, animacoes: 'reduzir' }))
  }, BASE)
  await abrir(page, CURTO)
  await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO, OUTRA))
  await expect(botao(page, 'Continuar')).toBeVisible()
  await dedo(botao(page, /^Treinar na /))
  await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO, BASE))
  await expect(page.getByText('Você já treinou este versículo em outra versão.')).toBeVisible()
  // Começar e desistir não apaga o treino de antes.
  await dedo(botao(page, 'Começar'))
  await expect(page.getByText('Passo 1 de 4')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await guardados(page)).toMatchObject([{ decor: { feito: 1, versao: OUTRA } }])
  await completar(page)
  await expect.poll(() => guardados(page)).toMatchObject([{ decor: { feito: 1, versao: BASE } }])
})

test('guardado em uma versão que saiu do app: continua na lista, com o passo, no texto da principal', async ({ page }) => {
  await aLista(page)
  // A parte escolhida era contada nas palavras do outro texto: ela sai, e o versículo volta inteiro.
  const velho = { versao: 'blivre' as IdVersao, de: 2, ate: 5 }
  await semear(page, [deCor(CURTO, 2, velho, 9), deCor('ROM.12.21', 4, velho, 5)])
  await page.goto('/de-cor')
  const meus = page.getByRole('region', { name: 'Seus versículos' }).getByRole('link')
  await expect(meus.filter({ hasText: 'Salmo 23:1' })).toContainText(texto(CURTO), { timeout: 25_000 })
  await expect(meus.filter({ hasText: 'Salmo 23:1' })).toContainText('Próximo passo: 3 de 4')
  await expect(meus.filter({ hasText: 'Romanos 12:21' })).toContainText(texto('ROM.12.21'))
  await expect(meus.filter({ hasText: 'Romanos 12:21' })).toContainText('Guardado de cor')
  await abrir(page, CURTO)
  await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO))
  await expect(botao(page, 'Continuar')).toBeVisible()
})

test('a lista: os da pessoa primeiro, e seis sugestões que ela ainda não começou', async ({ page }) => {
  await aLista(page)
  await semear(page, [deCor(sugestoes[0], 2, {}, 5), deCor('ROM.12.21', 4, {}, 9)])
  await page.goto('/de-cor')
  const meus = page.getByRole('region', { name: 'Seus versículos' }).getByRole('link')
  await expect(meus).toHaveCount(2, { timeout: 25_000 })
  await expect(meus.first()).toContainText('Guardado de cor')
  await expect(meus.last()).toContainText('Próximo passo: 3 de 4')
  const novos = page.getByRole('region', { name: 'Para começar' }).getByRole('link')
  await expect(novos).toHaveCount(6)
  const seis = sugestoes.filter((r) => r !== sugestoes[0] && r !== 'ROM.12.21').slice(0, 6)
  for (const [i, ref] of seis.entries()) await expect(novos.nth(i)).toContainText(texto(ref))
})

test('um endereço errado leva à lista, com um recado', async ({ page }) => {
  await page.goto('/de-cor?ref=JHN.99.1')
  await expect(page.getByText('Não achamos o versículo desse endereço. Escolha um aqui.')).toBeVisible({ timeout: 25_000 })
})

test('sem o livro no aparelho e sem internet, a tela diz o que houve e tenta de novo', async ({ page }) => {
  await page.route('**/biblia/**/PSA.json', (r) => r.abort())
  await page.goto(`/de-cor?ref=${CURTO}`)
  await expect(h1(page)).toHaveText('Este livro ainda não está no aparelho', { timeout: 25_000 })
  await page.unroute('**/biblia/**/PSA.json')
  await dedo(botao(page, 'Tentar de novo'))
  await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO))
})

test('aparelho que não guarda: treina até o fim, e a tela avisa', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  const t = texto(CURTO)
  await abrir(page, CURTO)
  await dedo(botao(page, 'Começar'))
  await completar(page)
  await expect(resposta(page)).toContainText('Este aparelho não deixou guardar')
  await dedo(botao(page, 'Próximo passo'))
  await montar(page, t)
  await dedo(botao(page, 'Próximo passo'))
  await dedo(botao(page, 'Lembrei de todas'))
  await dedo(botao(page, 'Próximo passo'))
  await levantar(page, t)
  await dedo(botao(page, 'Lembrei'))
  await expect(page.getByText('Este aparelho não deixou guardar. O que você treinou vale até fechar o app.')).toBeVisible()
})

test.describe('as entradas', () => {
  test('na leitura, com um versículo escolhido', async ({ page }) => {
    await page.goto('/ler?l=PSA&c=23')
    const verso = (n: number) => page.getByRole('main').getByRole('button', { name: new RegExp(`^(Versículo )?${n}\\b`) })
    await verso(1).first().click({ timeout: 25_000 })
    const folha = page.getByRole('dialog', { name: 'Salmo 23:1' })
    await expect(folha.getByRole('button', { name: 'Guardar de cor' })).toBeVisible()
    // Dois versículos não cabem em um treino.
    await verso(2).first().click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Guardar de cor' })).toHaveCount(0)
    await verso(2).first().click()
    await folha.getByRole('button', { name: 'Guardar de cor' }).click()
    await expect(page).toHaveURL(/\/de-cor\?ref=PSA\.23\.1$/)
    await expect(page.getByRole('blockquote')).toHaveText(texto(CURTO))
    await link(page, 'Sair').click()
    await expect(page).toHaveURL(/\/ler\?l=PSA&c=23/)
  })

  test('em Guardados: a aba, o passo, tirar e desfazer', async ({ page }) => {
    await page.goto('/guardados?ver=de-cor')
    await expect(page.getByRole('heading', { name: 'Os versículos que você guarda de cor ficam aqui' })).toBeVisible({ timeout: 25_000 })
    await expect(link(page, 'Escolher um versículo')).toHaveAttribute('href', '/de-cor')
    await semear(page, [deCor(CURTO, 4, {}, 9), deCor('ROM.12.21', 1, { versao: OUTRA }, 5)])
    await page.reload()
    const itens = page.getByRole('main').locator('[data-item]')
    await expect(itens).toHaveCount(2)
    await expect(itens.first()).toContainText(texto(CURTO))
    await expect(itens.first()).toContainText('Guardado de cor')
    await expect(itens.last()).toContainText(texto('ROM.12.21', OUTRA))
    await expect(itens.last()).toContainText('Próximo passo: 2 de 4')
    await botao(page, 'Tirar Romanos 12:21 dos versículos de cor').click()
    await expect(itens).toHaveCount(1)
    await botao(page, 'Desfazer').click()
    await expect(itens).toHaveCount(2)
    await link(page, 'Romanos 12:21').click()
    await expect(botao(page, 'Continuar')).toBeVisible()
  })

  test('em Jogar, sem contar como jogo', async ({ page }) => {
    await page.goto('/jogar')
    await page.getByRole('region', { name: 'Versículos' }).getByRole('link', { name: /Guardar de cor/ }).click({ timeout: 25_000 })
    await expect(h1(page)).toHaveText('Guardar de cor')
    await link(page, 'Sair').click()
    await expect(page).toHaveURL(/\/jogar$/)
  })
})

const TELAS = [
  ['celular', 390, 844, 'claro'],
  ['celular escuro', 390, 844, 'escuro'],
  ['celular pequeno', 320, 568, 'claro'],
  ['deitado', 844, 390, 'escuro'],
  ['computador', 1280, 800, 'claro'],
  ['letra a 200%', 195, 422, 'claro'],
] as const
for (const [nome, width, height, tema] of TELAS)
  test(`${nome}: cada passo cabe, sem falha de acesso e com alvos do tamanho do dedo`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height })
    await ajustes(page, { tema })
    const olhar = async () => {
      await semRolarParaOLado(page)
      expect(await pequenos(page)).toEqual([])
      await semFalhaDeAcesso(page)
    }
    await aLista(page)
    await olhar()
    await abrir(page, COMPRIDO)
    await olhar()
    const t = texto('1CO.13.4')
    await abrir(page, '1CO.13.4')
    await olhar()
    await dedo(botao(page, 'Começar'))
    await expect(h1(page)).toHaveText('Complete o versículo')
    await olhar()
    await completar(page)
    await olhar()
    await dedo(botao(page, 'Próximo passo'))
    await expect(h1(page)).toHaveText('Ponha o versículo na ordem')
    await olhar()
    await montar(page, t)
    await dedo(botao(page, 'Próximo passo'))
    await dedo(letras(page).nth(1))
    await olhar()
    await dedo(botao(page, 'Precisei ver 1 palavra'))
    await dedo(botao(page, 'Próximo passo'))
    await dedo(botao(page, 'Levantar o pano'))
    await olhar()
    while (await botao(page, 'Levantar mais um pedaço').count()) await dedo(botao(page, 'Levantar mais um pedaço'))
    await olhar()
    await dedo(botao(page, 'Lembrei'))
    await expect(h1(page)).toHaveText('Guardado de cor')
    await expect(page.getByText('Ele volta amanhã, para você lembrar.')).toBeVisible()
    await olhar()
    await page.goto('/guardados?ver=de-cor')
    await expect(page.getByRole('main').locator('[data-item]')).toHaveCount(1, { timeout: 25_000 })
    await semRolarParaOLado(page)
    await semFalhaDeAcesso(page)
  })
