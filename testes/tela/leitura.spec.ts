import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Perguntas } from '../../src/nucleo/fio'
import { tempoDeLeitura } from '../../src/nucleo/leitura'
import { formatar, lerCodigo } from '../../src/nucleo/referencia'
import { pesosDoCapitulo } from '../../src/nucleo/texto'
import type { AjusteDaVersao } from '../../src/nucleo/tipos'
import { BASE } from '../../src/nucleo/versoes'
import { comBloco, DA_BASE, lerLivro, livrosDa, oVersiculo, versiculo } from './texto'
import { quieto } from './quieto'

const perguntas = JSON.parse(readFileSync('conteudo/perguntas-abertas.json', 'utf8')) as Perguntas

const numero = (page: Page, v: number) => page.getByRole('button', { name: `Versículo ${v}`, exact: true })
const verso = (page: Page, v: number) => page.locator(`[data-v="${v}"]`)
const titulo = (page: Page, nome: string) => page.getByRole('heading', { level: 1, name: nome, exact: true })

/** A primeira abertura da rota no servidor de desenvolvimento é lenta. */
async function abrir(page: Page, endereco: string, nome: string) {
  await page.goto(endereco)
  await expect(titulo(page, nome)).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('[data-v]').first()).toBeVisible()
}
/** Espera o banco do aparelho confirmar, para poder recarregar sem corrida. */
const noBanco = (page: Page, tabela: string, chave: string) =>
  page.evaluate(
    ([t, k]) =>
      new Promise((ok) => {
        const abrir = indexedDB.open('graoagrao')
        abrir.onsuccess = () => {
          const r = abrir.result.transaction(t).objectStore(t).get(k)
          r.onsuccess = () => {
            abrir.result.close()
            ok(r.result ?? null)
          }
        }
      }),
    [tabela, chave],
  )

/** O gesto de rolar, sem sair do lugar: o app passa a contar como leitura. */
const encostar = (page: Page) => page.evaluate(() => void dispatchEvent(new WheelEvent('wheel')))
/** O versículo que está no topo da área de leitura. */
const noTopo = (page: Page) =>
  page.evaluate(() => {
    const topo = Math.max(0, document.querySelector('[data-cabecalho]')!.getBoundingClientRect().bottom)
    return Number([...document.querySelectorAll<HTMLElement>('[data-v]')].find((e) => e.getBoundingClientRect().bottom > topo + 24)?.dataset.v)
  })
const comAjustes = (page: Page, ajustes: Record<string, unknown>) => page.addInitScript((a) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', JSON.stringify(a)), ajustes)
/** Os botões da folha em que o nome encosta na borda. */
const apertados = (page: Page) =>
  page.getByRole('dialog').evaluate((d) =>
    [...d.querySelectorAll<HTMLElement>('[role="group"] button, [role="group"] + div button')]
      .filter((e) => e.offsetParent)
      .map((e) => {
        const r = document.createRange()
        r.selectNodeContents(e)
        const [a, b] = [e.getBoundingClientRect(), r.getBoundingClientRect()]
        return { nome: e.textContent, folga: Math.min(b.left - a.left, a.right - b.right) }
      })
      .filter((x) => x.folga < 4)
      .map((x) => `${x.nome} ${x.folga}`),
  )
/** Os botões em que o texto não cabe. */
const cortados = (page: Page) =>
  page.getByRole('dialog').evaluate((d) => [...d.querySelectorAll('button, label span, [role="group"] > span')].filter((e) => e.scrollWidth > e.clientWidth && e.clientWidth > 0).map((e) => e.textContent))

/** Quanto a página passa da tela. innerWidth não serve: ele cresce junto com o que sobra. */
const sobraNaLargura = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width
/** Partes do cabeçalho que se encostam ou saem da tela. */
const batidas = (page: Page) =>
  page.locator('[data-cabecalho]').evaluate((c, largura) => {
    const partes = [...c.querySelectorAll<HTMLElement>('button')].map((e) => {
      const r = document.createRange()
      r.selectNodeContents(e)
      const [a, b] = [e.getBoundingClientRect(), r.getBoundingClientRect()]
      return { nome: e.ariaLabel ?? e.textContent, x: Math.min(a.left, b.left), fim: Math.max(a.right, b.right), y: a.top, base: a.bottom }
    })
    const ruins = partes.filter((p) => p.x < 0 || p.fim > largura).map((p) => `${p.nome} sai da tela`)
    partes.forEach((p, i) => partes.slice(i + 1).forEach((q) => p.x < q.fim && q.x < p.fim && p.y < q.base && q.y < p.base && ruins.push(`${p.nome} em ${q.nome}`)))
    return ruins
  }, page.viewportSize()!.width)

async function conferir(page: Page, onde: string) {
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  expect(violations.map((v) => `${onde}: ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([])
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

test.describe('abrir no lugar certo', () => {
  test('João 3:16 pelo endereço', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
    await expect(verso(page, 16)).toBeInViewport({ ratio: 1 })
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16))
    await expect(page).toHaveTitle('João 3 | Grão a Grão')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  })

  test('versículos que o original une: Marcos 5:19 abre o bloco 18-19', async ({ page }) => {
    await comBloco(page, 'MRK', 5, 18)
    await abrir(page, '/ler?l=MRK&c=5&v=19', 'Marcos 5')
    await expect(verso(page, 18)).toBeInViewport({ ratio: 1 })
    await expect(verso(page, 18)).toContainText('18-19')
    await page.getByRole('button', { name: 'Versículos 18 e 19' }).click()
    await expect(page.getByRole('heading', { name: 'Marcos 5:18-19' })).toBeVisible()
  })

  /** Os versículos em destaque agora. */
  const destacados = (page: Page) => page.locator('[data-v]').evaluateAll((l) => l.filter((e) => /realce/.test(e.className)).map((e) => Number((e as HTMLElement).dataset.v)))

  test('o trecho pedido no endereço vem todo em destaque, e o leitor de tela diz qual é', async ({ page }) => {
    for (const [v, vs, dito] of [
      ['16', [16], 'João 3:16'],
      ['2-4', [2, 3, 4], 'João 3:2-4'],
      ['5,7-8', [5, 7, 8], 'João 3:5, 7-8'],
      ['34-99', [34, 35, 36], 'João 3:34-36'],
      ['35-4:3', [35, 36], 'João 3:35-36'],
    ] as const) {
      await abrir(page, `/ler?l=JHN&c=3&v=${v}`, 'João 3')
      await expect(verso(page, vs[0])).toBeInViewport({ ratio: 1 })
      expect(await destacados(page)).toEqual(vs)
      await expect(page.getByText(`Em destaque: ${dito}`, { exact: true })).toHaveRole('status')
    }
    // um bloco unido entra inteiro, e o capítulo todo não precisa de destaque
    await comBloco(page, 'MRK', 5, 18)
    await abrir(page, '/ler?l=MRK&c=5&v=19-20', 'Marcos 5')
    expect(await destacados(page)).toEqual([18, 20])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    expect(await destacados(page)).toEqual([])
    await expect(page.getByText('Em destaque')).toHaveCount(0)
  })

  test('o destaque dura o tempo de ler o trecho, e sai quando a pessoa escolhe um versículo', async ({ page }) => {
    await abrir(page, '/ler?l=1CO&c=13&v=4-7', '1 Coríntios 13')
    await page.waitForTimeout(5000)
    expect(await destacados(page)).toEqual([4, 5, 6, 7])
    await numero(page, 5).click()
    expect(await destacados(page)).toEqual([])
    await abrir(page, '/ler?l=JHN&c=11&v=35', 'João 11')
    expect(await destacados(page)).toEqual([35])
    await expect.poll(() => destacados(page), { timeout: 6000 }).toEqual([])
  })

  test('voltar para a leitura no meio do capítulo não destaca de novo', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=2-4', 'João 3')
    await verso(page, 30).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await encostar(page)
    await expect.poll(() => page.evaluate(() => history.state?.verso)).toBeGreaterThan(20)
    await page.reload()
    await expect(verso(page, 30)).toBeInViewport({ timeout: 25_000 })
    expect(await destacados(page)).toEqual([])
  })

  test('com o celular deitado, quem chega no meio do capítulo vê onde está e como sair', async ({ page }) => {
    for (const [width, height] of [
      [844, 390],
      [667, 375],
      [427, 267],
    ]) {
      await page.setViewportSize({ width, height })
      await abrir(page, '/ler?l=DAN&c=2&v=20', 'Daniel 2')
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(500)
      for (const nome of ['Voltar', 'Daniel 2', 'Ouvir', 'Letra e tema']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeInViewport({ ratio: 1 })
      expect(await batidas(page)).toEqual([])
      // sobra texto: o cabeçalho é uma linha só, e o versículo começa logo abaixo dele
      const cabecalho = (await page.locator('[data-cabecalho]').boundingBox())!
      expect(cabecalho.height).toBeLessThanOrEqual(60)
      expect((await verso(page, 20).boundingBox())!.y).toBeGreaterThanOrEqual(cabecalho.height)
      await page.mouse.move(200, 200)
      await page.mouse.wheel(0, 400)
      await expect(titulo(page, 'Daniel 2')).toBeInViewport()
    }
    // o foco do teclado não para atrás dele
    await numero(page, 40).focus()
    await numero(page, 20).focus()
    expect((await numero(page, 20).boundingBox())!.y).toBeGreaterThanOrEqual((await page.locator('[data-cabecalho]').boundingBox())!.height - 1)
  })

  test('capítulo, livro e versículo que não existem', async ({ page }) => {
    await page.goto('/ler?l=JHN&c=99')
    await expect(titulo(page, 'João tem 21 capítulos')).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('link', { name: 'Escolher outro capítulo' })).toHaveAttribute('href', '/biblia?l=JHN')
    await page.goto('/ler?l=XYZ&c=1')
    await expect(titulo(page, 'Não achamos esse livro')).toBeVisible()
    await page.goto('/ler')
    await expect(titulo(page, 'Qual livro você quer ler?')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Escolher um livro' })).toHaveAttribute('href', '/biblia')
    await abrir(page, '/ler?l=JHN&c=3&v=80', 'João 3')
    await expect(page.getByText('João 3 tem 36 versículos.')).toBeVisible()
  })

  test('versículo com rótulo em cima, como a letra do Salmo 119: o rótulo aparece inteiro, e o lugar é o do versículo', async ({ page }) => {
    for (const corrido of [false, true]) {
      await page.goto('/sobre')
      await page.evaluate((corrido) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ corrido })), corrido)
      for (const [l, c, v] of [
        ['PSA', 119, 105],
        // Este rótulo tem uma nota ao lado dele.
        ['SNG', 1, 2],
        ['SNG', 5, 2],
      ] as const) {
        const [rotulo] = oVersiculo(l, c, v).p.flatMap((p) => (typeof p === 'object' && 's' in p ? [p.s] : []))
        await abrir(page, `/ler?l=${l}&c=${c}&v=${v}`, formatar({ l, c }))
        const onde = `${rotulo} em ${formatar({ l, c, v })}${corrido ? ', texto corrido' : ''}`
        // O último rótulo antes do versículo é o dele.
        const altura = await verso(page, v).evaluate((e) => {
          const antes = [...document.querySelectorAll('[data-rotulo]')].filter((r) => r.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)!
          // O texto do versículo de cima termina antes: o rótulo fica em uma linha só dele.
          const r = document.createRange()
          r.selectNodeContents([...document.querySelectorAll('[data-v]')].filter((x) => x.compareDocumentPosition(antes) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)!)
          return { sozinho: Math.max(...[...r.getClientRects()].map((x) => x.bottom)) <= antes.getBoundingClientRect().top + 4, texto: antes.textContent, folga: antes.getBoundingClientRect().top - document.querySelector('[data-cabecalho]')!.getBoundingClientRect().bottom }
        })
        expect(altura.texto, onde).toBe(rotulo)
        expect(altura.sozinho, onde).toBe(true)
        expect(altura.folga, onde).toBeGreaterThanOrEqual(0)
        await expect(verso(page, v), onde).toBeInViewport()
        expect(await noTopo(page), onde).toBe(v)
        // A nota do rótulo abre no dedo, como as outras.
        const sinal = page.locator('[data-rotulo] button')
        await expect(sinal, onde).toHaveCount(l === 'SNG' && c === 1 ? 1 : 0)
        if (await sinal.count()) {
          await sinal.click()
          await expect(page.getByRole('dialog', { name: `Nota de ${formatar({ l, c, v })}` })).toContainText(notasDe(l, c, v)[0])
        }
      }
    }
  })

  test('sem capítulo no endereço, continua de onde parou no livro', async ({ page }) => {
    await abrir(page, '/ler?l=RUT', 'Rute 1')
    await abrir(page, '/ler?l=RUT&c=2&v=11', 'Rute 2')
    await encostar(page)
    await expect.poll(() => noBanco(page, 'posicoes', 'RUT')).toMatchObject({ c: 2, v: 11 })
    await abrir(page, '/ler?l=RUT', 'Rute 2')
    await expect(page).toHaveURL(/l=RUT&c=2$/)
    await expect(verso(page, 11)).toBeInViewport()
  })

  test('recarregar mantém o lugar', async ({ page }) => {
    await abrir(page, '/ler?l=PSA&c=119', 'Salmo 119')
    await verso(page, 90).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect.poll(() => page.evaluate(() => history.state?.verso)).toBeGreaterThan(80)
    await page.reload()
    await expect(verso(page, 90)).toBeInViewport({ timeout: 25_000 })
  })

  for (const [l, c, v, nome] of [
    ['JHN', 6, 41, 'João 6'],
    ['PSA', 119, 88, 'Salmo 119'],
  ] as const)
    test(`girar o celular em ${nome}:${v} não tira a pessoa do lugar`, async ({ page }) => {
      await abrir(page, `/ler?l=${l}&c=${c}&v=${v}`, nome)
      await encostar(page)
      await expect.poll(() => noBanco(page, 'posicoes', l)).toMatchObject({ c, v })
      for (const [width, height] of [
        [844, 390],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(1100)
        expect(await noTopo(page)).toBe(v)
        expect(await noBanco(page, 'posicoes', l)).toMatchObject({ c, v })
      }
    })

  test('consultar um versículo não apaga onde a pessoa estava lendo no mesmo livro', async ({ page }) => {
    await abrir(page, '/ler?l=ROM&c=8', 'Romanos 8')
    await verso(page, 21).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect.poll(() => noBanco(page, 'posicoes', 'ROM')).toMatchObject({ c: 8, v: expect.any(Number) })
    const antes = await noBanco(page, 'posicoes', 'ROM')
    await abrir(page, '/ler?l=ROM&c=1&v=7', 'Romanos 1')
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(verso(page, 7)).toBeInViewport({ timeout: 25_000 })
    await page.waitForTimeout(1200)
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/\/biblia/)
    expect(await noBanco(page, 'posicoes', 'ROM')).toEqual(antes)
    // Quem segue lendo dali muda de lugar.
    await abrir(page, '/ler?l=ROM&c=1&v=7', 'Romanos 1')
    await page.mouse.move(190, 400)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => noBanco(page, 'posicoes', 'ROM')).toMatchObject({ c: 1 })
  })

  test('no texto corrido, reabrir várias vezes fica no mesmo versículo', async ({ page }) => {
    await comAjustes(page, { corrido: true })
    await abrir(page, '/ler?l=JHN&c=6&v=20', 'João 6')
    for (let i = 0; i < 3; i++) {
      await encostar(page)
      await expect.poll(() => page.evaluate(() => history.state?.verso)).toBe(20)
      expect(await noBanco(page, 'posicoes', 'JHN')).toMatchObject({ c: 6, v: 20 })
      await page.reload()
      await expect(verso(page, 20)).toBeInViewport({ timeout: 25_000 })
      await page.waitForTimeout(1000)
    }
  })
})

test.describe('guardar', () => {
  test('marcar, recarregar, trocar a cor e tirar', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const cor = (nome: string) => page.getByRole('group', { name: 'Marcar' }).getByRole('button', { name: nome })
    await numero(page, 2).click()
    await cor('Amarelo').click()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'amarelo')
    await expect(verso(page, 2)).toHaveCSS('text-decoration-line', 'underline')
    await page.reload()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'amarelo', { timeout: 25_000 })

    await verso(page, 2).click()
    await expect(cor('Amarelo')).toHaveAttribute('aria-pressed', 'true')
    await cor('Azul').click()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'azul')
    await numero(page, 2).click()
    await cor('Azul').click()
    await expect(verso(page, 2)).not.toHaveAttribute('data-cor')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('escolher dois versículos e copiar com a referência', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await verso(page, 3).click()
    await verso(page, 2).click()
    await expect(page.getByRole('dialog', { name: 'João 3:2-3' })).toBeVisible()
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Copiar' }).click()
    await expect(page.getByText('Versículos copiados.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${versiculo('JHN', 3, 2)} ${versiculo('JHN', 3, 3)}\n\nJoão 3:2-3 (${DA_BASE.nome})`)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
  })

  test('compartilhar abre a imagem, e a dois toques manda o mesmo texto', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.share = async (d) => void ((window as unknown as { mandou: unknown }).mandou = d)
    })
    const bloco = await comBloco(page, 'MRK', 5, 18)
    await abrir(page, '/ler?l=MRK&c=5&v=19', 'Marcos 5')
    await page.getByRole('button', { name: 'Versículos 18 e 19' }).click()
    await page.getByRole('button', { name: 'Compartilhar' }).click()
    await expect(page).toHaveURL(/\/compartilhar\?ref=MRK\.5\.18-19$/)
    await page.getByRole('button', { name: 'Enviar só o texto' }).click({ timeout: 25_000 })
    await expect.poll(() => page.evaluate(() => (window as unknown as { mandou: unknown }).mandou)).toEqual({ text: `${bloco}\n\nMarcos 5:18-19 (${DA_BASE.nome})` })
  })

  test('favoritar e tirar dos favoritos', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await expect(verso(page, 1).getByText('Favorito')).toBeAttached()
    await numero(page, 1).click()
    await expect(page.getByRole('button', { name: 'Favoritar' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await expect(verso(page, 1).getByText('Favorito')).toHaveCount(0)
  })

  test('voltar no navegador com a anotação aberta não perde o texto', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await page.getByRole('link', { name: 'Próximo Rute 2' }).click()
    await expect(titulo(page, 'Rute 2')).toBeVisible()
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
    await page.getByRole('textbox').fill('quase perdi')
    await page.goBack()
    await expect(titulo(page, 'Rute 1')).toBeVisible()
    await expect.poll(() => noBanco(page, 'notas', 'RUT.2.1')).toMatchObject({ texto: 'quase perdi' })
  })

  test('chegar ao fim marca como lido, e dá para desfazer', async ({ page }) => {
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    expect(await noBanco(page, 'leituras', 'PSA.117')).toMatchObject({ cap: 'PSA.117' })
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
    expect(await noBanco(page, 'leituras', 'PSA.117')).toBeNull()
  })

  test('capítulo que cabe na tela só conta como lido depois do tempo de ler', async ({ page }) => {
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await page.waitForTimeout(2700)
    expect(await noBanco(page, 'leituras', 'PSA.117')).toBeNull()
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 900 })
    await abrir(page, '/ler?l=PSA&c=23', 'Salmo 23')
    await page.waitForTimeout(3000)
    expect(await noBanco(page, 'leituras', 'PSA.23')).toBeNull()
  })

  test('com os dados bloqueados, avisa uma vez e a leitura continua', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined })
    })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const aviso = page.getByText('Este aparelho não está deixando guardar')
    await expect(aviso).toBeVisible()
    await page.getByRole('button', { name: 'Entendi' }).click()
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
    await page.getByRole('textbox').fill('não sumir')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Não deu para guardar a anotação.')).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveValue('não sumir')
    await page.getByRole('button', { name: 'Fechar sem guardar' }).click()
    await page.getByRole('link', { name: 'Próximo João 4' }).click()
    await expect(titulo(page, 'João 4')).toBeVisible()
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 4, 1))
    await expect(aviso).toHaveCount(0)
  })
})

/** Anota direto no aparelho, na ordem dada, e recarrega. */
async function anotarAntes(page: Page, notas: Record<string, string>) {
  await page.evaluate(
    (ns) =>
      new Promise<void>((ok) => {
        const abrir = indexedDB.open('graoagrao')
        abrir.onsuccess = () => {
          const t = abrir.result.transaction('notas', 'readwrite')
          Object.entries(ns).forEach(([ref, texto], i) => t.objectStore('notas').put({ ref, texto, em: 1000 + i }))
          t.oncomplete = () => {
            abrir.result.close()
            ok()
          }
        }
      }),
    notas,
  )
  await page.reload()
  await expect(page.locator('[data-v]').first()).toBeVisible({ timeout: 25_000 })
}

test.describe('anotar', () => {
  const sinal = (page: Page, trecho: string) => page.getByRole('button', { name: `Sua anotação em ${trecho}`, exact: true })
  const campo = (page: Page) => page.getByRole('textbox')
  const guardar = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true })
  const secao = (page: Page) => page.getByRole('region', { name: 'Suas anotações neste capítulo' })
  const anotarEm = async (page: Page, vs: number[]) => {
    for (const v of vs) await numero(page, v).click()
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
  }

  test('três versículos não seguidos: o sinal fica no último e abre a mesma anotação', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarEm(page, [6, 2, 4])
    await expect(page.getByRole('dialog', { name: 'Anotação em João 3:2, 4, 6' })).toContainText(`${versiculo('JHN', 3, 2)} [...] ${versiculo('JHN', 3, 4)} [...] ${versiculo('JHN', 3, 6)}`)
    await campo(page).fill('Ler de novo\ncom calma <b>hoje</b>')
    await page.keyboard.press('Escape')
    await expect(page.getByText('Anotação guardada.')).toBeVisible()
    await page.reload()
    await expect(verso(page, 6).getByRole('button', { name: 'Sua anotação em João 3:2, 4, 6' })).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('button', { name: /^Sua anotação/ })).toHaveCount(1)
    // Escolher os mesmos versículos, em outra ordem, abre a que já existe.
    await anotarEm(page, [4, 6, 2])
    await expect(campo(page)).toHaveValue('Ler de novo\ncom calma <b>hoje</b>')
    await page.keyboard.press('Escape')
    // Um deles sozinho é outro trecho.
    await anotarEm(page, [4])
    await expect(page.getByRole('dialog', { name: 'Anotação em João 3:4' })).toBeVisible()
    await expect(campo(page)).toHaveValue('')
  })

  test('apagar pelo sinal devolve o foco ao versículo, e dá para desfazer', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await anotarAntes(page, { 'RUT.1.3-4': 'fica' })
    await sinal(page, 'Rute 1:3-4').click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await expect(sinal(page, 'Rute 1:3-4')).toHaveCount(0)
    await expect(numero(page, 4)).toBeFocused()
    await page.getByRole('button', { name: 'Desfazer' }).last().click()
    await expect(sinal(page, 'Rute 1:3-4')).toBeVisible()
    // Volta com a data dela, e não a de hoje: no caderno, continua no mesmo lugar.
    expect(await noBanco(page, 'notas', 'RUT.1.3-4')).toEqual({ ref: 'RUT.1.3-4', texto: 'fica', em: 1000 })
  })

  test('apagar pelo teclado leva ao botão Desfazer', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await anotarAntes(page, { 'RUT.1.3-4': 'fica' })
    await sinal(page, 'Rute 1:3-4').focus()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Apagar' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Desfazer' }).last()).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(sinal(page, 'Rute 1:3-4')).toBeVisible()
    await expect(numero(page, 4)).toBeFocused()
  })

  test('guarda sozinha: um segundo depois da última letra já está no aparelho', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarEm(page, [16, 17, 18])
    await campo(page).pressSequentially('sem tocar em Guardar')
    await page.waitForTimeout(1000)
    expect(await noBanco(page, 'notas', 'JHN.3.16-18')).toMatchObject({ texto: 'sem tocar em Guardar' })
    await page.reload()
    await sinal(page, 'João 3:16-18').click({ timeout: 25_000 })
    await expect(campo(page)).toHaveValue('sem tocar em Guardar')
  })

  test('recarregar logo depois da última letra: o rascunho volta', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarEm(page, [16, 17, 18])
    await campo(page).pressSequentially('no meio da fra')
    await page.reload()
    await expect(page.getByText('A anotação que você estava escrevendo foi guardada.')).toBeVisible({ timeout: 25_000 })
    await sinal(page, 'João 3:16-18').click()
    await expect(campo(page)).toHaveValue('no meio da fra')
  })

  test('limpar para reescrever e trocar de app não perde a antiga', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarAntes(page, { 'JHN.3.16': 'a antiga' })
    await sinal(page, 'João 3:16').click()
    await campo(page).fill('')
    await page.waitForTimeout(700)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForTimeout(200)
    expect(await noBanco(page, 'notas', 'JHN.3.16')).toMatchObject({ texto: 'a antiga' })
    await page.reload()
    await expect(sinal(page, 'João 3:16')).toBeVisible({ timeout: 25_000 })
    await sinal(page, 'João 3:16').click()
    await campo(page).fill('')
    await campo(page).pressSequentially('a nova')
    await guardar(page).click()
    await expect.poll(() => noBanco(page, 'notas', 'JHN.3.16')).toMatchObject({ texto: 'a nova' })
  })

  test('o capítulo inteiro, pelo convite do fim', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await expect(page.getByRole('heading', { name: 'Suas anotações neste capítulo' })).toHaveCount(0)
    // Uma pergunta aberta do tipo do livro, que muda com o dia.
    const pergunta = (await secao(page).locator('p').textContent())!
    expect([...perguntas.historia, ...perguntas.qualquer]).toContain(pergunta)
    await expect(page.getByRole('link', { name: 'Ver todas as anotações' })).toHaveCount(0)
    const convite = page.getByRole('button', { name: 'Anotar este capítulo' })
    await convite.click()
    await expect(page.getByRole('dialog', { name: 'Anotação em João 3', exact: true })).toBeVisible()
    // Ela segue à vista de quem escreve, e o leitor de tela diz junto com o campo.
    await expect(page.getByRole('dialog').getByText(pergunta)).toBeVisible()
    await expect(campo(page)).toHaveAccessibleDescription(pergunta)
    await campo(page).fill('Sobre o capítulo todo')
    await guardar(page).click()
    const s = secao(page)
    await expect(s.getByRole('heading', { name: 'Suas anotações neste capítulo' })).toBeVisible()
    await expect(s).toContainText('Capítulo inteiro')
    await expect(s).toContainText('Sobre o capítulo todo')
    await expect(convite).toHaveCount(0)
    await expect(s.getByRole('link', { name: 'Ver todas as anotações' })).toHaveAttribute('href', '/guardados?ver=anotacoes')
    // Não há sinal no texto, porque ela não é de um versículo.
    await expect(page.getByRole('button', { name: /^Sua anotação/ })).toHaveCount(0)
    expect(await noBanco(page, 'notas', 'JHN.3')).toMatchObject({ texto: 'Sobre o capítulo todo' })

    await s.getByRole('button', { name: 'Editar anotação em João 3' }).click()
    await campo(page).fill('')
    await guardar(page).click()
    await expect(convite).toBeFocused()
  })

  test('a lista do fim: ordem, ir ao trecho, editar e voltar com o foco', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarAntes(page, { 'JHN.3.18': 'quarta', 'JHN.3.16-18': 'terceira', 'JHN.3.3,5': 'segunda', 'JHN.3': 'primeira', 'JHN.4': 'de outro capítulo' })
    const s = secao(page)
    await expect(s.getByRole('heading', { level: 3 })).toHaveText(['Capítulo inteiro', 'João 3:3, 5', 'João 3:16-18', 'João 3:18'])
    await expect(s.getByRole('listitem').locator('p')).toHaveText(['primeira', 'segunda', 'terceira', 'quarta'])
    // As duas que terminam no 18 têm um sinal cada, sem um cobrir o outro.
    const [a, b] = [verso(page, 18).getByRole('button', { name: 'Sua anotação em João 3:16-18' }), verso(page, 18).getByRole('button', { name: 'Sua anotação em João 3:18', exact: true })]
    await a.click()
    await expect(campo(page)).toHaveValue('terceira')
    await page.keyboard.press('Escape')
    await b.click()
    await expect(campo(page)).toHaveValue('quarta')
    await page.keyboard.press('Escape')

    await s.getByRole('button', { name: 'Editar anotação em João 3:16-18' }).click()
    await campo(page).fill('terceira, mudada')
    await guardar(page).click()
    await expect(s).toContainText('terceira, mudada')
    await expect(s.getByRole('button', { name: 'Editar anotação em João 3:16-18' })).toBeFocused()

    await s.getByRole('link', { name: 'João 3:16-18' }).click()
    await expect(verso(page, 16)).toBeInViewport({ ratio: 1 })
    await expect(numero(page, 16)).toBeFocused()
    await expect(page).toHaveURL(/l=JHN&c=3$/)
  })

  test('muitas e longas não viram um paredão', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const longa = 'Uma linha de cada vez, para lembrar depois. '.repeat(40).trim()
    await anotarAntes(page, Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`JHN.3.${i + 1}`, i === 1 ? 'curta' : longa])))
    const s = secao(page)
    await expect(s.getByRole('listitem')).toHaveCount(5)
    expect((await s.boundingBox())!.height).toBeLessThan(1400)
    await expect(s.getByRole('button', { name: 'Ver mais da anotação em João 3:2' })).toHaveCount(0)
    const p = s.getByRole('listitem').first().locator('p')
    const antes = (await p.boundingBox())!.height
    await s.getByRole('button', { name: 'Ver mais da anotação em João 3:1' }).click()
    expect((await p.boundingBox())!.height).toBeGreaterThan(antes * 2)
    await s.getByRole('button', { name: 'Ver menos da anotação em João 3:1' }).click()
    expect((await p.boundingBox())!.height).toBe(antes)
    await s.getByRole('button', { name: 'Ver mais 4 anotações' }).click()
    await expect(s.getByRole('listitem')).toHaveCount(9)
    await expect(s.getByRole('link', { name: 'João 3:6', exact: true })).toBeFocused()
  })

  test('o bloco de Marcos 5:18-19 é anotado inteiro, e a anotação antiga do 19 aparece nele', async ({ page }) => {
    const bloco = await comBloco(page, 'MRK', 5, 18)
    await abrir(page, '/ler?l=MRK&c=5&v=19', 'Marcos 5')
    await page.getByRole('button', { name: 'Versículos 18 e 19' }).click()
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Anotação em Marcos 5:18-19' })).toContainText(bloco)
    await campo(page).fill('o bloco')
    await guardar(page).click()
    await expect(verso(page, 18).getByRole('button', { name: 'Sua anotação em Marcos 5:18-19' })).toBeVisible()
    expect(await noBanco(page, 'notas', 'MRK.5.18-19')).toMatchObject({ texto: 'o bloco' })
    await anotarAntes(page, { 'MRK.5.19': 'antiga' })
    await verso(page, 18).getByRole('button', { name: 'Sua anotação em Marcos 5:19' }).click()
    await expect(campo(page)).toHaveValue('antiga')
  })

  test('girar o celular no meio da escrita não perde nada', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
    await anotarEm(page, [16, 17])
    await campo(page).pressSequentially('antes de girar')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.getByRole('dialog', { name: 'Anotação em João 3:16-17' })).toBeInViewport({ ratio: 1 })
    await expect(campo(page)).toHaveValue('antes de girar')
    await campo(page).pressSequentially(', e depois')
    await guardar(page).click()
    await expect(sinal(page, 'João 3:16-17')).toBeVisible()
    expect(await noBanco(page, 'notas', 'JHN.3.16-17')).toMatchObject({ texto: 'antes de girar, e depois' })
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(verso(page, 16)).toBeInViewport()
  })

  test('girar o celular na lista do fim continua nela', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarAntes(page, { 'JHN.3.16-18': 'uma', 'JHN.3.18': 'outra' })
    const s = secao(page)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await expect(s.getByRole('heading', { level: 2 })).toBeInViewport()
    for (const [width, height] of [
      [844, 390],
      [390, 844],
    ]) {
      await page.waitForTimeout(300)
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(500)
      await expect(s).toBeInViewport()
    }
  })

  test('o aparelho que não guarda avisa, e o pedido de fechar não joga o texto fora', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined })
    })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await anotarEm(page, [2])
    await campo(page).fill('não sumir')
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Escape')
      await expect(page.getByRole('alert').filter({ hasText: 'Não deu para guardar a anotação.' })).toBeVisible()
      await expect(campo(page)).toHaveValue('não sumir')
    }
    // O segundo voltar do Android, sem toque no meio, fecha direto, sem perguntar ao app.
    await page.getByRole('dialog').evaluate((d: HTMLDialogElement) => d.close())
    await expect(campo(page)).toHaveValue('não sumir')
  })
})

/** O que as notas de um versículo dizem, na ordem. */
const notasDe = (...onde: Parameters<typeof oVersiculo>) => oVersiculo(...onde).p.flatMap((p) => (typeof p === 'object' && 'n' in p ? [p.n] : []))

test('versículo que a versão só tem na nota: o recado fica fora da voz, e a nota aparece mesmo com os sinais escondidos', async ({ page }) => {
  const [{ ref }] = (JSON.parse(readFileSync('conteudo/ajustes-bpm.json', 'utf8')) as AjusteDaVersao[]).filter((a) => a.tipo === 'so-na-nota')
  const { l, c, v } = lerCodigo(ref) as { l: string; c: number; v: number }
  await vozFalsa(page, [{ name: 'Brasil', lang: 'pt-BR', localService: true }])
  await comAjustes(page, { versao: 'bpm', notas: false })
  await abrir(page, `/ler?l=${l}&c=${c}&v=${v}`, formatar({ l, c }))
  const recado = 'Nesta versão, este versículo está só na nota.'
  await expect(verso(page, v)).toContainText(recado)
  // Os outros sinais do capítulo ficam escondidos, como a pessoa pediu.
  await expect(page.getByRole('button', { name: /^Nota do versículo/ })).toHaveCount(notasDe(l, c, v, 'bpm').length)
  await verso(page, v).getByRole('button', { name: `Nota do versículo ${v}`, exact: true }).first().click()
  await expect(page.getByRole('dialog', { name: `Nota de ${formatar({ l, c, v })}` })).toContainText(notasDe(l, c, v, 'bpm')[0])
  await page.keyboard.press('Escape')
  await numero(page, v - 1).click()
  await page.getByRole('button', { name: 'Ouvir' }).click()
  const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
  await expect(controles).toBeVisible()
  while (!(await controles.getByRole('button', { name: `Versículo ${v + 1}`, exact: true }).isVisible())) await acabar(page)
  await expect.poll(async () => (await falas(page)).map((f) => f.texto).join(' ')).toContain(versiculo(l, c, v + 1, 'bpm').slice(0, 30))
  expect((await falas(page)).map((f) => f.texto).join(' ')).not.toContain(recado)
})

test('nota do tradutor abre em folha própria e o ajuste esconde os sinais', async ({ page }) => {
  await abrir(page, '/ler?l=MRK&c=12', 'Marcos 12')
  const sinais = page.getByRole('button', { name: /^Nota do versículo/ })
  const notas = lerLivro('MRK').capitulos[11].versos.flatMap(({ v }) => notasDe('MRK', 12, v).map((n) => ({ v, n })))
  expect(notas.length).toBeGreaterThan(3)
  await expect(sinais).toHaveCount(notas.length)
  for (const i of [0, notas.length - 1]) {
    await sinais.nth(i).click()
    await expect(page.getByRole('dialog', { name: `Nota de Marcos 12:${notas[i].v}` })).toContainText(notas[i].n)
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: 'Letra e tema' }).click()
  await page.getByRole('switch', { name: 'Notas do tradutor' }).click()
  await expect(sinais).toHaveCount(0)
})

test.describe('mudar de capítulo', () => {
  test('de Malaquias 4 para Mateus 1, e voltar', async ({ page }) => {
    await abrir(page, '/ler?l=MAL&c=4', 'Malaquias 4')
    await page.getByRole('link', { name: 'Próximo Mateus 1' }).click()
    await expect(titulo(page, 'Mateus 1')).toBeFocused()
    await expect(page).toHaveURL(/l=MAT&c=1$/)
    await expect(page).toHaveTitle('Mateus 1 | Grão a Grão')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.getByRole('link', { name: 'Anterior Malaquias 4' })).toBeVisible()
    await page.goBack()
    await expect(titulo(page, 'Malaquias 4')).toBeVisible()
  })

  test('começo e fim da Bíblia', async ({ page }) => {
    await abrir(page, '/ler?l=GEN&c=1', 'Gênesis 1')
    await expect(page.getByRole('navigation', { name: 'Outros capítulos' }).getByRole('link')).toHaveCount(1)
    await abrir(page, '/ler?l=REV&c=22', 'Apocalipse 22')
    await expect(page.getByText('Você chegou ao fim do último livro')).toBeAttached()
  })

  test('setas do teclado, menos com folha aberta', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(titulo(page, 'João 3')).toBeVisible()
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    await page.getByRole('radio', { name: 'Claro' }).check()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Escuro' })).toBeChecked()
    await expect(titulo(page, 'João 3')).toBeVisible()
  })

  test('voltar no meio de um capítulo retoma o versículo', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await verso(page, 25).evaluate((e) => e.scrollIntoView({ block: 'start' }))
    await expect.poll(() => page.evaluate(() => history.state?.verso)).toBeGreaterThan(20)
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    await page.goBack()
    await expect(titulo(page, 'João 3')).toBeVisible()
    await expect(verso(page, 26)).toBeInViewport()
  })

  test('escolher outro capítulo pelo título, sem sair da leitura', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await titulo(page, 'João 3').getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: /^(Capítulo )?15\b/ }).click()
    await expect(titulo(page, 'João 15')).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/l=JHN&c=15$/)
  })

  test('"Voltar" sai da leitura, mesmo depois de vários capítulos', async ({ page }) => {
    await page.goto('/biblia')
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 5')).toBeVisible()
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/\/biblia$/)
  })

  test('"Voltar" de quem abriu direto na leitura leva aos capítulos do livro', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/\/biblia\?l=JHN$/)
    await page.goBack()
    await expect(titulo(page, 'João 3')).toBeVisible()
  })

  test('o título abre e fecha a escolha, e o foco volta', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await titulo(page, 'João 3').getByRole('button').click()
    const folha = page.getByRole('dialog', { name: 'Escolher capítulo' })
    await expect(folha).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(folha).toHaveCount(0)
    await expect(titulo(page, 'João 3').getByRole('button')).toBeFocused()
  })
})

test('o pedido de fechar do navegador, como o voltar do Android, fecha a folha e não sai do capítulo', async ({ page }) => {
  await abrir(page, '/ler?l=JHN&c=3', 'João 3')
  // Sem o Esc do próprio app: sobra só o pedido que o navegador faz ao diálogo.
  await page.evaluate(() => addEventListener('keydown', (e) => e.key === 'Escape' && e.stopImmediatePropagation(), true))
  for (let i = 0; i < 2; i++) {
    await numero(page, 2).click()
    await numero(page, 3).click()
    await expect(page.getByRole('dialog', { name: 'João 3:2-3' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(titulo(page, 'João 3')).toBeVisible()
})

test('com zoom alto e em tela estreita, os botões das folhas aparecem inteiros', async ({ page }) => {
  for (const [width, height] of [
    [427, 267],
    [320, 256],
    [320, 640],
    [568, 320],
    [195, 422],
    [240, 426],
    [260, 563],
    [344, 882],
  ]) {
    await page.setViewportSize({ width, height })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 2).click()
    expect.soft(await cortados(page), `ações em ${width}x${height}`).toEqual([])
    expect.soft(await apertados(page), `folga em ${width}x${height}`).toEqual([])
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    const tamanho = page.getByText('Tamanho da letra')
    expect.soft((await tamanho.boundingBox())!.height, `letra em ${width}x${height}`).toBeLessThan(50)
    expect.soft(await sobraNaLargura(page), `largura em ${width}x${height}`).toBeLessThanOrEqual(0)
  }
})

for (const [width, height] of [
  [195, 422], // 390 a 200%
  [240, 533], // 360 a 150%
  [260, 562], // 390 a 150%
  [299, 600],
  [320, 568],
])
  test(`em ${width}x${height}, a folha do versículo deixa ver a leitura e juntar outro versículo`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await comAjustes(page, { animacoes: 'reduzir' })
    const folha = page.getByRole('dialog')
    /** O alto e o pé do pedaço de leitura entre o cabeçalho e a folha. */
    const livre = async () => {
      const [c, f] = [(await page.locator('[data-cabecalho]').boundingBox())!, (await folha.boundingBox())!]
      return [Math.max(0, c.y + c.height), f.y]
    }
    for (const [l, nome, v] of [
      ['PSA&c=23', 'Salmo 23', 3],
      ['1TH&c=5', '1 Tessalonicenses 5', 16],
    ] as const) {
      await abrir(page, `/ler?l=${l}`, nome)
      await numero(page, v).click()
      await expect(folha).toHaveAccessibleName(`${nome}:${v}`)
      const [de, ate] = await livre()
      expect(ate - de).toBeGreaterThan(80)
      // Pelo menos duas linhas do versículo tocado.
      await expect
        .poll(async () => {
          const r = (await verso(page, v).boundingBox())!
          return Math.min(ate, r.y + r.height) - Math.max(de, r.y)
        })
        .toBeGreaterThanOrEqual(Math.min(60, (await verso(page, v).boundingBox())!.height))
      expect(await cortados(page)).toEqual([])
      expect(await apertados(page)).toEqual([])
      expect(await folha.evaluate((d) => d.lastElementChild!.scrollHeight - d.lastElementChild!.clientHeight)).toBe(0)

      await verso(page, v + 1).evaluate((e, y) => scrollBy(0, e.getBoundingClientRect().top - y), ate - 50)
      const n = (await numero(page, v + 1).boundingBox())!
      await page.touchscreen.tap(n.x + n.width / 2, n.y + 12)
      await expect(folha).toHaveAccessibleName(`${nome}:${v}-${v + 1}`)
    }
  })

for (const [width, height] of [
  [160, 284], // 320x568 a 200%
  [187, 333], // 375x667 a 200%
  [422, 195], // 844x390, deitado, a 200%
])
  test(`em ${width}x${height} com a letra no máximo, a folha divide a tela com o versículo, e as ações rolam dentro dela`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await comAjustes(page, { letra: 34, animacoes: 'reduzir' })
    await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
    await numero(page, 16).click()
    const folha = page.getByRole('dialog', { name: 'João 3:16' })
    const alto = (await folha.boundingBox())!.y
    expect(alto).toBeGreaterThan(height * 0.4)
    // O começo do versículo está à vista, sem nada por cima, e nenhuma palavra dele se parte.
    const comeco = await verso(page, 16).evaluate((e) => {
      const passeio = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
      const linhas: DOMRect[][] = []
      for (let n = passeio.nextNode(); n && linhas.length < 2; n = passeio.nextNode()) {
        if (n.parentElement!.closest('button')) continue
        for (const m of n.nodeValue!.matchAll(/\p{L}+/gu)) {
          const r = document.createRange()
          r.setStart(n, m.index)
          r.setEnd(n, m.index + m[0].length)
          linhas.push([...r.getClientRects()])
          if (linhas.length === 2) break
        }
      }
      return linhas.map((l) => ({ pedacos: l.length, topo: l[0].top, base: l[0].bottom }))
    })
    expect(comeco.map((x) => x.pedacos)).toEqual([1, 1])
    expect(comeco[0].topo).toBeGreaterThanOrEqual(0)
    expect(comeco[0].base).toBeLessThanOrEqual(alto)
    expect(await sobraNaLargura(page)).toBeLessThanOrEqual(0)
    expect(await cortados(page)).toEqual([])
    for (const nome of ['Favoritar', 'Anotar', 'Copiar', 'Compartilhar']) {
      const botao = folha.getByRole('button', { name: nome })
      await botao.scrollIntoViewIfNeeded()
      await expect(botao).toBeInViewport({ ratio: 1 })
    }
    // Ao fechar, o cabeçalho volta e não cobre o versículo.
    await folha.getByRole('button', { name: 'Fechar' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const cabecalho = (await page.locator('[data-cabecalho]').boundingBox())!
    expect(cabecalho.y).toBe(0)
    await expect.poll(async () => (await verso(page, 16).boundingBox())!.y).toBeGreaterThanOrEqual(cabecalho.height)
    await expect(numero(page, 16)).toBeInViewport()
  })

test('com a letra do navegador a 200%, o título não fica embaixo dos botões e abre a escolha do capítulo', async ({ page }) => {
  for (const width of [195, 260, 299, 320]) {
    await page.setViewportSize({ width, height: 422 })
    for (const [l, c, nome] of [
      ['JHN', 15, 'João 15'],
      ['1TH', 1, '1 Tessalonicenses 1'],
      ['SNG', 1, 'Cântico dos Cânticos 1'],
      ['DEU', 34, 'Deuteronômio 34'],
      ['LAM', 3, 'Lamentações 3'],
    ] as const) {
      await abrir(page, `/ler?l=${l}&c=${c}`, nome)
      expect.soft(await batidas(page), `${nome} em ${width}`).toEqual([])
      expect.soft(await sobraNaLargura(page), `${nome} em ${width}`).toBeLessThanOrEqual(0)
    }
    await titulo(page, 'Lamentações 3').click()
    await expect(page.getByRole('dialog', { name: 'Escolher capítulo' })).toBeVisible()
  }
})

test('com a letra no máximo em celular pequeno, nada passa da largura nem o sinal da nota se solta da palavra', async ({ page }) => {
  await comAjustes(page, { letra: 34 })
  await page.setViewportSize({ width: 320, height: 568 })
  for (const [l, c, nome] of [
    ['PSA', 119, 'Salmo 119'],
    ['ISA', 53, 'Isaías 53'],
    ['1TH', 1, '1 Tessalonicenses 1'],
    ['ROM', 8, 'Romanos 8'],
  ] as const) {
    await abrir(page, `/ler?l=${l}&c=${c}`, nome)
    expect(await sobraNaLargura(page), nome).toBeLessThanOrEqual(0)
    const soltos = await page.locator('[data-v] button[aria-label^="Nota"]').evaluateAll((sinais) =>
      sinais
        .filter((s) => {
          const r = document.createRange()
          const letra = s.previousSibling!
          r.setStart(letra, letra.textContent!.length - 1)
          r.setEnd(letra, letra.textContent!.length)
          return Math.abs(r.getBoundingClientRect().bottom - s.getBoundingClientRect().bottom) > 30
        })
        .map((s) => s.parentElement!.textContent),
    )
    expect(soltos, nome).toEqual([])
  }
  // o número do versículo não encosta no texto, nem com três algarismos
  await abrir(page, '/ler?l=PSA&c=119&v=150', 'Salmo 119')
  const folga = await verso(page, 150).evaluate((e) => {
    const [n, t] = [document.createRange(), document.createRange()]
    n.selectNodeContents(e.querySelector('[data-numero]')!)
    t.selectNodeContents(e.lastChild!)
    return t.getBoundingClientRect().left - n.getBoundingClientRect().right
  })
  expect(folga).toBeGreaterThan(2)
})

test('alto contraste do aparelho: só o marcado fica sublinhado, e as folhas têm borda', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await abrir(page, '/ler?l=JHN&c=3', 'João 3')
  await numero(page, 2).click()
  await expect(page.getByRole('dialog')).not.toHaveCSS('border-top-width', '0px')
  await page.getByRole('button', { name: 'Azul' }).click()
  await expect(verso(page, 2)).toHaveCSS('text-decoration-line', 'underline')
  await expect(verso(page, 3)).toHaveCSS('text-decoration-line', 'none')
})

test('letra, tema e texto corrido continuam depois de recarregar', async ({ page }) => {
  await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
  await page.getByRole('button', { name: 'Letra e tema' }).click()
  const maior = page.getByRole('button', { name: 'Letra maior' })
  for (let i = 0; i < 7; i++) await maior.click()
  await expect(maior).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('radio', { name: 'Escuro' }).check()
  await page.getByRole('switch', { name: 'Texto corrido' }).click()
  // Mudar a letra não tira a pessoa do versículo.
  await expect(verso(page, 16)).toBeInViewport()
  await page.reload()
  await expect(verso(page, 16)).toBeInViewport({ timeout: 25_000 })
  await expect(verso(page, 16)).toHaveCSS('font-size', '34px')
  await expect(verso(page, 16)).toHaveCSS('display', 'inline')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro')
  expect(await sobraNaLargura(page)).toBeLessThanOrEqual(0)
})

test.describe('escolher', () => {
  test('pelo teclado, com o foco de volta ao fechar', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 2).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'João 3:2' })).toBeVisible()
    // A folha fica no caminho do teclado: voltar um passo leva ao texto e dá para somar outro versículo.
    await page.keyboard.press('Shift+Tab')
    await expect(numero(page, 2)).toBeFocused()
    await numero(page, 3).focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('dialog', { name: 'João 3:2-3' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
  })

  test('andar pelo teclado no cabeçalho não tira o texto do lugar', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=20', 'João 3')
    await numero(page, 1).evaluate((e) => e.focus({ preventScroll: true }))
    const y = await page.evaluate(() => scrollY)
    for (const nome of ['Letra e tema', 'Ouvir']) {
      await page.keyboard.press('Shift+Tab')
      await expect(page.getByRole('button', { name: nome })).toBeFocused()
      await page.waitForTimeout(150)
      expect(await page.evaluate(() => scrollY)).toBe(y)
    }
  })

  test('no toque, o contorno do teclado não aparece por cima do texto', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    for (const v of [2, 3]) {
      await verso(page, v).tap({ position: { x: 150, y: 20 } })
      await expect(numero(page, v)).toHaveAttribute('aria-pressed', 'true')
      expect(await numero(page, v).evaluate((e) => e.matches(':focus-visible'))).toBe(false)
    }
    await page.keyboard.press('Shift+Tab')
    expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(true)
  })

  test('o versículo escolhido não fica atrás da folha', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await numero(page, 2).click()
    const folha = page.getByRole('dialog', { name: 'Salmo 117:2' })
    await expect(folha).toBeVisible()
    await expect.poll(async () => (await verso(page, 2).boundingBox())!.y + (await verso(page, 2).boundingBox())!.height).toBeLessThanOrEqual((await folha.boundingBox())!.y)
  })

  test('selecionar texto com o mouse não escolhe o versículo', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const c = (await verso(page, 2).boundingBox())!
    await page.mouse.move(c.x + 60, c.y + 14)
    await page.mouse.down()
    await page.mouse.move(c.x + 260, c.y + 16, { steps: 5 })
    await page.mouse.up()
    expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(5)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.close()
  })
})

/** Voz de mentira: guarda o que mandaram falar e só termina quando o teste manda. */
interface VozFalsa {
  falas: { texto: string; ritmo: number; voz: string }[]
  acabar: () => void
  falhar: () => void
}
type ComVoz = Window & { vozFalsa: VozFalsa }
const vozFalsa = (page: Page, vozes: { name: string; lang: string; localService: boolean }[]) =>
  page.addInitScript((lista) => {
    let atual: { onend?: () => void; onerror?: () => void } | null = null
    const falas: VozFalsa['falas'] = []
    const s = {
      paused: false,
      pending: false,
      get speaking() {
        return atual !== null
      },
      getVoices: () => lista,
      speak(u: { text: string; rate: number; voice: { name: string }; onend?: () => void; onerror?: () => void }) {
        atual = u
        falas.push({ texto: u.text, ritmo: u.rate, voz: u.voice.name })
      },
      cancel: () => (atual = null),
      resume: () => {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: s })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
    })
    ;(window as unknown as ComVoz).vozFalsa = {
      falas,
      acabar() {
        const u = atual
        atual = null
        u?.onend?.()
      },
      falhar() {
        const u = atual
        atual = null
        u?.onerror?.()
      },
    }
  }, vozes)
const falas = (page: Page) => page.evaluate(() => (window as unknown as ComVoz).vozFalsa.falas)
const falhar = (page: Page) => page.evaluate(() => (window as unknown as ComVoz).vozFalsa.falhar())
/** A fala acaba, e a tela já mostra a seguinte: sem esperar, quem repete até ver um versículo passa dele. */
const acabar = (page: Page) =>
  page.evaluate(async () => {
    ;(window as unknown as ComVoz).vozFalsa.acabar()
    for (let i = 0; i < 2; i++) await new Promise((ok) => requestAnimationFrame(ok))
  })

test.describe('ouvir', () => {
  const BR = { name: 'Brasil', lang: 'pt-BR', localService: true }

  test('começa no versículo escolhido, acompanha, pausa, muda a velocidade e para', async ({ page }) => {
    await vozFalsa(page, [{ name: 'Rede', lang: 'pt-BR', localService: false }, BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles.getByRole('button', { name: 'Versículo 5' })).toBeVisible()
    expect(await falas(page)).toEqual([{ texto: versiculo('JHN', 3, 5), ritmo: 1, voz: 'Brasil' }])
    await acabar(page)
    await expect(controles.getByRole('button', { name: 'Versículo 6' })).toBeVisible()
    await controles.getByRole('button', { name: 'Pausar' }).click()
    await controles.getByRole('radio', { name: 'Devagar' }).check()
    await controles.getByRole('button', { name: 'Continuar' }).click()
    await expect.poll(async () => (await falas(page)).at(-1)).toEqual({ texto: versiculo('JHN', 3, 6), ritmo: 0.8, voz: 'Brasil' })
    for (let v = 7; v <= 9; v++) {
      while (!(await controles.getByRole('button', { name: `Versículo ${v}` }).isVisible())) await acabar(page)
      await expect(verso(page, v)).toBeInViewport({ ratio: 1 })
    }
    await controles.getByRole('button', { name: 'Parar' }).click()
    await expect(controles).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ouvir' })).toBeFocused()
    await acabar(page)
    await expect(controles).toHaveCount(0)
  })

  test('pelo teclado, Parar fica logo depois de Ouvir', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).focus()
    await page.keyboard.press('Enter')
    const parar = page.getByRole('button', { name: 'Parar' })
    await expect(parar).toBeVisible()
    let passos = 0
    while (!(await parar.evaluate((e) => e === document.activeElement)) && passos < 8) {
      await page.keyboard.press('Tab')
      passos++
    }
    expect(passos).toBeLessThan(6)
  })

  test('começar a ouvir perto do fim não marca como lido; ouvir até o fim marca', async ({ page }) => {
    await vozFalsa(page, [BR])
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await abrir(page, '/ler?l=JHN&c=3&v=36', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(controles).toBeVisible()
    await page.waitForTimeout(2600)
    expect(await noBanco(page, 'leituras', 'JHN.3')).toBeNull()

    await abrir(page, '/ler?l=JHN&c=3&v=20', 'João 3')
    await numero(page, 34).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(controles.getByRole('button', { name: 'Versículo 34' })).toBeVisible()
    await page.waitForTimeout(2600)
    expect(await noBanco(page, 'leituras', 'JHN.3')).toBeNull()
    while (!(await controles.getByRole('button', { name: 'Versículo 36' }).isVisible())) await acabar(page)
    while (await controles.isVisible()) await acabar(page)
    await expect.poll(() => noBanco(page, 'leituras', 'JHN.3')).toMatchObject({ cap: 'JHN.3' })
  })

  test('quem rola para outro lugar não é puxado de volta', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles.getByRole('button', { name: 'Versículo 1' })).toBeVisible()
    await verso(page, 30).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const y = await page.evaluate(() => scrollY)
    await acabar(page)
    await expect(controles.getByRole('button', { name: 'Versículo 2' })).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await controles.getByRole('button', { name: 'Versículo 2' }).click()
    await expect(verso(page, 2)).toBeInViewport()
  })

  test('sem voz em português, explica o que fazer', async ({ page }) => {
    await vozFalsa(page, [{ name: 'Inglês', lang: 'en-US', localService: true }])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(page.getByRole('dialog', { name: 'Falta uma voz em português' })).toContainText('Android')
  })

  test('enquanto procura a voz, o botão mostra; a explicação não toma o lugar do que a pessoa abriu', async ({ page }) => {
    await vozFalsa(page, [])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const ouvir = page.getByRole('button', { name: 'Ouvir' })
    const falta = page.getByRole('dialog', { name: 'Falta uma voz em português' })
    const escolher = page.getByRole('dialog', { name: 'Escolher capítulo' })
    await expect(ouvir).toHaveAttribute('aria-busy', 'false')
    await ouvir.click()
    await expect(ouvir).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('status').filter({ hasText: 'Preparando a voz' })).toBeVisible()
    await titulo(page, 'João 3').getByRole('button').click()
    await expect(escolher).toBeVisible()
    await page.waitForTimeout(3200)
    await expect(escolher).toBeVisible()
    await expect(falta).toHaveCount(0)
    // quando a folha fecha, vem a explicação de quem tocou em Ouvir
    await page.getByRole('button', { name: 'Fechar' }).click()
    await expect(falta).toBeVisible()
    await expect(escolher).toHaveCount(0)
    await page.getByRole('button', { name: 'Fechar' }).click()
    await expect(falta).toHaveCount(0)
    await expect(ouvir).toHaveAttribute('aria-busy', 'false')
  })

  test('a voz que falha no meio avisa e continua do mesmo versículo', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    for (let i = 1; i <= 3; i++) {
      await expect.poll(async () => (await falas(page)).length).toBe(i)
      await falhar(page)
    }
    await expect(controles.getByRole('alert')).toHaveText('A voz parou')
    await conferir(page, 'voz parada')
    await controles.getByRole('button', { name: 'Continuar' }).click()
    await expect(controles.getByRole('button', { name: 'Versículo 5' })).toBeVisible()
    expect((await falas(page)).at(-1)?.texto).toBe(versiculo('JHN', 3, 5))
  })

  test('sair da tela para a voz', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect.poll(async () => (await falas(page)).length).toBe(1)
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(false)
  })
})

test('livro que não chega: explica e tenta de novo', async ({ page }) => {
  await page.route(livrosDa(BASE, 'ROM'), (r) => r.abort())
  await page.goto('/ler?l=ROM&c=8')
  await expect(titulo(page, 'Não deu para abrir Romanos')).toBeVisible({ timeout: 25_000 })
  await page.unroute(livrosDa(BASE, 'ROM'))
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(titulo(page, 'Romanos 8')).toBeVisible()
  await expect(verso(page, 1)).toBeVisible()
})

test('o erro antigo não volta depois que a internet volta', async ({ page }) => {
  await page.route(livrosDa(BASE, 'REV'), (r) => r.abort())
  await abrir(page, '/ler?l=JUD&c=1', 'Judas 1')
  const proximo = page.getByRole('link', { name: 'Próximo Apocalipse 1' })
  await proximo.click()
  await expect(titulo(page, 'Não deu para abrir Apocalipse')).toBeVisible()
  await expect(page.getByText('Se aparecer o aviso de nova versão, toque em Atualizar.')).toBeVisible()
  await page.goBack()
  await expect(proximo).toBeAttached()
  await page.unroute(livrosDa(BASE, 'REV'))
  await proximo.click()
  await expect(titulo(page, 'Apocalipse 1')).toBeVisible()
  await expect(verso(page, 1)).toBeVisible()
})

test('sem internet e sem o livro no aparelho: explica e abre sozinho quando a internet volta', async ({ page, context }) => {
  await page.route(livrosDa(BASE, 'ROM'), (r) => r.abort())
  await abrir(page, '/ler?l=ACT&c=28', 'Atos 28')
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Próximo Romanos 1' }).click()
  await expect(titulo(page, 'Romanos ainda não está neste aparelho')).toBeVisible()
  await page.unroute(livrosDa(BASE, 'ROM'))
  await context.setOffline(false)
  await expect(titulo(page, 'Romanos 1')).toBeVisible()
})

for (const tema of ['claro', 'escuro']) {
  test(`acessibilidade, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await vozFalsa(page, [{ name: 'Brasil', lang: 'pt-BR', localService: true }])
    await abrir(page, '/ler?l=PSA&c=22', 'Salmo 22')
    await conferir(page, 'texto')
    for (const [i, cor] of ['Amarelo', 'Laranja', 'Rosa', 'Azul', 'Verde'].entries()) {
      await numero(page, i + 1).click()
      await page.getByRole('button', { name: cor }).click()
    }
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await numero(page, 1).click()
    await conferir(page, 'marcado e folha de ações')
    await page.getByRole('button', { name: 'Anotar', exact: true }).click()
    await page.getByRole('textbox').fill('teste')
    await conferir(page, 'anotação')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('heading', { name: 'Suas anotações neste capítulo' })).toBeVisible()
    await anotarAntes(page, { 'PSA.22': 'o salmo', 'PSA.22.1-3,5': 'longa '.repeat(90), 'PSA.22.3': 'curta', 'PSA.22.8': 'mais', 'PSA.22.9': 'mais', 'PSA.22.10': 'mais', 'PSA.22.11': 'mais' })
    await expect(page.getByRole('button', { name: 'Ver mais da anotação em Salmo 22:1-3, 5' })).toBeAttached()
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await conferir(page, 'suas anotações')
    await page.getByRole('button', { name: /^Ver mais \d+ anotações/ }).click()
    await conferir(page, 'todas as anotações')
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    await conferir(page, 'letra e tema')
    await page.getByRole('switch', { name: 'Texto corrido' }).click()
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await conferir(page, 'voz e texto corrido')
    await page.getByRole('button', { name: 'Parar' }).click()
    await page.getByRole('button', { name: /^Nota do versículo/ }).first().click()
    await conferir(page, 'nota')
    await page.goto('/ler?l=JHN&c=99')
    await expect(titulo(page, 'João tem 21 capítulos')).toBeVisible()
    await conferir(page, 'capítulo que não existe')
  })

  test(`acessibilidade do que falta, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await vozFalsa(page, [{ name: 'Inglês', lang: 'en-US', localService: true }])
    await page.route(livrosDa(BASE, 'ROM'), (r) => r.abort())
    await abrir(page, '/ler?l=ACT&c=28', 'Atos 28')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(page.getByRole('dialog', { name: 'Falta uma voz em português' })).toBeVisible()
    await conferir(page, 'falta de voz')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await titulo(page, 'Atos 28').getByRole('button').click()
    await expect(page.getByRole('dialog', { name: 'Escolher capítulo' })).toBeVisible()
    await conferir(page, 'escolher capítulo')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.getByRole('link', { name: 'Próximo Romanos 1' }).click()
    await expect(titulo(page, 'Não deu para abrir Romanos')).toBeVisible()
    await conferir(page, 'livro que não abriu')
  })
}

test.describe('tamanhos prontos', () => {
  const abrirLetra = (page: Page) => page.getByRole('button', { name: 'Letra e tema' }).click()
  const pronto = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })
  const NOMES = ['Compacto', 'Padrão', 'Grande', 'Baixa visão']

  test('mudam letra, linha e margem juntos, sem tirar a pessoa do lugar, e ficam guardados', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
    const medidas = () => verso(page, 16).evaluate((e) => ({ letra: getComputedStyle(e).fontSize, linha: parseFloat(getComputedStyle(e).lineHeight), margem: getComputedStyle(e.parentElement!).paddingLeft }))
    expect(await medidas()).toEqual({ letra: '20px', linha: 33.6, margem: '24px' })
    await abrirLetra(page)
    await expect(pronto(page, 'Padrão')).toBeChecked()
    await pronto(page, 'Compacto').check()
    expect(await medidas()).toEqual({ letra: '18px', linha: 27, margem: '18px' })
    // com as setas do teclado também
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(pronto(page, 'Grande')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(pronto(page, 'Baixa visão')).toBeChecked()
    expect(await medidas()).toEqual({ letra: '32px', linha: 51.2, margem: '15px' })
    await expect(verso(page, 16)).toBeInViewport()
    await page.reload()
    await expect(verso(page, 16)).toBeInViewport({ timeout: 25_000 })
    expect(await medidas()).toEqual({ letra: '32px', linha: 51.2, margem: '15px' })
    expect(await sobraNaLargura(page)).toBeLessThanOrEqual(0)
  })

  test('o controle fino continua valendo, e a letra guardada antes deles também', async ({ page }) => {
    await comAjustes(page, { letra: 26 })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await expect(verso(page, 1)).toHaveCSS('font-size', '26px')
    await expect(verso(page, 1)).toHaveCSS('line-height', '43.68px')
    await abrirLetra(page)
    for (const nome of NOMES) await expect(pronto(page, nome)).not.toBeChecked()
    await pronto(page, 'Grande').check()
    await page.getByRole('button', { name: 'Letra maior' }).click()
    await expect(verso(page, 1)).toHaveCSS('font-size', '28px')
    await expect(verso(page, 1)).toHaveCSS('line-height', '47.6px')
    await expect(pronto(page, 'Grande')).not.toBeChecked()
  })

  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [195, 422],
  ])
    test(`em ${width}x${height}, os quatro cabem inteiros e sobra texto para ver a mudança`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
      await abrirLetra(page)
      await quieto(page)
      for (const nome of NOMES) {
        const cartao = page.locator('label', { has: pronto(page, nome) })
        await expect(cartao).toBeInViewport({ ratio: 1 })
        const { height: alto, width: largo } = (await cartao.boundingBox())!
        expect(Math.min(alto, largo)).toBeGreaterThanOrEqual(44)
      }
      expect(await cortados(page)).toEqual([])
      const cabecalho = (await page.locator('[data-cabecalho]').boundingBox())!
      expect((await page.getByRole('dialog').boundingBox())!.y - cabecalho.y - cabecalho.height).toBeGreaterThan(60)
      expect(await sobraNaLargura(page)).toBeLessThanOrEqual(0)
    })
})

test('o tempo de leitura aparece no começo do capítulo', async ({ page }) => {
  await abrir(page, '/ler?l=JHN&c=3', 'João 3')
  const tempo = tempoDeLeitura(pesosDoCapitulo(lerLivro('JHN').capitulos[2]).reduce((a, b) => a + b, 0))
  expect(tempo).toMatch(/^Uns \d+ minutos/)
  await expect(page.getByText(tempo, { exact: true })).toBeInViewport({ ratio: 1 })
  await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
  await expect(page.getByText('Menos de 1 minuto de leitura', { exact: true })).toBeVisible()
})

test('"Anterior" é mais leve do que "Próximo", e os dois têm o tamanho de um dedo', async ({ page }) => {
  await abrir(page, '/ler?l=JHN&c=3', 'João 3')
  const [proximo, anterior] = [page.getByRole('link', { name: 'Próximo João 4' }), page.getByRole('link', { name: 'Anterior João 2' })]
  await expect(proximo).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(anterior).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const [p, a] = [(await proximo.boundingBox())!, (await anterior.boundingBox())!]
  expect(a.height).toBeLessThan(p.height)
  expect(a.height).toBeGreaterThanOrEqual(44)
})

test.describe('voltar e repetir na voz', () => {
  const BR = { name: 'Brasil', lang: 'pt-BR', localService: true }
  const controles = (page: Page) => page.getByRole('region', { name: 'Leitura em voz alta' })
  const lendo = (page: Page, v: number) => expect(controles(page).getByRole('button', { name: `Versículo ${v}`, exact: true })).toBeVisible()

  test('voltar lê de novo o versículo anterior, e a tela vai junto', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await lendo(page, 5)
    const voltar = controles(page).getByRole('button', { name: 'Voltar um versículo' })
    await voltar.click()
    await lendo(page, 4)
    await voltar.click()
    await lendo(page, 3)
    await expect(verso(page, 3)).toBeInViewport({ ratio: 1 })
    await expect.poll(async () => (await falas(page)).at(-1)?.texto).toBe(versiculo('JHN', 3, 3).slice(0, (await falas(page)).at(-1)?.texto.length))
    // quem rolou para longe pediu para ouvir de novo: a tela vai até lá
    await verso(page, 30).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await encostar(page)
    await voltar.click()
    await expect(verso(page, 2)).toBeInViewport({ ratio: 1 })
    // em pausa, voltar já lê
    await controles(page).getByRole('button', { name: 'Pausar' }).click()
    await voltar.click()
    await lendo(page, 1)
    await expect(controles(page).getByRole('button', { name: 'Pausar' })).toBeVisible()
  })

  test('repete o trecho escolhido até a pessoa desligar', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=PSA&c=23', 'Salmo 23')
    await numero(page, 1).click()
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const repetir = controles(page).getByRole('button', { name: 'Repetir trecho' })
    await expect(repetir).toHaveAttribute('aria-pressed', 'false')
    await repetir.focus()
    await page.keyboard.press('Enter')
    await expect(repetir).toHaveAttribute('aria-pressed', 'true')
    for (const v of [2, 1, 2, 1]) {
      while (!(await controles(page).getByRole('button', { name: `Versículo ${v}`, exact: true }).isVisible())) await acabar(page)
      await expect(verso(page, v)).toBeInViewport()
    }
    await repetir.click()
    for (const v of [2, 3]) while (!(await controles(page).getByRole('button', { name: `Versículo ${v}`, exact: true }).isVisible())) await acabar(page)
    await lendo(page, 3)
  })

  test('sem trecho escolhido, repete o capítulo', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await controles(page).getByRole('button', { name: 'Repetir capítulo' }).click()
    for (const v of [2, 1]) while (!(await controles(page).getByRole('button', { name: `Versículo ${v}`, exact: true }).isVisible())) await acabar(page)
    await controles(page).getByRole('button', { name: 'Repetir capítulo' }).click()
    while (await controles(page).isVisible()) await acabar(page)
    // Quem ouve de novo começa sem repetir. Com um versículo só, o botão diz isso.
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(controles(page).getByRole('button', { name: 'Repetir versículo' })).toHaveAttribute('aria-pressed', 'false')
  })

  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [195, 422],
  ])
    test(`em ${width}x${height}, os controles cabem e deixam ver o que está sendo lido`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await comAjustes(page, { animacoes: 'reduzir' })
      await vozFalsa(page, [BR])
      await abrir(page, '/ler?l=PSA&c=119&v=105', 'Salmo 119')
      await numero(page, 105).click()
      await page.getByRole('button', { name: 'Ouvir' }).click()
      await lendo(page, 105)
      const c = controles(page)
      for (const b of await c.locator('button, label').all()) {
        await b.scrollIntoViewIfNeeded()
        await expect(b).toBeInViewport({ ratio: 1 })
        expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
      }
      const [topo, base] = [(await page.locator('[data-cabecalho]').boundingBox())!, (await c.boundingBox())!]
      const r = (await verso(page, 105).boundingBox())!
      expect(Math.min(base.y, r.y + r.height) - Math.max(topo.y + topo.height, r.y)).toBeGreaterThan(60)
      expect(await sobraNaLargura(page)).toBeLessThanOrEqual(0)
    })

  for (const tema of ['claro', 'escuro'])
    test(`acessibilidade, tema ${tema}`, async ({ page }) => {
      await comAjustes(page, { tema, animacoes: 'reduzir', letra: 32, tamanho: 'baixa-visao' })
      await vozFalsa(page, [BR])
      await abrir(page, '/ler?l=PSA&c=23', 'Salmo 23')
      await conferir(page, 'tempo e baixa visão')
      await page.getByRole('button', { name: 'Letra e tema' }).click()
      await conferir(page, 'tamanhos prontos')
      await page.getByRole('button', { name: 'Fechar' }).click()
      await numero(page, 2).click()
      await page.getByRole('button', { name: 'Ouvir' }).click()
      await conferir(page, 'voltar e repetir')
      await controles(page).getByRole('button', { name: 'Repetir versículo' }).click()
      await conferir(page, 'repetindo')
      await page.getByRole('button', { name: 'Parar' }).click()
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
      await conferir(page, 'pergunta do fim')
      await page.getByRole('button', { name: 'Anotar este capítulo' }).click()
      await conferir(page, 'anotar com a pergunta')
    })
})

test.describe('tela acesa', () => {
  /** `acesa` conta os pedidos que ninguém soltou. */
  type ComTela = Window & { tela: { pedidos: number; acesa: number } }
  const tela = (page: Page) => page.evaluate(() => ({ ...(window as unknown as ComTela).tela }))
  const telaFalsa = (page: Page, deixa = true) =>
    page.addInitScript((deixa) => {
      const t = ((window as unknown as ComTela).tela = { pedidos: 0, acesa: 0 })
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          async request() {
            t.pedidos++
            if (!deixa) throw new DOMException('não', 'NotAllowedError')
            t.acesa++
            const trava = {
              released: false,
              async release() {
                if (!trava.released) t.acesa--
                trava.released = true
              },
            }
            return trava
          },
        },
      })
    }, deixa)

  test('por 5 minutos desde o último toque ou rolagem', async ({ page }) => {
    await page.clock.install()
    await telaFalsa(page)
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await expect.poll(async () => (await tela(page)).acesa).toBe(1)
    const { pedidos } = await tela(page)
    await page.clock.fastForward('04:00')
    // A rolagem chega depois, e o relógio de mentira não espera por ela.
    await page.evaluate(
      () =>
        new Promise<void>((ok) => {
          addEventListener('scroll', () => ok(), { once: true })
          scrollBy(0, 300)
        }),
    )
    await page.clock.fastForward('04:00')
    // rolar renova o tempo, sem pedir outra vez
    expect(await tela(page)).toEqual({ pedidos, acesa: 1 })
    await page.clock.fastForward('01:10')
    expect((await tela(page)).acesa).toBe(0)
    // um toque acende de novo, e sair da leitura solta
    await numero(page, 5).click()
    await expect.poll(async () => (await tela(page)).acesa).toBe(1)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/biblia/)
    await expect.poll(async () => (await tela(page)).acesa).toBe(0)
  })

  test('onde o aparelho não deixa ou não tem, a leitura segue igual', async ({ page, context }) => {
    await telaFalsa(page, false)
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await expect.poll(async () => (await tela(page)).pedidos).toBeGreaterThan(0)
    const { pedidos } = await tela(page)
    // Rolar não vira um pedido por pixel.
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 40)
    expect((await tela(page)).pedidos - pedidos).toBeLessThan(4)
    const outra = await context.newPage()
    outra.on('pageerror', (e) => {
      throw e
    })
    await outra.addInitScript(() => void Reflect.deleteProperty(Navigator.prototype, 'wakeLock'))
    await abrir(outra, '/ler?l=JHN&c=3', 'João 3')
    expect(await outra.evaluate(() => 'wakeLock' in navigator)).toBe(false)
    await numero(outra, 5).click()
    await expect(outra.getByRole('dialog', { name: 'João 3:5' })).toBeVisible()
  })
})

test('do começo ao fim só com o teclado e sem movimento: tamanho, voz, próximo e pergunta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await vozFalsa(page, [{ name: 'Brasil', lang: 'pt-BR', localService: true }])
  await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
  await expect(page.locator('html')).toHaveAttribute('data-calmo', 'true')
  const alvo = (role: 'button' | 'radio' | 'link', name: string | RegExp) => page.getByRole(role, { name, exact: true })
  /** Anda com Tab até o alvo, que precisa mostrar o foco. Nada pode estar se mexendo no caminho. */
  const ate = async (onde: ReturnType<typeof alvo>) => {
    for (let i = 0; i < 25 && !(await onde.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(onde).toBeFocused()
    await expect(onde).toBeInViewport()
    expect(await onde.evaluate((e) => [e, e.parentElement!].some((x) => getComputedStyle(x).outlineStyle !== 'none'))).toBe(true)
    expect(await page.evaluate(() => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().duration) > 1).length)).toBe(0)
  }

  await ate(alvo('button', 'Letra e tema'))
  await page.keyboard.press('Enter')
  await ate(alvo('radio', 'Padrão'))
  await page.keyboard.press('ArrowRight')
  await expect(alvo('radio', 'Grande')).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(alvo('button', 'Letra e tema')).toBeFocused()

  await page.keyboard.press('Shift+Tab')
  await expect(alvo('button', 'Ouvir')).toBeFocused()
  await page.keyboard.press('Enter')
  await ate(alvo('button', 'Voltar um versículo'))
  await ate(alvo('button', 'Repetir capítulo'))
  await page.keyboard.press('Space')
  await expect(alvo('button', 'Repetir capítulo')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Shift+Tab')
  await expect(alvo('button', 'Voltar um versículo')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(alvo('button', 'Parar')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(alvo('button', 'Ouvir')).toBeFocused()

  await ate(alvo('link', /^Anterior/))
  await ate(alvo('link', /^Próximo/))
  await ate(alvo('button', 'Anotar este capítulo'))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox')).toBeFocused()
  await page.keyboard.type('Só com o teclado')
  await ate(alvo('button', 'Guardar'))
  await page.keyboard.press('Enter')
  await expect(page.getByText('Anotação guardada.')).toBeVisible()
})
