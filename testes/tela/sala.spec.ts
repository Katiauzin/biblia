import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { infoLivro } from '../../src/nucleo/livros'
import type { RodadaNoAr, Visao } from '../../src/nucleo/sala'
import type { Pronta } from '../../src/servidor/salas'
import { palavrasInteiras, semSobraDeLado } from './palavras'

// Partidas de verdade: cada pessoa em um aparelho, todas falando com o servidor da sala.

const BANCO = JSON.parse(readFileSync('src/conteudo/salas.json', 'utf8')) as Pronta[]
/** GEN.21.2-5 vira Gênesis 21:2-5. */
const nomeDaRef = (ref: string) => {
  const [l, c, v] = ref.split('.')
  return `${infoLivro(l)!.singular} ${c}:${v.replaceAll(',', ', ')}`
}

const olhar = async (r: APIRequestContext, codigo: string) => ((await (await r.get(`/api/sala?c=${codigo}`)).json()) as { sala: Visao }).sala
interface Eu {
  codigo: string
  id: string
  chave: string
}
/** Uma pessoa sem tela, para os testes em que só importa o que acontece na outra. */
async function semTela(r: APIRequestContext, acao: string, corpo: object): Promise<{ sala: Visao; eu: Eu }> {
  const x = (await (await r.post('/api/sala', { data: { acao, ...corpo } })).json()) as { sala: Visao; eu: Omit<Eu, 'codigo'>; recusa?: string }
  expect(x.recusa, acao).toBeUndefined()
  return { sala: x.sala, eu: { ...x.eu, codigo: x.sala.codigo } }
}

const pecas = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const titulo = (page: Page, nome: string | RegExp) => page.getByRole('heading', { level: 1, name: nome })
const escolhida = (page: Page) => pecas(page).filter({ hasText: 'Sua resposta' })
/** Dois toques seguidos contam um, e um toque no instante em que a pergunta aparece era para a tela de antes. O teste toca no ritmo de uma pessoa. */
const respiro = (page: Page) => page.waitForTimeout(450)
const tocar = async (onde: Page | Locator, nome: string | RegExp) => {
  await ('page' in onde ? onde.page() : onde).waitForTimeout(450)
  await onde.getByRole('button', { name: nome, exact: true }).click()
}

const abertos: BrowserContext[] = []
test.afterEach(async () => {
  await Promise.all(abertos.splice(0).map((c) => c.close()))
})
/** Mais um aparelho, com o tecido de quem o usa. */
async function aparelho(browser: Browser, pano = 'semente') {
  const c = await browser.newContext()
  abertos.push(c)
  await c.addInitScript((pano) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', JSON.stringify({ pano })), pano)
  return c.newPage()
}
async function criar(page: Page, nome: string) {
  await page.goto('/sala')
  await page.getByLabel('Seu nome').fill(nome)
  await tocar(page, 'Criar uma sala')
  await expect(titulo(page, 'Chame os amigos')).toBeVisible({ timeout: 15_000 })
  return (await page.getByRole('img', { name: /^Código da sala/ }).getAttribute('aria-label'))!.slice('Código da sala: '.length).replaceAll(' ', '')
}
async function entrarPeloConvite(page: Page, codigo: string, nome: string) {
  await page.goto(`/sala?c=${codigo}`)
  await page.getByLabel('Seu nome').fill(nome)
  await tocar(page, 'Entrar na sala')
}
async function ajustar(page: Page, opcoes: string[]) {
  await tocar(page, 'Mudar')
  for (const nome of opcoes) await page.getByRole('radio', { name: nome, exact: true }).check()
  await tocar(page, 'Pronto')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await respiro(page)
}
/** A pergunta no conteúdo. O servidor não diz qual é enquanto o tempo corre: aqui ela é achada pelo texto. */
const noConteudo = (r: RodadaNoAr) => BANCO.find((x) => x.tipo === r.tipo && x.pergunta === r.pergunta && x.texto === r.texto && String(x.dicas) === String(r.dicas) && [...x.alternativas].sort().join() === [...r.alternativas].sort().join())!
/** A pergunta que está no ar, com a resposta certa, lida do conteúdo. */
async function daVez(page: Page, codigo: string, i: number) {
  await expect(page.getByText(`Pergunta ${i + 1} de`)).toBeVisible({ timeout: 15_000 })
  await expect(pecas(page).nth(1)).toBeVisible()
  const { rodada } = await olhar(page.request, codigo)
  const q = noConteudo(rodada!)
  return { q, certa: q.alternativas[0], errada: q.alternativas[1] }
}
/** Espera a sala chegar a um ponto. */
const ate = (r: APIRequestContext, codigo: string, fase: Visao['momento']['fase'], i?: number) =>
  expect
    .poll(
      async () => {
        const { momento } = await olhar(r, codigo)
        return i === undefined ? momento.fase : [momento.fase, momento.i]
      },
      { timeout: 25_000, intervals: [100] },
    )
    .toEqual(i === undefined ? fase : [fase, i])
/** Quem cuida da sala, sem tela, passa para a próxima assim que dá. */
async function passarSemTela(r: APIRequestContext, dono: Eu, i: number) {
  await ate(r, dono.codigo, 'resposta', i)
  await new Promise((ok) => setTimeout(ok, 1600))
  await semTela(r, 'seguir', { ...dono, i })
}
const esconder = (page: Page, sim: boolean) =>
  page.evaluate((sim) => {
    Object.defineProperty(document, 'hidden', { value: sim, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, sim)
/** O nome inteiro da alternativa, com o selo ou sem ele. */
const peca = (page: Page, texto: string) => pecas(page).filter({ has: page.getByText(texto, { exact: true }) })

const partidas = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, unknown>[]>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction('partidas').objectStore('partidas').getAll()
          t.onsuccess = () => {
            r.result.close()
            ok(t.result.filter((x: { jogo: string }) => x.jogo === 'sala'))
          }
        }
      }),
  )

test('uma partida inteira com três pessoas, do convite ao jogar de novo', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ana, beto, cida] = [await aparelho(browser), await aparelho(browser, 'trama'), await aparelho(browser, 'flor')]

  // Sem nome, a tela pede o nome e nada sai do aparelho.
  await ana.goto('/sala')
  await expect(ana.getByText('Sem cadastro e sem chat')).toBeVisible()
  await tocar(ana, 'Criar uma sala')
  await expect(ana.getByRole('alert').filter({ hasText: 'Escreva um nome' })).toBeVisible()
  await expect(ana.getByLabel('Seu nome')).toBeFocused()

  const codigo = await criar(ana, 'Ana')
  await expect(ana.getByRole('button', { name: 'Começar' })).toBeDisabled()

  // Quem abre o convite vê quem está na sala, põe o nome e entra. O código sai do endereço.
  await beto.goto(`/sala?c=${codigo}`)
  await expect(beto.getByText('Ana já está na sala.')).toBeVisible()
  await expect(beto.getByRole('button', { name: 'Criar uma sala' })).toHaveCount(0)
  await beto.getByLabel('Seu nome').fill('Beto')
  await tocar(beto, 'Entrar na sala')
  await expect(titulo(beto, 'Esperando Ana começar')).toBeVisible({ timeout: 15_000 })
  expect(new URL(beto.url()).search).toBe('')
  await expect(ana.getByRole('listitem').filter({ hasText: 'Beto' })).toBeVisible()
  await expect(ana.getByRole('status').filter({ hasText: 'Beto entrou na sala.' })).toBeAttached()

  // Quem recebeu o código escreve do jeito que ouviu.
  await cida.goto('/sala')
  await cida.getByLabel('Seu nome').fill('Cida')
  await tocar(cida, 'Entrar com um código')
  await expect(cida.getByLabel('Código da sala')).toBeFocused()
  await cida.getByLabel('Código da sala').fill(`${codigo.slice(0, 2).toLowerCase()} ${codigo.slice(2).toLowerCase()}`)
  await tocar(cida, 'Entrar na sala')
  await expect(titulo(cida, 'Esperando Ana começar')).toBeVisible({ timeout: 15_000 })
  await expect(ana.getByText('3 de 8')).toBeVisible()

  // Só quem criou muda a partida, e os outros veem a mudança.
  await expect(beto.getByRole('button', { name: 'Mudar' })).toHaveCount(0)
  await expect(beto.getByText('Ana criou a sala.')).toBeVisible()
  await ajustar(ana, ['5', '30 s'])
  await expect(beto.getByText('5 perguntas de 30 segundos')).toBeVisible()
  await tocar(ana, 'Começar')
  for (const p of [ana, beto, cida]) await expect(titulo(p, 'Vai começar')).toBeVisible()

  const certas = { ana: 0, beto: 0, cida: 0 }
  for (let i = 0; i < 5; i++) {
    const { q, certa, errada } = await daVez(ana, codigo, i)
    await daVez(beto, codigo, i)
    await daVez(cida, codigo, i)
    await respiro(ana)
    // A escolha aparece na hora, e os outros ficam sabendo só que a pessoa respondeu.
    await peca(ana, certa).click()
    await expect(escolhida(ana)).toHaveText(`${certa}Sua resposta`, { timeout: 300 })
    certas.ana++
    await expect(beto.getByText('1 de 3 já respondeu')).toBeVisible()
    await expect(peca(beto, certa)).not.toContainText('Certo')
    // Beto acerta uma vez sim, uma vez não. Cida erra todas.
    await peca(beto, i % 2 ? errada : certa).click()
    if (i % 2 === 0) certas.beto++
    await peca(cida, errada).click()

    // Todos responderam: a resposta aparece sem esperar o tempo.
    for (const p of [ana, beto, cida]) {
      await expect(resposta(p)).toBeVisible()
      await expect(resposta(p)).toContainText(q.explicacao)
      await expect(resposta(p)).toContainText(nomeDaRef(q.ref))
      await expect(peca(p, certa)).toContainText(/Certo|Resposta/)
    }
    await expect(resposta(ana)).toContainText('Isso! Mais ')
    await expect(peca(cida, errada)).toContainText('Não foi essa')
    await expect(resposta(cida)).toContainText('Não foi essa.')
    await expect(resposta(cida).getByRole('heading')).toHaveText(i % 2 ? 'Ana acertou' : /(Ana e Beto|Beto e Ana) acertaram/)
    await expect(resposta(beto).getByRole('listitem').filter({ hasText: 'Ana' })).toContainText('acertou')
    // Só quem criou adianta. Os outros veem quanto falta.
    await expect(beto.getByRole('button', { name: 'Ir agora' })).toHaveCount(0)
    await expect(beto.getByText(/vem em \d/)).toBeVisible()
    await tocar(ana, i === 4 ? 'Ver agora' : 'Ir agora')
  }

  // O fim é o mesmo para todos, e fala só de quem ficou em primeiro.
  await expect(titulo(ana, 'Você ficou em primeiro!')).toBeVisible({ timeout: 15_000 })
  for (const p of [beto, cida]) await expect(titulo(p, 'Ana ficou em primeiro')).toBeVisible({ timeout: 15_000 })
  const { placar, revisao, comecou } = await olhar(ana.request, codigo)
  expect(placar.map((x) => [x.nome, x.certas])).toEqual([
    ['Ana', certas.ana],
    ['Beto', certas.beto],
    ['Cida', 0],
  ])
  for (const p of [ana, beto, cida]) {
    const linhas = p.getByRole('list', { name: 'Placar' }).getByRole('listitem')
    for (const [n, x] of placar.entries()) await expect(linhas.nth(n)).toHaveText(new RegExp(`^${n + 1}º${x.nome}.*${x.pontos} pontos?$`))
  }
  await expect(beto.getByText(`Você acertou ${certas.beto} de 5. Esta partida somou ${10 + 3 * certas.beto} pontos ao seu nível.`)).toBeVisible()
  for (const x of revisao!) await expect(cida.getByRole('link', { name: `Ler ${nomeDaRef(x.ref)}` }).first()).toBeVisible()

  // A partida fica guardada uma vez só, mesmo recarregando e indo ler.
  const guardada = (certas: number) => [expect.objectContaining({ jogo: 'sala', pontos: 10 + 3 * certas, certas, total: 5, em: comecou })]
  for (const [p, n] of [[ana, certas.ana], [beto, certas.beto], [cida, 0]] as const) await expect.poll(() => partidas(p)).toEqual(guardada(n))
  await beto.reload()
  await expect(titulo(beto, 'Ana ficou em primeiro')).toBeVisible({ timeout: 15_000 })
  await beto.getByRole('link', { name: /^Ler / }).first().click()
  await expect(beto).toHaveURL(/\/ler\?/)
  expect(beto.url()).not.toContain(codigo)
  await tocar(beto, 'Voltar à sala')
  await expect(titulo(beto, 'Ana ficou em primeiro')).toBeVisible({ timeout: 15_000 })
  await beto.waitForTimeout(500)
  expect(await partidas(beto)).toEqual(guardada(certas.beto))

  // Qualquer um chama a próxima, e ela começa para todos.
  await tocar(beto, 'Jogar de novo')
  for (const p of [ana, beto, cida]) await expect(titulo(p, 'Vai começar')).toBeVisible()
  await daVez(cida, codigo, 0)
  await expect(escolhida(cida)).toHaveCount(0)
})

test('se a rede cair, a escolha aparece na hora, a tela avisa e a resposta chega depois', async ({ browser, request }) => {
  test.setTimeout(90_000)
  const ana = await aparelho(browser)
  const codigo = await criar(ana, 'Ana')
  const beto = await semTela(ana.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(ana.getByText('2 de 8')).toBeVisible()
  await ajustar(ana, ['5', '30 s'])
  await tocar(ana, 'Começar')
  const { certa } = await daVez(ana, codigo, 0)
  await respiro(ana)

  let tentativas = 0
  await ana.route('**/api/sala', (r) => (r.request().postDataJSON().acao === 'responder' ? (tentativas++, r.abort()) : r.continue()))
  await peca(ana, certa).click()
  await expect(escolhida(ana)).toHaveText(`${certa}Sua resposta`, { timeout: 300 })
  await expect(ana.getByRole('status').filter({ hasText: 'Sua resposta ainda não foi. Estamos tentando de novo.' })).toBeVisible()
  await expect.poll(() => tentativas).toBeGreaterThan(1)
  expect((await olhar(ana.request, codigo)).responderam).toEqual([])
  await ana.unroute('**/api/sala')
  await expect.poll(async () => (await olhar(ana.request, codigo)).responderam.length, { timeout: 10_000 }).toBe(1)
  await expect(ana.getByText('Sua resposta ainda não foi')).toHaveCount(0)

  // Sem internet nenhuma: a tela diz isso, continua tentando e alcança os outros sozinha.
  await ana.context().setOffline(true)
  await expect(ana.getByRole('status').filter({ hasText: 'Sem internet. Continuamos tentando.' })).toBeVisible()
  const { rodada, partida } = await olhar(request, codigo)
  await semTela(request, 'responder', { ...beto.eu, partida, i: 0, alternativa: rodada!.alternativas.indexOf(certa) })
  await ana.waitForTimeout(1500)
  await expect(resposta(ana)).toHaveCount(0)
  await ana.context().setOffline(false)
  await expect(resposta(ana)).toContainText('Isso!', { timeout: 10_000 })
  await expect(ana.getByText('Sem internet')).toHaveCount(0)
})

test('a resposta que não chegou a tempo não aparece como acerto na lista do fim', async ({ page }) => {
  test.setTimeout(120_000)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Ana', config: { quantas: 5, segundos: 15 } })
  const { codigo } = sala
  await entrarPeloConvite(page, codigo, 'Bia')
  await tocar(page, 'Começar sem esperar')
  for (let i = 0; i < 5; i++) {
    const { certa } = await daVez(page, codigo, i)
    // Na segunda pergunta, a internet dela cai até o tempo acabar.
    if (i === 1) await page.route('**/api/sala', (r) => r.abort())
    await respiro(page)
    await peca(page, certa).click()
    await semTela(page.request, 'responder', { ...eu, partida: 1, i, alternativa: 0 })
    if (i === 1) {
      await expect(resposta(page)).toContainText('Sua resposta não chegou a tempo.', { timeout: 25_000 })
      await expect(peca(page, certa)).toHaveText(`${certa}Resposta`)
      await page.unroute('**/api/sala')
    }
    await passarSemTela(page.request, eu, i)
  }
  await expect(page.getByText('Você acertou 4 de 5.')).toBeVisible({ timeout: 15_000 })
  const itens = page.locator('section', { has: page.getByRole('heading', { name: 'O que caiu nesta partida' }) }).getByRole('listitem')
  await expect(itens).toHaveCount(5)
  for (let i = 0; i < 5; i++) await expect(itens.nth(i)).toContainText(i === 1 ? 'Sua resposta não chegou a tempo.' : 'Você acertou.')
  await expect(itens.nth(1)).not.toContainText('Você acertou')
})

test('recarregar, ou o celular fechar a página, traz de volta a mesma pessoa à mesma sala', async ({ browser }) => {
  test.setTimeout(90_000)
  const ana = await aparelho(browser)
  const codigo = await criar(ana, 'Ana')
  await semTela(ana.request, 'entrar', { codigo, nome: 'Beto' })
  await ana.reload()
  await expect(titulo(ana, 'Chame os amigos')).toBeVisible({ timeout: 15_000 })
  await expect(ana.getByText('2 de 8')).toBeVisible()
  await ajustar(ana, ['5', '30 s'])
  await tocar(ana, 'Começar')
  const { certa } = await daVez(ana, codigo, 0)
  await respiro(ana)
  await peca(ana, certa).click()
  await expect.poll(async () => (await olhar(ana.request, codigo)).responderam.length).toBe(1)

  // Outra página no mesmo aparelho, com a primeira já fechada.
  const c = ana.context()
  await ana.close()
  const deNovo = await c.newPage()
  await deNovo.goto('/sala')
  await expect(escolhida(deNovo)).toHaveText(`${certa}Sua resposta`, { timeout: 15_000 })
  await expect(deNovo.getByText('1 de 2 já respondeu')).toBeVisible()
  // Abrir outra vez o próprio convite também volta, sem perguntar o nome.
  await deNovo.goto(`/sala?c=${codigo}`)
  await expect(escolhida(deNovo)).toHaveText(`${certa}Sua resposta`, { timeout: 15_000 })
  expect((await olhar(deNovo.request, codigo)).placar.map((x) => x.nome).sort()).toEqual(['Ana', 'Beto'])
})

test('quando quem criou sai, outra pessoa cuida da sala e a partida continua', async ({ browser }) => {
  test.setTimeout(90_000)
  const [ana, beto, cida] = [await aparelho(browser), await aparelho(browser), await aparelho(browser)]
  const codigo = await criar(ana, 'Ana')
  await entrarPeloConvite(beto, codigo, 'Beto')
  await expect(titulo(beto, 'Esperando Ana começar')).toBeVisible({ timeout: 15_000 })
  await entrarPeloConvite(cida, codigo, 'Cida')
  await expect(ana.getByText('3 de 8')).toBeVisible({ timeout: 15_000 })
  await ajustar(ana, ['5', '30 s'])
  await tocar(ana, 'Começar')
  const { certa } = await daVez(ana, codigo, 0)

  // No meio da partida, sair pede confirmação.
  await tocar(ana, 'Sair da sala')
  const folha = ana.getByRole('dialog', { name: 'Sair da partida?' })
  await expect(folha.getByText(`Os pontos que você já fez entram no seu nível quando a partida termina. Para isso, entre de novo com o código ${codigo}.`)).toBeVisible()
  await tocar(folha, 'Continuar jogando')
  await expect(folha).toHaveCount(0)
  await tocar(ana, 'Sair da sala')
  await tocar(folha, 'Sair')
  await expect(ana).toHaveURL(/\/jogar$/)

  // Só faltam os dois que ficaram. Beto entrou primeiro, e agora é quem adianta.
  await daVez(beto, codigo, 0)
  await respiro(beto)
  await peca(beto, certa).click()
  await peca(cida, certa).click()
  await expect(resposta(cida)).toContainText('Isso!')
  await expect(resposta(cida).getByRole('listitem').filter({ hasText: 'Ana' })).toContainText('saiu')
  await expect(cida.getByRole('button', { name: 'Ir agora' })).toHaveCount(0)
  await tocar(beto, 'Ir agora')
  await daVez(cida, codigo, 1)

  // Com o mesmo código, quem saiu volta para o mesmo lugar.
  await entrarPeloConvite(ana, codigo, 'Ana')
  await expect(ana.getByText('Pergunta 2 de 5')).toBeVisible({ timeout: 15_000 })
  expect((await olhar(ana.request, codigo)).placar.filter((x) => x.nome.startsWith('Ana'))).toHaveLength(1)
})

test('na espera, sair não pergunta nada, e a sala passa para quem ficou', async ({ browser }) => {
  const [ana, beto] = [await aparelho(browser), await aparelho(browser)]
  const codigo = await criar(ana, 'Ana')
  await entrarPeloConvite(beto, codigo, 'Beto')
  await expect(titulo(beto, 'Esperando Ana começar')).toBeVisible({ timeout: 15_000 })
  await tocar(ana, 'Sair da sala')
  await expect(ana).toHaveURL(/\/jogar$/)
  await expect(titulo(beto, 'Chame os amigos')).toBeVisible()
  await expect(beto.getByText('1 de 8')).toBeVisible()
  await expect(beto.getByRole('button', { name: 'Começar' })).toBeDisabled()

  // Depois que todos saem, quem volta cuida da sala, com o nome que escreveu agora.
  await tocar(beto, 'Sair da sala')
  await expect(beto).toHaveURL(/\/jogar$/)
  await expect.poll(async () => (await olhar(ana.request, codigo)).placar.filter((x) => !x.saiu).length).toBe(0)
  await entrarPeloConvite(ana, codigo, 'Ana Lúcia')
  await expect(titulo(ana, 'Chame os amigos')).toBeVisible({ timeout: 15_000 })
  await expect(ana.getByRole('listitem')).toHaveText('Ana LúciaVocê')
  await expect(ana.getByRole('button', { name: 'Mudar' })).toBeVisible()
  await entrarPeloConvite(beto, codigo, 'Beto')
  await expect(titulo(beto, 'Esperando Ana Lúcia começar')).toBeVisible({ timeout: 15_000 })
  await expect(ana.getByRole('button', { name: 'Começar' })).toBeEnabled()
})

test('quem não criou a sala também pode começar, se quem criou guardou o celular', async ({ page }) => {
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Ana' })
  await entrarPeloConvite(page, sala.codigo, 'Beto')
  await expect(titulo(page, 'Esperando Ana começar')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Ana criou a sala.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Começar', exact: true })).toHaveCount(0)
  await tocar(page, 'Começar sem esperar')
  await expect(titulo(page, 'Vai começar')).toBeVisible()
  expect((await olhar(page.request, sala.codigo)).dono).toBe(eu.id)
})

test('quem é mais lento tem pelo menos metade do tempo, e a tela não diz que o tempo acabou quando sobrou', async ({ page }) => {
  test.setTimeout(90_000)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Neto', config: { quantas: 5, segundos: 15 } })
  await entrarPeloConvite(page, sala.codigo, 'Vovó')
  await expect(titulo(page, 'Esperando Neto começar')).toBeVisible({ timeout: 15_000 })
  await tocar(page, 'Começar sem esperar')
  for (let i = 0; i < 3; i++) {
    await ate(page.request, sala.codigo, 'pergunta', i)
    await semTela(page.request, 'responder', { ...eu, partida: 1, i, alternativa: 0 })
    if (i === 2) break
    await passarSemTela(page.request, eu, i)
    await expect(resposta(page)).toContainText('O tempo acabou.')
  }
  // Ela não respondeu as duas primeiras. Na terceira, o Neto já respondeu, e ela ainda lê com calma.
  await expect(page.getByText('Pergunta 3 de 5')).toBeVisible()
  await page.waitForTimeout(6000)
  await expect(resposta(page)).toHaveCount(0)
  await expect(pecas(page).first()).toHaveAttribute('aria-disabled', 'false')
  await expect(resposta(page)).toContainText('Os outros já responderam.', { timeout: 5000 })
  await expect(resposta(page)).not.toContainText('O tempo acabou')
})

test('quem sai e volta na última pergunta continua no placar do fim', async ({ page }) => {
  test.setTimeout(90_000)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Ana', config: { quantas: 5, segundos: 15 } })
  const { codigo } = sala
  await entrarPeloConvite(page, codigo, 'Bia')
  await tocar(page, 'Começar sem esperar')
  for (let i = 0; i < 5; i++) {
    const { certa, errada } = await daVez(page, codigo, i)
    const { rodada } = await olhar(page.request, codigo)
    await respiro(page)
    if (i < 4) await peca(page, certa).click()
    else {
      await tocar(page, 'Sair da sala')
      await tocar(page.getByRole('dialog', { name: 'Sair da partida?' }), 'Sair')
      await expect(page).toHaveURL(/\/jogar$/)
      await entrarPeloConvite(page, codigo, 'Bia')
      await expect(page.getByText('Você chegou no meio desta. Ela é a última, e o resultado já vem.')).toBeVisible({ timeout: 10_000 })
    }
    await semTela(page.request, 'responder', { ...eu, partida: 1, i, alternativa: rodada!.alternativas.indexOf(errada) })
    await passarSemTela(page.request, eu, i)
  }
  await expect(titulo(page, 'Você ficou em primeiro!')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Você acertou 4 de 5. Esta partida somou 22 pontos ao seu nível.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Placar' }).getByRole('listitem')).toHaveText([/^1ºBia/, /^2ºAna/])
  await expect.poll(() => partidas(page)).toEqual([expect.objectContaining({ pontos: 22, certas: 4, total: 5 })])
})

test('a pergunta de sair que ficou aberta no fim não volta sozinha na partida seguinte', async ({ page }) => {
  test.setTimeout(90_000)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Ana', config: { quantas: 5, segundos: 15 } })
  await entrarPeloConvite(page, sala.codigo, 'Bia')
  await tocar(page, 'Começar sem esperar')
  const folha = page.getByRole('dialog', { name: 'Sair da partida?' })
  for (let i = 0; i < 5; i++) {
    await daVez(page, sala.codigo, i)
    await respiro(page)
    await pecas(page).first().click()
    await semTela(page.request, 'responder', { ...eu, partida: 1, i, alternativa: 0 })
    if (i === 4) {
      await tocar(page, 'Sair da sala')
      await expect(folha).toBeVisible()
    }
    await passarSemTela(page.request, eu, i)
  }
  await expect(page.getByRole('button', { name: 'Jogar de novo' })).toBeVisible({ timeout: 15_000 })
  await expect(folha).toHaveCount(0)
  await semTela(page.request, 'comecar', eu)
  await expect(page.getByText('Pergunta 1 de 5')).toBeVisible({ timeout: 15_000 })
  await expect(folha).toHaveCount(0)
})

test('quem não estava olhando no fim não perde os pontos quando outra partida começa', async ({ page }) => {
  test.setTimeout(90_000)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Ana', config: { quantas: 5, segundos: 15 } })
  const { codigo } = sala
  await entrarPeloConvite(page, codigo, 'Bia')
  await tocar(page, 'Começar sem esperar')
  for (let i = 0; i < 5; i++) {
    const { certa } = await daVez(page, codigo, i)
    await respiro(page)
    await peca(page, certa).click()
    await semTela(page.request, 'responder', { ...eu, partida: 1, i, alternativa: 0 })
    await expect(resposta(page)).toContainText('Isso!')
    // A internet dela cai com a resposta da última na tela.
    if (i === 4) await page.context().setOffline(true)
    await passarSemTela(page.request, eu, i)
  }
  const { comecou } = await olhar(page.request, codigo)
  await semTela(page.request, 'comecar', eu)
  await page.context().setOffline(false)
  const recado = page.getByRole('status').filter({ hasText: 'Na partida anterior, você acertou 5 de 5. Os pontos já entraram no seu nível.' })
  await expect(recado).toBeVisible({ timeout: 10_000 })
  const guardada = [expect.objectContaining({ pontos: 25, certas: 5, total: 5, em: comecou })]
  await expect.poll(() => partidas(page)).toEqual(guardada)
  // Os pontos deram medalha, e o aviso dela espera a partida acabar: ele cobriria o relógio e o botão de sair.
  await page.waitForTimeout(1500)
  await expect(page.getByText('Medalha nova')).toHaveCount(0)
  // Recarregar na partida nova não guarda outra vez nem repete o recado.
  await page.reload()
  await expect(page.getByText('Pergunta 1 de 5')).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(800)
  await expect(recado).toHaveCount(0)
  expect(await partidas(page)).toEqual(guardada)
})

test('uma tela esquecida para de perguntar depois de meia hora, e o botão traz a sala de volta na hora', async ({ page }) => {
  await page.clock.install()
  let olhadas = 0
  page.on('request', (r) => r.method() === 'GET' && r.url().includes('/api/sala') && olhadas++)
  const codigo = await criar(page, 'Ana')
  await semTela(page.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(page.getByText('2 de 8')).toBeVisible()
  await page.clock.fastForward('06:00')
  await page.waitForTimeout(500)
  olhadas = 0
  await page.waitForTimeout(5000)
  expect(olhadas).toBe(0)
  await page.clock.fastForward('25:00')
  const folha = page.getByRole('dialog', { name: 'A sala está parada' })
  await expect(folha).toBeVisible()
  await semTela(page.request, 'entrar', { codigo, nome: 'Cida' })
  olhadas = 0
  await page.waitForTimeout(3000)
  expect(olhadas).toBe(0)
  expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
  await tocar(folha, 'Continuar na sala')
  await expect(folha).toHaveCount(0)
  await expect(page.getByText('3 de 8')).toBeVisible({ timeout: 1500 })
  await expect(titulo(page, 'Chame os amigos')).toBeVisible()
  await expect.poll(() => olhadas, { timeout: 5000 }).toBeGreaterThan(1)
})

test('código errado, sala que não existe e sala cheia: a tela diz o que houve e o que fazer', async ({ page }) => {
  await page.goto('/sala')
  await page.getByLabel('Seu nome').fill('Ana')
  await tocar(page, 'Entrar com um código')
  const campo = page.getByLabel('Código da sala')
  await campo.fill('bc')
  await tocar(page, 'Entrar na sala')
  await expect(page.getByRole('alert').filter({ hasText: 'Faltam letras' })).toBeVisible()
  await expect(campo).toBeFocused()
  // Um código possível, de uma sala que ninguém criou.
  await campo.fill('ZZZZZ')
  await expect(page.getByText('Faltam letras')).toHaveCount(0)
  await respiro(page)
  await tocar(page, 'Entrar na sala')
  await expect(page.getByRole('alert').filter({ hasText: 'Não achamos esta sala. Confira o código com quem criou' })).toBeVisible({ timeout: 15_000 })
  await expect(campo).toHaveValue('ZZZZZ')

  // O convite de uma sala que sumiu vira a tela de criar outra.
  await page.goto('/sala?c=ZZZZZ')
  await expect(titulo(page, 'Esta sala não existe mais')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeVisible()
  await page.goto('/sala?c=quebrado')
  await expect(page.getByRole('alert').filter({ hasText: 'O convite veio com o código incompleto' })).toBeVisible()

  const { sala } = await semTela(page.request, 'criar', { nome: 'Um' })
  for (let n = 2; n <= 8; n++) await semTela(page.request, 'entrar', { codigo: sala.codigo, nome: `Pessoa ${n}` })
  await page.goto(`/sala?c=${sala.codigo}`)
  await expect(page.getByText('Esta sala está cheia: ela recebe até 8 pessoas. Peça para alguém criar outra.')).toBeVisible()
  await page.getByLabel('Seu nome').fill('Ana')
  await tocar(page, 'Entrar na sala')
  await expect(page.getByRole('alert').filter({ hasText: 'Esta sala está cheia' })).toBeVisible({ timeout: 15_000 })
})

test('o convite de outra sala não tira a pessoa da sala em que ela está', async ({ page }) => {
  const minha = await criar(page, 'Ana')
  const { sala } = await semTela(page.request, 'criar', { nome: 'Davi' })
  await page.goto(`/sala?c=${sala.codigo}`)
  await expect(page.getByText('Davi já está na sala.')).toBeVisible()
  await expect(page.getByLabel('Seu nome')).toHaveValue('Ana')
  await tocar(page, 'Voltar para a sala em que estou')
  await expect(page.getByRole('img', { name: `Código da sala: ${[...minha].join(' ')}` })).toBeVisible({ timeout: 15_000 })
  expect(new URL(page.url()).search).toBe('')
  // Aceitando, ela entra na outra e sai desta.
  await page.goto(`/sala?c=${sala.codigo}`)
  await tocar(page, 'Entrar na sala')
  await expect(titulo(page, 'Esperando Davi começar')).toBeVisible({ timeout: 15_000 })
  await expect.poll(async () => (await olhar(page.request, minha)).placar.filter((x) => !x.saiu)).toEqual([])
})

test('quem chega no meio espera a próxima pergunta e joga a partir dela', async ({ browser }) => {
  test.setTimeout(60_000)
  const page = await aparelho(browser)
  const { eu, sala } = await semTela(page.request, 'criar', { nome: 'Um', config: { tipo: 'quem', quantas: 5, segundos: 30 } })
  const dois = await semTela(page.request, 'entrar', { codigo: sala.codigo, nome: 'Dois' })
  await page.goto(`/sala?c=${sala.codigo}`)
  await expect(page.getByText('Um e Dois já estão na sala.')).toBeVisible()
  await page.getByLabel('Seu nome').fill('Ana')
  await semTela(page.request, 'comecar', eu)
  await expect.poll(async () => (await olhar(page.request, sala.codigo)).momento.fase, { timeout: 10_000 }).toBe('pergunta')
  await tocar(page, 'Entrar na sala')
  await expect(page.getByText('Você chegou no meio desta. Na próxima, você já joga.')).toBeVisible({ timeout: 15_000 })
  await respiro(page)
  await pecas(page).first().click({ force: true })
  await expect(escolhida(page)).toHaveCount(0)

  // Em Quem sou eu?, as dicas se abrem com o tempo, sem ninguém pedir.
  const dicas = page.getByRole('list', { name: 'Dicas' }).getByRole('listitem').filter({ hasNotText: 'ainda fechada' })
  const tinha = await dicas.count()
  await expect.poll(() => dicas.count(), { timeout: 10_000 }).toBeGreaterThan(tinha)

  const { partida } = await olhar(page.request, sala.codigo)
  for (const e of [eu, dois.eu]) await semTela(page.request, 'responder', { ...e, partida, i: 0, alternativa: 0 })
  await expect(resposta(page)).toBeVisible()
  await expect(resposta(page).getByText('O tempo acabou')).toHaveCount(0)
  const { certa } = await daVez(page, sala.codigo, 1)
  await respiro(page)
  await peca(page, certa).click()
  await expect(escolhida(page)).toHaveCount(1)
  await expect(page.getByText('1 de 3 já respondeu')).toBeVisible()
})

test('pergunta ao servidor uma vez de cada vez, para com o app escondido e volta ao reaparecer', async ({ page }) => {
  const codigo = await criar(page, 'Ana')
  let [juntos, maximo, total] = [0, 0, 0]
  await page.route('**/api/sala?c=*', async (r) => {
    total++
    maximo = Math.max(maximo, ++juntos)
    const x = await r.fetch()
    await new Promise((ok) => setTimeout(ok, 1200))
    juntos--
    await r.fulfill({ response: x }).catch(() => {})
  })
  await semTela(page.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(page.getByText('2 de 8')).toBeVisible({ timeout: 10_000 })
  expect(maximo).toBe(1)

  await esconder(page, true)
  const parou = total
  await semTela(page.request, 'entrar', { codigo, nome: 'Cida' })
  await page.waitForTimeout(3000)
  expect(total).toBe(parou)
  await esconder(page, false)
  // Na hora, sem esperar os dois segundos.
  await expect.poll(() => total, { timeout: 500 }).toBe(parou + 1)
  await expect(page.getByText('3 de 8')).toBeVisible()
})

test('uma resposta atrasada da rede não faz a tela voltar no tempo', async ({ page }) => {
  const codigo = await criar(page, 'Ana')
  const velha = await olhar(page.request, codigo)
  await semTela(page.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(page.getByText('2 de 8')).toBeVisible()
  let servidas = 0
  await page.route('**/api/sala?c=*', (r) => (servidas++, r.fulfill({ json: { sala: velha } })))
  await expect.poll(() => servidas, { timeout: 10_000 }).toBeGreaterThan(1)
  await expect(page.getByText('2 de 8')).toBeVisible()
})

test('convidar abre o compartilhamento do celular, e copia onde ele não existe', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { pediu: ShareData[]; copiou: string[] }
    w.pediu = []
    w.copiou = []
    Object.defineProperty(navigator, 'share', { value: async (x: ShareData) => void w.pediu.push(x), configurable: true })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void w.copiou.push(t) }, configurable: true })
  })
  const codigo = await criar(page, 'Ana')
  const convite = `${new URL(page.url()).origin}/sala?c=${codigo}`
  await tocar(page, 'Convidar')
  expect(await page.evaluate(() => (window as unknown as { pediu: ShareData[] }).pediu)).toEqual([{ url: convite, text: expect.stringContaining(codigo) }])
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await tocar(page, 'Convidar')
  await expect(page.getByRole('status').filter({ hasText: 'Convite copiado' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { copiou: string[] }).copiou)).toEqual([expect.stringContaining(convite)])
})

test('dois toques rápidos contam um só', async ({ page }) => {
  let criadas = 0
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/api/sala') && r.postDataJSON().acao === 'criar' && criadas++)
  await page.goto('/sala')
  await page.getByLabel('Seu nome').fill('Ana')
  await page.getByRole('button', { name: 'Criar uma sala' }).dblclick()
  await expect(titulo(page, 'Chame os amigos')).toBeVisible({ timeout: 15_000 })
  expect(criadas).toBe(1)
})

test('se o aparelho não guarda, joga do mesmo jeito', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
  })
  const codigo = await criar(page, 'Ana')
  await semTela(page.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(page.getByText('2 de 8')).toBeVisible()
  await tocar(page, 'Começar')
  const { certa } = await daVez(page, codigo, 0)
  await respiro(page)
  await peca(page, certa).click()
  await expect(page.getByText('1 de 2 já respondeu')).toBeVisible()
})

/** Uma sala em que a tela é de quem criou, com mais gente sem tela que responde quando o teste manda. */
async function comGente(page: Page, nomes: string[], tipo?: string) {
  const codigo = await criar(page, 'Ana Lúcia')
  const outros: Eu[] = []
  for (const [n, nome] of nomes.entries()) outros.push((await semTela(page.request, 'entrar', { codigo, nome, pano: ['trama', 'flor', 'fuso', 'tenda', 'ramo', 'roca', 'lenco'][n] })).eu)
  await expect(page.getByText(`${nomes.length + 1} de 8`)).toBeVisible()
  const todosRespondem = async (i: number) => {
    const { partida } = await olhar(page.request, codigo)
    for (const [n, e] of outros.entries()) await semTela(page.request, 'responder', { ...e, partida, i, alternativa: n % 2 })
  }
  const comecar = async () => {
    await ajustar(page, [...(tipo ? [tipo] : []), '5', '30 s'])
    await tocar(page, 'Começar')
  }
  return { codigo, todosRespondem, comecar }
}

test('tudo pelo teclado', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/sala')
  await expect(titulo(page, 'Jogar com amigos')).toBeFocused()
  await page.getByLabel('Seu nome').focus()
  await page.keyboard.type('Ana')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(titulo(page, 'Chame os amigos')).toBeFocused({ timeout: 15_000 })
  const codigo = (await page.getByRole('img', { name: /^Código da sala/ }).getAttribute('aria-label'))!.slice(16).replaceAll(' ', '')
  const { eu } = await semTela(page.request, 'entrar', { codigo, nome: 'Beto' })
  await expect(page.getByRole('button', { name: 'Começar' })).toBeEnabled()
  await page.getByRole('button', { name: 'Começar' }).press('Enter')
  await expect(titulo(page, 'Vai começar')).toBeFocused()
  const { certa } = await daVez(page, codigo, 0)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  const nomes = await pecas(page).allTextContents()
  await page.keyboard.press(String(nomes.indexOf(certa) + 1))
  await expect(escolhida(page)).toHaveText(`${certa}Sua resposta`)
  const { partida } = await olhar(page.request, codigo)
  await semTela(page.request, 'responder', { ...eu, partida, i: 0, alternativa: 0 })
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Ir agora' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Ir agora' })).toHaveAttribute('aria-disabled', 'false')
  await page.keyboard.press('Enter')
  await daVez(page, codigo, 1)
})

test('com "Reduzir animações", nada se move', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ animacoes: 'reduzir' })))
  const andando = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration) > 1).length)
  const { codigo, todosRespondem, comecar } = await comGente(page, ['Beto', 'Cida'])
  expect(await andando()).toBe(0)
  await comecar()
  const { certa } = await daVez(page, codigo, 0)
  expect(await andando()).toBe(0)
  await respiro(page)
  await peca(page, certa).click()
  await todosRespondem(0)
  await expect(resposta(page)).toBeVisible()
  expect(await andando()).toBe(0)
})

test('com a letra a 200%, nenhuma palavra quebra no meio', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 195, height: 422 })
  await page.goto('/sala')
  await palavrasInteiras(page)
  const { codigo, todosRespondem, comecar } = await comGente(page, ['Beto', 'Dona Marta'])
  await palavrasInteiras(page)
  await comecar()
  await expect(titulo(page, 'Vai começar')).toBeVisible()
  await palavrasInteiras(page)
  for (let i = 0; i < 3; i++) {
    const { certa } = await daVez(page, codigo, i)
    await palavrasInteiras(page)
    await respiro(page)
    await peca(page, certa).click()
    await palavrasInteiras(page)
    await todosRespondem(i)
    await expect(resposta(page)).toBeVisible()
    await page.waitForTimeout(900)
    await palavrasInteiras(page)
    await tocar(page, 'Ir agora')
  }
})

for (const tema of ['claro', 'escuro']) {
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(150_000)
    await page.addInitScript((tema) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema })), tema)
    // No meio de uma transição, a cor medida é a de passagem.
    const parada = () => page.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity))
    const conferir = async (onde: string) => {
      await page.waitForTimeout(300)
      await expect.poll(parada, onde).toBe(true)
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations, onde).toEqual([])
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [1280, 800],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await semSobraDeLado(page)
        const baixos = await page.locator('main :is(a, button, input)').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent))
        expect(baixos, `${onde} em ${width}`).toEqual([])
      }
    }
    await page.goto('/sala')
    await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeVisible()
    await conferir('entrada')
    await tocar(page, 'Entrar com um código')
      await tocar(page, 'Entrar na sala')
    await expect(page.getByRole('alert').filter({ hasText: 'Escreva um nome' })).toBeVisible()
    await conferir('sem nome')

    const { codigo, todosRespondem, comecar } = await comGente(page, ['Beto', 'Cida', 'Davi', 'Ester', 'Francisco José', 'Gabi', 'Heitor'])
    await conferir('espera')
    await comecar()
    for (let i = 0; i < 5; i++) {
      const { certa } = await daVez(page, codigo, i)
      if (i < 2) await conferir(`pergunta ${i}`)
      else await respiro(page)
      await peca(page, certa).click()
      if (i === 0) await conferir('respondida')
      await todosRespondem(i)
      await expect(resposta(page)).toBeVisible()
      if (i < 2) await conferir(`resposta ${i}`)
      // A partida segue sozinha se a conferência demorar mais que a pausa.
      const agora = page.getByRole('button', { name: /^(Ir|Ver) agora$/ })
      await agora.click({ timeout: 3000 }).catch(() => {})
    }
    await expect(page.getByRole('heading', { name: 'O que caiu nesta partida' })).toBeVisible({ timeout: 15_000 })
    await conferir('fim')
    await tocar(page, 'Mudar')
    await expect(page.getByRole('dialog', { name: 'Como vai ser a partida' })).toBeVisible()
    await conferir('ajustes')
  })
}
