import { expect, test, type Page } from '@playwright/test'

/** A letra do navegador a 200% e a 150%: para a página, é como uma tela com a metade ou dois terços da largura. */
const TELAS = [
  [160, 284], // 320 a 200%
  [195, 422], // 390 a 200%
  [240, 426], // 360 a 150%
  [260, 562], // 390 a 150%
  [312, 675], // 390 a 125%
] as const
const AGORA = new Date('2026-12-24T09:00:00-03:00')
const HOJE = Date.UTC(2026, 11, 24) / 86_400_000
const em = AGORA.getTime() - 1_000_000
const MEUS: Record<string, object[]> = {
  leituras: ['GEN.1', 'MAT.1', 'JHN.3'].map((cap) => ({ cap, em })),
  dias: [0, 1, 2].map((n) => ({ dia: HOJE - n, em })),
  posicoes: [{ livro: 'PSA', c: 23, v: 2, em }, { livro: 'LAM', c: 3, v: 2, em: em - 1 }],
  marcacoes: [{ ref: '1TH.5.16', cor: 'amarelo', em }, { ref: 'JHN.3.16', cor: 'verde', em }],
  favoritos: [{ ref: 'JHN.3.16', em }],
  notas: [...Array.from({ length: 10 }, (_, i) => `LAM.3.${i + 22}`), '1TH.5.16'].map((ref) => ({ ref, texto: 'Uma ideia minha', em })),
  respostas: ['personagens', 'parabolas', 'vida-de-jesus'].flatMap((tema) => Array.from({ length: 12 }, (_, i) => ({ id: `${tema}-${i}`, em: em + i, tema, nivel: 'medio', certa: i > 2 }))),
}

/** Palavras que se partem no meio, saem da tela ou saem do botão em que estão. No texto bíblico, as compridas podem levar hífen. */
const partidas = (page: Page, onde = 'main, nav') =>
  page.evaluate((onde) => {
    const ruins = new Set<string>()
    for (const raiz of document.querySelectorAll(onde)) {
      const passo = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT)
      for (let n = passo.nextNode(); n; n = passo.nextNode()) {
        const dono = n.parentElement!
        // Os nomes do menu que viram só ícone continuam na página, para o leitor de tela.
        if (dono.closest('.so') || getComputedStyle(dono).clipPath !== 'none' || !dono.checkVisibility({ visibilityProperty: true })) continue
        const caixa = dono.closest('a, button')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
        for (const m of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
          const r = document.createRange()
          r.setStart(n, m.index)
          r.setEnd(n, m.index + m[0].length)
          const l = [...r.getClientRects()].filter((x) => x.width)
          const comHifen = m[0].length > 11 && getComputedStyle(dono).hyphens === 'auto'
          if ((!comHifen && new Set(l.map((x) => Math.round(x.top))).size > 1) || l.some((x) => x.left < caixa.left - 1 || x.right > Math.min(caixa.right, innerWidth) + 1)) ruins.add(m[0])
        }
      }
    }
    return [...ruins]
  }, onde)

async function conferir(page: Page, largura: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(largura)
  expect(await partidas(page)).toEqual([])
}

async function abrir(page: Page, rota: string, pronta: string, dados?: typeof MEUS) {
  if (dados) {
    await page.goto('/voce')
    await expect(page.getByRole('region', { name: 'Medalhas' })).toBeVisible({ timeout: 25_000 })
    await page.evaluate(async (dados) => {
      const r = indexedDB.open('graoagrao')
      await new Promise((ok) => (r.onsuccess = ok))
      const t = r.result.transaction(Object.keys(dados), 'readwrite')
      for (const [k, lista] of Object.entries(dados)) for (const x of lista) t.objectStore(k).put(x)
      await new Promise((ok) => (t.oncomplete = ok))
      r.result.close()
      localStorage.removeItem('graoagrao.medalhas')
    }, dados)
    // A tela Você ainda pode anotar as medalhas depois disso. Fora do app, ninguém mais anota.
    await page.goto('/manifest.webmanifest')
    await page.evaluate(() => localStorage.removeItem('graoagrao.medalhas'))
  }
  await page.goto(rota)
  await expect(page.getByText(pronta).first()).toBeVisible({ timeout: 25_000 })
}

for (const [width, height] of TELAS)
  test.describe(`tela de ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(AGORA)
      await page.emulateMedia({ reducedMotion: 'reduce' })
    })

    for (const [nome, rota, pronta, dados] of [
      ['Início de quem chega', '/', 'Por onde começar'],
      ['Início', '/', 'Continuar no Salmo 23', MEUS],
      ['Você de quem chega', '/voce', 'Seu tecido começa aqui'],
      ['Você', '/voce', 'Acertos por tema', MEUS],
      ['Ajustes', '/ajustes', 'Ainda não há backup deste aparelho.', MEUS],
      ['Guardados sem nada', '/guardados', 'Suas marcações ficam aqui'],
      ['Guardados', '/guardados', 'Tessalonicenses 5:16', MEUS],
      ['Caderno', '/guardados?ver=anotacoes&ordem=biblia', 'Lamentações 3:22', MEUS],
      ['Jogar', '/jogar', 'Versículo embaralhado'],
      ['Planos', '/planos', 'Bíblia em 1 ano'],
      ['Compartilhar', '/compartilhar?ref=JHN.3.16', 'Novelo'],
      ['página que não existe', '/quizz', 'Esta página não existe'],
    ] as const)
      test(`${nome}: nada sai do lado, e nenhuma palavra se parte no meio`, async ({ page }) => {
        await abrir(page, rota, pronta, dados)
        // O texto do versículo chega depois.
        if (rota === '/') await expect(page.getByRole('blockquote')).toBeVisible()
        if (rota === '/guardados' && dados) await expect(page.getByRole('blockquote').first()).toContainText(/\w/)
        await conferir(page, width)
      })

    test('o menu diz o nome de cada tela, e os nomes não se encostam', async ({ page }) => {
      await abrir(page, '/jogar', 'Quiz')
      const menu = page.getByRole('navigation', { name: 'Principal' })
      for (const nome of ['Início', 'Trilha', 'Bíblia', 'Jogar', 'Você']) await expect(menu.getByRole('link', { name: nome, exact: true })).toBeVisible()
      const nomes = await menu.getByRole('link').evaluateAll((l) =>
        l.flatMap((a) => {
          const texto = document.createRange()
          texto.selectNodeContents(a.lastChild!)
          const r = texto.getBoundingClientRect()
          return a.lastElementChild && getComputedStyle(a.lastElementChild).clipPath !== 'none' ? [] : [[r.left, r.right]]
        }),
      )
      for (let i = 1; i < nomes.length; i++) expect(nomes[i][0] - nomes[i - 1][1]).toBeGreaterThanOrEqual(3)
    })

    test('no fim do capítulo, o botão fica inteiro na tela e não encosta no texto', async ({ page }) => {
      const planos = [{ id: 'salmos30', inicio: HOJE, depois: [], em }]
      await abrir(page, '/ler?l=PSA&c=117', 'Marcar como não lido', { planos, leituras: [{ cap: 'PSA.117', em: em - 7 * 86_400_000 }] })
      for (const [texto, nome] of [['Capítulo lido', 'Marcar como não lido'], ['Capítulo lido e marcado no plano', 'Desfazer']]) {
        const dito = page.getByText(texto, { exact: true })
        await expect(async () => {
          await page.getByRole('button', { name: nome }).scrollIntoViewIfNeeded()
          await expect(dito).toBeVisible({ timeout: 500 })
        }).toPass({ timeout: 25_000 })
        const [a, b] = [await dito.evaluate((e) => {
          const r = document.createRange()
          r.selectNodeContents(e)
          return r.getBoundingClientRect().toJSON() as DOMRect
        }), (await page.getByRole('button', { name: nome }).boundingBox())!]
        expect(b.x + b.width, nome).toBeLessThanOrEqual(width)
        expect(b.x >= a.right || b.y >= a.bottom, nome).toBe(true)
        // Chegar ao fim relê o capítulo para o plano.
        if (nome !== 'Desfazer') await page.clock.setSystemTime(+AGORA + 60_000)
      }
    })

    test('no Início, os botões do versículo do dia têm tamanho de botão', async ({ page }) => {
      await abrir(page, '/', 'Por onde começar')
      const dia = page.getByRole('region', { name: 'Versículo do dia' })
      const comecar = (await dia.getByRole('link', { name: 'Ler, pensar e orar' }).boundingBox())!
      expect(comecar.width).toBeGreaterThanOrEqual(120)
      // Duas linhas, com "uns 3 minutos" embaixo.
      expect(comecar.height).toBeLessThanOrEqual(90)
      expect((await dia.getByRole('link', { name: 'Ler na Bíblia' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    })

    for (const quantas of ['uma', 'várias'])
      test(`o aviso de medalha nova, com ${quantas}, cabe em menos da metade da tela`, async ({ page }) => {
        // A de nome mais comprido.
        const uma = { leituras: ['MAT', 'MRK', 'LUK', 'JHN'].flatMap((l, i) => Array.from({ length: [28, 16, 24, 21][i] }, (_, c) => ({ cap: `${l}.${c + 1}`, em }))) }
        await abrir(page, '/', quantas === 'uma' ? 'Escolha um livro para começar' : 'Continuar no Salmo 23', quantas === 'uma' ? uma : MEUS)
        if (quantas === 'uma') {
          // Com o nível já anotado, o aviso dele não entra na frente: ele tem os próprios testes, em niveis.spec.ts.
          await expect.poll(() => page.evaluate(() => localStorage.getItem('graoagrao.nivel'))).toBe('4')
          await page.evaluate(() => localStorage.setItem('graoagrao.medalhas', 'primeiro-fio,novelo,primeiro-livro'))
          await page.reload()
        }
        const aviso = page.locator('[aria-live="polite"]').filter({ hasText: /Medalha nova|medalhas novas/ })
        await expect(aviso).toContainText(quantas === 'uma' ? 'Os quatro evangelhos' : 'medalhas novas', { timeout: 15_000 })
        expect(await partidas(page, '[aria-live="polite"]')).toEqual([])
        expect((await aviso.boundingBox())!.height).toBeLessThan(height / 2)
        await expect(aviso.getByRole('link', { name: 'Ver' })).toBeInViewport({ ratio: 1 })
      })
  })

test('em Compartilhar, os nomes dos fundos ficam inteiros em qualquer largura', async ({ page }) => {
  await abrir(page, '/compartilhar?ref=JHN.3.16', 'Novelo')
  // O escolhido fica em negrito, que é mais largo.
  await page.getByRole('radio', { name: 'Novelo' }).check()
  for (let width = 250; width <= 290; width += 2) {
    await page.setViewportSize({ width, height: 562 })
    expect(await partidas(page), `${width}`).toEqual([])
  }
})

test('Você: Guardados e Ajustes já aparecem no lugar deles', async ({ page }) => {
  await page.clock.setFixedTime(AGORA)
  await page.addInitScript(() => {
    const w = window as unknown as { lugares: number[] }
    w.lugares = []
    const olhar = () => {
      const e = document.querySelector('main a[href^="/guardados"]')
      const y = e?.checkVisibility({ visibilityProperty: true }) && Math.round(e.getBoundingClientRect().top + scrollY)
      if (y && y !== w.lugares.at(-1)) w.lugares.push(y)
      requestAnimationFrame(olhar)
    }
    olhar()
  })
  await abrir(page, '/voce', 'Acertos por tema', MEUS)
  await expect(page.getByRole('link', { name: /^Guardados/ })).toBeVisible()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => (window as unknown as { lugares: number[] }).lugares)).toHaveLength(1)
})
