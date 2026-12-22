import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { type Browser, expect, type Locator, type Page, test } from '@playwright/test'
import type { Backup } from '../../src/nucleo/backup'
import type { Traducao } from '../../src/nucleo/tipos'
import { versiculo } from './texto'

const TRADUCAO = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao
const em = Date.parse('2026-12-20T12:00:00Z')
type Dados = Partial<Omit<Backup['dados'], 'ajustes'>>
const MEUS: Dados = {
  marcacoes: [
    { ref: 'JHN.3.16', cor: 'verde', em },
    { ref: 'PSA.23.1', cor: 'amarelo', em },
  ],
  favoritos: [{ ref: 'JHN.3.16', em }],
  notas: [{ ref: 'ROM.8.28', texto: 'uma ideia <b>minha</b>\n\ne outra', em }],
  posicoes: [{ livro: 'JHN', c: 15, v: 9, em }],
  leituras: [{ cap: 'JHN.3', em }, { cap: 'RUT.1', em }],
}

async function abrir(page: Page, dados?: Dados) {
  // Os livros não importam aqui. Sem eles, a tela não muda durante o teste.
  await page.route('**/biblia/blivre/**', (r) => r.abort())
  await page.goto('/voce')
  // Esta frase só aparece depois de ler o aparelho.
  await expect(page.getByText(/dos 1\.189 capítulos|aparece aqui/)).toBeVisible({ timeout: 25_000 })
  if (!dados) return
  await page.evaluate(async (d) => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const t = pedido.result.transaction(Object.keys(d), 'readwrite')
    for (const [nome, lista] of Object.entries(d)) for (const x of lista) t.objectStore(nome).put(x)
    await new Promise((ok) => (t.oncomplete = ok))
    pedido.result.close()
  }, dados)
  await page.reload()
  await expect(page.getByText(/dos 1\.189 capítulos/)).toBeVisible()
}

/** Tudo o que está no aparelho agora. */
const noAparelho = (page: Page) =>
  page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const nomes = [...pedido.result.objectStoreNames]
    const t = pedido.result.transaction(nomes)
    const tudo: Record<string, unknown[]> = {}
    for (const n of nomes) {
      const r = t.objectStore(n).getAll()
      await new Promise((ok) => (r.onsuccess = ok))
      tudo[n] = r.result
    }
    pedido.result.close()
    return tudo
  })

const escolher = (page: Page, conteudo: string | Buffer, nome = 'grao-a-grao-2026-12-20.json') =>
  page.getByLabel('Arquivo de backup').setInputFiles({ name: nome, mimeType: 'application/json', buffer: Buffer.from(conteudo) })

const arquivo = (dados: Dados, ajustes = {}) =>
  JSON.stringify({ formato: 1, app: 'grao-a-grao', criadoEm: '2026-12-21T17:30:00.000Z', dados: { marcacoes: [], favoritos: [], notas: [], posicoes: [], leituras: [], ajustes, ...dados } })

const folha = (page: Page, titulo: string) => page.getByRole('dialog', { name: titulo })
const linhaDaTabela = (f: Locator, nome: string) => f.getByRole('row', { name: nome }).getByRole('cell')

async function aparelhoLimpo(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await abrir(page)
  return page
}

test('leva tudo de um aparelho para outro por um arquivo', async ({ page, browser }) => {
  await abrir(page, MEUS)
  await page.getByRole('radio', { name: 'Escuro' }).check()
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Fazer backup' }).click()
  const baixado = await espera
  expect(baixado.suggestedFilename()).toMatch(/^grao-a-grao-\d{4}-\d\d-\d\d\.json$/)
  await expect(page.getByText(/^Último backup: /)).toBeVisible()

  const outro = await aparelhoLimpo(browser)
  await outro.getByLabel('Arquivo de backup').setInputFiles(await baixado.path())
  const f = folha(outro, 'Trazer este backup?')
  await expect(linhaDaTabela(f, 'Marcações')).toHaveText(['2', '2', '0'])
  await expect(linhaDaTabela(f, 'Anotações')).toHaveText(['1', '1', '0'])
  expect((await noAparelho(outro)).marcacoes).toEqual([])
  await f.getByRole('button', { name: 'Trazer para este aparelho' }).click()

  await expect(outro.getByRole('link', { name: 'Guardados 2 marcações, 1 favorito e 1 anotação' })).toBeVisible()
  await expect(outro.getByText('Você já leu 2 dos 1.189 capítulos, em 2 livros.')).toBeVisible()
  await expect(outro.locator('html')).toHaveAttribute('data-tema', 'escuro')
  expect(await noAparelho(outro)).toEqual(await noAparelho(page))

  // De novo o mesmo arquivo: nada novo para trazer.
  await outro.getByLabel('Arquivo de backup').setInputFiles(await baixado.path())
  await expect(f.getByText('Tudo o que está neste backup já está no aparelho.')).toBeVisible()
  await expect(f.getByRole('button', { name: /^Juntar|^Trazer/ })).toHaveCount(0)
  await outro.context().close()
})

test('junta as anotações diferentes e desfaz', async ({ page }) => {
  await abrir(page, MEUS)
  await escolher(page, arquivo({ notas: [{ ref: 'ROM.8.28', texto: 'do outro aparelho', em: em + 1 }], favoritos: [{ ref: 'GEN.1.1', em }, { ref: 'GEN.99.1', em }] }))
  const f = folha(page, 'Trazer este backup?')
  await expect(f.getByText('Feito em 21 de dezembro de 2026')).toContainText('14:30')
  await expect(linhaDaTabela(f, 'Anotações')).toHaveText(['1', '0', '1'])
  await expect(f.getByText('1 item estava com defeito e ficou de fora.')).toBeVisible()
  await f.getByRole('button', { name: 'Juntar com o que está aqui' }).click()
  await expect(f).toBeHidden()
  await expect.poll(async () => (await noAparelho(page)).notas).toEqual([{ ref: 'ROM.8.28', texto: `${MEUS.notas![0].texto}\n\ndo outro aparelho`, em: em + 1 }])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByText('Voltou a ser como antes')).toBeVisible()
  expect(await noAparelho(page)).toMatchObject(MEUS)
})

test('arquivo que não serve não muda nada', async ({ page }) => {
  await abrir(page, MEUS)
  const antes = await noAparelho(page)
  const inteiro = arquivo(MEUS)
  const casos: [string | Buffer, string][] = [
    ['', 'Este arquivo está vazio.'],
    ['<html></html>', 'Este arquivo não é um backup do Grão a Grão.'],
    ['{"app":"outro","formato":1}', 'Este arquivo não é um backup do Grão a Grão.'],
    [inteiro.slice(0, -20), 'Este backup está incompleto.'],
    [inteiro.replace('"formato":1', '"formato":2'), 'Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.'],
    [Buffer.alloc(20 * 1024 * 1024 + 1), 'Este arquivo é grande demais'],
  ]
  for (const [conteudo, motivo] of casos) {
    await escolher(page, conteudo)
    const f = folha(page, 'Não deu para usar este arquivo')
    await expect(f).toContainText(motivo)
    await expect(f).toContainText('Nada mudou no seu aparelho.')
    await page.keyboard.press('Escape')
    await expect(f).toBeHidden()
  }
  expect(await noAparelho(page)).toEqual(antes)
})

test('substituir pede confirmação e oferece um backup antes', async ({ page }) => {
  await abrir(page, MEUS)
  const antes = await noAparelho(page)
  await escolher(page, arquivo({ favoritos: [{ ref: 'GEN.1.1', em }] }, { tema: 'escuro', letra: 26 }))
  await folha(page, 'Trazer este backup?').getByRole('button', { name: 'Substituir tudo' }).click()
  const f = folha(page, 'Substituir tudo?')
  await expect(f).toContainText('Sai deste aparelho: 2 marcações, 1 favorito, 1 anotação')
  await expect(f).toContainText('Entra só o que está no backup: 1 favorito')
  const espera = page.waitForEvent('download')
  await f.getByRole('button', { name: 'Fazer backup' }).click()
  const guardado = JSON.parse(readFileSync(await (await espera).path(), 'utf8')) as Backup
  expect(guardado.dados.notas).toEqual(MEUS.notas)

  await f.getByRole('button', { name: 'Voltar' }).click()
  expect(await noAparelho(page)).toEqual(antes)
  await folha(page, 'Trazer este backup?').getByRole('button', { name: 'Substituir tudo' }).click()
  await f.getByRole('button', { name: 'Substituir tudo' }).click()
  await expect(page.getByRole('link', { name: 'Guardados 1 favorito' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro')
  await expect(page.getByLabel('Tamanho da letra')).toHaveValue('26')
  expect(await noAparelho(page)).toEqual({ marcacoes: [], favoritos: [{ ref: 'GEN.1.1', em }], notas: [], posicoes: [], leituras: [] })
})

test('apagar tudo pede confirmação', async ({ page }) => {
  await abrir(page, MEUS)
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  const f = folha(page, 'Apagar tudo?')
  await expect(f).toContainText('Some deste aparelho: 2 marcações, 1 favorito, 1 anotação, 2 capítulos lidos')
  await f.getByRole('button', { name: 'Voltar' }).click()
  await expect(page.getByRole('link', { name: 'Guardados 2 marcações' })).toBeVisible()
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await f.getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(page.getByText('O que você ler até o fim aparece aqui.')).toBeVisible()
  expect(Object.values(await noAparelho(page)).flat()).toEqual([])
})

test('sem nada guardado, avisa em vez de baixar um arquivo vazio', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Fazer backup' }).click()
  await expect(page.getByText('Ainda não há nada guardado para o backup.')).toBeVisible()
  await expect(page.getByText('Ainda não há backup deste aparelho.')).toBeVisible()
})

test('ajustes valem na hora e depois de abrir de novo', async ({ page }) => {
  await abrir(page)
  const amostra = page.getByRole('figure')
  await expect(amostra).toContainText(versiculo('PSA', 121, 1))
  const html = page.locator('html')
  await page.getByRole('radio', { name: 'Escuro' }).check()
  await page.getByLabel('Tamanho da letra').press('End')
  await page.getByRole('switch', { name: 'Texto corrido' }).click()
  await page.getByRole('switch', { name: 'Notas do tradutor' }).click()
  await page.getByRole('radio', { name: 'Rápido' }).check()
  await page.getByRole('radio', { name: 'Reduzir' }).check()
  const conferir = async () => {
    await expect(html).toHaveAttribute('data-tema', 'escuro')
    await expect(html).toHaveAttribute('data-calmo', 'true')
    await expect(amostra.getByRole('blockquote')).toHaveCSS('font-size', '34px')
    await expect(page.getByRole('switch', { name: 'Texto corrido' })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Notas do tradutor' })).not.toBeChecked()
    await expect(page.getByRole('radio', { name: 'Rápido' })).toBeChecked()
  }
  await conferir()
  await page.reload()
  await conferir()
})

test('download dos livros: diz a verdade quando a internet cai', async ({ page }) => {
  await abrir(page)
  const secao = page.getByRole('region', { name: 'Usar sem internet' })
  await expect(secao.getByText('A internet parou no meio.')).toBeVisible({ timeout: 15_000 })
  await expect(secao.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 de 66 livros')
  await page.unroute('**/biblia/blivre/**')
  await secao.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(secao.getByText('66 de 66 livros')).toBeVisible({ timeout: 20_000 })
  // Aqui o app em si não está guardado, então ainda não pode dizer que está pronto.
  await expect(secao.getByText('Pronto para usar sem internet')).toHaveCount(0)
})

test('se o aparelho não deixar ler os dados, explica e deixa tentar de novo', async ({ page }) => {
  await page.addInitScript(() => {
    const abrirDeVerdade = indexedDB.open.bind(indexedDB)
    Object.assign(window, { liberar: false })
    IDBFactory.prototype.open = (...a: Parameters<typeof abrirDeVerdade>) => {
      if ((window as unknown as { liberar: boolean }).liberar) return abrirDeVerdade(...a)
      throw new DOMException('bloqueado', 'InvalidStateError')
    }
  })
  await page.goto('/voce')
  const aviso = page.getByRole('heading', { name: 'Não deu para ler o que está guardado' })
  await expect(aviso).toBeVisible({ timeout: 25_000 })
  await page.evaluate(() => Object.assign(window, { liberar: true }))
  await page.getByRole('button', { name: 'Tentar de novo' }).first().click()
  await expect(page.getByRole('link', { name: 'Guardados' })).toBeVisible()
  await expect(aviso).toBeHidden()
})

test('Sobre mostra a licença, as fontes e as 15 correções', async ({ page }) => {
  await page.goto('/sobre')
  await expect(page.getByRole('heading', { level: 1, name: 'Sobre' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: TRADUCAO.licenca.nome })).toHaveAttribute('href', TRADUCAO.licenca.url)
  await expect(page.getByRole('link', { name: TRADUCAO.fonte.nome })).toHaveAttribute('href', TRADUCAO.fonte.url)
  await expect(page.getByText(TRADUCAO.autores)).toBeVisible()
  await expect(page.getByText(`Versão do texto: ${TRADUCAO.versao}`)).toBeVisible()

  const secao = page.getByRole('region', { name: 'O que mudou no texto' })
  for (const s of await secao.locator('summary').all()) await s.click()
  expect(TRADUCAO.correcoes).toHaveLength(15)
  await expect(secao.getByRole('heading', { level: 4 })).toHaveCount(15)
  for (const c of TRADUCAO.correcoes) {
    const [l, cap, v] = c.ref.split('.')
    const item = secao.getByRole('listitem').filter({ has: page.locator(`a[href="/ler?l=${l}&c=${cap}&v=${v}"]`) })
    for (const texto of [c.antes || 'Vazio', c.depois, c.motivo]) await expect(item).toContainText(texto)
  }
  await page.getByRole('link', { name: 'Voltar para Você' }).click()
  await expect(page).toHaveURL(/\/voce$/)
})

for (const tema of ['light', 'dark'] as const)
  test(`acessibilidade no tema ${tema === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const conferir = async () => expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
    await abrir(page, MEUS)
    await conferir()
    await escolher(page, arquivo({ ...MEUS, favoritos: [{ ref: 'GEN.1.1', em }] }))
    await expect(folha(page, 'Trazer este backup?')).toBeVisible()
    await conferir()
    await page.getByRole('button', { name: 'Substituir tudo' }).click()
    await expect(folha(page, 'Substituir tudo?')).toBeVisible()
    await conferir()
    await page.goto('/sobre')
    for (const s of await page.locator('summary').all()) await s.click()
    await conferir()
  })
