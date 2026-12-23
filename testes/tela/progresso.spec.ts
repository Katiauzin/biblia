import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Traducao } from '../../src/nucleo/tipos'
import { MEDALHAS } from '../../src/nucleo/progresso'

const LIVROS = (JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao).livros
// Uma sexta-feira.
const AGORA = new Date('2026-12-25T09:00:00-03:00')
const HOJE = Date.UTC(2026, 11, 25) / 86_400_000
const em = AGORA.getTime() - 1_000_000
type Dados = Record<string, object[]>

const capitulos = (l: string) => LIVROS.find((x) => x.id === l)!.versiculos.map((_, i) => ({ cap: `${l}.${i + 1}`, em }))
const dias = (...atras: number[]) => atras.map((n) => ({ dia: HOJE - n, em }))
const respostas = (tema: string, certas: number, total: number) => Array.from({ length: total }, (_, i) => ({ id: `${tema}-${i}`, em: em + i, tema, nivel: 'medio', certa: i < certas }))
const partida = (jogo: string, pontos: number, mais = {}) => ({ jogo, em, dia: HOJE, pontos, certas: 3, total: 5, ...mais })
const anotacoes = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'uma ideia', em }))
const MEUS: Dados = {
  leituras: [...capitulos('RUT'), { cap: 'JHN.3', em }],
  dias: dias(1, 2, 4, 5, 20, 21, 22, 23, 24, 25),
  partidas: [partida('quiz', 1190, { modo: 'treino' })],
  respostas: [...respostas('parabolas', 18, 25), ...respostas('reis', 2, 3)],
}

const mexer = (page: Page, dados: Dados, apagar = false) =>
  page.evaluate(
    async ({ dados, apagar }) => {
      const r = indexedDB.open('graoagrao')
      await new Promise((ok) => (r.onsuccess = ok))
      const t = r.result.transaction(Object.keys(dados), 'readwrite')
      for (const [k, lista] of Object.entries(dados)) for (const x of lista) void (apagar ? t.objectStore(k).delete((x as { ref: string }).ref) : t.objectStore(k).put(x))
      await new Promise((ok) => (t.oncomplete = ok))
      r.result.close()
    },
    { dados, apagar },
  )

/** Os livros não importam aqui. Sem eles, a tela não muda durante o teste. */
async function abrir(page: Page, rota: '/' | '/voce' | '/ajustes', dados?: Dados) {
  await page.route('**/biblia/blivre/**', (r) => r.abort())
  const pronta = async () => {
    await page.goto(rota)
    await expect(page.locator({ '/': '#missoes', '/voce': '#medalhas', '/ajustes': '#backup' }[rota])).toBeVisible({ timeout: 25_000 })
  }
  await pronta()
  if (!dados) return
  await mexer(page, dados)
  // A primeira visita pode ter visto os dados chegarem e gastado o aviso. Sem o nível anotado, a conta começa calada: o aviso dele tem os próprios testes, em niveis.spec.ts.
  await page.evaluate(() => ['medalhas', 'nivel'].forEach((k) => localStorage.removeItem(`graoagrao.${k}`)))
  await pronta()
}
const semana = (page: Page) => page.locator('section', { has: page.getByRole('link', { name: /Sua semana|Seu primeiro dia|Que bom ver|Vamos continuar|Sequência de/ }) })
const medalhas = (page: Page) => page.getByRole('region', { name: 'Medalhas' })
const aviso = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: /Medalha nova|medalhas novas/ })
const larguraCerta = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
const acessivel = async (page: Page) =>
  expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])

test.beforeEach(({ page }) => page.clock.setFixedTime(AGORA))

test.describe('na tela Você', () => {
  test('quem acabou de chegar vê um convite, e nenhum zero', async ({ page }) => {
    await abrir(page, '/voce')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seu tecido começa aqui')
    await expect(page.getByRole('link', { name: 'Escolher um livro' })).toHaveAttribute('href', '/biblia')
    await expect(page.locator('main').getByRole('link', { name: 'Jogar' })).toHaveAttribute('href', '/jogar')
    await expect(page.getByText('com leitura, lição ou jogo')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Acertos por tema' })).toHaveCount(0)
    await expect(medalhas(page).getByRole('listitem')).toHaveText([/Primeiro fio.*Leia um capítulo/, /Primeira lição/, /Sete dias/])
    expect(await medalhas(page).innerText()).not.toMatch(/\b0\b/)
  })

  test('nível, pontos e quanto falta', async ({ page }) => {
    // 1.190 das partidas e 50 dos cinco capítulos.
    await abrir(page, '/voce', MEUS)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nível 5, Flor')
    await expect(page.getByText('1.240 pontos. Faltam 260 para o nível 6.')).toBeVisible()
    await expect(page.getByText('Você já leu 5 dos 1.189 capítulos, em 2 livros.')).toBeVisible()
  })

  test('um capítulo só já dá cor ao livro, longe da franja, em qualquer livro', async ({ page }) => {
    await abrir(page, '/voce', { leituras: ['GEN.1', 'EXO.1', 'MAT.1', 'LUK.1'].map((cap) => ({ cap, em })) })
    const listras = page.locator('section', { hasText: 'Sua leitura, livro por livro' }).locator('[aria-hidden] > i')
    for (const l of ['GEN', 'EXO', 'MAT', 'LUK']) {
      const fundo = await listras.nth(LIVROS.findIndex((x) => x.id === l)).evaluate((e) => getComputedStyle(e).backgroundImage)
      // Sem direção escrita, a cor desce de cima.
      expect(fundo, l).toMatch(/^linear-gradient\(rgb\([^)]+\) \d+%/)
    }
  })

  test('jogou e não fez pontos: diz só quanto falta', async ({ page }) => {
    await abrir(page, '/voce', { partidas: [partida('linha', 0)], dias: dias(0) })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nível 1, Semente')
    await expect(page.getByText('Faltam 100 pontos para o nível 2.')).toBeVisible()
    await expect(page.getByText('0 pontos.', { exact: false }).filter({ hasText: /^0/ })).toHaveCount(0)
  })

  test('dias, sequência de agora e a maior', async ({ page }) => {
    await abrir(page, '/voce', MEUS)
    const secao = page.getByRole('region', { name: '10 dias com leitura, lição ou jogo' })
    await expect(secao.locator('dl > div')).toHaveText(['Sequência de agora4 dias', 'Maior sequência6 dias'])
    await expect(secao).toContainText('Uma pausa de até 2 dias não interrompe a sequência.')
  })

  test('depois de uma pausa longa, não fala da sequência que parou', async ({ page }) => {
    await abrir(page, '/voce', { dias: dias(30, 31), leituras: [{ cap: 'JHN.3', em }] })
    const secao = page.getByRole('region', { name: '2 dias com leitura, lição ou jogo' })
    await expect(secao.locator('dl > div')).toHaveText(['Maior sequência2 dias'])
  })

  test('acertos: porcentagem só com respostas suficientes, e só dos temas respondidos', async ({ page }) => {
    await abrir(page, '/voce', MEUS)
    const linhas = page.getByRole('region', { name: 'Acertos por tema' }).getByRole('listitem')
    await expect(linhas).toHaveText(['Parábolas18 de 2572%', 'Reis2 de 3'])
  })

  test('medalhas: as da pessoa, as próximas com quanto já fez, e a lista inteira', async ({ page }) => {
    await abrir(page, '/voce', MEUS)
    const secao = medalhas(page)
    // São 10 dias no total e 6 seguidos: a medalha dos sete dias somados já veio, a da sequência ainda não.
    await expect(secao.getByText(`3 de ${MEDALHAS.length}`)).toBeVisible()
    await expect(secao.getByRole('button')).toHaveText(['Primeiro fio', 'Primeiro livro', 'Aos poucos', 'Ver todas'])
    await expect(secao.getByRole('heading', { name: 'As próximas' })).toBeVisible()
    await expect(secao.locator('li', { has: page.locator('b') })).toHaveText([/Primeira lição/, /Sete dias.*Já foram 6 de 7/, /Boa memória.*Já foram 20 de 50/])

    await secao.getByRole('button', { name: 'Ver todas' }).click()
    const folha = page.getByRole('dialog', { name: 'Todas as medalhas' })
    await expect(folha.getByRole('listitem')).toHaveCount(MEDALHAS.length)
    for (const m of MEDALHAS) await expect(folha.getByRole('listitem').filter({ hasText: m.nome }).filter({ hasText: m.como })).toHaveCount(1)
    await expect(folha.getByText('Conquistada')).toHaveCount(3)
    // Cada uma tem um tecido só dela.
    const desenhos = await folha.locator('li > svg').evaluateAll((l) => l.map((s) => s.querySelector('svg')!.innerHTML))
    expect(new Set(desenhos).size).toBe(MEDALHAS.length)
    await page.keyboard.press('Escape')
    await expect(folha).toHaveCount(0)
    await expect(secao.getByRole('button', { name: 'Ver todas' })).toBeFocused()
  })

  test('sete dias no total valem uma medalha, para quem não faz sequência, e quem já tinha a da sequência continua com ela', async ({ page }) => {
    // Só aos domingos.
    await abrir(page, '/voce', { dias: dias(5, 12, 19, 26, 33, 40, 47) })
    await expect(medalhas(page).getByRole('button')).toHaveText(['Aos poucos', 'Ver todas'])
    await medalhas(page).getByRole('button', { name: 'Aos poucos' }).click()
    await expect(page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Aos poucos' })).toContainText('Leia ou jogue em 7 dias, seguidos ou não')
    await page.keyboard.press('Escape')
    // Ganha antes desta versão, com os dias que o aparelho já não tem.
    await page.evaluate(() => localStorage.setItem('graoagrao.medalhas', 'sete-dias'))
    await page.reload()
    await expect(medalhas(page).getByRole('button')).toHaveText(['Sete dias', 'Aos poucos', 'Ver todas'])
  })

  test('tocar em uma medalha mostra como ela foi feita', async ({ page }) => {
    await abrir(page, '/voce', { ...MEUS, notas: anotacoes(12) })
    await medalhas(page).getByRole('button', { name: 'De próprio punho' }).click()
    const item = page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'De próprio punho' })
    await expect(item).toContainText('Escreva 10 anotações')
    await expect(item).toBeInViewport({ ratio: 1 })
  })

  test('sem poder ler o aparelho, a tela diz isso e não inventa nível', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('Bloqueado', 'SecurityError')
      }
    })
    await page.goto('/voce')
    await expect(page.getByRole('heading', { name: 'Não deu para ler o que está guardado' })).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Você')
    await expect(page.getByText(/ponto/)).toHaveCount(0)
  })
})

test.describe('medalha nova', () => {
  test('aparece ao terminar um capítulo, longe dos botões de seguir, e uma vez só', async ({ page }) => {
    await page.goto('/ler?l=PSA&c=117')
    await page.getByRole('button', { name: 'Marcar como lido' }).click({ timeout: 25_000 })
    await expect(aviso(page)).toContainText('Primeiro fio')
    const [caixa, seguir] = [await aviso(page).boundingBox(), await page.getByRole('link', { name: 'Salmo 118' }).boundingBox()]
    expect(caixa!.y + caixa!.height).toBeLessThan(seguir!.y)
    await aviso(page).getByRole('link', { name: 'Ver' }).click()
    await expect(page).toHaveURL(/\/voce\?ver=medalhas#medalhas$/)
    await expect(aviso(page)).toHaveCount(0)
    await expect(medalhas(page).getByRole('button', { name: 'Primeiro fio' })).toBeInViewport()
    await page.reload()
    await expect(medalhas(page)).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('quem segue para o próximo capítulo não leva o aviso junto, e um toque nele fecha', async ({ page }) => {
    await page.goto('/ler?l=PSA&c=117')
    await page.getByRole('button', { name: 'Marcar como lido' }).click({ timeout: 25_000 })
    await expect(aviso(page)).toBeVisible()
    await page.waitForTimeout(1600)
    await page.getByRole('link', { name: 'Salmo 118' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Salmo 118' })).toBeVisible()
    await expect(aviso(page)).toHaveCount(0, { timeout: 500 })
    await page.evaluate(() => localStorage.removeItem('graoagrao.medalhas'))
    await page.reload()
    await expect(aviso(page)).toBeVisible({ timeout: 25_000 })
    await page.waitForTimeout(1600)
    await aviso(page).getByText('Medalha nova').click()
    await expect(aviso(page)).toHaveCount(0, { timeout: 500 })
  })

  test('some sozinha', async ({ page }) => {
    await abrir(page, '/', { leituras: [{ cap: 'JHN.3', em }], dias: dias(0) })
    await expect(aviso(page)).toBeVisible()
    await expect(aviso(page)).toHaveCount(0, { timeout: 12_000 })
  })

  test('trazer um backup junta todas em um aviso só', async ({ page }) => {
    await abrir(page, '/ajustes')
    const dados = { marcacoes: [], favoritos: [], posicoes: [], ajustes: {}, ...MEUS, notas: anotacoes(10) }
    await page.getByLabel('Arquivo de backup').setInputFiles({ name: 'grao-a-grao.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ formato: 1, app: 'grao-a-grao', criadoEm: AGORA.toISOString(), dados })) })
    await page.getByRole('dialog').getByRole('button', { name: 'Trazer para este aparelho' }).click()
    await expect(aviso(page)).toContainText('4 medalhas novas')
    await aviso(page).getByRole('link', { name: 'Ver' }).click()
    await expect(medalhas(page).getByText(`4 de ${MEDALHAS.length}`)).toBeVisible()
  })

  test('no meio de um jogo, espera a pessoa sair', async ({ page }) => {
    await page.goto('/voce')
    await expect(medalhas(page)).toBeVisible({ timeout: 25_000 })
    // As respostas do quiz contam, mas o aviso não interrompe a partida.
    await page.goto('/quiz')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
    await mexer(page, { respostas: respostas('reis', 50, 50) })
    await page.waitForTimeout(1500)
    await expect(aviso(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(aviso(page)).toHaveCount(0)
    await page.goto('/')
    await expect(aviso(page)).toContainText('Boa memória')
  })

  test('continua com a pessoa se ela apagar uma anotação, e sai com "Apagar tudo"', async ({ page }) => {
    await abrir(page, '/voce', { notas: anotacoes(10), dias: dias(0) })
    const punho = medalhas(page).getByRole('button', { name: 'De próprio punho' })
    await expect(aviso(page)).toContainText('De próprio punho')
    await mexer(page, { notas: [{ ref: 'PSA.1' }] }, true)
    await page.reload()
    await expect(punho).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: 'Ajustes' }).click()
    await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('link', { name: 'Voltar para Você' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seu tecido começa aqui')
    await expect(punho).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('graoagrao.medalhas'))).toBeNull()
  })
})

test.describe('semana no Início', () => {
  // A semana só aparece depois da primeira visita.
  const PLANO: Dados = { planos: [{ id: 'salmos30', inicio: HOJE, depois: [], em }] }
  const casos: [string, number[], string, string][] = [
    ['quem começou um plano e ainda não leu', [], 'Sua semana', 'Um capítulo ou um jogo já vira tecido.'],
    ['primeiro dia', [0], 'Seu primeiro dia', 'Hoje já virou tecido.'],
    ['sequência viva, hoje ainda não', [1, 2, 4], 'Sequência de 3 dias', 'Um capítulo, uma lição ou um jogo já conta.'],
    ['a maior sequência', [0, 1, 2, 4], 'Sequência de 4 dias', 'É a sua maior até aqui.'],
    ['de volta depois de uma pausa', [20, 21], 'Que bom ver você de novo', 'Um capítulo, uma lição ou um jogo já conta.'],
  ]
  for (const [nome, atras, titulo, apoio] of casos)
    test(nome, async ({ page }) => {
      await abrir(page, '/', { ...PLANO, dias: dias(...atras) })
      await expect(semana(page).getByRole('link', { name: titulo })).toHaveAttribute('href', '/voce')
      await expect(semana(page)).toContainText(apoio)
    })

  test('cada dia tem um texto para o leitor de tela, e o bloco inteiro leva ao progresso', async ({ page }) => {
    await abrir(page, '/', { dias: dias(1, 4) })
    await expect(semana(page).getByRole('listitem').locator('.so')).toHaveText([
      'segunda-feira, com leitura, lição ou jogo',
      'terça-feira, dia de pausa',
      'quarta-feira, dia de pausa',
      'quinta-feira, com leitura, lição ou jogo',
      'Hoje, sexta-feira, ainda dá tempo',
      'sábado, ainda vai chegar',
      'domingo, ainda vai chegar',
    ])
    await semana(page).getByRole('listitem').first().click({ position: { x: 20, y: 20 }, force: true })
    await expect(page).toHaveURL(/\/voce$/)
  })

  test('quem começou no meio da semana não vê pausa nos dias de antes', async ({ page }) => {
    const nomes = (atras: number[]) => abrir(page, '/', { ...PLANO, dias: dias(...atras) }).then(() => semana(page).getByRole('listitem').locator('.so').allTextContents())
    // Sem nada feito ainda, a semana inteira até hoje é de antes.
    expect((await nomes([])).slice(0, 5)).toEqual([...['segunda', 'terça', 'quarta', 'quinta'].map((d) => `${d}-feira, antes de você começar`), 'Hoje, sexta-feira, ainda dá tempo'])
    expect((await nomes([2])).slice(0, 4)).toEqual(['segunda-feira, antes de você começar', 'terça-feira, antes de você começar', 'quarta-feira, com leitura, lição ou jogo', 'quinta-feira, dia de pausa'])
    // Já lia na semana passada: aí a segunda foi mesmo uma pausa.
    expect((await nomes([10]))[0]).toBe('segunda-feira, dia de pausa')
  })

  test('acompanha a virada do dia', async ({ page }) => {
    await abrir(page, '/', { dias: dias(0) })
    await expect(semana(page).locator('.so').nth(4)).toHaveText('Hoje, sexta-feira, com leitura, lição ou jogo')
    await page.clock.setFixedTime(new Date('2026-12-26T00:01:00-03:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(semana(page).locator('.so').nth(4)).toHaveText('sexta-feira, com leitura, lição ou jogo')
    await expect(semana(page).locator('.so').nth(5)).toHaveText('Hoje, sábado, ainda dá tempo')
    await expect(semana(page).getByRole('link', { name: 'Vamos continuar?' })).toBeVisible()
  })
})

const CHEIO: Dados = { ...MEUS, leituras: LIVROS.flatMap((l) => capitulos(l.id)), notas: anotacoes(12) }
for (const [largura, altura] of [
  [195, 422], // 390 com a letra a 200%
  [320, 568],
  [844, 390],
  [1280, 800],
])
  test(`${largura}x${altura}: nada passa do lado, nem com quase todas as medalhas`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    await abrir(page, '/voce', CHEIO)
    await expect(aviso(page)).toBeVisible()
    await larguraCerta(page)
    const cortados = await page.locator('#medalhas, #medalhas *').evaluateAll((l) => l.filter((e) => e instanceof HTMLElement && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent))
    expect(cortados).toEqual([])
    await page.goto('/')
    await expect(semana(page)).toBeVisible()
    await larguraCerta(page)
  })

for (const tema of ['light', 'dark'] as const)
  test(`acessível no tema ${tema === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    await abrir(page, '/voce')
    await acessivel(page)
    await abrir(page, '/voce', MEUS)
    await expect(aviso(page)).toBeVisible()
    await acessivel(page)
    await medalhas(page).getByRole('button', { name: 'Ver todas' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await acessivel(page)
    await page.goto('/')
    await expect(semana(page)).toBeVisible()
    await acessivel(page)
    expect(erros).toEqual([])
  })
