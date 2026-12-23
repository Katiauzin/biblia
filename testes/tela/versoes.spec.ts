import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { doDia } from '../../src/nucleo/calendario'
import { LIVROS } from '../../src/nucleo/livros'
import { enderecoLeitura, formatar, lerCodigo } from '../../src/nucleo/referencia'
import { limpar } from '../../src/nucleo/busca'
import { textoDe } from '../../src/nucleo/texto'
import type { AjusteDaVersao } from '../../src/nucleo/tipos'
import { BASE, EXTRAS, infoVersao, tamanhoDa, VERSOES, type IdVersao } from '../../src/nucleo/versoes'
import { DA_BASE, lerLivro, livrosDa, oVersiculo, versiculo } from './texto'

/** A outra versão, que só vai para o aparelho quando a pessoa pede. */
const OUTRA = EXTRAS[0]
const AJUSTES = (id: IdVersao) => JSON.parse(readFileSync(`conteudo/ajustes-${id}.json`, 'utf8')) as AjusteDaVersao[]

const etiqueta = (page: Page, id: IdVersao) => page.getByRole('button', { name: `Versão: ${infoVersao(id).sigla} ${infoVersao(id).curto}`, exact: true })
const folha = (page: Page, name = 'Versão da Bíblia') => page.getByRole('dialog', { name })
const opcao = (page: Page, id: IdVersao) => folha(page).getByRole('button', { name: infoVersao(id).nome })
const verso = (page: Page, v: number) => page.locator(`[data-v="${v}"]`)
const numero = (page: Page, v: number) => page.getByRole('button', { name: `Versículo ${v}`, exact: true })
const aviso = (page: Page) => page.locator('[data-aviso]')
const comAjustes = (page: Page, ajustes: Record<string, unknown>) => page.addInitScript((a) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', JSON.stringify(a)), ajustes)
const ajustes = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('graoagrao.ajustes') ?? '{}'))
const sobraNaLargura = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width
const colado = (page: Page) => page.evaluate(() => navigator.clipboard.readText())
/** Livros de uma versão que estão guardados no aparelho. */
const guardados = (page: Page, id: IdVersao) =>
  page.evaluate(async (prefixo) => {
    const nomes = (await caches.keys()).filter((n) => n.startsWith(prefixo))
    return (await Promise.all(nomes.map(async (n) => (await (await caches.open(n)).keys()).length))).reduce((a, b) => a + b, 0)
  }, `biblia-${id}-`)
/** O versículo que está no topo da área de leitura. */
const noTopo = (page: Page) =>
  page.evaluate(() => {
    const topo = Math.max(0, document.querySelector('[data-cabecalho]')!.getBoundingClientRect().bottom)
    return Number([...document.querySelectorAll<HTMLElement>('[data-v]')].find((e) => e.getBoundingClientRect().bottom > topo + 24)?.dataset.v)
  })
/** Os endereços pedidos à internet que são de uma das versões. */
const pedidosDe = (page: Page, ids: string) => {
  const urls: string[] = []
  page.context().on('request', (r) => new RegExp(`/biblia/(${ids})/`).test(r.url()) && urls.push(r.url()))
  return urls
}

/** Os livros de uma versão não chegam, até o teste tirar a rota. */
const semInternetPara = (page: Page, id: IdVersao) => page.context().route(livrosDa(id), (r) => r.abort())

async function ler(page: Page, l: string, c: number, v?: number) {
  await page.goto(`/ler?l=${l}&c=${c}${v ? `&v=${v}` : ''}`)
  await expect(page.locator('[data-v]').first()).toBeVisible({ timeout: 25_000 })
}
/** Toca na etiqueta e escolhe outra versão. */
async function trocar(page: Page, de: IdVersao, para: IdVersao) {
  await etiqueta(page, de).click()
  await opcao(page, para).click()
  await expect(folha(page)).toHaveCount(0)
  await expect(etiqueta(page, para)).toBeVisible()
}

test.setTimeout(90_000)

test.describe('trocar na leitura', () => {
  test('mostra todas, com nome, explicação e situação, e troca sem sair do lugar', async ({ page }) => {
    await ler(page, 'PSA', 119, 90)
    await expect(verso(page, 90)).toContainText(versiculo('PSA', 119, 90))
    await etiqueta(page, BASE).click()
    await expect(folha(page).getByRole('listitem')).toHaveCount(VERSOES.length)
    for (const v of VERSOES) {
      await expect(opcao(page, v.id)).toContainText(v.frase)
      await expect(opcao(page, v.id)).toHaveAttribute('aria-pressed', String(v.id === BASE))
    }
    for (const v of EXTRAS) await expect(opcao(page, v.id)).toContainText(`Ainda não está no aparelho. São ${tamanhoDa(v.id)}`)
    await expect(folha(page).getByRole('link', { name: 'Quem fez cada versão' })).toHaveAttribute('href', '/sobre?ver=versoes#versoes')

    await opcao(page, OUTRA.id).click()
    await expect(aviso(page)).toContainText(`Agora você lê a ${OUTRA.curto}.`)
    await expect(verso(page, 90)).toContainText(versiculo('PSA', 119, 90, OUTRA.id))
    await expect.poll(() => noTopo(page)).toBe(90)
    await expect(page).toHaveURL(/\/ler\?l=PSA&c=119&v=90$/)
    expect((await ajustes(page)).versao).toBe(OUTRA.id)

    // continua escolhida em outra abertura e nos outros capítulos
    await page.reload()
    await expect(etiqueta(page, OUTRA.id)).toBeVisible()
    await ler(page, 'JHN', 1)
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 1, 1, OUTRA.id))
    await trocar(page, OUTRA.id, BASE)
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 1, 1))
  })

  test('tocar na versão em uso só fecha a folha', async ({ page }) => {
    await ler(page, 'RUT', 1)
    await etiqueta(page, BASE).click()
    await opcao(page, BASE).click()
    await expect(folha(page)).toHaveCount(0)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('o que a pessoa marcou e anotou aparece em todas', async ({ page }) => {
    await ler(page, 'JHN', 3)
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Amarelo' }).click()
    await expect(verso(page, 5)).toHaveAttribute('data-cor', 'amarelo')
    await trocar(page, BASE, OUTRA.id)
    await expect(verso(page, 5)).toContainText(versiculo('JHN', 3, 5, OUTRA.id))
    await expect(verso(page, 5)).toHaveAttribute('data-cor', 'amarelo')
    // e a lista do que está guardado mostra o texto na versão em que ela lê
    await page.goto('/guardados')
    await expect(page.locator('blockquote')).toHaveText(versiculo('JHN', 3, 5, OUTRA.id))
  })

  test('sem conseguir baixar, explica na folha e fica na versão de antes', async ({ page }) => {
    await semInternetPara(page, OUTRA.id)
    await ler(page, 'JHN', 3)
    await etiqueta(page, BASE).click()
    await opcao(page, OUTRA.id).click()
    await expect(folha(page).getByRole('alert').filter({ hasText: `Não deu para abrir a ${OUTRA.curto} agora.` })).toBeVisible()
    expect((await ajustes(page)).versao ?? BASE).toBe(BASE)
    await page.context().unroute(livrosDa(OUTRA.id))
    await opcao(page, OUTRA.id).click()
    await expect(etiqueta(page, OUTRA.id)).toBeVisible()
  })

  test('com a versão escolhida e o livro fora do aparelho, oferece a principal', async ({ page }) => {
    await comAjustes(page, { versao: OUTRA.id })
    await semInternetPara(page, OUTRA.id)
    await page.goto('/ler?l=JHN&c=3')
    await page.getByRole('button', { name: `Ler na ${DA_BASE.curto}` }).click({ timeout: 25_000 })
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16))
  })

  test('quem só usa a principal não baixa nada das outras', async ({ page }) => {
    const outras = pedidosDe(page, EXTRAS.map((v) => v.id).join('|'))
    for (const rota of ['/', '/biblia', '/jogar', '/voce', '/ajustes']) {
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
    }
    await ler(page, 'JHN', 3)
    await etiqueta(page, BASE).click()
    await expect(opcao(page, OUTRA.id)).toBeVisible()
    await page.waitForTimeout(1500)
    expect(outras).toEqual([])
  })

  test('a voz lê a versão escolhida e para quando a pessoa troca', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { falas: string[] }
      w.falas = []
      let falando = false
      const s = { paused: false, pending: false, getVoices: () => [{ name: 'Brasil', lang: 'pt-BR', localService: true }], speak: (u: { text: string }) => ((falando = true), w.falas.push(u.text)), cancel: () => (falando = false), resume: () => {} }
      Object.defineProperty(s, 'speaking', { get: () => falando })
      Object.defineProperty(window, 'speechSynthesis', { value: s })
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: class {
          constructor(readonly text: string) {}
        },
      })
    })
    await comAjustes(page, { versao: OUTRA.id })
    await ler(page, 'JHN', 3)
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { falas: string[] }).falas.join(' '))).toBe(versiculo('JHN', 3, 5, OUTRA.id))
    await trocar(page, OUTRA.id, BASE)
    await expect(controles).toHaveCount(0)
  })

  for (const { id, nome, sigla } of VERSOES)
    test(`o nome de quem fala e a letra hebraica aparecem, mas não vão junto: ${sigla}`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await comAjustes(page, { versao: id })
      for (const l of ['SNG', 'PSA']) {
        const c = l === 'PSA' ? 119 : lerLivro(l, id).capitulos.findIndex((cap) => cap.versos.some((x) => x.p.some((p) => typeof p === 'object' && 's' in p))) + 1
        const x = lerLivro(l, id).capitulos[c - 1].versos.find((x) => x.p.some((p) => typeof p === 'object' && 's' in p))!
        const rotulo = x.p.flatMap((p) => (typeof p === 'object' && 's' in p ? [p.s] : []))[0]
        await ler(page, l, c)
        await expect(page.locator('main').getByText(rotulo, { exact: true }).first()).toBeVisible()
        await expect(verso(page, x.v)).not.toContainText(rotulo)
        await numero(page, x.v).click()
        await page.getByRole('button', { name: 'Copiar' }).click()
        await expect(aviso(page)).toContainText('Versículo copiado.')
        expect(await colado(page)).toBe(`${textoDe(x)}\n\n${formatar({ l, c, v: x.v })} (${nome})`)
      }
    })

  test('versículo que a versão só traz em nota: explica em vez de copiar vazio', async ({ page }) => {
    await comAjustes(page, { versao: 'bpm' })
    const soNota = AJUSTES('bpm').filter((a) => a.tipo === 'so-na-nota')
    expect(soNota.length).toBeGreaterThan(0)
    const { l, c, v } = lerCodigo(soNota[0].ref)! as { l: string; c: number; v: number }
    await ler(page, l, c, v)
    await expect(verso(page, v)).toContainText('Nesta versão, este versículo está só na nota.')
    await verso(page, v).getByRole('button', { name: /^Nota/ }).click()
    await expect(page.getByRole('dialog')).toContainText(oVersiculo(l, c, v, 'bpm').p.flatMap((p) => (typeof p === 'object' && 'n' in p ? [p.n] : []))[0])
    await page.keyboard.press('Escape')
    await numero(page, v).click()
    await page.getByRole('button', { name: 'Copiar' }).click()
    await expect(aviso(page)).toContainText('Nesta versão, este versículo está só na nota.')
  })
})

test.describe('comparar', () => {
  test('mostra o mesmo trecho em todas, copia de cada uma e troca', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await ler(page, 'JHN', 3)
    await numero(page, 16).click()
    await numero(page, 17).click()
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    const f = folha(page, 'João 3:16-17')
    for (const v of VERSOES) {
      const item = f.getByRole('listitem').filter({ has: page.getByRole('heading', { name: v.nome }) })
      for (const n of [16, 17]) await expect(item).toContainText(versiculo('JHN', 3, n, v.id))
      await item.getByRole('button', { name: `Copiar da ${v.curto}` }).click()
      await expect(item.getByRole('button', { name: `Copiado da ${v.curto}` })).toBeVisible()
      expect(await colado(page)).toBe(`${versiculo('JHN', 3, 16, v.id)} ${versiculo('JHN', 3, 17, v.id)}\n\nJoão 3:16-17 (${v.nome})`)
    }
    await expect(f.getByText('Você lê nesta versão')).toHaveCount(1)
    await f.getByRole('button', { name: `Ler nesta versão, ${OUTRA.curto}` }).click()
    await expect(f).toHaveCount(0)
    await expect(etiqueta(page, OUTRA.id)).toBeVisible()
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16, OUTRA.id))
    await expect(verso(page, 16)).toBeInViewport()
  })

  test('sem internet para uma delas, a que está no aparelho aparece e dá para tentar de novo', async ({ page }) => {
    await semInternetPara(page, OUTRA.id)
    await ler(page, 'JHN', 3)
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    const f = folha(page, 'João 3:2')
    await expect(f).toContainText(versiculo('JHN', 3, 2))
    await expect(f).toContainText('Este livro ainda não está no aparelho nesta versão, e a internet não respondeu.')
    await page.context().unroute(livrosDa(OUTRA.id))
    await f.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(f).toContainText(versiculo('JHN', 3, 2, OUTRA.id))
  })

  test('onde o número ou a ordem é outra nesta versão, uma nota conta, e comparar mostra o texto de todas', async ({ page }) => {
    const comNota = AJUSTES(BASE).flatMap((a) => (a.nota ? [{ ref: a.para ?? a.ref, nota: a.nota }] : []))
    expect(comNota.length).toBeGreaterThan(0)
    for (const { ref, nota } of comNota) {
      const { l, c, v } = lerCodigo(ref)! as { l: string; c: number; v: number }
      await ler(page, l, c, v)
      await verso(page, v).getByRole('button', { name: /^Nota/ }).last().click()
      await expect(page.getByRole('dialog', { name: `Nota de ${formatar({ l, c, v })}` })).toContainText(nota)
      await page.keyboard.press('Escape')
      await numero(page, v).click()
      await page.getByRole('button', { name: 'Comparar versões' }).click()
      for (const { id } of VERSOES) await expect(folha(page, formatar({ l, c, v }))).toContainText(versiculo(l, c, v, id))
    }
  })
})

test.describe('copiar e compartilhar', () => {
  test('levam o nome da versão que a pessoa lê, também na imagem', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.addInitScript(() => {
      const w = window as unknown as { linhas: { s: string; fim: number }[] }
      const { fillRect, fillText } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.fillRect = function (x, y, l, a) {
        if (this.canvas.role === 'img' && !x && !y && l === this.canvas.width && a === this.canvas.height) w.linhas = []
        fillRect.call(this, x, y, l, a)
      }
      CanvasRenderingContext2D.prototype.fillText = function (s, x, y, ...resto) {
        if (this.canvas.role === 'img') w.linhas.push({ s, fim: x + this.measureText(s).width })
        fillText.call(this, s, x, y, ...resto)
      }
    })
    for (const { id, nome, sigla } of VERSOES) {
      await ler(page, 'JHN', 3)
      if (id !== BASE) await trocar(page, BASE, id)
      await numero(page, 16).click()
      await page.getByRole('button', { name: 'Copiar' }).click()
      await expect(aviso(page)).toContainText('Versículo copiado.')
      expect(await colado(page)).toBe(`${versiculo('JHN', 3, 16, id)}\n\nJoão 3:16 (${nome})`)

      await numero(page, 16).click()
      await page.getByRole('button', { name: 'Compartilhar' }).click()
      await expect(page).toHaveURL(`/compartilhar?ref=JHN.3.16${id === BASE ? '' : `&versao=${id}`}`)
      await expect(page.getByRole('img', { name: `João 3:16, ${nome}.` })).toBeVisible({ timeout: 25_000 })
      // a troca de formato pinta tudo de novo, e aí dá para ler o que foi escrito
      await page.getByRole('radio', { name: 'Retrato' }).check()
      await page.waitForTimeout(300)
      const linhas = await page.evaluate(() => (window as unknown as { linhas: { s: string; fim: number }[] }).linhas)
      expect(linhas.map((x) => x.s).join(' ')).toBe(`${versiculo('JHN', 3, 16, id)} João 3:16 ${nome} (${sigla})`)
      for (const x of linhas) expect(x.fim, x.s).toBeLessThanOrEqual(1080 - 70)
    }
  })

  test('o versículo do dia e um endereço sem versão ficam na principal, mesmo para quem lê em outra', async ({ page }) => {
    await comAjustes(page, { versao: OUTRA.id })
    // `blivre` é uma versão que o app já teve: um endereço guardado daquele tempo ainda abre.
    for (const mais of ['', '&versao=arc', '&versao=blivre']) {
      await page.goto(`/compartilhar?ref=JHN.3.16${mais}`)
      await expect(page.getByRole('img', { name: `${versiculo('JHN', 3, 16)} João 3:16, ${DA_BASE.nome}.` })).toBeVisible({ timeout: 25_000 })
    }
    await page.goto('/')
    await expect(page.getByText('versículo de hoje')).toBeVisible()
    const { l, c, v } = lerCodigo(doDia(JSON.parse(readFileSync('conteudo/versiculos-do-dia.json', 'utf8')) as string[], new Date())!)! as { l: string; c: number; v: number }
    await expect(page.locator('blockquote').first()).toHaveText(versiculo(l, c, v))
  })
})

test.describe('buscar', () => {
  const total = (id: IdVersao, palavra: string) => LIVROS.reduce((n, { id: l }) => n + lerLivro(l, id).capitulos.flatMap((c) => c.versos).filter((x) => limpar(textoDe(x)).includes(` ${palavra}`)).length, 0)
  const dizer = (n: number) => `${n.toLocaleString('pt-BR')} versículos`
  const estado = (page: Page) => page.locator('main').getByRole('status').last()

  test('procura na versão escolhida e muda junto com ela', async ({ page }) => {
    expect(total(OUTRA.id, 'misericordia')).not.toBe(total(BASE, 'misericordia'))
    await comAjustes(page, { versao: OUTRA.id })
    await page.goto('/biblia?q=misericordia')
    await expect(estado(page)).toHaveText(dizer(total(OUTRA.id, 'misericordia')), { timeout: 60_000 })
    await etiqueta(page, OUTRA.id).click()
    await opcao(page, BASE).click()
    await expect(estado(page)).toHaveText(dizer(total(BASE, 'misericordia')), { timeout: 60_000 })
  })

  test('sem a versão no aparelho e sem internet, explica e busca na principal', async ({ page }) => {
    await semInternetPara(page, OUTRA.id)
    await comAjustes(page, { versao: OUTRA.id })
    await page.goto('/biblia?q=luz')
    await expect(page.getByRole('heading', { name: `A ${OUTRA.curto} ainda não está neste aparelho` })).toBeVisible({ timeout: 40_000 })
    await page.getByRole('button', { name: `Buscar na ${DA_BASE.curto}` }).click()
    await expect(aviso(page)).toContainText(`Agora você lê e busca na ${DA_BASE.curto}.`)
    await expect(estado(page)).toHaveText(dizer(total(BASE, 'luz')), { timeout: 60_000 })
    await expect(etiqueta(page, BASE)).toBeVisible()
  })

  test('em economia de dados, pergunta antes de baixar e depois busca nela', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    await comAjustes(page, { versao: 'bpm' })
    const pedidos = pedidosDe(page, 'bpm')
    await page.goto('/biblia?q=luz')
    await expect(page.getByText(`Para buscar nela, é preciso guardar o texto inteiro. São ${tamanhoDa('bpm')}.`)).toBeVisible({ timeout: 25_000 })
    await page.waitForTimeout(1500)
    expect(pedidos).toEqual([])
    await page.getByRole('button', { name: 'Guardar agora' }).click()
    await expect(estado(page)).toHaveText(dizer(total('bpm', 'luz')), { timeout: 60_000 })
    expect(new Set(pedidos).size).toBe(66)
  })
})

test('a tela Bíblia mostra a versão, deixa trocar e leva aos planos', async ({ page }) => {
  await page.goto('/biblia')
  await expect(etiqueta(page, BASE)).toBeVisible({ timeout: 25_000 })
  await trocar(page, BASE, 'bpm')
  expect((await ajustes(page)).versao).toBe('bpm')
  await page.locator('main').getByRole('link', { name: 'Planos de leitura' }).click()
  await expect(page).toHaveURL(/\/planos$/)
})

test('em Ajustes, dá para baixar e apagar cada versão, sem mexer na principal', async ({ page }) => {
  await page.goto('/ajustes')
  const secao = page.getByRole('region', { name: 'Versões da Bíblia' })
  // A principal não entra na lista: ela vem sozinha, e os jogos precisam dela.
  await expect(secao.getByRole('listitem')).toHaveCount(EXTRAS.length)
  const { id, curto } = OUTRA
  const linha = secao.getByRole('listitem').filter({ hasText: curto })
  await expect(linha).toContainText(tamanhoDa(id), { timeout: 25_000 })
  await expect.poll(() => guardados(page, BASE), { timeout: 60_000 }).toBe(66)
  expect(await guardados(page, id)).toBe(0)
  await linha.getByRole('button', { name: `Baixar a ${curto}` }).click()
  await expect(linha).toContainText(`No aparelho, ${tamanhoDa(id)}`, { timeout: 60_000 })
  expect(await guardados(page, id)).toBe(66)

  await linha.getByRole('button', { name: `Apagar a ${curto}` }).click()
  await expect(aviso(page)).toContainText(`A ${curto} saiu do aparelho.`)
  await expect(linha.getByRole('button', { name: `Baixar a ${curto}` })).toBeVisible()
  expect(await guardados(page, id)).toBe(0)
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(linha).toContainText('No aparelho', { timeout: 60_000 })

  // apagar a que a pessoa lê devolve a leitura à principal, e desfazer volta para ela
  await secao.getByRole('button', { name: 'Trocar', exact: true }).click()
  await opcao(page, id).click()
  await expect(secao).toContainText(`Você lê na ${curto}.`)
  await linha.getByRole('button', { name: `Apagar a ${curto}` }).click()
  await expect(aviso(page).filter({ hasText: 'saiu do aparelho' })).toContainText(`Agora você lê a ${DA_BASE.curto}.`)
  await expect(secao).toContainText(`Você lê na ${DA_BASE.curto}.`)
  expect((await ajustes(page)).versao).toBe(BASE)
  expect(await guardados(page, id)).toBe(0)
  expect(await guardados(page, BASE)).toBe(66)
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(secao).toContainText(`Você lê na ${curto}.`)
  await expect(linha).toContainText('No aparelho', { timeout: 60_000 })
})

test('a versão em uso vem sozinha para o aparelho, depois da principal', async ({ page }) => {
  await comAjustes(page, { versao: OUTRA.id })
  await page.goto('/ajustes')
  const secao = page.getByRole('region', { name: 'Versões da Bíblia' })
  await expect(secao.getByRole('listitem').filter({ hasText: OUTRA.curto })).toContainText(`No aparelho, ${tamanhoDa(OUTRA.id)}`, { timeout: 60_000 })
  for (const { id } of VERSOES) expect(await guardados(page, id)).toBe(66)
})

test('quem lia em uma versão que saiu do app passa para a principal, e ela sai do aparelho', async ({ page }) => {
  await comAjustes(page, { versao: 'blivre', letra: 26 })
  await page.goto('/sobre')
  await page.evaluate(async () => {
    const c = await caches.open('biblia-blivre-9b93a8a00a')
    await c.put('/biblia/blivre/9b93a8a00a/JHN.json', new Response('{}'))
    // Outro guardado qualquer do app não é dela, e fica.
    await caches.open('graoagrao-outro')
  })
  await ler(page, 'JHN', 3)
  await expect(etiqueta(page, BASE)).toBeVisible()
  await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16))
  await expect(verso(page, 16)).toHaveCSS('font-size', '26px')
  // Só depois que a principal está inteira no aparelho.
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 60_000 }).not.toContain('biblia-blivre-9b93a8a00a')
  expect(await guardados(page, BASE)).toBe(66)
  expect(await page.evaluate(() => caches.keys())).toContain('graoagrao-outro')
})

test.describe('o aviso de que o texto mudou', () => {
  const troca = (page: Page) => aviso(page).filter({ hasText: 'Agora o app usa a Nova Bíblia Viva. Suas marcações e anotações continuam nos mesmos versículos.' })

  test('aparece para quem lia na versão que saiu, nunca em cima de um jogo, e não volta depois de fechado', async ({ page }) => {
    await comAjustes(page, { versao: 'blivre' })
    for (const jogo of ['/quiz', '/sala']) {
      await page.goto(jogo)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
      await page.waitForTimeout(1500)
      await expect(troca(page), jogo).toHaveCount(0)
    }
    // Fechar o app sem ter visto não gasta o aviso.
    await page.goto('/')
    await expect(troca(page)).toBeVisible({ timeout: 25_000 })
    await expect(troca(page).getByRole('button')).toHaveText(['Entendi'])
    await troca(page).getByRole('button', { name: 'Entendi' }).click()
    await expect(troca(page)).toHaveCount(0)
    for (const tela of ['/', '/ler?l=JHN&c=3']) {
      await page.goto(tela)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
      await page.waitForTimeout(1500)
      await expect(troca(page), tela).toHaveCount(0)
    }
  })

  test('pelo teclado, Esc também fecha de vez', async ({ page }) => {
    await comAjustes(page, { versao: 'blivre' })
    await page.goto('/sobre')
    await troca(page).getByRole('button', { name: 'Entendi' }).focus()
    await page.keyboard.press('Escape')
    await expect(troca(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(troca(page)).toHaveCount(0)
  })

  test('não aparece para quem é novo nem para quem já lia em uma versão que ficou', async ({ page }) => {
    for (const versao of [undefined, ...VERSOES.map((v) => v.id)]) {
      await page.goto('/sobre')
      if (versao) await page.evaluate((versao) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ versao })), versao)
      await page.goto('/')
      await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible({ timeout: 25_000 })
      await page.waitForTimeout(1500)
      await expect(troca(page), String(versao)).toHaveCount(0)
    }
  })
})

test('Sobre abre em Texto bíblico e lista o que mudou em cada versão', async ({ page }) => {
  // Sem o `#`, como chega quem abre logo depois de uma versão nova.
  await page.goto('/sobre?ver=versoes')
  const secao = page.getByRole('region', { name: 'Texto bíblico' })
  await expect(secao.getByRole('heading', { name: 'Texto bíblico' })).toBeInViewport({ timeout: 25_000 })
  await expect(secao.getByRole('heading', { level: 3 })).toHaveText(VERSOES.map((v) => v.nome))
  await expect(secao.getByText('Até dezembro de 2026, o app usava outra tradução.')).toBeVisible()
  for (const v of VERSOES) {
    const daVersao = secao.getByRole('article').filter({ has: page.getByRole('heading', { name: v.nome, exact: true }) })
    await expect(daVersao.locator('details')).not.toHaveAttribute('open')
    await daVersao.locator('summary').click()
    await expect(daVersao.getByRole('listitem').first()).toBeVisible()
    // O número ao lado do título é o de mudanças da lista.
    await expect(daVersao.locator('summary > span')).toHaveText(String(await daVersao.getByRole('listitem').count()))
    const ajustes = AJUSTES(v.id)
    expect(ajustes.length).toBeGreaterThan(0)
    for (const a of ajustes) {
      const onde = lerCodigo(a.para ?? a.ref)!
      const item = daVersao.getByRole('listitem').filter({ has: page.getByRole('link', { name: formatar(onde), exact: true }) }).filter({ hasText: a.motivo })
      await expect(item).toHaveCount(1)
      await expect(item.getByRole('link')).toHaveAttribute('href', enderecoLeitura(onde))
    }
  }
  // O conserto de digitação leva ao versículo, já com a palavra certa.
  const erro = AJUSTES(BASE).find((a) => a.tipo === 'digitacao')!
  const { l, c, v } = lerCodigo(erro.ref)! as { l: string; c: number; v: number }
  await secao.getByRole('listitem').filter({ hasText: erro.motivo }).getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(formatar({ l, c }), { timeout: 25_000 })
  await expect(verso(page, v)).toContainText(erro.por!)
  await expect(verso(page, v)).not.toContainText(erro.de!)
})

test('com a letra do navegador a 200% e em telas de todo tamanho, nada passa da largura', async ({ page }) => {
  await comAjustes(page, { versao: OUTRA.id })
  for (const [width, height] of [
    [195, 422],
    [299, 600],
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await ler(page, 'JHN', 3)
    const onde = `em ${width}`
    const dentro = async (f: ReturnType<typeof folha>) => {
      await expect(f).toBeVisible()
      const sobra = await f.evaluate((d) => [...d.querySelectorAll<HTMLElement>('*')].filter((e) => e.checkVisibility() && !e.closest('.so') && e.getBoundingClientRect().right > d.getBoundingClientRect().right + 1).map((e) => e.outerHTML.slice(0, 90)))
      expect.soft(sobra, onde).toEqual([])
    }
    const caixa = (await etiqueta(page, OUTRA.id).boundingBox())!
    expect.soft(caixa.x, onde).toBeGreaterThanOrEqual(0)
    await etiqueta(page, OUTRA.id).click()
    await dentro(folha(page))
    await page.keyboard.press('Escape')
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    for (const { id } of VERSOES) await expect(folha(page, 'João 3:2')).toContainText(versiculo('JHN', 3, 2, id))
    await dentro(folha(page, 'João 3:2'))
    expect.soft(await sobraNaLargura(page), onde).toBeLessThanOrEqual(0)
    for (const rota of ['/voce', '/ajustes', '/sobre', '/biblia?q=luz']) {
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
      expect.soft(await sobraNaLargura(page), `${rota} ${onde}`).toBeLessThanOrEqual(0)
    }
  }
})

for (const tema of ['claro', 'escuro'] as const)
  test(`acessível no tema ${tema}`, async ({ page }) => {
    await comAjustes(page, { versao: 'bpm', tema, animacoes: 'reduzir' })
    const conferir = async (onde: string) => expect.soft((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${onde} ${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' ')}`)).toEqual([])
    const soNota = lerCodigo(AJUSTES('bpm').find((a) => a.tipo === 'so-na-nota')!.ref)! as { l: string; c: number; v: number }
    await ler(page, soNota.l, soNota.c, soNota.v)
    await conferir('leitura')
    await etiqueta(page, 'bpm').click()
    await expect(opcao(page, BASE)).toContainText(DA_BASE.frase)
    await conferir('trocar')
    await page.keyboard.press('Escape')
    await numero(page, soNota.v).click()
    await conferir('ações')
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    await expect(folha(page, formatar(soNota))).toContainText(versiculo(soNota.l, soNota.c, soNota.v))
    await conferir('comparar')
    await ler(page, 'SNG', 2)
    await conferir('cantares')
    for (const rota of ['/biblia', '/voce', '/ajustes', '/sobre']) {
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
      if (rota === '/sobre') for (const s of await page.locator('#versoes summary').all()) await s.click()
      await conferir(rota)
    }
  })
