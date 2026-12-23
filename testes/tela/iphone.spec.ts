import { expect, test, type Page } from '@playwright/test'

/** O que só dá defeito no iPhone, imitado aqui: câmera e barra da tela, teclado que cobre a página, zoom ao tocar em um campo. */
const TELAS = [
  '/',
  '/biblia',
  '/biblia?q=videira',
  '/ler?l=JHN&c=3&v=16',
  '/ler?l=JHN&c=3&v=16&de=quiz',
  '/guardados',
  '/guardados?ver=anotacoes',
  '/compartilhar?ref=JHN.3.16',
  '/jogar',
  '/quiz',
  '/quem-sou-eu',
  '/complete',
  '/linha-do-tempo',
  '/ordem-dos-livros',
  '/embaralhado',
  '/de-cor',
  '/de-cor?ref=PSA.23.1',
  '/caca-palavras',
  '/memoria',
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
  '/rever',
  '/voce',
  '/ajustes',
  '/fio',
  '/sobre',
]

async function areaSegura(page: Page, insets: Record<string, number>) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: Object.fromEntries(Object.entries(insets).flatMap(([k, v]) => [[k, v], [`${k}Max`, v]])) })
}

async function abrir(page: Page, tela: string) {
  await page.goto(tela)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  if (tela.includes('q=')) await expect(page.getByRole('list', { name: 'Versículos achados' })).toBeVisible({ timeout: 30_000 })
  if (tela.startsWith('/ler')) await expect(page.locator('main [data-v="16"]')).toBeInViewport()
  await page.waitForTimeout(400)
}

/** Textos e botões à vista que encostam nas faixas de fora. Com `presos`, só os que não saem do lugar quando a página rola. */
const encobertos = (page: Page, faixa: { lado?: number; topo?: number; base?: number }, presos = false) =>
  page.evaluate(
    ({ faixa: { lado = 0, topo = 0, base = 0 }, presos }) => {
      const achados = new Set<string>()
      const w = document.documentElement.clientWidth
      const preso = (e: Element | null) => {
        for (; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true
        return false
      }
      const fora = (r: DOMRect) => {
        if (r.width < 3 || r.height < 3 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= w) return false
        // Sem faixa pedida de um lado, o que a rolagem cortou ali não conta.
        return (lado && (r.left < lado - 1 || r.right > w - lado + 1)) || (topo && r.top < topo - 1) || (base && r.bottom > innerHeight - base + 1)
      }
      const textos = document.createTreeWalker(document.querySelector('dialog:modal') ?? document.body, NodeFilter.SHOW_TEXT)
      while (textos.nextNode()) {
        const n = textos.currentNode as Text
        const pai = n.parentElement!
        if (!n.data.trim() || pai.closest('.so, script, style') || !pai.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
        if (presos && !preso(pai)) continue
        const r = document.createRange()
        r.selectNodeContents(n)
        if ([...r.getClientRects()].some(fora)) achados.add(n.data.trim().slice(0, 40))
      }
      return [...achados]
    },
    { faixa, presos },
  )

test.describe('deitado, com a câmera de um lado', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })
  test('nenhum texto fica embaixo dela', async ({ page }) => {
    test.setTimeout(120_000)
    await areaSegura(page, { left: 59, right: 59, bottom: 21 })
    for (const tela of TELAS) {
      await abrir(page, tela)
      expect.soft(await encobertos(page, { lado: 59 }), tela).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), tela).toBe(844)
    }
    await abrir(page, '/ler?l=JHN&c=3&v=16')
    await page.getByRole('button', { name: 'Versículo 16', exact: true }).tap()
    await expect(page.getByRole('button', { name: 'Amarelo' })).toBeVisible()
    expect(await encobertos(page, { lado: 59 })).toEqual([])
    await page.getByRole('button', { name: 'Anotar', exact: true }).tap()
    await expect(page.getByRole('textbox', { name: /anotação/i })).toBeVisible()
    expect(await encobertos(page, { lado: 59 })).toEqual([])
  })
})

test.describe('em pé', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('o que fica preso na tela não vai para baixo do relógio nem da barra de baixo', async ({ page }) => {
    test.setTimeout(120_000)
    await areaSegura(page, { top: 59, bottom: 34 })
    for (const tela of TELAS) {
      await abrir(page, tela)
      for (const ate of [0, 420]) {
        await page.evaluate((y) => scrollBy(0, y), ate)
        await page.waitForTimeout(120)
        expect.soft(await encobertos(page, { topo: 59, base: 34 }, true), `${tela} ${ate}`).toEqual([])
      }
    }
  })

  for (const instalado of [true, false])
    test(`${instalado ? 'instalado, pede' : 'no navegador, não pede'} ao aparelho para não apagar o que a pessoa guardou`, async ({ page }) => {
      await page.addInitScript((instalado) => {
        Object.defineProperty(navigator, 'standalone', { value: instalado })
        navigator.storage.persist = async () => ((document.documentElement.dataset.pediu = 'sim'), true)
      }, instalado)
      await abrir(page, '/')
      if (instalado) await expect(page.locator('html')).toHaveAttribute('data-pediu', 'sim')
      else await expect(page.locator('html')).not.toHaveAttribute('data-pediu')
    })

  test('nenhum campo tem letra menor que 16: o iPhone daria zoom na tela inteira', async ({ page }) => {
    const letras = async () => {
      const l = page.locator('input:not([type=radio], [type=checkbox], [type=range], [type=file]), textarea, select')
      await expect(l.first()).toBeAttached()
      return l.evaluateAll((c) => c.map((e) => parseFloat(getComputedStyle(e).fontSize)))
    }
    const conferir = async () => expect(Math.min(...(await letras())), page.url()).toBeGreaterThanOrEqual(16)
    await abrir(page, '/biblia?q=videira')
    await conferir()
    await abrir(page, '/ler?l=JHN&c=3&v=16')
    await page.getByRole('button', { name: 'Versículo 16', exact: true }).tap()
    await page.getByRole('button', { name: 'Anotar', exact: true }).tap()
    await conferir()
    await page.getByRole('textbox').fill('Para conferir a letra')
    await page.getByRole('button', { name: 'Guardar', exact: true }).tap()
    await expect(page.getByText('Anotação guardada.')).toBeVisible()
    await page.getByRole('heading', { level: 1 }).getByRole('button').tap()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: /livros/i }).first().tap()
    await conferir()
    await abrir(page, '/guardados?ver=anotacoes')
    await conferir()
    await abrir(page, '/grupo')
    await conferir()
  })

  test('a folha fica acima do teclado, também quando o iPhone desliza a tela, e o zoom não a tira do lugar', async ({ page }) => {
    await page.addInitScript(() => {
      const falsa = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 })
      Object.defineProperty(window, 'visualViewport', { value: falsa })
    })
    const avisar = (parte: object, evento: string) =>
      page.evaluate(
        ({ parte, evento }) => {
          Object.assign(visualViewport!, parte)
          visualViewport!.dispatchEvent(new Event(evento))
        },
        { parte, evento },
      )
    const folha = page.getByRole('dialog')
    const caixa = async () => (await folha.boundingBox())!
    const base = async () => Math.round((await caixa()).y + (await caixa()).height)

    await abrir(page, '/ler?l=JHN&c=3&v=16')
    await page.getByRole('button', { name: 'Versículo 16', exact: true }).tap()
    await page.getByRole('button', { name: 'Anotar', exact: true }).tap()
    await expect(folha.getByRole('textbox')).toBeVisible()
    await expect.poll(base).toBe(844)
    await avisar({ height: 508 }, 'resize')
    await expect.poll(base).toBe(508)
    expect((await caixa()).y).toBeGreaterThanOrEqual(0)
    await expect(folha.getByRole('textbox')).toBeInViewport({ ratio: 0.5 })
    // A tela deslizou 120 para cima: a base do que se vê agora é 628.
    await avisar({ offsetTop: 120 }, 'scroll')
    await expect.poll(base).toBe(628)
    await avisar({ height: 844, offsetTop: 0 }, 'resize')
    await expect.poll(base).toBe(844)
    // Zoom de 2 vezes com os dedos: não há teclado nenhum.
    await avisar({ height: 422, width: 195, offsetTop: 200, scale: 2 }, 'resize')
    await page.waitForTimeout(100)
    expect(await base()).toBe(844)
    await avisar({ height: 844, width: 390, offsetTop: 0, scale: 1 }, 'resize')
    await page.keyboard.press('Escape')

    // A folha de escolher a passagem também tem um campo.
    await page.getByRole('heading', { level: 1 }).getByRole('button').tap()
    await expect(folha).toBeVisible()
    await avisar({ height: 508 }, 'resize')
    await expect.poll(base).toBe(508)
    expect((await caixa()).y).toBeGreaterThanOrEqual(0)
  })

  test('com a folha aberta, o texto de trás não rola', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=16')
    const cdp = await page.context().newCDPSession(page)
    const arrastar = async (y: number) => {
      const de = await page.evaluate(() => scrollY)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y }] })
      for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y - 15 * k }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(250)
      return (await page.evaluate(() => scrollY)) - de
    }
    expect(await arrastar(500)).toBeGreaterThan(60)
    await page.locator('main [data-v]').filter({ visible: true }).nth(17).locator('[data-numero]').tap()
    await page.getByRole('button', { name: 'Anotar', exact: true }).tap()
    await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible()
    await page.waitForTimeout(300)
    expect(await arrastar(260)).toBe(0)
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await arrastar(500)).toBeGreaterThan(60)
  })
})
