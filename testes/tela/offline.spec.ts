import { expect, test } from '@playwright/test'
import { desligar, desligarTodos, ligar } from './servidor'
import { versiculo } from './texto'

test.use({ serviceWorkers: 'allow' })
test.afterEach(async () => void (await desligarTodos()))

test('com o servidor desligado, o app abre e a Bíblia inteira está no aparelho', async ({ page }) => {
  const porta = 4301
  const servidor = await ligar(porta)
  const site = `http://localhost:${porta}`
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(String(e)))

  await page.goto(site)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const nome = (await caches.keys()).find((n) => n.startsWith('biblia-blivre-'))
          return nome ? (await (await caches.open(nome)).keys()).length : 0
        }),
      { timeout: 20_000 },
    )
    .toBe(66)

  await desligar(servidor)
  await expect(fetch(site)).rejects.toThrow()

  // recarregar, seguir um link e abrir endereços direto, com parâmetros
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await page.getByRole('link', { name: 'Bíblia', exact: true }).click()
  await expect(page).toHaveURL(`${site}/biblia`)
  for (const [l, c, v] of [
    ['GEN', 1, 1],
    ['PSA', 119, 105],
    ['JHN', 3, 16],
    ['REV', 22, 21],
  ] as const) {
    await page.goto(`${site}/ler?l=${l}&c=${c}`)
    await expect(page.locator('main')).toContainText(versiculo(l, c, v))
  }
  // a busca usa um arquivo à parte, que também precisa estar guardado
  await page.goto(`${site}/biblia?q=videira+verdadeira`)
  await expect(page.getByRole('list', { name: 'Versículos achados' })).toContainText('João 15:1')
  for (const rota of ['/guardados', '/guardados?ver=anotacoes', '/voce', '/ajustes', '/sobre']) {
    await page.goto(site + rota)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  // O endereço antigo de uma parte de Você ainda leva a ela, em Ajustes.
  await page.goto(`${site}/voce#backup`)
  await expect(page).toHaveURL(/\/ajustes\?ver=backup#backup$/)
  await expect(page.getByRole('heading', { name: 'Backup' })).toBeInViewport()
  expect(erros).toEqual([])
})

test('versão nova avisa, espera a pessoa e só troca com o toque', async ({ page }) => {
  const porta = 4302
  const site = `http://localhost:${porta}`
  let servidor = await ligar(porta)
  await page.goto(site)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await expect(page.getByText('Nova versão disponível')).toHaveCount(0)

  await desligar(servidor)
  servidor = await ligar(porta, 'versao-2')
  let recargas = 0
  page.on('load', () => recargas++)
  await page.reload()
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 })
  // outro aviso passa na frente, e o da versão nova volta depois
  await page.getByRole('button', { name: 'Favoritar' }).first().click()
  await expect(page.getByText('Guardado nos favoritos')).toBeVisible()
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 10_000 })
  expect(recargas).toBe(1)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(() => recargas).toBe(2)
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull()
  await desligar(servidor)
})

test('na primeira visita, sem abrir a página de novo, Atualizar também traz a versão nova', async ({ page }) => {
  const porta = 4303
  let cargas = 0
  page.on('load', () => cargas++)
  let servidor = await ligar(porta)
  await page.goto(`http://localhost:${porta}`)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true)
  // A primeira instalação não mexe na página.
  expect(cargas).toBe(1)

  await desligar(servidor)
  servidor = await ligar(porta, 'versao-2')
  // Quem deixou o app aberto volta para ele.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 })
  expect(cargas).toBe(1)
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(() => cargas).toBe(2)
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await expect(page.getByText('Nova versão disponível')).toHaveCount(0)
})

// Foi o defeito do endereço público em 22/12/2026: tocar em um versículo abria "Qual livro você quer ler?".
for (const [quando, outra] of [
  ['com o app guardado no aparelho', ''],
  ['quando as telas guardadas são de outra publicação', '1'],
])
  test(`tocar em um versículo leva até ele, ${quando}`, async ({ page }) => {
    const porta = outra ? 4305 : 4304
    const site = `http://localhost:${porta}`
    const servidor = await ligar(porta, '', outra)
    await page.goto(site)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true)
    let cargas = 0
    page.on('load', () => cargas++)
    for (const [tela, link] of [
      ['/', page.getByRole('link', { name: 'Ler na Bíblia' }).first()],
      ['/', page.getByRole('link', { name: /^Ler a Bíblia aos poucos/ })],
      ['/biblia?q=videira+verdadeira', page.getByRole('list', { name: 'Versículos achados' }).getByRole('link').first()],
    ] as const) {
      await page.goto(site + tela)
      const destino = await link.getAttribute('href')
      expect(destino).toMatch(/^\/ler\?l=/)
      cargas = 0
      await link.click()
      await expect(page).toHaveURL(site + destino)
      await expect(page.locator('main [data-v]').first()).toBeVisible()
      // Na mesma publicação, trocar de tela não recarrega o app.
      if (!outra) expect(cargas).toBe(0)
    }
    await desligar(servidor)
  })

test('texto corrigido da Bíblia: o de antes vale até o novo chegar inteiro, e o que a pessoa guardou fica', async ({ page }) => {
  test.setTimeout(60_000)
  const porta = 4306
  const site = `http://localhost:${porta}`
  const servidor = await ligar(porta)
  const livros = () =>
    page.evaluate(async () => {
      const s: Record<string, number> = {}
      for (const n of await caches.keys()) if (n.startsWith('biblia-blivre-')) s[n.slice(14)] = (await (await caches.open(n)).keys()).length
      return s
    })
  await page.goto(site)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await expect.poll(async () => Object.values(await livros()), { timeout: 30_000 }).toEqual([66])
  const [versao] = Object.keys(await livros())
  await page.goto(`${site}/ler?l=JHN&c=3&v=16`)
  await page.getByRole('button', { name: 'Versículo 16', exact: true }).click()
  await page.getByRole('button', { name: 'Amarelo' }).click()
  await expect(page.locator('[data-v="16"][data-cor="amarelo"]')).toBeVisible()

  // O aparelho como fica logo depois de atualizar o app: só os livros da versão anterior, e a internet cai. Cai antes, para o app não começar a baixar os novos no meio da troca.
  await desligar(servidor)
  await page.evaluate(async (versao) => {
    const novo = await caches.open(`biblia-blivre-${versao}`)
    const velho = await caches.open('biblia-blivre-anterior')
    for (const k of await novo.keys()) {
      const texto = await (await novo.match(k))!.text()
      await velho.put(k.url.replace(versao, 'anterior'), new Response(k.url.endsWith('/JHN.json') ? texto.replaceAll('amou', 'AMOU') : texto))
    }
    await caches.delete(`biblia-blivre-${versao}`)
  }, versao)
  // O navegador também guarda por conta própria o que baixou agora há pouco. Um texto novo de verdade não estaria lá.
  await (await page.context().newCDPSession(page)).send('Network.clearBrowserCache')
  await page.goto(`${site}/ler?l=JHN&c=3&v=16`)
  await expect(page.locator('[data-v="16"]')).toContainText('AMOU')
  await expect(page.locator('[data-v="16"]')).toHaveAttribute('data-cor', 'amarelo')
  // Nada de dizer que a pessoa ficou sem a Bíblia.
  for (const tela of ['/', '/ajustes']) {
    await page.goto(site + tela)
    await expect(page.getByText(/^Chegou uma versão corrigida do texto da Bíblia: 0 de 66 livros\. A de antes continua aqui/)).toBeVisible()
  }
  expect(await livros()).toMatchObject({ anterior: 66 })

  await ligar(porta)
  await page.evaluate(() => dispatchEvent(new Event('online')))
  await expect.poll(livros, { timeout: 30_000 }).toEqual({ [versao]: 66 })
  await expect(page.getByText('Pronto para usar sem internet')).toBeVisible()
  await page.goto(`${site}/ler?l=JHN&c=3&v=16`)
  await expect(page.locator('[data-v="16"]')).toContainText(versiculo('JHN', 3, 16))
  await expect(page.locator('[data-v="16"]')).toHaveAttribute('data-cor', 'amarelo')
})

test('com o servidor desligado, a versão que a pessoa escolheu também abre, busca e compara', async ({ page }) => {
  test.setTimeout(90_000)
  const porta = 4307
  const site = `http://localhost:${porta}`
  const servidor = await ligar(porta)
  await page.addInitScript(() => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', '{"versao":"onbv"}'))
  await page.goto(`${site}/ajustes`)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  const linha = page.getByRole('region', { name: 'Versões da Bíblia' }).getByRole('listitem')
  await expect(linha.filter({ hasText: 'Nova Bíblia Viva' })).toContainText('No aparelho', { timeout: 40_000 })
  await expect(page.getByText('Pronto para usar sem internet')).toBeVisible({ timeout: 20_000 })
  await desligar(servidor)

  await page.goto(`${site}/ler?l=JHN&c=3&v=16`)
  await expect(page.locator('[data-v="16"]')).toContainText(versiculo('JHN', 3, 16, 'onbv'))
  await page.getByRole('button', { name: 'Versículo 16', exact: true }).click()
  await page.getByRole('button', { name: 'Comparar versões' }).click()
  const comparar = page.getByRole('dialog', { name: 'João 3:16' })
  await expect(comparar).toContainText(versiculo('JHN', 3, 16))
  await expect(comparar).toContainText('Este livro ainda não está no aparelho nesta versão, e a internet não respondeu.')
  await page.keyboard.press('Escape')

  // a que não está no aparelho não troca, e a tela diz por quê
  await page.getByRole('button', { name: 'Versão: ONBV Nova Bíblia Viva' }).click()
  const folha = page.getByRole('dialog', { name: 'Versão da Bíblia' })
  await expect(folha.getByText('Está no aparelho, abre sem internet')).toHaveCount(2)
  await folha.getByRole('button', { name: 'Bíblia Portuguesa Mundial' }).click()
  await expect(folha.getByText(/^Não deu para abrir a Bíblia Portuguesa Mundial agora|^A Bíblia Portuguesa Mundial ainda não está neste aparelho/)).toBeVisible()
  await folha.getByRole('button', { name: 'Bíblia Livre' }).click()
  await expect(page.locator('[data-v="16"]')).toContainText(versiculo('JHN', 3, 16))

  await page.getByRole('button', { name: 'Versão: BLIVRE Bíblia Livre' }).click()
  await folha.getByRole('button', { name: 'Biblica® Open Nova Bíblia Viva 2007' }).click()
  await page.goto(`${site}/biblia?q=${encodeURIComponent('"' + versiculo('JHN', 3, 16, 'onbv').split(' ').slice(0, 5).join(' ') + '"')}`)
  await expect(page.getByRole('list', { name: 'Versículos achados' })).toContainText('João 3:16')
})
