import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { LIVROS } from '../../src/nucleo/livros'
import { formatar, lerCodigo } from '../../src/nucleo/referencia'
import { limpar } from '../../src/nucleo/busca'
import { textoDe } from '../../src/nucleo/texto'
import type { AjusteDaVersao, FichaExtra, Traducao } from '../../src/nucleo/tipos'
import { EXTRAS, infoVersao, tamanhoDa, VERSOES, type IdExtra, type IdVersao } from '../../src/nucleo/versoes'
import { lerLivro, oVersiculo, versiculo } from './texto'

const lerFicha = (id: IdVersao) => JSON.parse(readFileSync(`src/conteudo/${id}.json`, 'utf8')) as Traducao & FichaExtra
const BLIVRE = lerFicha('blivre')
const AJUSTES = (id: IdExtra) => JSON.parse(readFileSync(`conteudo/ajustes-${id}.json`, 'utf8')) as AjusteDaVersao[]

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
  test('mostra as três, com nome, explicação e situação, e troca sem sair do lugar', async ({ page }) => {
    await ler(page, 'PSA', 119, 90)
    await expect(verso(page, 90)).toContainText(versiculo('PSA', 119, 90))
    await etiqueta(page, 'blivre').click()
    await expect(folha(page).getByRole('listitem')).toHaveCount(VERSOES.length)
    for (const v of VERSOES) {
      await expect(opcao(page, v.id)).toContainText(v.frase)
      await expect(opcao(page, v.id)).toHaveAttribute('aria-pressed', String(v.id === 'blivre'))
    }
    for (const v of EXTRAS) await expect(opcao(page, v.id)).toContainText(`Ainda não está no aparelho. São ${tamanhoDa(v.id)}`)
    await expect(folha(page).getByRole('link', { name: 'Quem fez cada versão' })).toHaveAttribute('href', '/sobre?ver=versoes#versoes')

    await opcao(page, 'onbv').click()
    await expect(aviso(page)).toContainText('Agora você lê a Nova Bíblia Viva.')
    await expect(verso(page, 90)).toContainText(versiculo('PSA', 119, 90, 'onbv'))
    await expect.poll(() => noTopo(page)).toBe(90)
    await expect(page).toHaveURL(/\/ler\?l=PSA&c=119&v=90$/)
    expect((await ajustes(page)).versao).toBe('onbv')

    await trocar(page, 'onbv', 'bpm')
    await expect(verso(page, 90)).toContainText(versiculo('PSA', 119, 90, 'bpm'))
    await expect.poll(() => noTopo(page)).toBe(90)

    // continua escolhida em outra abertura e nos outros capítulos
    await page.reload()
    await expect(etiqueta(page, 'bpm')).toBeVisible()
    await ler(page, 'JHN', 1)
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 1, 1, 'bpm'))
    await trocar(page, 'bpm', 'blivre')
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 1, 1))
  })

  test('tocar na versão em uso só fecha a folha', async ({ page }) => {
    await ler(page, 'RUT', 1)
    await etiqueta(page, 'blivre').click()
    await opcao(page, 'blivre').click()
    await expect(folha(page)).toHaveCount(0)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('o que a pessoa marcou e anotou aparece em todas', async ({ page }) => {
    await ler(page, 'JHN', 3)
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Amarelo' }).click()
    await expect(verso(page, 5)).toHaveAttribute('data-cor', 'amarelo')
    for (const [de, para] of [['blivre', 'onbv'], ['onbv', 'bpm']] as const) {
      await trocar(page, de, para)
      await expect(verso(page, 5)).toContainText(versiculo('JHN', 3, 5, para))
      await expect(verso(page, 5)).toHaveAttribute('data-cor', 'amarelo')
    }
    // e a lista do que está guardado mostra o texto na versão em que ela lê
    await page.goto('/guardados')
    await expect(page.locator('blockquote')).toHaveText(versiculo('JHN', 3, 5, 'bpm'))
  })

  test('sem conseguir baixar, explica na folha e fica na versão de antes', async ({ page }) => {
    await page.context().route(/\/biblia\/onbv\//, (r) => r.abort())
    await ler(page, 'JHN', 3)
    await etiqueta(page, 'blivre').click()
    await opcao(page, 'onbv').click()
    await expect(folha(page).getByRole('alert').filter({ hasText: 'Não deu para abrir a Nova Bíblia Viva agora.' })).toBeVisible()
    expect((await ajustes(page)).versao ?? 'blivre').toBe('blivre')
    await page.context().unroute(/\/biblia\/onbv\//)
    await opcao(page, 'onbv').click()
    await expect(etiqueta(page, 'onbv')).toBeVisible()
  })

  test('com a versão escolhida e o livro fora do aparelho, oferece a Bíblia Livre', async ({ page }) => {
    await comAjustes(page, { versao: 'bpm' })
    await page.context().route(/\/biblia\/bpm\//, (r) => r.abort())
    await page.goto('/ler?l=JHN&c=3')
    await page.getByRole('button', { name: 'Ler na Bíblia Livre' }).click({ timeout: 25_000 })
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16))
  })

  test('quem só usa a Bíblia Livre não baixa nada das outras', async ({ page }) => {
    const outras = pedidosDe(page, 'onbv|bpm')
    for (const rota of ['/', '/biblia', '/jogar', '/voce', '/ajustes']) {
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
    }
    await ler(page, 'JHN', 3)
    await etiqueta(page, 'blivre').click()
    await expect(opcao(page, 'onbv')).toBeVisible()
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
    await comAjustes(page, { versao: 'onbv' })
    await ler(page, 'JHN', 3)
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { falas: string[] }).falas.join(' '))).toBe(versiculo('JHN', 3, 5, 'onbv'))
    await trocar(page, 'onbv', 'bpm')
    await expect(controles).toHaveCount(0)
  })

  test('o nome de quem fala e a letra hebraica aparecem, mas não vão junto', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await comAjustes(page, { versao: 'onbv' })
    for (const l of ['SNG', 'PSA']) {
      const c = l === 'PSA' ? 119 : lerLivro(l, 'onbv').capitulos.findIndex((cap) => cap.versos.some((x) => x.p.some((p) => typeof p === 'object' && 's' in p))) + 1
      const x = lerLivro(l, 'onbv').capitulos[c - 1].versos.find((x) => x.p.some((p) => typeof p === 'object' && 's' in p))!
      const rotulo = x.p.flatMap((p) => (typeof p === 'object' && 's' in p ? [p.s] : []))[0]
      await ler(page, l, c)
      await expect(page.locator('main').getByText(rotulo, { exact: true }).first()).toBeVisible()
      await expect(verso(page, x.v)).not.toContainText(rotulo)
      await numero(page, x.v).click()
      await page.getByRole('button', { name: 'Copiar' }).click()
      await expect(aviso(page)).toContainText('Versículo copiado.')
      expect(await colado(page)).toBe(`${textoDe(x)}\n\n${formatar({ l, c, v: x.v })} (${infoVersao('onbv').nome})`)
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
  test('mostra o mesmo trecho nas três, copia de cada uma e troca', async ({ page, context }) => {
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
    await f.getByRole('button', { name: 'Ler nesta versão, Bíblia Portuguesa Mundial' }).click()
    await expect(f).toHaveCount(0)
    await expect(etiqueta(page, 'bpm')).toBeVisible()
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16, 'bpm'))
    await expect(verso(page, 16)).toBeInViewport()
  })

  test('sem internet para uma delas, as outras aparecem e dá para tentar de novo', async ({ page }) => {
    await page.context().route(/\/biblia\/bpm\//, (r) => r.abort())
    await ler(page, 'JHN', 3)
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    const f = folha(page, 'João 3:2')
    await expect(f).toContainText(versiculo('JHN', 3, 2, 'onbv'))
    await expect(f).toContainText('Este livro ainda não está no aparelho nesta versão, e a internet não respondeu.')
    await page.context().unroute(/\/biblia\/bpm\//)
    await f.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(f).toContainText(versiculo('JHN', 3, 2, 'bpm'))
  })

  test('nos versículos cortados na Bíblia Livre, o aviso leva ao trecho completo', async ({ page }) => {
    const cortados = BLIVRE.correcoes.filter((c) => c.tipo === 'cortado')
    expect(cortados.length).toBeGreaterThan(0)
    for (const { ref } of cortados) {
      const { l, c, v } = lerCodigo(ref)! as { l: string; c: number; v: number }
      await ler(page, l, c, v)
      await verso(page, v).getByRole('button', { name: /^Nota/ }).last().click()
      await page.getByRole('button', { name: 'Ver o trecho completo em outra versão' }).click()
      const f = folha(page, formatar({ l, c, v }))
      await expect(f.getByText('Nesta versão, este texto veio cortado.')).toHaveCount(1)
      for (const e of EXTRAS) {
        expect(oVersiculo(l, c, v, e.id).aviso).toBeUndefined()
        await expect(f).toContainText(versiculo(l, c, v, e.id))
      }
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
    await comAjustes(page, { versao: 'onbv' })
    for (const { id, nome, sigla } of EXTRAS) {
      await ler(page, 'JHN', 3)
      if (id !== 'onbv') await trocar(page, 'onbv', id)
      await numero(page, 16).click()
      await page.getByRole('button', { name: 'Copiar' }).click()
      await expect(aviso(page)).toContainText('Versículo copiado.')
      expect(await colado(page)).toBe(`${versiculo('JHN', 3, 16, id)}\n\nJoão 3:16 (${nome})`)

      await numero(page, 16).click()
      await page.getByRole('button', { name: 'Compartilhar' }).click()
      await expect(page).toHaveURL(new RegExp(`/compartilhar\\?ref=JHN\\.3\\.16&versao=${id}$`))
      await expect(page.getByRole('img', { name: `João 3:16, ${nome}.` })).toBeVisible({ timeout: 25_000 })
      // a troca de formato pinta tudo de novo, e aí dá para ler o que foi escrito
      await page.getByRole('radio', { name: 'Retrato' }).check()
      await page.waitForTimeout(300)
      const linhas = await page.evaluate(() => (window as unknown as { linhas: { s: string; fim: number }[] }).linhas)
      expect(linhas.map((x) => x.s).join(' ')).toBe(`${versiculo('JHN', 3, 16, id)} João 3:16 ${nome} (${sigla})`)
      for (const x of linhas) expect(x.fim, x.s).toBeLessThanOrEqual(1080 - 70)
    }
  })

  test('o versículo do dia e um endereço sem versão continuam na Bíblia Livre', async ({ page }) => {
    await comAjustes(page, { versao: 'onbv' })
    await page.goto('/compartilhar?ref=JHN.3.16')
    await expect(page.getByRole('img', { name: 'João 3:16, Bíblia Livre.' })).toBeVisible({ timeout: 25_000 })
    await page.goto('/compartilhar?ref=JHN.3.16&versao=arc')
    await expect(page.getByRole('img', { name: 'João 3:16, Bíblia Livre.' })).toBeVisible()
    const extras = pedidosDe(page, 'blivre')
    await page.goto('/')
    await expect(page.getByText('versículo de hoje')).toBeVisible()
    await expect(page.locator('blockquote').first()).not.toBeEmpty()
    expect(extras.every((u) => u.includes('/blivre/'))).toBe(true)
  })
})

test.describe('buscar', () => {
  const total = (id: IdVersao, palavra: string) => LIVROS.reduce((n, { id: l }) => n + lerLivro(l, id).capitulos.flatMap((c) => c.versos).filter((x) => limpar(textoDe(x)).includes(` ${palavra}`)).length, 0)
  const dizer = (n: number) => `${n.toLocaleString('pt-BR')} versículos`
  const estado = (page: Page) => page.locator('main').getByRole('status').last()

  test('procura na versão escolhida e muda junto com ela', async ({ page }) => {
    await comAjustes(page, { versao: 'onbv' })
    await page.goto('/biblia?q=misericordia')
    await expect(estado(page)).toHaveText(dizer(total('onbv', 'misericordia')), { timeout: 60_000 })
    await etiqueta(page, 'onbv').click()
    await opcao(page, 'blivre').click()
    await expect(estado(page)).toHaveText(dizer(total('blivre', 'misericordia')), { timeout: 60_000 })
  })

  test('sem a versão no aparelho e sem internet, explica e busca na Bíblia Livre', async ({ page }) => {
    await page.context().route(/\/biblia\/onbv\//, (r) => r.abort())
    await comAjustes(page, { versao: 'onbv' })
    await page.goto('/biblia?q=luz')
    await expect(page.getByRole('heading', { name: 'A Nova Bíblia Viva ainda não está neste aparelho' })).toBeVisible({ timeout: 40_000 })
    await page.getByRole('button', { name: 'Buscar na Bíblia Livre' }).click()
    await expect(aviso(page)).toContainText('Agora você lê e busca na Bíblia Livre.')
    await expect(estado(page)).toHaveText(dizer(total('blivre', 'luz')), { timeout: 60_000 })
    await expect(etiqueta(page, 'blivre')).toBeVisible()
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
  await expect(etiqueta(page, 'blivre')).toBeVisible({ timeout: 25_000 })
  await trocar(page, 'blivre', 'bpm')
  expect((await ajustes(page)).versao).toBe('bpm')
  await page.locator('main').getByRole('link', { name: 'Planos de leitura' }).click()
  await expect(page).toHaveURL(/\/planos$/)
})

test('em Ajustes, dá para baixar e apagar cada versão, sem mexer na Bíblia Livre', async ({ page }) => {
  await comAjustes(page, { versao: 'onbv' })
  await page.goto('/ajustes')
  const secao = page.getByRole('region', { name: 'Versões da Bíblia' })
  const linha = (id: IdExtra) => secao.getByRole('listitem').filter({ hasText: infoVersao(id).curto })
  // a versão em uso vem sozinha, depois da Bíblia Livre
  await expect(linha('onbv')).toContainText(`No aparelho, ${tamanhoDa('onbv')}`, { timeout: 60_000 })
  await expect(linha('bpm')).toContainText(tamanhoDa('bpm'))
  expect(await guardados(page, 'bpm')).toBe(0)
  await linha('bpm').getByRole('button', { name: 'Baixar a Bíblia Portuguesa Mundial' }).click()
  await expect(linha('bpm')).toContainText(`No aparelho, ${tamanhoDa('bpm')}`, { timeout: 60_000 })
  expect(await guardados(page, 'bpm')).toBe(66)

  await linha('bpm').getByRole('button', { name: 'Apagar a Bíblia Portuguesa Mundial' }).click()
  await expect(aviso(page)).toContainText('A Bíblia Portuguesa Mundial saiu do aparelho.')
  await expect(linha('bpm').getByRole('button', { name: 'Baixar a Bíblia Portuguesa Mundial' })).toBeVisible()
  expect(await guardados(page, 'bpm')).toBe(0)
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(linha('bpm')).toContainText('No aparelho', { timeout: 60_000 })

  // apagar a que a pessoa lê devolve a leitura à Bíblia Livre
  await linha('onbv').getByRole('button', { name: 'Apagar a Nova Bíblia Viva' }).click()
  await expect(aviso(page)).toContainText('Agora você lê a Bíblia Livre.')
  expect((await ajustes(page)).versao).toBe('blivre')
  expect(await guardados(page, 'onbv')).toBe(0)
  expect(await guardados(page, 'blivre')).toBe(66)
})

test('Sobre traz o aviso, a licença e o que mudou em cada versão', async ({ page }) => {
  // Sem o `#`, como chega quem abre logo depois de uma versão nova.
  await page.goto('/sobre?ver=versoes')
  const secao = page.getByRole('region', { name: 'Outras versões da Bíblia' })
  await expect(secao.getByRole('heading', { name: 'Outras versões da Bíblia' })).toBeInViewport({ timeout: 25_000 })
  for (const e of EXTRAS) await expect(secao.getByRole('heading', { name: e.nome, exact: true })).toHaveCount(1)
  for (const frase of [
    'Biblica® Open Nova Bíblia Viva™',
    'Copyright © 2007, 2010 by Biblica, Inc.',
    '“Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.',
    '“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.',
    'The original Work by its copyright holders is available for free at www.biblica.com and open.bible.',
    'Domínio público',
    'É um rascunho, ainda em revisão.',
  ])
    await expect(secao).toContainText(frase)
  await expect(secao.getByRole('link', { name: /CompartilhaIgual 4\.0/ })).toHaveAttribute('href', /creativecommons\.org\/licenses\/by-sa\/4\.0/)
  for (const s of await secao.locator('summary').all()) await s.click()
  for (const e of EXTRAS)
    for (const a of AJUSTES(e.id)) {
      const item = secao.getByRole('listitem').filter({ has: page.getByRole('link', { name: formatar(lerCodigo(a.para ?? a.ref)!), exact: true }) })
      await expect(item.filter({ hasText: a.motivo })).toHaveCount(1)
    }
})

test('com a letra do navegador a 200% e em telas de todo tamanho, nada passa da largura', async ({ page }) => {
  await comAjustes(page, { versao: 'onbv' })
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
    const caixa = (await etiqueta(page, 'onbv').boundingBox())!
    expect.soft(caixa.x, onde).toBeGreaterThanOrEqual(0)
    await etiqueta(page, 'onbv').click()
    await dentro(folha(page))
    await page.keyboard.press('Escape')
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Comparar versões' }).click()
    await expect(folha(page, 'João 3:2')).toContainText(versiculo('JHN', 3, 2, 'bpm'))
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
    await expect(opcao(page, 'onbv')).toContainText(tamanhoDa('onbv'))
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
