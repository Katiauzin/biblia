import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { type Browser, expect, type Locator, type Page, test } from '@playwright/test'
import type { Backup } from '../../src/nucleo/backup'
import { MISSOES, TODAS } from '../../src/nucleo/missoes'
import { MEDALHAS } from '../../src/nucleo/progresso'
import { EXTRAS, infoVersao, VERSOES } from '../../src/nucleo/versoes'
import { DA_BASE, livrosDa, TRADUCAO, versiculo } from './texto'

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

/** Só aparece depois de ler o aparelho. */
const lido = (page: Page) => page.getByText(/^(Ainda não há backup deste aparelho|Último backup)/)
/** Abre Ajustes, onde moram o backup, os ajustes e o que apaga tudo. */
async function abrir(page: Page, dados?: Dados) {
  // Os livros não importam aqui. Sem eles, a tela não muda durante o teste.
  await page.route(livrosDa(), (r) => r.abort())
  await page.goto('/ajustes')
  await expect(lido(page)).toBeVisible({ timeout: 25_000 })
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
  await expect(lido(page)).toBeVisible()
}
/** Você, com o progresso. O caminho de volta fica no alto de Ajustes. */
async function irAVoce(page: Page) {
  await page.getByRole('link', { name: 'Voltar para Você' }).click()
  await expect(page.getByText(/dos 1\.189 capítulos|aparece aqui/)).toBeVisible({ timeout: 25_000 })
}
const irAosAjustes = async (page: Page) => {
  await page.getByRole('main').getByRole('link', { name: 'Ajustes' }).click()
  await expect(lido(page)).toBeVisible({ timeout: 25_000 })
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

const arquivo = (dados: Dados, ajustes: object = { versao: DA_BASE.id }) =>
  JSON.stringify({ formato: 1, app: 'grao-a-grao', criadoEm: '2026-12-21T17:30:00.000Z', dados: { marcacoes: [], favoritos: [], notas: [], posicoes: [], leituras: [], ajustes, ...dados } })

const folha = (page: Page, titulo: string) => page.getByRole('dialog', { name: titulo })
const linhaDaTabela = (f: Locator, nome: string) => f.getByRole('row', { name: nome }).getByRole('cell')

async function aparelhoLimpo(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await abrir(page)
  return page
}

test('Você tem só o progresso, e a engrenagem no alto leva aos ajustes', async ({ page }) => {
  await abrir(page, MEUS)
  await irAVoce(page)
  for (const nome of ['Seus tecidos', 'Medalhas']) await expect(page.getByRole('heading', { level: 2, name: nome })).toBeVisible()
  for (const nome of ['Ajustes', 'Usar sem internet', 'Backup']) await expect(page.getByRole('heading', { name: nome })).toHaveCount(0)
  for (const nome of ['Apagar tudo deste aparelho', 'Fazer backup']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0)
  const caminho = page.getByRole('main').getByRole('link', { name: 'Ajustes' })
  await expect(caminho).toBeInViewport({ ratio: 1 })
  expect((await caminho.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await caminho.click()
  await expect(page).toHaveURL(/\/ajustes$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Usar sem internet', 'Versões da Bíblia', 'Backup', /Instale/])
  await expect(page.getByRole('main').getByRole('link', { name: /^Sobre Texto/ })).toHaveAttribute('href', '/sobre')
  // No menu, a pessoa continua em Você.
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Você', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('quem ainda não começou também encontra os ajustes', async ({ page }) => {
  await page.goto('/voce')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seu tecido começa aqui', { timeout: 25_000 })
  await expect(page.getByRole('main').getByRole('link', { name: 'Ajustes' })).toBeInViewport({ ratio: 1 })
})

test('os atalhos de Ajustes levam a cada parte, sem ficar atrás do título', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrir(page)
  const partes = page.getByRole('navigation', { name: 'Partes desta tela' }).getByRole('link')
  await expect(partes).toHaveText(['Sem internet', 'Versões', 'Backup', 'Sobre'])
  const alto = (await page.locator('main header').boundingBox())!.height
  for (const [i, id] of ['sem-internet', 'versoes', 'backup', 'sobre'].entries()) {
    await page.evaluate(() => scrollTo(0, 0))
    await partes.nth(i).click()
    await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 })
    expect((await page.locator(`#${id}`).boundingBox())!.y, id).toBeGreaterThanOrEqual(alto - 1)
  }
})

test('os endereços antigos de Você continuam levando à parte certa', async ({ page }) => {
  for (const [antigo, id] of [
    ['/voce#backup', 'backup'],
    ['/voce#sem-internet', 'sem-internet'],
    ['/voce?ver=versoes#versoes', 'versoes'],
    ['/voce?ver=sobre', 'sobre'],
    ['/voce#ajustes', 'ajustes'],
  ]) {
    await page.goto('/sobre')
    await page.goto(antigo)
    await expect(page, antigo).toHaveURL(new RegExp(`/ajustes\\?ver=${id}#${id}$`), { timeout: 25_000 })
    await expect(page.locator(`#${id}`), antigo).toBeInViewport({ ratio: 1 })
  }
  // Voltar não cai de novo no endereço antigo.
  await page.goBack()
  await expect(page).toHaveURL(/\/sobre$/)
  // Com Você já aberta, o endereço muda e ela leva também.
  await page.goto('/voce')
  await expect(page.getByText(/dos 1\.189 capítulos|aparece aqui/)).toBeVisible({ timeout: 25_000 })
  await page.evaluate(() => (location.hash = 'backup'))
  await expect(page.locator('#backup')).toBeInViewport({ ratio: 1, timeout: 25_000 })
  // O que ficou em Você não sai dela.
  await page.goto('/sobre')
  await page.goto('/voce?ver=medalhas#medalhas')
  await expect(page.locator('#medalhas')).toBeInViewport({ timeout: 25_000 })
  await expect(page).toHaveURL(/\/voce\?ver=medalhas#medalhas$/)
})

test('em Ajustes, dá para trocar a versão da Bíblia', async ({ page }) => {
  await abrir(page)
  await page.unroute(livrosDa())
  const versoes = page.getByRole('region', { name: 'Versões da Bíblia' })
  await expect(versoes).toContainText(`Você lê na ${DA_BASE.curto}.`)
  for (const { nome, curto } of [EXTRAS[0], DA_BASE]) {
    await versoes.getByRole('button', { name: 'Trocar', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: nome }).click()
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 20_000 })
    await expect(versoes).toContainText(`Você lê na ${curto}.`)
  }
})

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
  await expect(f).toBeHidden()
  await irAVoce(outro)
  await expect(outro.getByRole('link', { name: 'Guardados 2 marcações, 1 favorito e 1 anotação' })).toBeVisible()
  await expect(outro.getByText('Você já leu 2 dos 1.189 capítulos, em 2 livros.')).toBeVisible()
  await expect(outro.locator('html')).toHaveAttribute('data-tema', 'escuro')
  expect(await noAparelho(outro)).toEqual(await noAparelho(page))

  // De novo o mesmo arquivo: nada novo para trazer.
  await irAosAjustes(outro)
  await outro.getByLabel('Arquivo de backup').setInputFiles(await baixado.path())
  await expect(f.getByText('Tudo o que está neste backup já está no aparelho.')).toBeVisible()
  await expect(f.getByRole('button', { name: /^Juntar|^Trazer/ })).toHaveCount(0)
  await outro.context().close()
})

test('backup feito, tudo apagado e trazido de volta: planos, partidas, respostas, dias e medalhas', async ({ page }) => {
  const dia = Math.floor(em / 86_400_000)
  const jogou: Dados = {
    ...MEUS,
    respostas: [{ id: 'reis-001', em, tema: 'reis', nivel: 'facil', certa: true }],
    partidas: [{ jogo: 'quiz', em, dia, modo: 'treino', pontos: 45, certas: 4, total: 10 }],
    vistos: [{ item: 'quem/davi', em }],
    dias: [{ dia, em }],
    planos: [{ id: 'salmos30', inicio: dia - 3, fim: dia + 26, depois: ['PSA.119.1-88', 'PSA.3'], em }],
    lidosNoPlano: [{ plano: 'salmos30', t: 'PSA.1', em }, { plano: 'salmos30', t: 'PSA.119.89-176', em }],
  }
  await abrir(page, jogou)
  // Uma medalha das anotações, que a pessoa já apagou: só a lista das ganhas sabe dela.
  await page.evaluate(() => localStorage.setItem('graoagrao.medalhas', 'primeiro-fio,anotacoes'))
  await page.reload()
  await expect(lido(page)).toBeVisible()
  const antes = await noAparelho(page)
  await irAVoce(page)
  const punho = page.getByRole('region', { name: 'Medalhas' }).getByRole('button', { name: 'De próprio punho' })
  await expect(punho).toBeVisible()
  await expect(page.getByText('65 pontos. Faltam 35 para o nível 2.')).toBeVisible()
  await irAosAjustes(page)
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Fazer backup' }).click()
  const baixado = await (await espera).path()

  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await irAVoce(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seu tecido começa aqui')
  expect(Object.values(await noAparelho(page)).flat()).toEqual([])
  await page.waitForTimeout(1000)
  // Outro dia, o app aberto de novo.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seu tecido começa aqui')
  await expect(punho).toHaveCount(0)

  await irAosAjustes(page)
  await page.getByLabel('Arquivo de backup').setInputFiles(baixado)
  const f = folha(page, 'Trazer este backup?')
  await expect(linhaDaTabela(f, 'Leituras nos planos')).toHaveText(['2', '2', '0'])
  await f.getByRole('button', { name: 'Trazer para este aparelho' }).click()
  await expect(f).toBeHidden()
  await irAVoce(page)
  await expect(page.getByText('65 pontos. Faltam 35 para o nível 2.')).toBeVisible()
  await expect(punho).toBeVisible()
  expect(await noAparelho(page)).toEqual(antes)
  // Quem já tinha as medalhas não recebe a notícia de novo.
  await page.waitForTimeout(1500)
  await expect(page.getByText(/Medalha nova|medalhas novas/)).toHaveCount(0)
})

test('lições e missões ficam guardadas junto das partidas, e o backup conta cada uma no seu lugar', async ({ page }) => {
  const dia = Math.floor(em / 86_400_000)
  const missoes = [...MISSOES, TODAS].map((modo, i) => ({ jogo: 'missao' as const, modo, em: em + i, dia, pontos: 15, certas: 1, total: 1 }))
  const partidas: Dados['partidas'] = [
    { jogo: 'quiz', em, dia, modo: 'treino', pontos: 45, certas: 4, total: 10 },
    ...[1, 2].map((n) => ({ jogo: 'licao' as const, modo: `licao-${n}`, em: em + n, dia, pontos: 20, certas: 8, total: 8 })),
    ...missoes,
  ]
  await abrir(page, { ...MEUS, partidas: partidas.slice(0, 1), dias: [{ dia, em }] })
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await expect(folha(page, 'Apagar tudo?')).toContainText(/1 partida\b/)
  await expect(folha(page, 'Apagar tudo?')).not.toContainText(/\d (liç|miss)/)
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()

  await escolher(page, arquivo({ ...MEUS, partidas, dias: [{ dia, em }] }))
  const f = folha(page, 'Trazer este backup?')
  await expect(linhaDaTabela(f, 'Partidas')).toHaveText(['1', '0', '0'])
  await expect(linhaDaTabela(f, 'Lições')).toHaveText(['2', '2', '0'])
  await expect(linhaDaTabela(f, 'Missões do dia')).toHaveText(['3', '3', '0'])
  await f.getByRole('button', { name: 'Juntar com o que está aqui' }).click()
  await expect(f).toBeHidden()
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await expect(folha(page, 'Apagar tudo?')).toContainText('2 lições, 1 partida, 3 missões do dia')
})

test('versículos de cor, o que volta para rever e os dias de ler, pensar e orar contam antes de sair e antes de entrar', async ({ page }) => {
  const dia = Math.floor(em / 86_400_000)
  const treino = { feito: 4, versao: DA_BASE.id }
  const rever: Dados['rever'] = [
    { item: 'decor/PSA.23.1', passo: 0, vence: dia + 1, em, decor: treino },
    // Começou a guardar e ainda não volta para rever: também é um versículo de cor.
    { item: 'decor/PRO.3.5', passo: 0, vence: dia + 1, em, fora: true, decor: { ...treino, feito: 2 } },
    // Duas partes do mesmo versículo contam um só.
    { item: 'decor/PRO.3.5/0-5', passo: 0, vence: dia + 1, em, fora: true, decor: { ...treino, feito: 1, de: 0, ate: 5 } },
    { item: 'quiz/reis-001', passo: 0, vence: dia + 1, em },
    // Já saiu da lista.
    { item: 'quiz/reis-002', passo: 5, vence: dia, em, fora: true },
  ]
  const fios: Dados['fios'] = [{ dia, ref: 'LUK.12.34', passo: 'pronto', em }]
  await abrir(page, { ...MEUS, rever, fios })
  const TUDO = '2 marcações, 1 favorito, 1 anotação, 2 versículos de cor, 2 capítulos lidos, 1 lugar onde você parou, 1 item para rever e 1 dia com “Ler, pensar e orar”.'
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await expect(folha(page, 'Apagar tudo?')).toContainText(`Some deste aparelho: ${TUDO}`)
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()

  // O backup traz mais um versículo de cor, outra parte de um dos daqui, mais dois itens para rever e a notícia de que um dos daqui já saiu da lista.
  const novos: Dados['rever'] = [
    { item: 'decor/JHN.11.35', passo: 0, vence: dia + 1, em, decor: treino },
    // Outra parte de um versículo que já está aqui: não é um versículo novo.
    { item: 'decor/PRO.3.5/6-9', passo: 0, vence: dia + 1, em, fora: true, decor: { ...treino, feito: 1, de: 6, ate: 9 } },
    { item: 'quiz/reis-003', passo: 0, vence: dia + 1, em },
    { item: 'quiz/reis-004', passo: 0, vence: dia + 1, em },
    { item: 'quiz/reis-001', passo: 5, vence: dia, em: em + 1, fora: true },
  ]
  await escolher(page, arquivo({ rever: novos }))
  const f = folha(page, 'Trazer este backup?')
  await expect(linhaDaTabela(f, 'Versículos de cor')).toHaveText(['2', '1', '1'])
  await expect(linhaDaTabela(f, 'Para rever')).toHaveText(['2', '2', '1'])
  await expect(f.getByRole('row', { name: 'Ler, pensar e orar' })).toHaveCount(0)
  await f.getByRole('button', { name: 'Substituir tudo' }).click()
  await expect(folha(page, 'Substituir tudo?')).toContainText(`Sai deste aparelho: ${TUDO}`)
  await expect(folha(page, 'Substituir tudo?')).toContainText('Entra só o que está no backup: 2 versículos de cor e 2 itens para rever.')
  await folha(page, 'Substituir tudo?').getByRole('button', { name: 'Voltar' }).click()
  await page.keyboard.press('Escape')

  await escolher(page, arquivo({ fios: [{ ...fios[0], dia: dia - 1 }] }))
  await expect(linhaDaTabela(f, 'Ler, pensar e orar')).toHaveText(['1', '1', '0'])
  await expect(f.getByRole('row', { name: 'Para rever' })).toHaveCount(0)
})

test('quem traz um backup do tempo da outra versão fica sabendo que o texto mudou, uma vez só', async ({ page }) => {
  const troca = page.getByText('Agora o app usa a Nova Bíblia Viva. Suas marcações e anotações continuam nos mesmos versículos.')
  await abrir(page)
  const trazer = async (ajustes: object, favorito: string) => {
    await escolher(page, arquivo({ ...MEUS, favoritos: [{ ref: favorito, em }] }, ajustes))
    const f = folha(page, 'Trazer este backup?')
    await f.getByRole('button', { name: /^Trazer|^Juntar/ }).click()
    await expect(f).toBeHidden()
    // O Desfazer vem primeiro.
    await expect(page.getByRole('button', { name: 'Desfazer' })).toBeVisible()
  }
  await trazer({ versao: DA_BASE.id }, 'GEN.1.1')
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0, { timeout: 15_000 })
  await expect(troca).toHaveCount(0)
  await trazer({ versao: 'blivre' }, 'GEN.1.2')
  await expect(troca).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Entendi' }).click()
  await expect(troca).toHaveCount(0)
  // Um arquivo ainda mais antigo nem dizia a versão.
  await trazer({}, 'GEN.1.3')
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0, { timeout: 15_000 })
  await expect(troca).toHaveCount(0)
})

test('só com itens de jogo já vistos: a frase do que sai não fica pela metade', async ({ page }) => {
  await abrir(page)
  await page.evaluate(async () => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    r.result.transaction('vistos', 'readwrite').objectStore('vistos').put({ item: 'quem/davi', em: Date.parse('2026-12-20T12:00:00Z') })
    r.result.close()
  })
  await page.reload()
  await expect(lido(page)).toBeVisible()
  await escolher(page, arquivo(MEUS))
  await folha(page, 'Trazer este backup?').getByRole('button', { name: 'Substituir tudo' }).click()
  const f = folha(page, 'Substituir tudo?')
  await expect(f.getByText('Entra só o que está no backup')).toBeVisible()
  expect(await f.innerText()).not.toMatch(/:\s*\./)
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

test('anotação que não cabe junto com a daqui: diz que ela fica de fora e mostra o texto inteiro', async ({ page }) => {
  const grande = 'b'.repeat(4990)
  await abrir(page, { ...MEUS, notas: [{ ref: 'JHN.3.16-18', texto: 'a minha, daqui', em }, { ref: 'JHN.4', texto: 'a do capítulo', em }] })
  await escolher(page, arquivo({ notas: ['JHN.3.16-18', 'JHN.4'].map((ref) => ({ ref, texto: grande, em })) }))
  const f = folha(page, 'Trazer este backup?')
  await expect(f.getByText('2 anotações não cabem junto com as daqui')).toBeVisible()
  await expect(f.getByText('Tudo o que está neste backup já está no aparelho.')).toHaveCount(0)
  await f.getByText('2 anotações não cabem junto com as daqui').click()
  await expect(f.getByRole('heading', { level: 3 })).toHaveText(['João 3:16-18', 'João 4'])
  await expect(f.getByText(grande)).toHaveCount(2)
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
  await expect(f).toBeHidden()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro')
  await expect(page.getByLabel('Tamanho da letra')).toHaveValue('26')
  const { favoritos, ...resto } = await noAparelho(page)
  expect(favoritos).toEqual([{ ref: 'GEN.1.1', em }])
  expect(Object.values(resto).flat()).toEqual([])
  await irAVoce(page)
  await expect(page.getByRole('link', { name: 'Guardados 1 favorito' })).toBeVisible()
})

test('apagar tudo pede confirmação', async ({ page }) => {
  await abrir(page, MEUS)
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  const f = folha(page, 'Apagar tudo?')
  await expect(f).toContainText('Some deste aparelho: 2 marcações, 1 favorito, 1 anotação, 2 capítulos lidos')
  await f.getByRole('button', { name: 'Voltar' }).click()
  await expect(f).toBeHidden()
  expect(await noAparelho(page)).toMatchObject(MEUS)
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
  await f.getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(f).toBeHidden()
  await irAVoce(page)
  await expect(page.getByText('O que você ler até o fim aparece aqui.')).toBeVisible()
  expect(Object.values(await noAparelho(page)).flat()).toEqual([])
})

for (const acao of ['Apagar tudo', 'Substituir tudo'])
  test(`dois toques em "${acao}" contam um só, e Desfazer traz tudo de volta`, async ({ page }) => {
    await abrir(page, MEUS)
    const antes = await noAparelho(page)
    const confirmar = page.getByRole('dialog', { name: `${acao}?` }).getByRole('button', { name: acao })
    // Do toque duplo mais rápido ao de quem acha que o primeiro não pegou.
    for (const vao of [0, 15, 90, 250]) {
      if (acao === 'Apagar tudo') await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
      else {
        await escolher(page, arquivo({ favoritos: [{ ref: 'GEN.1.1', em }] }))
        await folha(page, 'Trazer este backup?').getByRole('button', { name: acao }).click()
      }
      await expect(confirmar).toBeEnabled()
      await confirmar.evaluate(async (b: HTMLElement, vao) => {
        b.click()
        if (vao) await new Promise((ok) => setTimeout(ok, vao))
        if (b.isConnected) b.click()
      }, vao)
      await expect(confirmar).toBeHidden()
      await expect.poll(async () => (await noAparelho(page)).notas).toEqual([])
      await page.waitForTimeout(300)
      await page.getByRole('button', { name: 'Desfazer' }).click()
      await expect(page.getByText('Voltou a ser como antes')).toBeVisible()
      expect(await noAparelho(page), `${vao} ms`).toEqual(antes)
    }
  })

for (const acao of ['Apagar tudo', 'Substituir tudo'])
  test(`se desfazer "${acao}" não dá certo, dá para tentar de novo, sem prazo`, async ({ page }) => {
    await abrir(page, MEUS)
    const antes = await noAparelho(page)
    if (acao === 'Apagar tudo') await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
    else {
      await escolher(page, arquivo({ favoritos: [{ ref: 'GEN.1.1', em }] }))
      await folha(page, 'Trazer este backup?').getByRole('button', { name: acao }).click()
    }
    await page.getByRole('dialog', { name: `${acao}?` }).getByRole('button', { name: acao }).click()
    await expect.poll(async () => (await noAparelho(page)).notas).toEqual([])
    // O aparelho para de aceitar gravação.
    await page.evaluate(() => {
      const loja = IDBObjectStore.prototype
      const { add, put } = loja
      Object.assign(window, { voltarAGravar: () => Object.assign(loja, { add, put }) })
      loja.add = loja.put = () => {
        throw new DOMException('cheio', 'QuotaExceededError')
      }
    })
    await page.getByRole('button', { name: 'Desfazer' }).click()
    const deNovo = page.getByRole('button', { name: 'Tentar de novo', description: 'Não deu para voltar atrás.' })
    await expect(page.getByText('Não deu para voltar atrás.')).toBeVisible()
    await deNovo.click()
    await expect(page.getByText('Não deu para voltar atrás.')).toBeVisible()
    // Passa o prazo dos outros avisos, e a pessoa vai a outra tela e volta.
    await page.mouse.move(0, 0)
    await page.waitForTimeout(8500)
    await page.getByRole('navigation').getByRole('link', { name: 'Início' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(deNovo).toBeVisible()
    await page.evaluate(() => (window as unknown as { voltarAGravar: () => void }).voltarAGravar())
    await deNovo.click()
    await expect(page.getByText('Voltou a ser como antes')).toBeVisible()
    await expect(deNovo).toHaveCount(0)
    expect(await noAparelho(page)).toEqual(antes)
  })

test('dois toques em "Apagar tudo deste aparelho" só abrem a pergunta', async ({ page }) => {
  await abrir(page, MEUS)
  const botao = page.getByRole('button', { name: 'Apagar tudo deste aparelho' })
  for (const [altura, vao] of [[844, 90], [844, 200], [844, 420], [640, 120], [640, 250], [568, 120], [568, 250]]) {
    await page.setViewportSize({ width: 390, height: altura })
    await botao.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await botao.boundingBox())!
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await page.waitForTimeout(vao)
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await page.waitForTimeout(400)
    expect((await noAparelho(page)).notas, `tela de ${altura}, ${vao} ms`).toEqual(MEUS.notas)
    if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  }
})

test('backup que parece vir do futuro entra inteiro: o relógio errado pode ser o deste aparelho', async ({ page }) => {
  await abrir(page)
  const depois = Date.now() + 6 * 86_400_000
  const dia = Math.floor(depois / 86_400_000)
  await escolher(
    page,
    arquivo({
      partidas: [1, 2].map((n) => ({ jogo: 'quiz', em: depois - n, dia, modo: 'treino', pontos: 50, certas: 4, total: 10 })),
      dias: [{ dia, em: depois }],
      respostas: [],
      vistos: [],
      planos: [],
      lidosNoPlano: [],
    }).replace('2026-12-21T17:30:00.000Z', new Date(depois).toISOString()),
  )
  const f = folha(page, 'Trazer este backup?')
  await expect(f.getByText('A data deste backup não bate com a deste aparelho')).toBeVisible()
  await expect(linhaDaTabela(f, 'Partidas')).toHaveText(['2', '2', '0'])
  await expect(f.getByText(/com defeito|data errada/)).toHaveCount(0)
  await f.getByRole('button', { name: 'Trazer para este aparelho' }).click()
  await expect(f).toBeHidden()
  await irAVoce(page)
  await expect(page.getByText('100 pontos', { exact: false })).toBeVisible()
})

test('quem jogou com o relógio adiantado junta os próprios backups sem ganhar pontos de novo', async ({ page }) => {
  const adiantado = em + 9000 * 86_400_000
  const partidas = [{ jogo: 'memoria' as const, em: adiantado, dia: Math.floor(adiantado / 86_400_000), pontos: 120, certas: 6, total: 6 }]
  const dias = [{ dia: partidas[0].dia, em: adiantado }]
  await abrir(page, { ...MEUS, partidas, dias })
  await irAVoce(page)
  await expect(page.getByText(/^140 pontos/)).toBeVisible()
  await irAosAjustes(page)
  for (const dia of ['21', '28']) {
    await escolher(page, arquivo({ partidas, dias, leituras: MEUS.leituras, favoritos: [{ ref: `GEN.1.${dia}`, em }] }).replace('2026-12-21', `2026-12-${dia}`))
    const f = folha(page, 'Trazer este backup?')
    await expect(linhaDaTabela(f, 'Partidas')).toHaveText(['1', '0', '0'])
    await expect(f).toContainText('2 itens têm a data errada, mas valem do mesmo jeito.')
    await f.getByRole('button', { name: 'Juntar com o que está aqui' }).click()
    await expect(f).toBeHidden()
  }
  await irAVoce(page)
  await page.reload()
  await expect(page.getByText(/^140 pontos/)).toBeVisible()
  expect(await noAparelho(page)).toMatchObject({ partidas, dias })
})

test('só com anotações, a linha Guardados leva a elas', async ({ page }) => {
  await abrir(page, { leituras: MEUS.leituras, notas: [{ ref: 'JHN.3', texto: 'a do capítulo', em }, { ref: 'JHN.3.16-18', texto: 'a do trecho', em }] })
  await irAVoce(page)
  await expect(page.getByRole('link', { name: 'Guardados 2 anotações' })).toHaveAttribute('href', '/guardados?ver=anotacoes')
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
  await page.getByRole('radio', { name: 'Rápida' }).check()
  await page.getByRole('radio', { name: 'Reduzir' }).check()
  const conferir = async () => {
    await expect(html).toHaveAttribute('data-tema', 'escuro')
    await expect(html).toHaveAttribute('data-calmo', 'true')
    await expect(amostra.getByRole('blockquote')).toHaveCSS('font-size', '34px')
    await expect(page.getByRole('switch', { name: 'Texto corrido' })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Notas do tradutor' })).not.toBeChecked()
    await expect(page.getByRole('radio', { name: 'Rápida' })).toBeChecked()
  }
  await conferir()
  await page.reload()
  await conferir()
})

test.describe('sem o app guardado no aparelho', () => {
  // Com ele guardado, dizer que está pronto seria verdade.
  test.use({ serviceWorkers: 'block' })

  test('download dos livros: diz a verdade quando a internet cai', async ({ page }) => {
    await abrir(page)
    const secao = page.getByRole('region', { name: 'Usar sem internet' })
    await expect(secao.getByText('A internet parou no meio.')).toBeVisible({ timeout: 15_000 })
    // Quem está em uma versão velha do app não resolve tentando de novo.
    await expect(secao.getByText('Se aparecer o aviso de nova versão, toque em Atualizar.')).toBeVisible()
    await expect(secao.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 de 66 livros')
    await page.unroute(livrosDa())
    await secao.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(secao.getByText('66 de 66 livros')).toBeVisible({ timeout: 20_000 })
    // Aqui o app em si não está guardado, então ainda não pode dizer que está pronto.
    await expect(secao.getByText('Pronto para usar sem internet')).toHaveCount(0)
  })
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
  const aviso = page.getByRole('heading', { name: 'Não deu para ler o que está guardado' })
  for (const [rota, deu] of [
    ['/voce', page.getByRole('link', { name: 'Guardados' })],
    ['/ajustes', lido(page)],
  ] as const) {
    await page.goto(rota)
    await expect(aviso).toBeVisible({ timeout: 25_000 })
    await page.evaluate(() => Object.assign(window, { liberar: true }))
    await page.getByRole('alert').filter({ has: aviso }).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(deu).toBeVisible()
    await expect(aviso).toBeHidden()
  }
})

test('Sobre mostra o aviso da Biblica como ela escreveu, a licença, a obra original e a fonte', async ({ page }) => {
  await page.goto('/sobre')
  await expect(page.getByRole('heading', { level: 1, name: 'Sobre' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText(`Versão do texto: ${TRADUCAO.versao}`)).toBeVisible()
  const viva = page.getByRole('region', { name: 'Texto bíblico' }).getByRole('article').filter({ has: page.getByRole('heading', { level: 3, name: DA_BASE.nome, exact: true }) })
  // Palavra por palavra, com os sinais: é o que a licença e a marca pedem.
  for (const linha of [
    'Biblica® Open Nova Bíblia Viva™',
    'Copyright © 2007, 2010 by Biblica, Inc.',
    '“Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.',
    '“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.',
  ])
    await expect(viva.getByText(linha, { exact: true })).toBeVisible()
  await expect(viva.getByText('“Biblica” is a trademark')).toHaveAttribute('lang', 'en')

  await expect(viva).toContainText('The original Work by its copyright holders is available for free at www.biblica.com and open.bible.')
  for (const [nome, endereco] of [
    ['Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional', 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br'],
    ['www.biblica.com', 'https://www.biblica.com'],
    ['open.bible', 'https://open.bible'],
    ['eBible.org', 'https://ebible.org/details.php?id=poronbv'],
  ])
    await expect(viva.getByRole('link', { name: nome, exact: true })).toHaveAttribute('href', endereco)
  // O texto mudado tem a mesma licença, e a Biblica não responde pelas mudanças.
  await expect(viva).toContainText('O texto que está no app, com as mudanças daqui de baixo, tem a mesma licença.')
  await expect(viva.getByText('A Biblica não participou das mudanças abaixo nem deste app.', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Voltar para Ajustes' }).click()
  await expect(page).toHaveURL(/\/ajustes$/)
})

test('Sobre conta de quem é a outra versão, o que mudou em cada uma e o que são as notas', async ({ page }) => {
  await page.goto('/sobre')
  const texto = page.getByRole('region', { name: 'Texto bíblico' })
  await expect(texto.getByRole('heading', { level: 3 })).toHaveText(VERSOES.map((v) => v.nome), { timeout: 25_000 })
  await expect(texto).toContainText(`Os jogos, a Trilha e o versículo do dia usam a ${DA_BASE.curto}.`)
  const mundial = texto.getByRole('article').filter({ has: page.getByRole('heading', { level: 3, name: infoVersao('bpm').nome, exact: true }) })
  await expect(mundial).toContainText('Domínio público: qualquer pessoa pode usar e copiar.')
  await expect(mundial).toContainText('É um rascunho, ainda em revisão.')
  await expect(mundial).toContainText('O arquivo original trazia recados de um programa de inteligência artificial no meio do texto, sinal de que ele foi usado na tradução.')
  await expect(mundial).toContainText('porbrbsl@eBible.org')
  await expect(mundial.getByRole('link', { name: 'eBible.org', exact: true })).toHaveAttribute('href', 'https://ebible.org/details.php?id=porbrbsl')

  // O que mudou fica fechado, com a conta do lado. As mudanças em versículos são conferidas em versoes.spec.ts.
  for (const { id, curto } of VERSOES) {
    const mudou = texto.locator('details').filter({ has: page.getByRole('heading', { level: 4, name: `O que mudou na ${curto}` }) })
    await expect(mudou.getByRole('listitem').first()).toBeHidden()
    await mudou.locator('summary').click()
    await expect(mudou.getByRole('listitem').filter({ hasText: 'Fora o que está nesta lista, só acertamos espaços.' })).toBeVisible()
    // Os consertos de digitação são só os da principal.
    await expect(mudou.getByRole('listitem').filter({ hasText: 'Acertamos erros claros de digitação, como um hífen que faltava. Cada um está nesta lista.' })).toHaveCount(id === DA_BASE.id ? 1 : 0)
  }
  await expect(page.getByRole('region', { name: 'Notas do tradutor' })).toContainText('Um sinal no meio do versículo abre a nota.')
  // Da versão que saiu do app e das correções dela não sobra nada.
  await expect(page.getByRole('region', { name: 'O que mudou no texto' })).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('Bíblia Livre')
})

test('Sobre conta o que sai do aparelho na sala pela internet, e como as perguntas foram feitas', async ({ page }) => {
  await page.goto('/sobre')
  const privacidade = page.getByRole('region', { name: 'Privacidade' })
  await expect(privacidade).toContainText('fica só neste aparelho', { timeout: 25_000 })
  await expect(privacidade).toContainText('o nome que você escolheu, o seu pano e as suas respostas vão para o servidor do app')
  await expect(privacidade).toContainText('se apaga sozinho em até dois dias')
  await expect(page.getByRole('region', { name: 'Perguntas, lições e jogos' })).toContainText(`escritos com a ajuda de inteligência artificial e conferidos no texto da ${DA_BASE.curto}`)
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
    await page.goto('/voce')
    await expect(page.getByText(/dos 1\.189 capítulos/)).toBeVisible()
    await conferir()
    await page.goto('/sobre')
    for (const s of await page.locator('summary').all()) await s.click()
    await conferir()
  })

/** O que aparece em cima de cada elemento que recebe o foco, andando com o Tab. Devolve os que ficaram escondidos. */
async function escondidosAoAndar(page: Page, tecla: 'Tab' | 'Shift+Tab', vezes: number) {
  const ruins: string[] = []
  for (let i = 0; i < vezes; i++) {
    await page.keyboard.press(tecla)
    const ruim = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement
      if (!e || e === document.body) return null
      // Um rádio escondido fica por cima da opção que o representa.
      const r = e.getBoundingClientRect()
      const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 40), 1), innerWidth - 1)
      const visiveis = [0.1, 0.5, 0.9].filter((p) => {
        const la = document.elementFromPoint(x, r.top + r.height * p)
        return la && (e.contains(la) || la.contains(e) || la.closest('label')?.contains(e))
      })
      return visiveis.length ? null : (e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).slice(0, 40)
    })
    if (ruim) ruins.push(ruim)
  }
  return ruins
}

test.describe('com o teclado, o foco nunca fica atrás do que está preso na tela', () => {
  for (const [rota, largura, altura] of [
    ['/voce', 390, 844],
    ['/voce', 640, 400],
    ['/ajustes', 390, 844],
    ['/ajustes', 640, 400],
    ['/biblia?q=amor', 390, 844],
  ] as const)
    test(`${rota} em ${largura}x${altura}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      // O aviso de medalha nova passa por cima do título por uns segundos, e aqui importa o que fica preso.
      await page.addInitScript((ganhas) => localStorage.setItem('graoagrao.medalhas', ganhas), MEDALHAS.map((m) => m.id).join())
      if (rota === '/voce') await abrir(page, MEUS).then(() => irAVoce(page))
      else if (rota === '/ajustes') await abrir(page, MEUS)
      else {
        await page.goto(rota)
        await expect(page.getByRole('button', { name: 'Mostrar mais' })).toBeVisible({ timeout: 25_000 })
      }
      const paradas = await page.locator('a[href]:visible, button:visible, input:visible, select:visible').count()
      expect(await escondidosAoAndar(page, 'Tab', paradas)).toEqual([])
      expect(await escondidosAoAndar(page, 'Shift+Tab', paradas)).toEqual([])
    })

  test('na leitura, com a folha de ações aberta e voltando para cima', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/ler?l=JHN&c=3')
    const seis = page.locator('[data-v="6"]').getByRole('button').first()
    await seis.click({ timeout: 25_000 })
    await expect(page.getByRole('button', { name: 'Anotar', exact: true })).toBeVisible()
    await seis.focus()
    expect(await escondidosAoAndar(page, 'Tab', 30)).toEqual([])
    await page.keyboard.press('Escape')
    expect(await escondidosAoAndar(page, 'Shift+Tab', 25)).toEqual([])
  })
})

test.describe('em tela pequena', () => {
  for (const largura of [320, 360, 390])
    test(`${largura}: o nome das opções cabe inteiro, no centro, e a folha não rola para o lado`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 640 })
      await abrir(page, MEUS)
      const folgas = await page.locator('fieldset label > span').evaluateAll((l) =>
        l.map((s) => {
          const texto = document.createRange()
          texto.selectNodeContents(s)
          const [t, b] = [texto.getBoundingClientRect(), s.getBoundingClientRect()]
          return { nome: s.textContent, esquerda: t.left - b.left, direita: b.right - t.right }
        }),
      )
      expect(folgas).toHaveLength(8)
      for (const { nome, esquerda, direita } of folgas) {
        expect(Math.min(esquerda, direita), nome!).toBeGreaterThan(1)
        expect(Math.abs(esquerda - direita), nome!).toBeLessThan(1.5)
      }
      await escolher(page, arquivo(MEUS))
      const f = folha(page, 'Trazer este backup?')
      await expect(f).toBeVisible()
      expect(await f.evaluate((d) => [...d.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.className))).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(largura)
    })
})

test('no tema escuro, o aviso se destaca da página', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await abrir(page)
  await page.getByRole('button', { name: 'Fazer backup' }).click()
  const aviso = page.getByText('Ainda não há nada guardado para o backup.').locator('..')
  const luz = (cor: string) => {
    const [r, g, b] = cor.match(/\d+/g)!.map((n) => ((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))(Number(n) / 255))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [a, p] = [await aviso.evaluate((e) => getComputedStyle(e).backgroundColor), await page.evaluate(() => getComputedStyle(document.body).backgroundColor)].map(luz)
  expect((Math.max(a, p) + 0.05) / (Math.min(a, p) + 0.05)).toBeGreaterThan(1.4)
})

test('no alto contraste do aparelho, dá para ver o que está ligado e o que está escolhido', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await abrir(page, MEUS)
  const fundo = (l: Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor)
  const opcao = (nome: string) => page.locator('fieldset', { hasText: 'Tema' }).locator('label', { hasText: nome }).locator('span')
  await page.getByRole('radio', { name: 'Escuro' }).check()
  expect(await fundo(opcao('Escuro'))).not.toBe(await fundo(opcao('Claro')))
  await expect(opcao('Claro')).not.toHaveCSS('border-top-width', '0px')
  const chave = (nome: string) => page.getByRole('switch', { name: nome }).locator('[aria-hidden]')
  await expect(page.getByRole('switch', { name: 'Notas do tradutor' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Texto corrido' })).not.toBeChecked()
  expect(await fundo(chave('Notas do tradutor'))).not.toBe(await fundo(chave('Texto corrido')))
  await expect(chave('Texto corrido')).not.toHaveCSS('border-top-width', '0px')
})

test.describe('anotação que estava sendo escrita', () => {
  const VOLTOU = 'A anotação que você estava escrevendo foi guardada.'
  async function escrevendo(page: Page) {
    await page.goto('/ler?l=JHN&c=3&v=16')
    await page.locator('[data-v="16"]').getByRole('button').first().click({ timeout: 25_000 })
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
    const campo = page.getByRole('textbox', { name: 'Anotação em João 3:16' })
    await expect(campo).toBeVisible()
    return campo
  }
  const notas = async (page: Page) => ((await noAparelho(page)).notas as { ref: string; texto: string }[]).map((n) => [n.ref, n.texto])

  test('outra aba não a toma enquanto a pessoa escreve, e a recupera se a primeira fechar de repente', async ({ page, context }) => {
    // Sem o banco, só o rascunho protege o texto. É o que acontece entre uma letra e a gravação.
    await page.addInitScript(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('cheio', 'QuotaExceededError')
      }
    })
    const campo = await escrevendo(page)
    await campo.pressSequentially('graça')
    const outra = await context.newPage()
    await outra.goto('/voce')
    await expect(outra.getByText(/dos 1\.189 capítulos|aparece aqui/)).toBeVisible({ timeout: 25_000 })
    await outra.waitForTimeout(500)
    await expect(outra.getByText(VOLTOU)).toHaveCount(0)
    expect(await notas(outra)).toEqual([])
    await campo.pressSequentially(' e paz')
    await page.close()
    await expect(outra.getByText(VOLTOU)).toBeVisible()
    expect(await notas(outra)).toEqual([['JHN.3.16', 'graça e paz']])
    await outra.reload()
    await expect(outra.getByText(/dos 1\.189 capítulos|aparece aqui/)).toBeVisible({ timeout: 25_000 })
    await outra.waitForTimeout(500)
    await expect(outra.getByText(VOLTOU)).toHaveCount(0)
  })

  test('se ela não cabe junto com a que já existe, o aviso deixa copiar, e nada se perde', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const grande = 'b'.repeat(4990)
    await abrir(page, { ...MEUS, notas: [{ ref: 'JHN.3.16-18', texto: grande, em }] })
    const chave = 'graoagrao.rascunho.outra.JHN.3.16-18'
    await page.evaluate(
      ([k, v]) => localStorage.setItem(k, v),
      [chave, JSON.stringify({ ref: 'JHN.3.16-18', texto: 'o que eu escrevia agora', base: { texto: '', em: 0 } })],
    )
    await page.reload()
    const aviso = page.getByText('O que você estava escrevendo em João 3:16-18 não cabe junto com a anotação que já está lá.')
    await expect(aviso).toBeVisible()
    // Quem não viu o aviso o encontra de novo.
    await page.reload()
    await expect(aviso).toBeVisible()
    expect(await notas(page)).toEqual([['JHN.3.16-18', grande]])
    await page.getByRole('button', { name: 'Copiar' }).click()
    await expect(page.getByText('Texto copiado. Cole em um lugar seguro.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('o que eu escrevia agora')
    expect(await page.evaluate((k) => localStorage.getItem(k), chave)).toBeNull()
  })
})
