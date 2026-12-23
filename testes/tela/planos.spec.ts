import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { infoLivro } from '../../src/nucleo/livros'
import type { IdPlano, Plano } from '../../src/nucleo/planos'

const PLANOS = JSON.parse(readFileSync('src/conteudo/planos.json', 'utf8')) as Plano[]
const dias = (id: IdPlano) => PLANOS.find((p) => p.id === id)!.dias
/** "PSA.119.1-88" em partes, com a conta feita aqui, à parte do código do app. */
function partes(t: string) {
  const [l, c, vs] = t.split('.')
  return { l, c, vs: vs?.split('-').map(Number) }
}
function nome(t: string) {
  const { l, c, vs } = partes(t)
  return `${infoLivro(l)!.singular} ${c}${vs ? `:${vs.join('-')}` : ''}`
}

const DIA = 86_400_000
const HOJE = Date.UTC(2026, 11, 22) / DIA
const AGORA = new Date('2026-12-22T14:00:00-03:00')
/** Dez da manhã de `d` dias a partir de hoje, em São Paulo. */
const em = (d: number) => (HOJE + d) * DIA + 13 * 3_600_000

const ativo = (id: IdPlano, comecou: number, mais: object = {}) => ({ id, inicio: HOJE - comecou, depois: [], em: em(-comecou), ...mais })
/** Os `n` primeiros dias lidos, um por dia, e mais `hoje` trechos do dia seguinte, lidos hoje. */
const lidos = (id: IdPlano, comecou: number, n: number, hoje = 0) => [
  ...dias(id)
    .slice(0, n)
    .flatMap((d, i) => d.t.map((t) => ({ plano: id, t, em: em(i - comecou) }))),
  ...(dias(id)[n]?.t.slice(0, hoje).map((t) => ({ plano: id, t, em: em(0) })) ?? []),
]

/** Tira os planos de uma tela, para os da próxima não se somarem a eles. */
const esvaziar = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onsuccess = () => {
          const t = r.result.transaction(['planos', 'lidosNoPlano'], 'readwrite')
          t.objectStore('planos').clear()
          t.objectStore('lidosNoPlano').clear()
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
          t.onerror = () => falha(t.error)
        }
      }),
  )
const semear = (page: Page, dados: Record<string, object[]>) =>
  page.evaluate(
    (dados) =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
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
    dados,
  )
const tabela = (page: Page, qual: string) =>
  page.evaluate(
    (t) =>
      new Promise<Record<string, unknown>[]>((ok) => {
        const r = indexedDB.open('graoagrao')
        r.onsuccess = () => {
          const g = r.result.transaction(t).objectStore(t).getAll()
          g.onsuccess = () => {
            r.result.close()
            ok(g.result)
          }
        }
      }),
    qual,
  )
const lidosDe = async (page: Page, id: IdPlano) => (await tabela(page, 'lidosNoPlano')).filter((x) => x.plano === id).map((x) => x.t as string)

async function abrir(page: Page, rota = '/planos') {
  await page.goto(rota)
  await expect(page.locator('main h2').first()).toBeVisible({ timeout: 25_000 })
}
async function comPlanos(page: Page, dados: Record<string, object[]>, rota = '/planos') {
  await abrir(page)
  await semear(page, dados)
  await abrir(page, rota)
}
async function ler(page: Page, rota: string, titulo: string) {
  await page.goto(rota)
  await expect(page.getByRole('heading', { level: 1, name: titulo, exact: true })).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('[data-v]').first()).toBeVisible()
}

const cartao = (page: Page) => page.getByRole('region', { name: /em 1 ano|em 90 dias|em 30 dias|Plano completo|Você chegou/ })
const principal = (page: Page) => cartao(page).getByRole('link')
const quadrado = (page: Page, t: string) => page.getByRole('checkbox', { name: `${nome(t)} lido`, exact: true })
const desfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer' })
const quadro = (page: Page) => page.getByRole('region', { name: 'Plano de leitura' })

async function conferir(page: Page, onde: string) {
  await page.waitForTimeout(500)
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  expect(violations.map((v) => `${onde}: ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([])
}
/** Palavras que não couberam na linha e continuam na de baixo. */
const partidas = (page: Page) =>
  page.evaluate(() => {
    const l: string[] = []
    const passeio = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let n = passeio.nextNode(); n; n = passeio.nextNode())
      for (const m of n.nodeValue!.matchAll(/\p{L}+/gu)) {
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        if (new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1) l.push(m[0])
      }
    return l
  })
const sobra = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
  await page.clock.setFixedTime(AGORA)
})

test.describe('escolher um plano', () => {
  test('apresenta os três, com os minutos por dia', async ({ page }) => {
    await abrir(page)
    for (const [id, titulo] of [
      ['ano', 'Bíblia em 1 ano'],
      ['nt90', 'Novo Testamento em 90 dias'],
      ['salmos30', 'Salmos e Provérbios em 30 dias'],
    ] as const) {
      const media = Math.round(dias(id).reduce((s, d) => s + d.m, 0) / dias(id).length)
      const item = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: titulo }) })
      await expect(item).toContainText(`Cerca de ${media} minutos por dia`)
      await expect(item.getByRole('button', { name: `Começar ${titulo}` })).toBeVisible()
    }
  })

  test('dois toques seguidos em Começar começam um plano só, e dá para desfazer', async ({ page }) => {
    await abrir(page)
    await page.getByRole('button', { name: 'Começar Novo Testamento em 90 dias' }).dblclick()
    await expect(cartao(page)).toContainText(`Dia 1 de 90, cerca de ${dias('nt90')[0].m} minutos`)
    await expect(cartao(page)).toContainText('Termina em 21 de março')
    await expect(page.getByRole('heading', { name: 'Novo Testamento em 90 dias' })).toBeFocused()
    expect((await tabela(page, 'planos')).map((p) => p.id)).toEqual(['nt90'])
    await desfazer(page).click()
    await expect(page.getByRole('button', { name: 'Começar Bíblia em 1 ano' })).toBeVisible()
    expect(await tabela(page, 'planos')).toEqual([])
  })

  test('dá para ter dois planos, e trocar de um para o outro', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 5)], lidosNoPlano: lidos('nt90', 5, 5) })
    await page.getByRole('button', { name: 'Começar Salmos e Provérbios em 30 dias' }).click()
    await expect(cartao(page)).toContainText('Dia 1 de 30')
    await page.getByRole('button', { name: /^Novo Testamento em 90 dias/ }).click()
    await expect(cartao(page)).toContainText('Dia 6 de 90')
    await expect(page.getByRole('heading', { name: 'Novo Testamento em 90 dias' })).toBeFocused()
    await expect(page.getByRole('button', { name: /^Salmos e Provérbios em 30 dias/ })).toContainText('Dia 1. Hoje: Salmos 1 a')
  })

  test('aparelho que não guarda: explica, e a tela continua', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('não', 'SecurityError')
      }
    })
    await abrir(page)
    await page.getByRole('button', { name: 'Começar Bíblia em 1 ano' }).click()
    await expect(page.getByText('Este aparelho não deixou guardar o plano.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Começar Bíblia em 1 ano' })).toBeVisible()
  })
})

test.describe('a leitura de hoje', () => {
  const [hoje, amanha] = [dias('nt90')[11], dias('nt90')[12]]

  test('marca e desmarca à mão até fazer a de hoje, e oferece a de amanhã', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 11)], lidosNoPlano: lidos('nt90', 11, 11, 1) })
    await expect(cartao(page)).toContainText(`Dia 12 de 90, cerca de ${hoje.m} minutos`)
    await expect(quadrado(page, hoje.t[0])).toBeChecked()
    await expect(principal(page)).toHaveText(`Ler ${nome(hoje.t[1])}`)
    for (const t of hoje.t.slice(1)) await quadrado(page, t).check()
    await expect(cartao(page).getByRole('status')).toHaveText('Leitura de hoje feita')
    await expect(principal(page)).toHaveText('Adiantar a leitura de amanhã')
    const { l, c } = partes(amanha.t[0])
    await expect(principal(page)).toHaveAttribute('href', `/ler?l=${l}&c=${c}&de=planos`)
    await quadrado(page, hoje.t[0]).uncheck()
    await expect(principal(page)).toHaveText(`Ler ${nome(hoje.t[0])}`)
    expect(await lidosDe(page, 'nt90')).not.toContain(hoje.t[0])
  })

  test('marcar sem querer e desmarcar não conta o dia nem a missão de ler; com outra leitura hoje, conta', async ({ page }) => {
    const missoes = async () => (await tabela(page, 'partidas')).filter((p) => p.jogo === 'missao').map((p) => p.modo)
    await comPlanos(page, { planos: [ativo('nt90', 11)], lidosNoPlano: lidos('nt90', 11, 11) })
    await quadrado(page, hoje.t[0]).check()
    await expect.poll(async () => (await tabela(page, 'dias')).map((d) => d.dia)).toEqual([HOJE])
    expect(await missoes()).toEqual(['ler'])
    await quadrado(page, hoje.t[0]).uncheck()
    await expect.poll(() => tabela(page, 'dias')).toEqual([])
    expect(await missoes()).toEqual([])

    await quadrado(page, hoje.t[0]).check()
    await quadrado(page, hoje.t[1]).check()
    await quadrado(page, hoje.t[0]).uncheck()
    await expect.poll(() => lidosDe(page, 'nt90')).not.toContain(hoje.t[0])
    expect((await tabela(page, 'dias')).map((d) => d.dia)).toEqual([HOJE])
    expect(await missoes()).toEqual(['ler'])
  })

  test('só com o teclado', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 11)], lidosNoPlano: lidos('nt90', 11, 11) })
    await principal(page).focus()
    await page.keyboard.press('Tab')
    await expect(quadrado(page, hoje.t[0])).toBeFocused()
    await page.keyboard.press('Space')
    await expect(quadrado(page, hoje.t[0])).toBeChecked()
    await expect(quadrado(page, hoje.t[0])).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/ler\?.*de=planos/)
  })

  test('o dia vira com a tela aberta', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 11)], lidosNoPlano: lidos('nt90', 11, 11, hoje.t.length) })
    await expect(cartao(page)).toContainText('Dia 12 de 90')
    await expect(cartao(page)).toContainText('Leitura de hoje feita')
    await page.clock.setFixedTime(new Date('2026-12-23T07:00:00-03:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(cartao(page)).toContainText('Dia 13 de 90')
    await expect(principal(page)).toHaveText(`Ler ${nome(amanha.t[0])}`)
    await expect(page.getByText('Como você quer seguir?')).toBeHidden()
  })
})

test.describe('depois de uma pausa', () => {
  const pausa = { planos: [ativo('nt90', 39)], lidosNoPlano: lidos('nt90', 39, 36) }

  test('três escolhas, sem cobrança, com desfazer', async ({ page }) => {
    await comPlanos(page, pausa)
    const opcoes = page.getByRole('radiogroup', { name: 'Como você quer seguir?' })
    await expect(opcoes.getByRole('radio')).toHaveCount(3)
    await expect(page.locator('main')).not.toContainText(/atras|perd|devia|parad/i)
    await expect(cartao(page)).toContainText('Dia 37 de 90')

    await opcoes.getByRole('radio', { name: /Seguir a partir de hoje/ }).check()
    await expect(cartao(page)).toContainText('Dia 40 de 90')
    await expect(cartao(page)).toContainText('Termina em 10 de fevereiro')
    await expect(page.getByRole('heading', { name: 'Ler depois' })).toBeVisible()
    for (const d of dias('nt90').slice(36, 38)) for (const t of d.t) await expect(quadrado(page, t)).toBeVisible()
    await desfazer(page).click()
    await expect(page.getByRole('heading', { name: 'Ler depois' })).toBeHidden()
    await expect(cartao(page)).toContainText('Dia 37 de 90')
    await expect(opcoes.getByRole('radio', { checked: true })).toHaveCount(0)

    await opcoes.getByRole('radio', { name: /Manter a data final.*10 de fevereiro.*minutos por dia/ }).check()
    await expect(cartao(page)).toContainText('Termina em 10 de fevereiro')
    await opcoes.getByRole('radio', { name: /Continuar de onde parei/ }).check()
    await expect(cartao(page)).toContainText('Termina em 13 de fevereiro')
    await abrir(page)
    await expect(cartao(page)).toContainText('Termina em 13 de fevereiro')
    await expect(opcoes).toBeHidden()
  })

  test('leu hoje um pedaço e escolheu seguir a partir de hoje: a leitura de hoje ainda é a do calendário', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 39)], lidosNoPlano: lidos('nt90', 39, 36, 1) })
    await page.getByRole('radio', { name: /Seguir a partir de hoje/ }).check()
    await expect(cartao(page)).toContainText('Dia 40 de 90')
    await expect(principal(page)).toHaveText(`Ler ${nome(dias('nt90')[39].t[0])}`)
    // Cada trecho aparece uma vez só na tela.
    const nomes = await page.getByRole('checkbox').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')))
    expect(new Set(nomes).size).toBe(nomes.length)
  })

  test('manteve a data e parou de novo: as escolhas voltam, sem cobrança', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 49, { fim: HOJE + 40, em: em(-20) })], lidosNoPlano: lidos('nt90', 49, 20) })
    const opcoes = page.getByRole('radiogroup', { name: 'Como você quer seguir?' })
    await expect(opcoes.getByRole('radio')).toHaveCount(3)
    await expect(cartao(page)).toContainText('Termina em 31 de janeiro')
    await expect(page.locator('main')).not.toContainText(/atras|perd|devia|parad/i)
    await opcoes.getByRole('radio', { name: /Manter a data final.*31 de janeiro/ }).check()
    // A tela responde antes de o aparelho guardar. Este aviso só vem depois.
    await expect(page.getByText('A data final continua a mesma')).toBeVisible()
    await abrir(page)
    await expect(cartao(page)).toContainText('Termina em 31 de janeiro')
    await expect(opcoes).toBeHidden()
  })

  test('a escolha e a caixinha respondem no toque, sem esperar o aparelho guardar', async ({ page }) => {
    await comPlanos(page, pausa)
    const noToque = (e: HTMLInputElement) => {
      e.click()
      return new Promise((ok) => queueMicrotask(() => ok(e.checked)))
    }
    expect(await page.getByRole('radio', { name: /Continuar de onde parei/ }).evaluate(noToque)).toBe(true)
    expect(await quadrado(page, dias('nt90')[36].t[0]).evaluate(noToque)).toBe(true)
    await expect(cartao(page)).toContainText('Termina em 13 de fevereiro')
    await expect.poll(() => lidosDe(page, 'nt90')).toContain(dias('nt90')[36].t[0])
  })

  test('a lista Ler depois não conta como a leitura de hoje', async ({ page }) => {
    const guardados = dias('nt90').slice(30, 39).flatMap((d) => d.t)
    await comPlanos(page, { planos: [ativo('nt90', 39, { depois: guardados })], lidosNoPlano: lidos('nt90', 39, 30) })
    await expect(page.getByText(`${guardados.length} trechos guardados`)).toBeVisible()
    await expect(quadrado(page, guardados[5])).toBeHidden()
    await page.getByRole('button', { name: `Mostrar todos os ${guardados.length}` }).click()
    await expect(quadrado(page, guardados[5])).toBeFocused()
    await quadrado(page, guardados[0]).check()
    await expect(page.getByText(`${guardados.length - 1} trechos guardados`)).toBeVisible()
    await expect(cartao(page)).toContainText('Dia 40 de 90')
    await expect(cartao(page)).toContainText('Hoje: ')
  })
})

test.describe('parar e terminar', () => {
  test('parar pede confirmação e tem desfazer', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 11)], lidosNoPlano: lidos('nt90', 11, 11) })
    await page.getByRole('button', { name: 'Parar este plano' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Continuar no plano' }).click()
    await expect(cartao(page)).toContainText('Dia 12 de 90')
    await page.getByRole('button', { name: 'Parar este plano' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Parar o plano' }).click()
    await expect(page.getByRole('button', { name: 'Começar Novo Testamento em 90 dias' })).toBeVisible()
    expect(await tabela(page, 'lidosNoPlano')).toEqual([])
    await desfazer(page).click()
    await expect(cartao(page)).toContainText('Dia 12 de 90')
    expect(await lidosDe(page, 'nt90')).toHaveLength(dias('nt90').slice(0, 11).flatMap((d) => d.t).length)
  })

  test('o último trecho leva à celebração, e começar de novo não apaga que já completou', async ({ page }) => {
    const ultimo = dias('salmos30')[29]
    await comPlanos(page, { planos: [ativo('salmos30', 29)], lidosNoPlano: lidos('salmos30', 29, 29, ultimo.t.length - 1) })
    await expect(cartao(page)).toContainText('Termina hoje')
    await quadrado(page, ultimo.t.at(-1)!).check()
    await expect(page.getByRole('heading', { name: 'Plano completo' })).toBeFocused()
    await expect(cartao(page)).toContainText('De 23 de novembro a 22 de dezembro de 2026')
    await desfazer(page).click()
    await expect(cartao(page)).toContainText('Dia 30 de 30')
    await quadrado(page, ultimo.t.at(-1)!).check()
    await page.getByRole('button', { name: 'Começar de novo' }).click()
    await expect(cartao(page)).toContainText('Dia 1 de 30')
    await expect(quadrado(page, dias('salmos30')[0].t[0])).not.toBeChecked()
    await page.getByRole('button', { name: 'Parar este plano' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Parar o plano' }).click()
    await expect(page.getByText('Você já completou este plano')).toBeVisible()
  })
})

test.describe('na leitura', () => {
  const [hoje] = dias('nt90')

  test('do plano para a leitura, de um trecho ao outro, e de volta', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 0), ativo('ano', 3)], lidosNoPlano: lidos('ano', 3, 3) })
    await principal(page).click()
    for (const [i, t] of hoje.t.entries()) {
      await expect(page.getByRole('heading', { level: 1, name: nome(t), exact: true })).toBeVisible({ timeout: 25_000 })
      await page.getByRole('button', { name: 'Marcar como lido' }).click()
      if (i === hoje.t.length - 1) break
      await expect(quadro(page).getByRole('status')).toHaveText(`${i + 1} de ${hoje.t.length} lidos hoje`)
      await quadro(page).getByRole('link', { name: `Próxima leitura do plano ${nome(hoje.t[i + 1])}` }).click()
    }
    await expect(quadro(page).getByRole('status')).toHaveText('Leitura de hoje feita')
    await expect(quadro(page).getByRole('link')).toHaveCount(0)
    await page.getByRole('button', { name: 'Voltar ao plano' }).click()
    await expect(cartao(page)).toContainText('Dia 1 de 90')
    await expect(cartao(page)).toContainText('Leitura de hoje feita')
  })

  test('ler até o fim, fora do plano, marca em todos os planos, e desfazer desmarca', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 0), ativo('ano', 3)] })
    await ler(page, '/ler?l=MAT&c=3', 'Mateus 3')
    await page.getByRole('navigation', { name: 'Outros capítulos' }).scrollIntoViewIfNeeded()
    await expect(page.getByText('Capítulo lido e marcado no plano')).toBeVisible()
    await expect(quadro(page)).toBeHidden()
    expect(await tabela(page, 'lidosNoPlano')).toEqual([expect.objectContaining({ plano: 'ano', t: 'MAT.3' }), expect.objectContaining({ plano: 'nt90', t: 'MAT.3' })])
    expect(await tabela(page, 'dias')).toHaveLength(1)
    await desfazer(page).click()
    await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
    await expect.poll(() => tabela(page, 'lidosNoPlano')).toEqual([])
    expect(await tabela(page, 'dias')).toEqual([])
    expect(await tabela(page, 'partidas')).toEqual([])
  })

  test('capítulo relido para o plano: desfazer tira só a marca do plano, e a leitura de antes fica', async ({ page }) => {
    const antiga = { cap: 'PSA.117', em: Date.now() - 7 * 86_400_000 }
    await comPlanos(page, { planos: [ativo('salmos30', 0)], leituras: [antiga] })
    await ler(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await expect(page.getByText('Capítulo lido e marcado no plano')).toBeVisible({ timeout: 25_000 })
    await desfazer(page).evaluate((b: HTMLElement) => {
      b.click()
      setTimeout(() => b.click(), 200)
    })
    await expect.poll(() => tabela(page, 'lidosNoPlano')).toEqual([])
    await page.waitForTimeout(500)
    await expect(page.getByText('Capítulo lido', { exact: true })).toBeVisible()
    expect(await tabela(page, 'leituras')).toEqual([antiga])
    // Tirar a leitura antiga é outro toque, com outro nome.
    await page.getByRole('button', { name: 'Marcar como não lido' }).click()
    await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
    expect(await tabela(page, 'leituras')).toEqual([])
  })

  test('desfazer não tira o que já estava marcado antes', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 0)], lidosNoPlano: lidos('nt90', 0, 0, 1) })
    await ler(page, `/ler?l=MAT&c=1&de=planos`, 'Mateus 1')
    await page.getByRole('button', { name: 'Marcar como lido' }).click()
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    await desfazer(page).click()
    await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
    expect(await lidosDe(page, 'nt90')).toEqual([hoje.t[0]])
  })

  test('quem teve tempo de ler e segue assim que chega ao fim não perde o capítulo; quem só passou não marca', async ({ page }) => {
    await comPlanos(page, { planos: [ativo('nt90', 0)] })
    await principal(page).click()
    await expect(page.getByRole('heading', { level: 1, name: nome(hoje.t[0]), exact: true })).toBeVisible({ timeout: 25_000 })
    const seguir = async (i: number) => {
      const proxima = quadro(page).getByRole('link', { name: `Próxima leitura do plano ${nome(hoje.t[i])}` })
      await proxima.scrollIntoViewIfNeeded()
      await proxima.click()
      await expect(page.getByRole('heading', { level: 1, name: nome(hoje.t[i]), exact: true })).toBeVisible()
    }
    await seguir(1)
    await page.clock.setFixedTime(new Date(AGORA.getTime() + 10 * 60_000))
    await seguir(2)
    await expect(quadro(page).getByRole('status')).toHaveText(`1 de ${hoje.t.length} lidos hoje`)
    expect(await lidosDe(page, 'nt90')).toEqual([hoje.t[1]])
    expect((await tabela(page, 'leituras')).map((x) => x.cap)).toEqual([hoje.t[1]])
  })

  test('quem adianta segue até o fim do dia de amanhã', async ({ page }) => {
    const amanha = dias('nt90')[1]
    await comPlanos(page, { planos: [ativo('nt90', 0)], lidosNoPlano: lidos('nt90', 0, 0, hoje.t.length) })
    await principal(page).click()
    await expect(page.getByRole('heading', { level: 1, name: nome(amanha.t[0]), exact: true })).toBeVisible({ timeout: 25_000 })
    await expect(quadro(page).getByRole('status')).toHaveText('Leitura de hoje feita')
    await expect(quadro(page).getByRole('link')).toHaveText(`Próxima leitura do plano ${nome(amanha.t[1])}`)
    await page.getByRole('button', { name: 'Marcar como lido' }).click()
    await expect(quadro(page).getByRole('link')).toHaveText(`Próxima leitura do plano ${nome(amanha.t[1])}`)
  })

  test.describe('Salmo 119, em duas partes', () => {
    const [um, dois] = PLANOS.flatMap((p) => p.dias.flatMap((d) => d.t)).filter((t) => t.startsWith('PSA.119.'))
    const plano = { planos: [ativo('salmos30', 0)] }

    test('o capítulo inteiro marca as duas', async ({ page }) => {
      await comPlanos(page, plano)
      await ler(page, '/ler?l=PSA&c=119', 'Salmo 119')
      await page.getByRole('button', { name: 'Marcar como lido' }).click()
      await expect.poll(() => lidosDe(page, 'salmos30')).toEqual([um, dois])
    })

    test('a segunda, aberta pelo plano, marca só ela', async ({ page }) => {
      await comPlanos(page, plano)
      const { vs } = partes(dois)
      await ler(page, `/ler?l=PSA&c=119&v=${vs[0]}&de=planos`, 'Salmo 119')
      await expect(page.locator(`[data-v="${vs[0]}"]`)).toBeInViewport()
      await page.getByRole('button', { name: 'Marcar como lido' }).click()
      await expect.poll(() => lidosDe(page, 'salmos30')).toEqual([dois])
    })

    test('a primeira se marca ao passar do último versículo dela, com desfazer', async ({ page }) => {
      await comPlanos(page, plano)
      const { vs } = partes(um)
      await ler(page, `/ler?l=PSA&c=119&v=${vs[0]}&de=planos`, 'Salmo 119')
      await page.waitForTimeout(2500)
      expect(await lidosDe(page, 'salmos30')).toEqual([])
      await page.locator(`[data-v="${vs[1] + 1}"]`).evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await expect(page.getByText(`${nome(um)} marcado no plano`)).toBeVisible()
      expect(await lidosDe(page, 'salmos30')).toEqual([um])
      expect(await tabela(page, 'dias')).toHaveLength(1)
      await desfazer(page).first().click()
      await expect.poll(() => lidosDe(page, 'salmos30')).toEqual([])
      expect(await tabela(page, 'dias')).toEqual([])
    })
  })
})

test.describe('no Início', () => {
  test('sem plano, um atalho', async ({ page }) => {
    await abrir(page, '/')
    // Na primeira visita o Início só mostra por onde começar.
    await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible()
    await semear(page, { posicoes: [{ livro: 'JHN', c: 3, v: 1, em: em(-1) }] })
    await abrir(page, '/')
    await page.getByRole('link', { name: /Planos de leitura/ }).click()
    await expect(page).toHaveURL(/\/planos$/)
  })

  test('mostra o plano lido por último, o que ler e o que já foi feito', async ({ page }) => {
    const t = dias('nt90')[11].t
    await comPlanos(page, { planos: [ativo('nt90', 11), ativo('ano', 1)], lidosNoPlano: lidos('nt90', 11, 11, 1) }, '/')
    const hoje = page.getByRole('region', { name: 'Para hoje' })
    await expect(hoje).toContainText('Do seu plano: dia 12 de 90')
    await expect(hoje.getByRole('link', { name: `Ler ${nome(t[1])}` })).toHaveAttribute('href', /de=planos/)
    const atalho = page.getByRole('link', { name: /^Planos de leitura/ })
    await expect(atalho).toContainText('dia 12')
    await semear(page, { lidosNoPlano: lidos('nt90', 11, 11, t.length) })
    await abrir(page, '/')
    // Lida a parte de hoje, é a vez do outro plano.
    await expect(hoje).toContainText('Do seu plano: dia 1 de 365')
    await atalho.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Planos de leitura' })).toBeVisible()
    await expect(cartao(page)).toContainText('Dia 12 de 90')
    // Lidos os dois, nenhum pede mais nada.
    await semear(page, { lidosNoPlano: lidos('ano', 1, 0, dias('ano')[0].t.length) })
    await abrir(page, '/')
    await expect(hoje).toBeVisible()
    await expect(hoje).not.toContainText('Do seu plano')
  })
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolar para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.addInitScript((tema) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema })), tema)
    await abrir(page)
    await conferir(page, 'sem plano')
    expect(await sobra(page)).toBe(0)
    await semear(page, { planos: [ativo('nt90', 39), ativo('ano', 3)], lidosNoPlano: lidos('nt90', 39, 36, 1) })
    await abrir(page)
    await conferir(page, 'com plano e pausa')
    expect(await sobra(page)).toBe(0)
    await page.getByRole('radio', { name: /Seguir a partir de hoje/ }).check()
    await conferir(page, 'ler depois')
    await page.getByRole('button', { name: 'Parar este plano' }).click()
    await conferir(page, 'parar')
    await page.keyboard.press('Escape')
    await semear(page, { planos: [ativo('salmos30', 29, { em: em(1) })], lidosNoPlano: lidos('salmos30', 29, 30) })
    await abrir(page)
    await expect(page.getByRole('heading', { name: 'Plano completo' })).toBeVisible()
    await conferir(page, 'completo')
    await ler(page, '/ler?l=MAT&c=1&de=planos', 'Mateus 1')
    await quadro(page).scrollIntoViewIfNeeded()
    await conferir(page, 'na leitura')
  })

// Os celulares de 390 e de 320 com a tela ampliada a 200%.
for (const [width, height] of [
  [195, 422],
  [160, 284],
])
  test(`tela ampliada a 200%, ${width} de largura: nada passa do lado, e nenhuma palavra se parte no meio`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const telas: [string, Record<string, object[]>][] = [
      ['Plano completo', { planos: [ativo('salmos30', 29, { em: em(-29) }), ativo('nt90', 5)], lidosNoPlano: lidos('salmos30', 29, 30) }],
      ['Você chegou ao último dia', { planos: [ativo('salmos30', 29, { depois: ['PSA.19'] })], lidosNoPlano: lidos('salmos30', 29, 30).filter((x) => x.t !== 'PSA.19') }],
      ['Bíblia em 1 ano', { planos: [ativo('ano', 60)], lidosNoPlano: lidos('ano', 60, 50) }],
    ]
    await abrir(page)
    for (const [titulo, dados] of telas) {
      await esvaziar(page)
      await semear(page, dados)
      await abrir(page)
      await expect(cartao(page).getByRole('heading')).toHaveText(titulo)
      expect(await sobra(page), titulo).toBe(0)
      expect(await partidas(page), titulo).toEqual([])
    }
  })
