import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { JOGOS } from '../../src/componentes/jogar/lista'
import { MISSOES, PONTOS_DA_MISSAO, PONTOS_DAS_TRES } from '../../src/nucleo/missoes'
import { NIVEIS_COM_NOME, nomeDoNivel, PANOS } from '../../src/nucleo/niveis'
import { inicioDoNivel } from '../../src/nucleo/progresso'
import type { Unidade } from '../../src/nucleo/trilha'
import { livrosDa } from './texto'

const TRILHA = JSON.parse(readFileSync('conteudo/trilha.json', 'utf8')) as Unidade[]
const AGORA = new Date('2026-12-25T09:00:00-03:00')
const HOJE = Date.UTC(2026, 11, 25) / 86_400_000
const em = AGORA.getTime() - 1_000_000
type Dados = Record<string, object[]>

const pontos = (n: number, mais = {}) => ({ jogo: 'quiz', modo: 'treino', em, dia: HOJE - 1, pontos: n, certas: 3, total: 5, ...mais })
const missao = (modo: string, i = 0) => ({ jogo: 'missao', modo, em: em + i, dia: HOJE, pontos: modo === 'todas' ? PONTOS_DAS_TRES : PONTOS_DA_MISSAO, certas: 1, total: 1 })
const noNivel = (n: number, mais = 0): Dados => ({ partidas: [pontos(inicioDoNivel(n) + mais)], dias: [{ dia: HOJE - 1, em }] })

const mexer = (page: Page, dados: Dados) =>
  page.evaluate(async (dados) => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const t = r.result.transaction(Object.keys(dados), 'readwrite')
    for (const [k, lista] of Object.entries(dados)) for (const x of lista) t.objectStore(k).put(x)
    await new Promise((ok) => (t.oncomplete = ok))
    r.result.close()
  }, dados)
/** O que a pessoa acabou de fazer. Quem grava por fora do app precisa avisar a tela. */
const ganhar = async (page: Page, dados: Dados) => {
  await mexer(page, dados)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}
const guardado = (page: Page, k: string) => page.evaluate((k) => localStorage.getItem(`graoagrao.${k}`), k)

const missoes = (page: Page) => page.getByRole('region', { name: 'Para hoje' })
const tecidos = (page: Page) => page.getByRole('region', { name: 'Seus tecidos' })
const aviso = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: 'Você chegou ao nível' })
const medalha = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: /Medalha nova|medalhas novas/ })

/** Abre a tela com os dados já no aparelho, como quem usa o app há um tempo: o nível e as medalhas de antes não viram aviso. */
async function abrir(page: Page, rota: string, dados: Dados = {}) {
  await page.route(livrosDa(), (r) => r.abort())
  await page.goto('/sobre')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
  // O app cria as tabelas quando a primeira tela lê o aparelho.
  await expect.poll(() => guardado(page, 'nivel')).not.toBeNull()
  if (Object.keys(dados).length) await mexer(page, dados)
  await page.evaluate(() => {
    localStorage.removeItem('graoagrao.nivel')
    localStorage.removeItem('graoagrao.medalhas')
  })
  await page.goto(rota)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached({ timeout: 25_000 })
}
/** Depois disto, o que a pessoa ganhar vira aviso. */
async function semAvisos(page: Page) {
  await expect.poll(() => guardado(page, 'nivel'), { timeout: 15_000 }).not.toBeNull()
  await page.waitForTimeout(400)
}
async function jogarMemoria(page: Page) {
  const cartas = page.getByRole('button', { name: /^Carta \d/ })
  await expect(cartas).toHaveCount(12, { timeout: 25_000 })
  const m = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('graoagrao.memoria')!) as { cartas: { par: string }[] }).cartas.map((c) => c.par))
  for (const id of new Set(m))
    for (const [i, par] of m.entries())
      if (par === id) {
        await cartas.nth(i).click()
        await expect(cartas.nth(i)).not.toHaveAccessibleName(/fechada$/)
      }
  await page.getByRole('button', { name: 'Ver resultado' }).click()
}
const acessivel = async (page: Page) =>
  expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
const larguraCerta = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

test.beforeEach(({ page }) => page.clock.setFixedTime(AGORA))

test.describe('o nível em Você', () => {
  test('nome, etapa, pontos, quanto falta e o que o próximo traz', async ({ page }) => {
    await abrir(page, '/voce', noNivel(5, 240))
    const topo = page.locator('section', { has: page.getByRole('heading', { level: 1 }) })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nível 5, Flor')
    await expect(topo).toContainText('No campo')
    await expect(topo).toContainText('1.240 pontos. Faltam 260 para o nível 6.')
    await expect(topo).toContainText('Ele se chama Algodão e traz este tecido.')
  })

  test('depois do último nome, segue contando e não promete tecido', async ({ page }) => {
    const n = NIVEIS_COM_NOME.length + 1
    await abrir(page, '/voce', noNivel(n))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Nível ${n}, ${nomeDoNivel(n)}`)
    await expect(page.getByText(`Ele se chama ${nomeDoNivel(n + 1)}.`)).toBeVisible()
    await expect(tecidos(page)).toContainText(`${PANOS.length} de ${PANOS.length}`)
    await expect(tecidos(page).getByText(/^no nível/)).toHaveCount(0)
  })

  test('como ganhar pontos leva a cada lugar, e conta as missões de hoje', async ({ page }) => {
    await abrir(page, '/voce', { ...noNivel(2), partidas: [pontos(100), missao('ler')] })
    const como = page.getByRole('region', { name: 'Como ganhar pontos' })
    await expect(como.getByRole('link')).toHaveText([/^Ler um capítulo.*10 pontos/, /^Fazer uma lição/, /^Terminar um jogo/, /^Cumprir as missões do dia.*Hoje: 1 de 3/])
    for (const [i, href] of ['/biblia', '/trilha', '/jogar', '/?ver=missoes'].entries()) await expect(como.getByRole('link').nth(i)).toHaveAttribute('href', href)
    await como.getByRole('link', { name: /missões/ }).click()
    await expect(missoes(page)).toBeInViewport({ ratio: 0.9, timeout: 25_000 })
  })

  test('os planos têm caminho em Você e no Início', async ({ page }) => {
    for (const rota of ['/voce', '/']) {
      await abrir(page, rota, noNivel(1))
      await expect(page.locator('main').getByRole('link', { name: /^Planos de leitura/ })).toHaveAttribute('href', '/planos')
    }
  })
})

test.describe('seus tecidos', () => {
  test('escolhe um dos ganhos, e a escolha fica', async ({ page }) => {
    await abrir(page, '/voce', noNivel(5))
    const s = tecidos(page)
    await expect(s).toContainText(`5 de ${PANOS.length}`)
    await expect(s.getByRole('button', { name: /^Semente/ })).toHaveAttribute('aria-pressed', 'true')
    await s.getByRole('button', { name: 'Flor' }).click()
    await expect(s.getByRole('button', { name: /^Flor/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(s.getByRole('button', { pressed: true })).toHaveCount(1)
    await expect(s.getByText('em uso')).toHaveCount(1)
    await page.reload()
    await expect(s.getByRole('button', { name: /^Flor/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 25_000 })
  })

  test('os próximos dizem o nível em que vêm e não são botões', async ({ page }) => {
    await abrir(page, '/voce', noNivel(5))
    await expect(tecidos(page).getByRole('listitem').filter({ hasText: 'no nível' })).toHaveText([/Algodão.*no nível 6/, /Fibra.*no nível 7/])
    await expect(tecidos(page).getByRole('button', { name: 'Algodão' })).toHaveCount(0)
  })

  test('a lista inteira tem os trinta, por etapa, cada um com o próprio desenho, e dá para escolher nela', async ({ page }) => {
    await abrir(page, '/voce', noNivel(9))
    await tecidos(page).getByRole('button', { name: /^Ver os/ }).click()
    const folha = page.getByRole('dialog', { name: 'Os tecidos de cada nível' })
    await expect(folha.getByRole('listitem')).toHaveCount(PANOS.length)
    await expect(folha.getByRole('button', { pressed: undefined }).filter({ hasText: /./ })).toHaveCount(9)
    // Os contornos e a trama se repetem; o que está dentro de cada um, não.
    const desenhos = await folha.locator('li').evaluateAll((l) => l.map((e) => e.querySelector('svg')!.innerHTML.replace(/id="[^"]*"|url\([^)]*\)/g, '')))
    expect(new Set(desenhos).size).toBe(PANOS.length)
    await folha.getByRole('button', { name: 'Broto' }).click()
    await expect(folha.getByRole('button', { name: /^Broto/ })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    // Mesmo sendo dos primeiros, o escolhido continua à vista.
    await expect(tecidos(page).getByRole('button', { name: /^Broto/ })).toHaveAttribute('aria-pressed', 'true')
  })

  test('o nome para jogar com amigos fica guardado', async ({ page }) => {
    await abrir(page, '/ajustes')
    const nome = page.getByLabel('Seu nome para jogar com amigos')
    await expect(nome).toBeVisible({ timeout: 25_000 })
    await nome.pressSequentially('Dona Marta ')
    await expect(nome).toHaveValue('Dona Marta ')
    await nome.pressSequentially('da Silva Sauro')
    await expect(nome).toHaveValue('Dona Marta da Si')
    await nome.press('Enter')
    await page.reload()
    await expect(nome).toHaveValue('Dona Marta da Si', { timeout: 25_000 })
  })
})

test.describe('subir de nível', () => {
  test('quem já usa o app abre a versão nova sem aviso', async ({ page }) => {
    await abrir(page, '/', noNivel(12))
    await semAvisos(page)
    expect(await guardado(page, 'nivel')).toBe('12')
    await page.waitForTimeout(1500)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('avisa uma vez, leva aos tecidos e não volta', async ({ page }) => {
    await abrir(page, '/', noNivel(5, 495))
    await semAvisos(page)
    await ganhar(page, { partidas: [pontos(20, { em: em + 9, jogo: 'caca' })] })
    await expect(aviso(page)).toContainText('Você chegou ao nível 6')
    await expect(aviso(page)).toContainText('Algodão')
    await aviso(page).getByRole('link', { name: 'Ver' }).click()
    await expect(page).toHaveURL(/\/voce\?ver=tecidos#tecidos$/)
    await expect(tecidos(page).getByRole('button', { name: 'Algodão' })).toBeInViewport({ timeout: 25_000 })
    await page.reload()
    await expect(tecidos(page)).toBeVisible({ timeout: 25_000 })
    await page.waitForTimeout(1500)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('vários níveis de uma vez são um aviso só, e a medalha espera a vez dela', async ({ page }) => {
    await abrir(page, '/')
    await semAvisos(page)
    await ganhar(page, { partidas: [pontos(inicioDoNivel(7))], leituras: [{ cap: 'JHN.3', em }] })
    await expect(aviso(page)).toContainText('Você chegou ao nível 7')
    await expect(medalha(page)).toHaveCount(0)
    await aviso(page).getByRole('link').press('Escape')
    await expect(aviso(page)).toHaveCount(0)
    await expect(medalha(page)).toContainText('Primeiro fio')
    await medalha(page).getByRole('link').press('Escape')
    await page.waitForTimeout(1200)
    await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Ver' })).toHaveCount(0)
  })

  test('trazer um backup não avisa os níveis dele', async ({ page }) => {
    await abrir(page, '/ajustes')
    await semAvisos(page)
    const dados = { marcacoes: [], favoritos: [], posicoes: [], notas: [], leituras: [], respostas: [], ajustes: {}, ...noNivel(8) }
    await page.getByLabel('Arquivo de backup').setInputFiles({ name: 'grao-a-grao.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ formato: 1, app: 'grao-a-grao', criadoEm: AGORA.toISOString(), dados })) })
    await page.getByRole('dialog').getByRole('button', { name: 'Trazer para este aparelho' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('link', { name: 'Voltar para Você' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Nível 8, ${nomeDoNivel(8)}`)
    await page.waitForTimeout(2000)
    await expect(aviso(page)).toHaveCount(0)
    expect(await guardado(page, 'nivel')).toBe('8')
  })
})

test.describe('o fim de um jogo', () => {
  test('mostra quanto somou com as missões, a barra e quanto falta, sem mudar na frente da pessoa', async ({ page }) => {
    await abrir(page, '/memoria', noNivel(3))
    const painel = page.getByRole('region', { name: 'Seu nível' })
    // Anota tudo o que o painel mostrar enquanto está à vista.
    await page.evaluate(() => {
      const vistos: string[] = ((window as unknown as { vistos: string[] }).vistos = [])
      const olhar = () => {
        const p = document.querySelector('section[aria-label="Seu nível"]')
        if (p && getComputedStyle(p).visibility === 'visible' && vistos.at(-1) !== p.textContent) vistos.push(p.textContent!)
        requestAnimationFrame(olhar)
      }
      olhar()
    })
    await jogarMemoria(page)
    await expect(painel).toContainText('Nível 3, Ramo')
    await expect(painel).toContainText(`somou ${30 + PONTOS_DA_MISSAO}`)
    await expect(painel).toContainText(`São 30 da partida e ${PONTOS_DA_MISSAO} das missões do dia. Faltam ${inicioDoNivel(4) - inicioDoNivel(3) - 45} pontos para o nível 4.`)
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => (window as unknown as { vistos: string[] }).vistos)).toHaveLength(1)
    // Recarregar conta a mesma história.
    const antes = await painel.textContent()
    await page.reload()
    await expect(painel).toBeVisible({ timeout: 25_000 })
    expect(await painel.textContent()).toBe(antes)
  })

  test('a chegada ao nível aparece no fim da partida, e não no meio', async ({ page }) => {
    await abrir(page, '/memoria', noNivel(3, 290))
    await page.waitForTimeout(1200)
    await expect(aviso(page)).toHaveCount(0)
    await jogarMemoria(page)
    await expect(aviso(page)).toContainText(`Você chegou ao nível 4${nomeDoNivel(4)}`)
    await expect(page.getByRole('region', { name: 'Seu nível' })).toContainText(`Nível 4, ${nomeDoNivel(4)}`)
  })
})

test.describe('missões do dia', () => {
  const FEITA = /^Feit[oa]$/
  const linha = (page: Page, m: (typeof MISSOES)[number]) => missoes(page).locator('ul').first().locator(':scope > li').nth(MISSOES.indexOf(m))
  const link = (page: Page, m: (typeof MISSOES)[number]) => linha(page, m).getByRole('link').first()

  test('três convites, cada um com o lugar dele e o que vale', async ({ page }) => {
    await abrir(page, '/', noNivel(1))
    await expect(missoes(page).getByRole('link')).toHaveCount(3, { timeout: 25_000 })
    const licao = TRILHA[0].licoes[0]
    const jogo = JOGOS[HOJE % JOGOS.length]
    await expect(link(page, 'ler')).toHaveAttribute('href', '/biblia')
    await expect(link(page, 'licao')).toHaveAttribute('href', `/licao?l=${licao.id}`)
    await expect(linha(page, 'licao')).toContainText(licao.titulo)
    await expect(link(page, 'jogar')).toHaveAttribute('href', jogo.href)
    await expect(linha(page, 'jogar')).toContainText(jogo.nome)
    await expect(missoes(page)).toContainText(`Cada uma vale ${PONTOS_DA_MISSAO} pontos.`)
    // Amanhã, outro jogo.
    await page.clock.setFixedTime(AGORA.getTime() + 86_400_000)
    await page.reload()
    await expect(link(page, 'jogar')).toHaveAttribute('href', JOGOS[(HOJE + 1) % JOGOS.length].href, { timeout: 25_000 })
  })

  test('ler leva para onde a pessoa parou, e com um plano, para a leitura de hoje', async ({ page }) => {
    await abrir(page, '/', { posicoes: [{ livro: 'JHN', c: 4, v: 7, em }] })
    await expect(linha(page, 'ler')).toContainText('João 4')
    await expect(link(page, 'ler')).toHaveAttribute('href', /^\/ler\?l=JHN&c=4/)
    await mexer(page, { planos: [{ id: 'salmos30', inicio: HOJE, depois: [], em }] })
    await page.reload()
    await expect(linha(page, 'ler')).toContainText('Do seu plano', { timeout: 25_000 })
    await expect(link(page, 'ler')).toHaveAttribute('href', /de=planos/)
  })

  test('a lição segue de onde a pessoa está na Trilha', async ({ page }) => {
    const [a, b] = TRILHA[0].licoes
    await abrir(page, '/', { partidas: [{ jogo: 'licao', modo: a.id, em, dia: HOJE - 1, pontos: 50, certas: 5, total: 5 }] })
    await expect(link(page, 'licao')).toHaveAttribute('href', `/licao?l=${b.id}`, { timeout: 25_000 })
  })

  test('o que foi feito fica marcado, e as três fecham o dia sem cobrar', async ({ page }) => {
    await abrir(page, '/', { partidas: [missao('ler')] })
    await expect(linha(page, 'ler')).toContainText('Feito')
    await expect(missoes(page).getByText(FEITA)).toHaveCount(1)
    await mexer(page, { partidas: [missao('licao', 1), missao('jogar', 2), missao('todas', 3)] })
    await page.reload()
    await expect(missoes(page).getByText(FEITA)).toHaveCount(3, { timeout: 25_000 })
    await expect(missoes(page)).toContainText(`As três missões do dia valeram mais ${PONTOS_DAS_TRES} pontos.`)
    await expect(missoes(page)).toContainText('Por hoje está costurado.')
    await page.clock.setFixedTime(AGORA.getTime() + 86_400_000)
    await page.reload()
    await expect(missoes(page)).toContainText(`Cada uma vale ${PONTOS_DA_MISSAO} pontos.`, { timeout: 25_000 })
    await expect(missoes(page).getByText(FEITA)).toHaveCount(0)
  })

  test('terminar um jogo marca a missão', async ({ page }) => {
    await abrir(page, '/memoria')
    await jogarMemoria(page)
    await page.goto('/')
    await expect(linha(page, 'jogar')).toContainText('Feito', { timeout: 25_000 })
  })
})

for (const [largura, altura] of [
  [160, 284],
  [195, 422],
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 800],
])
  test(`${largura}x${altura}: nada passa do lado nem fica cortado`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    const dados = { ...noNivel(15), posicoes: [{ livro: '1TH', c: 4, v: 7, em }] }
    const cortados = (onde: string) => page.locator(onde).evaluateAll((l) => l.filter((e) => e instanceof HTMLElement && !e.closest('.so') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent))
    await abrir(page, '/voce', dados)
    await expect(tecidos(page)).toBeVisible({ timeout: 25_000 })
    await larguraCerta(page)
    expect(await cortados('main section, main section *')).toEqual([])
    await semAvisos(page)
    await ganhar(page, { partidas: [pontos(inicioDoNivel(16) - inicioDoNivel(15), { em: em + 5 })] })
    await expect(aviso(page)).toBeVisible()
    const caixa = await aviso(page).locator('> *').boundingBox()
    expect(caixa!.x).toBeGreaterThanOrEqual(0)
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(largura)
    expect(caixa!.y + caixa!.height).toBeLessThan(altura * 0.6)
    await page.goto('/')
    await expect(missoes(page)).toBeVisible({ timeout: 25_000 })
    await larguraCerta(page)
    expect(await cortados('#missoes, #missoes *')).toEqual([])
    for (const l of await missoes(page).getByRole('link').all()) expect((await l.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })

for (const tema of ['light', 'dark'] as const)
  test(`acessível no tema ${tema === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    await abrir(page, '/', { ...noNivel(5, 495), partidas: [pontos(inicioDoNivel(5) + 480), missao('ler')] })
    await expect(missoes(page)).toBeVisible({ timeout: 25_000 })
    await semAvisos(page)
    await acessivel(page)
    await ganhar(page, { partidas: [pontos(20, { em: em + 9, jogo: 'caca' })] })
    await expect(aviso(page)).toBeVisible()
    await acessivel(page)
    await page.goto('/voce')
    await expect(tecidos(page)).toBeVisible({ timeout: 25_000 })
    await acessivel(page)
    await tecidos(page).getByRole('button', { name: /^Ver os/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await acessivel(page)
    await page.goto('/memoria')
    await jogarMemoria(page)
    await expect(page.getByRole('region', { name: 'Seu nível' })).toBeVisible()
    await acessivel(page)
    expect(erros).toEqual([])
  })
