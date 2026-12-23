import { expect, test, type Page } from '@playwright/test'
import { formatar } from '../../src/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { BASE } from '../../src/nucleo/versoes'
import { desligar, desligarTodos, ligar } from './servidor'

/**
 * Em 22/12/2026, no endereço público, tocar em um versículo abria a leitura sem o ?l=JHN&c=3&v=16.
 * Aqui cada caminho de cada tela é seguido e desfeito: o endereço chega inteiro, e a tela mostra o que ele pede.
 */
test.use({ serviceWorkers: 'allow' })
test.afterEach(async () => void (await desligarTodos()))

const DADOS = {
  marcacoes: [
    { ref: 'JHN.15.5', cor: 'amarelo', em: 60 },
    { ref: 'GEN.1.1', cor: 'azul', em: 30 },
  ],
  favoritos: [{ ref: 'PSA.23.1', em: 20 }],
  notas: [
    { ref: 'JHN.15.5-7', texto: 'Conversar sobre isto no grupo.', em: 10 },
    { ref: 'ROM.8', texto: 'Ler de novo o capítulo.', em: 5 },
  ],
  posicoes: [{ livro: 'MRK', c: 4, v: 26, em: 70 }],
  planos: [{ id: 'salmos30', inicio: Math.floor(Date.now() / 86_400_000) - 1, depois: [], em: 80 }],
}

const TELAS = [
  '/',
  '/biblia',
  '/biblia?l=JHN&c=3',
  '/biblia?q=videira+verdadeira',
  '/guardados',
  '/guardados?ver=favoritos',
  '/guardados?ver=anotacoes&ordem=biblia',
  '/guardados?ver=marcacoes&cor=azul',
  '/guardados?ver=de-cor',
  '/jogar',
  '/quiz',
  '/quiz?modo=dia',
  '/quem-sou-eu',
  '/complete',
  '/linha-do-tempo',
  '/embaralhado',
  '/de-cor',
  '/de-cor?ref=PSA.23.1',
  '/ordem-dos-livros',
  '/memoria',
  '/caca-palavras',
  '/grupo',
  '/trilha',
  '/licao?l=comeco-1-luz',
  '/sala',
  '/verdadeiro-ou-falso',
  '/quem-disse',
  '/palavra-do-dia',
  '/cruzadinha',
  '/grupos-de-quatro',
  '/planos',
  '/fio',
  '/rever',
  '/voce',
  '/ajustes',
  '/sobre',
  '/ler?l=JHN&c=15&v=5',
  '/ler?l=JHN&c=15&v=5-7',
  '/ler?l=JHN&c=15&v=5-7,9&de=planos',
  '/ler',
  '/compartilhar',
]

const semear = (page: Page) =>
  page.evaluate(
    (dados) =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction(Object.keys(dados), 'readwrite')
          for (const [k, lista] of Object.entries(dados)) for (const x of lista) t.objectStore(k).put(x)
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
          t.onerror = () => falha(t.error)
        }
      }),
    DADOS as Record<string, object[]>,
  )

/** Com o app e os 66 livros no aparelho, e alguma coisa guardada para haver links. */
async function preparar(page: Page, site: string) {
  await page.goto(site)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 20_000 }).toBe(true)
  await expect
    .poll(
      () =>
        page.evaluate(async (comeco) => {
          const nome = (await caches.keys()).find((n) => n.startsWith(comeco))
          return nome ? (await (await caches.open(nome)).keys()).length : 0
        }, `biblia-${BASE}-`),
      { timeout: 30_000 },
    )
    .toBe(66)
  await semear(page)
}

/** A tela mostra o que o endereço pede, e não só a parte antes do ponto de interrogação. Quem volta à leitura fica onde estava, que pode ser longe do versículo pedido. */
async function conferirTela(page: Page, endereco: string, voltando = false) {
  const u = new URL(endereco, 'http://x')
  const q = u.searchParams
  await expect(page.getByRole('heading', { level: 1 }).first(), endereco).toBeVisible()
  if (u.pathname === '/ler' && q.get('l')) {
    await expect(page.getByRole('heading', { level: 1 }), endereco).toContainText(formatar({ l: q.get('l')!, c: Number(q.get('c')) }))
    // De um trecho, como v=5-7, vale o primeiro.
    const verso = page.locator(`main [data-v="${parseInt(q.get('v') ?? '1')}"]`)
    await (voltando ? expect(verso, endereco).toBeAttached() : expect(verso, endereco).toBeInViewport())
  }
  if (u.pathname === '/guardados') await expect(page.getByRole('navigation', { name: 'Listas' }).locator('[aria-current]'), endereco).toHaveAttribute('href', new RegExp(`ver=${q.get('ver') ?? 'marcacoes'}`))
  if (u.pathname === '/compartilhar' && q.get('ref')) await expect(page.getByRole('img', { name: new RegExp(nomeTrecho(lerTrecho(q.get('ref')!)!)) }), endereco).toBeVisible()
  // O pedido do desafio sai do endereço assim que ele começa.
  if (q.get('modo') === 'dia') await expect(page.getByRole('img', { name: 'respondidas' }), endereco).toHaveAccessibleName(/ de 5 respondidas/)
  if (u.pathname === '/biblia' && q.get('q')) await expect(page.getByRole('searchbox'), endereco).toHaveValue(q.get('q')!)
  if (u.pathname === '/biblia' && q.get('l')) await expect(page.locator('[data-titulo]').first(), endereco).toContainText(formatar({ l: q.get('l')! }))
}

/** Um link de cada jeito: mesmo caminho com os mesmos parâmetros é o mesmo jeito. Espera a tela terminar de se montar. */
async function linksDaTela(page: Page) {
  const ler = () => page.locator('a[href^="/"]:visible').evaluateAll((l) => l.map((a) => a.getAttribute('href')!))
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 })
  let todos = await ler()
  await expect
    .poll(async () => {
      const antes = todos.join()
      todos = await ler()
      return todos.length > 0 && todos.join() === antes
    }, { intervals: [150] })
    .toBe(true)
  const jeitos = new Map<string, string>()
  for (const h of todos) {
    const u = new URL(h, 'http://x')
    const jeito = `${u.pathname}?${[...u.searchParams.keys()]}`
    if (!jeitos.has(jeito)) jeitos.set(jeito, h)
  }
  return [...jeitos.values()]
}

for (const { quando, outra, semInternet, porta } of [
  { quando: 'com internet', porta: 4311 },
  { quando: 'sem internet', semInternet: true, porta: 4312 },
  { quando: 'com as telas de outra publicação', outra: '1', porta: 4313 },
])
  test(`todo link leva ao endereço inteiro, e voltar traz a tela de antes, ${quando}`, async ({ page }) => {
    test.setTimeout(240_000)
    const site = `http://localhost:${porta}`
    const servidor = await ligar(porta, '', outra)
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(`${page.url()}: ${e}`))
    await preparar(page, site)
    if (semInternet) await desligar(servidor)
    let cargas = 0
    page.on('load', () => cargas++)

    let seguidos = 0
    for (const tela of TELAS) {
      await page.goto(site + tela)
      await conferirTela(page, tela)
      for (const href of await linksDaTela(page)) {
        // As abas do menu, iguais em toda tela, só são seguidas nas primeiras.
        if (seguidos > 40 && ['/', '/trilha', '/biblia', '/jogar', '/voce'].includes(href) && tela !== '/jogar') continue
        // O Sair do treino volta no histórico para a tela de antes, que aqui é a última que o teste abriu. de-cor.spec.ts confere esse caminho.
        if (tela.startsWith('/de-cor?') && href === '/de-cor') continue
        const antes = page.url()
        cargas = 0
        const link = page.locator(`a[href="${href}"]:visible`).first()
        // Da lista de anotações para o texto do mesmo capítulo, a página só rola: o endereço fica o de antes.
        let daqui = false
        // Com as telas de outra publicação, a página recarrega ao voltar, e a leitura do link pode cair no meio.
        await expect(async () => {
          daqui = await link.evaluate((a: HTMLAnchorElement) => a.closest('[data-anotacoes]') !== null && a.pathname === location.pathname)
        }).toPass({ timeout: 15_000 })
        await link.click()
        await expect(page, `${tela} para ${href}`).toHaveURL(daqui ? antes : href === '/quiz?modo=dia' ? /\/quiz(\?modo=dia)?$/ : site + href)
        await conferirTela(page, href)
        // Na mesma publicação, trocar de tela não recarrega o app.
        if (!outra) expect(cargas, `${tela} para ${href}`).toBe(0)
        seguidos++
        if (page.url() === antes) continue
        await page.goBack()
        await expect(page, `voltar de ${href}`).toHaveURL(antes)
        await conferirTela(page, tela, true)
      }
    }
    expect(seguidos).toBeGreaterThan(60)
    expect(erros).toEqual([])
  })

/* ---------- os botões de voltar do app ---------- */

// O Safari só conta por onde a pessoa passou a partir do 26.2. No app instalado do iPhone não há o voltar do navegador.
test('em um celular lento, o versículo do dia não oferece botão que ainda não sabe aonde ir', async ({ page }) => {
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await page.goto('/', { waitUntil: 'commit' })
  const vistos = new Set<string>()
  await expect
    .poll(
      async () => {
        const agora = await page
          .evaluate(() => [...document.querySelectorAll('section[aria-labelledby="dia"] a')].filter((a) => a.checkVisibility({ visibilityProperty: true })).map((a) => a.getAttribute('href')!))
          .catch(() => [])
        for (const a of agora) vistos.add(a)
        return agora.length
      },
      { intervals: [20], timeout: 20_000 },
    )
    .toBe(3)
  for (const v of vistos) expect(v).toMatch(/^\/(ler\?l=\w+&c=\d+&v=\d+|compartilhar\?ref=[\w.]+&de=inicio|fio)$/)
})

for (const { onde, semHistoria, porta } of [
  { onde: 'no navegador', porta: 4314 },
  { onde: 'em um iPhone sem a API de navegação', semHistoria: true, porta: 4315 },
])
  test(`Voltar leva para a tela de onde a pessoa veio, ${onde}`, async ({ page }) => {
    test.setTimeout(90_000)
    const site = `http://localhost:${porta}`
    await ligar(porta)
    if (semHistoria) await page.addInitScript(() => Object.defineProperty(window, 'navigation', { value: undefined }))
    await preparar(page, site)
    const voltar = page.getByRole('main').getByRole('button', { name: 'Voltar', exact: true })
    const proximo = page.getByRole('navigation', { name: 'Outros capítulos' }).getByRole('link').first()
    const achado = page.getByRole('list', { name: 'Versículos achados' }).getByRole('link').first()

    for (const [tela, link] of [
      ['/', page.getByRole('link', { name: 'Ler na Bíblia' }).first()],
      ['/biblia?q=videira+verdadeira', achado],
      ['/guardados?ver=anotacoes&ordem=biblia', page.locator('main li[data-item] a').first()],
    ] as const) {
      await page.goto(site + tela)
      await link.click()
      await expect(page).toHaveURL(/\/ler\?l=/)
      // Passar por outros capítulos não muda para onde se volta.
      await proximo.click()
      await proximo.click()
      await voltar.click()
      await expect(page, tela).toHaveURL(site + tela)
      await conferirTela(page, tela, true)
      // Ir de novo, compartilhar, voltar para o versículo e sair.
      await link.click()
      await expect(page.locator('main [data-v]').first()).toBeVisible()
      const lendo = page.url()
      await page.locator('main [data-v] [data-numero]').nth(2).click()
      await page.getByRole('button', { name: 'Compartilhar' }).click()
      await expect(page).toHaveURL(/\/compartilhar\?ref=/)
      await voltar.click()
      await expect(page, tela).toHaveURL(lendo)
      await voltar.click()
      await expect(page, tela).toHaveURL(site + tela)
    }

    // Do jogo e do plano, o botão da base volta para a mesma partida.
    await page.goto(site + '/quiz?modo=dia')
    await expect(page.getByRole('group', { name: 'Alternativas' }).getByRole('button')).toHaveCount(4)
    const pergunta = await page.getByRole('heading', { level: 1 }).innerText()
    // O jogo ignora toques por um instante, para o toque duplo não responder.
    await page.waitForTimeout(420)
    await page.getByRole('group', { name: 'Alternativas' }).getByRole('button').first().click()
    await page.waitForTimeout(420)
    await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
    await expect(page).toHaveURL(/&de=quiz$/)
    await proximo.click()
    const passos = await page.evaluate(() => history.length)
    await page.getByRole('button', { name: 'Voltar ao quiz' }).click()
    await expect(page).toHaveURL(site + '/quiz')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(pergunta)
    await expect(page.getByRole('group', { name: 'Resposta' })).toBeVisible()
    expect(await page.evaluate(() => history.length)).toBe(passos)

    // Quem abriu direto na leitura não tem para onde voltar: vai aos capítulos do livro, e dali não fica preso.
    await page.goto(site + '/sobre')
    await page.goto(site + '/ler?l=JHN&c=3&v=16')
    await voltar.click()
    await expect(page).toHaveURL(semHistoria ? site + '/biblia?l=JHN' : site + '/sobre')
    if (!semHistoria) return
    await page.goBack()
    await expect(page).toHaveURL(site + '/ler?l=JHN&c=3&v=16')
    await voltar.click()
    await expect(page).toHaveURL(site + '/biblia?l=JHN')
  })
