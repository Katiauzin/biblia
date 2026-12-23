import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { NADA } from '../../src/nucleo/backup'
import type { Guardado } from '../../src/nucleo/guardados'
import { TRECHOS_DE_LIVROS, type Embaralhado, type Lacuna, type Linha, type Par, type Personagem, type TemaDaGrade } from '../../src/nucleo/jogos'
import { LIVROS } from '../../src/nucleo/livros'
import type { Pergunta } from '../../src/nucleo/perguntas'

/** O que a pessoa guardou não se perde nem conta errado, qualquer que seja a tela. */
const PERGUNTAS = JSON.parse(readFileSync('conteudo/perguntas.json', 'utf8')) as Pergunta[]
const em = (quando: string) => new Date(`2026-12-${quando}-03:00`)
const DIA = (n: number) => Date.UTC(2026, 11, n) / 86_400_000

/** Tudo o que está no aparelho. As missões do dia moram junto das partidas, mas aqui vêm separadas. */
async function guardado(page: Page) {
  const { partidas, ...tudo } = await noAparelho(page)
  return { ...tudo, partidas: partidas.filter((p) => p.jogo !== 'missao'), missoes: partidas.filter((p) => p.jogo === 'missao').map((p) => p.modo) }
}
const noAparelho = (page: Page) =>
  page.evaluate(async (vazio) => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const nomes = [...pedido.result.objectStoreNames]
    // O app ainda não abriu o banco dele.
    if (!nomes.length) return pedido.result.close(), vazio
    const t = pedido.result.transaction(nomes)
    const tudo: Record<string, unknown[]> = {}
    for (const n of nomes) {
      const r = t.objectStore(n).getAll()
      await new Promise((ok) => (r.onsuccess = ok))
      tudo[n] = r.result
    }
    pedido.result.close()
    return tudo as unknown as Guardado
  }, NADA)
const dias = async (page: Page) => (await guardado(page)).dias.map((d) => d.dia)

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const pecas = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
const retorno = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const cartao = (page: Page) => page.getByRole('region', { name: 'Desafio do dia' })
/** Passa do instante em que a tela ignora o segundo toque de um toque duplo. */
const respirar = (page: Page) => page.waitForTimeout(420)

async function responder(page: Page, certo = true) {
  await expect(pecas(page)).toHaveCount(4, { timeout: 25_000 })
  const texto = await titulo(page).innerText()
  const q = PERGUNTAS.find((x) => x.pergunta === texto)!
  await respirar(page)
  await pecas(page).getByText(certo ? q.resposta : q.alternativas.find((a) => a !== q.resposta)!, { exact: true }).click()
  await expect(retorno(page)).toBeVisible()
}
async function seguir(page: Page) {
  await respirar(page)
  await retorno(page).getByRole('button', { name: /Próxima|Ver resultado/ }).click()
}
async function jogar(page: Page, como: boolean[]) {
  for (const certo of como) {
    await responder(page, certo)
    await seguir(page)
  }
}
async function treino(page: Page) {
  await page.goto('/quiz')
  await page.getByRole('radio', { name: 'Treino' }).check({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Começar' }).click()
}
/** Outra aba do mesmo aparelho, com uma cópia do que esta tem: é o "duplicar guia" do navegador. */
async function duplicar(page: Page): Promise<Page> {
  const [outra] = await Promise.all([page.context().waitForEvent('page'), page.evaluate(() => void window.open(location.href))])
  return outra
}
async function doisToques(page: Page, onde: Locator, vao: number) {
  await onde.scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await onde.boundingBox())!
  await page.touchscreen.tap(x + width / 2, y + height / 2)
  await page.waitForTimeout(vao)
  await page.touchscreen.tap(x + width / 2, y + height / 2)
}

test.describe('o fim do capítulo', () => {
  const marcar = (page: Page) => page.getByRole('button', { name: 'Marcar como lido' })
  const abrir = async (page: Page, onde: string) => {
    await page.goto(`/ler?l=PSA&c=${onde}`)
    await expect(page.locator('[data-v="1"]')).toBeVisible({ timeout: 25_000 })
  }

  test('dois toques em "Marcar como lido" marcam', async ({ page }) => {
    // Capítulos compridos, que o app não marca sozinho durante o teste.
    for (const [c, vao] of [[78, 150], [89, 250], [105, 340]]) {
      await abrir(page, String(c))
      await doisToques(page, marcar(page), vao)
      await expect(page.getByText('Capítulo lido')).toBeVisible()
      await page.waitForTimeout(600)
      expect((await guardado(page)).leituras.map((x) => x.cap)).toContain(`PSA.${c}`)
      await expect(page.getByRole('button', { name: 'Desfazer' })).toBeVisible()
    }
  })

  test('marcar sem querer e desfazer não conta o dia; com outra leitura hoje, conta', async ({ page }) => {
    await abrir(page, '119')
    await marcar(page).click()
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    expect(await dias(page)).toHaveLength(1)
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect(marcar(page)).toBeVisible()
    expect(await guardado(page)).toMatchObject({ leituras: [], dias: [] })
    await page.goto('/')
    await expect(page.getByText('Um capítulo ou um jogo já vira tecido.')).toBeVisible({ timeout: 25_000 })

    await abrir(page, '78')
    await marcar(page).click()
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    await abrir(page, '119')
    await marcar(page).click()
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect(marcar(page)).toBeVisible()
    expect(await dias(page)).toHaveLength(1)
  })
})

test('desfazer uma marca não tira o dia que uma releitura já tinha contado', async ({ page }) => {
  await page.goto('/voce')
  await expect(page.getByText('O que você ler até o fim aparece aqui.')).toBeVisible({ timeout: 25_000 })
  await page.evaluate(async () => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const t = r.result.transaction('leituras', 'readwrite')
    t.objectStore('leituras').put({ cap: 'PSA.117', em: Date.now() - 3 * 86_400_000 })
    await new Promise((ok) => (t.oncomplete = ok))
    r.result.close()
  })
  // Curto e já lido: chegar ao fim dele é reler.
  await page.goto('/ler?l=PSA&c=117')
  await expect.poll(async () => (await dias(page)).length, { timeout: 25_000 }).toBe(1)
  await page.goto('/ler?l=PSA&c=119')
  await page.getByRole('button', { name: 'Marcar como lido' }).click({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
  const g = await guardado(page)
  expect(g.leituras.map((x) => x.cap)).toEqual(['PSA.117'])
  expect(g.dias).toHaveLength(1)
})

test('uma leitura com o relógio adiantado não prende o "Continuar lendo"', async ({ page }) => {
  await page.clock.setFixedTime(em('24T09:00:00'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible({ timeout: 25_000 })
  await page.evaluate(async (posicoes) => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const t = r.result.transaction('posicoes', 'readwrite')
    for (const p of posicoes) t.objectStore('posicoes').put(p)
    await new Promise((ok) => (t.oncomplete = ok))
    r.result.close()
  }, [{ livro: 'GEN', c: 5, v: 3, em: Date.parse('2027-12-22T12:00:00Z') }, { livro: 'JHN', c: 4, v: 2, em: +em('23T09:00:00') }])
  await page.reload()
  await expect(page.getByRole('link', { name: /^Continuar/ }).first()).toHaveAttribute('href', /l=JHN&c=4/, { timeout: 25_000 })
})

test.describe('partidas', () => {
  test('o treino começado em outro dia e terminado hoje conta para hoje', async ({ page }) => {
    await page.clock.setFixedTime(em('21T22:00:00'))
    await treino(page)
    await jogar(page, Array(9).fill(true))
    await page.clock.setFixedTime(em('24T10:00:00'))
    await page.reload()
    await jogar(page, [true])
    await expect(titulo(page)).toHaveText('Você acertou todas as 10')
    expect(await dias(page)).toEqual([DIA(24)])
    await page.goto('/')
    await expect(page.getByText('Hoje já virou tecido.')).toBeVisible({ timeout: 25_000 })
  })

  test('o desafio que ficou pela metade dias atrás, sem o X, dá lugar ao de hoje', async ({ page }) => {
    await page.clock.setFixedTime(em('20T21:00:00'))
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Começar' }).click()
    await jogar(page, [true])
    await page.goBack()
    await expect(cartao(page).getByRole('link', { name: 'Continuar' })).toBeVisible()

    await page.clock.setFixedTime(em('24T10:00:00'))
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Começar' }).click()
    await expect(page.getByRole('img', { name: '0 de 5 respondidas' })).toBeVisible()
    await jogar(page, Array(5).fill(true))
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    await expect(page.getByRole('button', { name: 'Fazer o desafio de hoje' })).toHaveCount(0)
    const { partidas, missoes } = await guardado(page)
    expect(partidas.map((p) => p.dia)).toEqual([DIA(24)])
    expect(missoes).toEqual(['jogar'])
    expect(await dias(page)).toEqual([DIA(24)])
  })

  test('na aba duplicada, o mesmo treino conta uma vez', async ({ page }) => {
    await treino(page)
    await jogar(page, Array(9).fill(true))
    const outra = await duplicar(page)
    for (const p of [page, outra]) {
      await jogar(p, [true])
      await expect(titulo(p)).toHaveText('Você acertou todas as 10')
    }
    const { partidas, missoes } = await guardado(page)
    expect(partidas).toHaveLength(1)
    expect(missoes).toEqual(['jogar'])
  })

  test('o desafio terminado em duas abas mostra nas duas o resultado que valeu', async ({ page }) => {
    await page.goto('/quiz')
    await page.getByRole('radio', { name: 'Desafio do dia' }).check({ timeout: 25_000 })
    await page.getByRole('button', { name: 'Começar' }).click()
    await jogar(page, [true, true])
    const outra = await page.context().newPage()
    await outra.goto('/quiz?modo=dia')
    await jogar(outra, Array(5).fill(false))
    await expect(titulo(outra)).toHaveText('Você foi até o fim')

    await jogar(page, [true, true])
    await responder(page)
    await page.waitForTimeout(300)
    await seguir(page)
    await expect(page.getByText('Você já tinha feito este desafio em outra aba. Vale o primeiro resultado.')).toBeVisible()
    await expect(titulo(page)).toHaveText('Você foi até o fim')
    const { partidas, missoes } = await guardado(page)
    expect(partidas).toHaveLength(1)
    expect(missoes).toEqual(['jogar'])
    await page.reload()
    await expect(titulo(page)).toHaveText('Você foi até o fim')
  })

  for (const modo of ['desafio', 'treino'])
    test(`recarregar no instante da última resposta não perde o ${modo}`, async ({ page }) => {
      if (modo === 'treino') await treino(page)
      else await page.goto('/quiz?modo=dia')
      const antes = modo === 'treino' ? 9 : 4
      await jogar(page, Array(antes).fill(true))
      await expect(pecas(page)).toHaveCount(4)
      const texto = await titulo(page).innerText()
      const { resposta } = PERGUNTAS.find((x) => x.pergunta === texto)!
      const lugar = (await pecas(page).allInnerTexts()).findIndex((t) => t.split('\n')[0] === resposta)
      await respirar(page)
      // O pedido de gravar fica sem resposta: é o que acontece quando a página some no meio dele.
      await page.evaluate((i) => {
        IDBObjectStore.prototype.add = IDBObjectStore.prototype.put = () => ({}) as IDBRequest
        document.querySelectorAll<HTMLElement>('[aria-label="Alternativas"] button')[i].click()
      }, lugar)
      await expect(retorno(page)).toBeVisible()
      expect(await guardado(page)).toMatchObject({ partidas: [], missoes: [] })
      await page.reload()
      await expect(retorno(page)).toBeVisible({ timeout: 25_000 })
      await expect.poll(async () => (await guardado(page)).partidas.length).toBe(1)
      const { respostas, partidas } = await guardado(page)
      expect(partidas[0]).toMatchObject({ certas: antes + 1, total: antes + 1 })
      expect(respostas).toHaveLength(antes + 1)
      // Recarregar de novo, ou ver o resultado, não conta outra vez.
      await page.reload()
      await seguir(page)
      await expect(titulo(page)).toHaveText(`Você acertou todas as ${antes + 1}`)
      await expect(page.getByText('não deixou guardar')).toHaveCount(0)
      const depois = await guardado(page)
      expect(depois.partidas).toHaveLength(1)
      expect(depois.missoes).toEqual(['jogar'])
    })

  test('se o aparelho não deixou guardar e depois deixou, os pontos entram e a tela não diz mais o contrário', async ({ page }) => {
    await page.goto('/quiz?modo=dia')
    await jogar(page, Array(4).fill(true))
    await page.evaluate(() => {
      IDBObjectStore.prototype.add = IDBObjectStore.prototype.put = () => {
        throw new DOMException('cheio', 'QuotaExceededError')
      }
    })
    await jogar(page, [true])
    await expect(page.getByText(/não deixou guardar/)).toBeVisible()
    await page.reload()
    await expect(titulo(page)).toHaveText('Você acertou todas as 5', { timeout: 25_000 })
    await expect(page.getByText(/não deixou guardar/)).toHaveCount(0)
    const { partidas, missoes } = await guardado(page)
    expect(missoes).toEqual(['jogar'])
    expect(partidas).toMatchObject([{ certas: 5, dia: await page.evaluate(() => Math.floor((Date.now() - 3 * 3_600_000) / 86_400_000)) }])
  })

  test('com o relógio acertado para trás no meio, recarregar não guarda a última resposta outra vez', async ({ page }) => {
    await page.clock.setFixedTime(Date.now() + 40 * 86_400_000)
    await treino(page)
    await jogar(page, [true, true])
    await responder(page)
    await expect.poll(async () => (await guardado(page)).respostas.length).toBe(3)
    await page.clock.setFixedTime(new Date())
    for (let i = 0; i < 3; i++) {
      await page.reload()
      await expect(retorno(page)).toBeVisible({ timeout: 25_000 })
      await page.waitForTimeout(300)
    }
    expect((await guardado(page)).respostas).toHaveLength(3)
  })

  const conteudo = <T,>(nome: string) => JSON.parse(readFileSync(`conteudo/jogos/${nome}.json`, 'utf8')) as T[]
  const [linha] = conteudo<Linha>('linhas')
  const [tema] = conteudo<TemaDaGrade>('temas')
  const versiculos = conteudo<Embaralhado>('embaralhados').slice(0, 5)
  const pares = conteudo<Par>('pares').slice(0, 6)
  const ordem = linha.eventos.map((_, i) => i)
  /** Uma partida completa de cada jogo, como ela fica na aba, e os pontos que vale. */
  const COMPLETAS: [string, string, object, object][] = [
    ['memoria', '/memoria', { cartas: pares.flatMap((p) => [{ par: p.id, lado: 'personagem', texto: p.personagem }, { par: p.id, lado: 'acontecimento', texto: p.acontecimento }]), abertas: [], achados: pares.map((p) => p.id), jogadas: 11, fim: false }, { jogo: 'memoria', pontos: 29, certas: 6 }],
    ['caca', '/caca-palavras', { tema: tema.id, partidas: { [tema.id]: { semente: 1, inicio: 0, achadas: tema.palavras.slice(0, 8).map((w) => w.texto), dicas: [], etapa: 'fim' } } }, { jogo: 'caca', pontos: 24, certas: 8 }],
    ['linha', '/linha-do-tempo', { id: linha.id, ordem, primeira: ordem, conferida: ordem, fim: 'montou' }, { jogo: 'linha', certas: ordem.length }],
    [
      'livros',
      '/ordem-dos-livros',
      {
        modo: 'livre',
        fila: TRECHOS_DE_LIVROS.map((t) => t.id),
        grupos: TRECHOS_DE_LIVROS.slice(0, 5).map((t) => {
          const livros = LIVROS.slice(t.de, t.de + 5).map((l) => l.id)
          return { parte: t.id, livros, opcoes: livros.toReversed(), postos: 5, engano: false }
        }),
        resta: 90_000,
        fim: true,
      },
      { jogo: 'livros', pontos: 50, certas: 5 },
    ],
    ['embaralhado', '/embaralhado', { ids: versiculos.map((v) => v.id), ordem: [...versiculos[4].cortes.keys(), versiculos[4].cortes.length], postos: [], firmes: 0, conferiu: false, tentou: false, respostas: versiculos.map(() => 'primeira'), vez: 4, fim: true }, { jogo: 'embaralhado', certas: 5 }],
    ['quem', '/quem-sou-eu', { atual: 3, rodadas: conteudo<Personagem>('personagens').slice(0, 3).map((q) => ({ id: q.id, nomes: [q.nome, ...q.outros], abertas: 1, fora: [], fim: true, achou: true })) }, { jogo: 'quem', certas: 3 }],
    ['complete', '/complete', { atual: 6, itens: conteudo<Lacuna>('lacunas').slice(0, 6).map((l) => ({ id: l.id, palavras: [l.palavra, ...l.outras], escolhida: l.palavra })) }, { jogo: 'lacuna', certas: 6 }],
  ]
  for (const [jogo, onde, partida, vale] of COMPLETAS)
    test(`recarregar no instante em que ${jogo} termina não perde a partida, e quem apagou tudo em outra aba não a vê voltar`, async ({ page, context }) => {
      // A partida está completa na aba, e nada chegou a ser guardado.
      await page.goto('/jogar')
      const inicio = Date.now() - 60_000
      await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [`graoagrao.${jogo}`, JSON.stringify({ ...partida, inicio, em: inicio }).replace('"inicio":0', `"inicio":${inicio}`)])
      for (let i = 0; i < 3; i++) {
        await page.goto(onde)
        await expect(titulo(page)).toBeVisible({ timeout: 25_000 })
        await expect.poll(async () => (await guardado(page)).partidas).toMatchObject([{ ...vale, em: inicio }])
      }
      expect(await dias(page)).toHaveLength(1)
      expect((await guardado(page)).missoes).toEqual(['jogar'])

      const outra = await context.newPage()
      await outra.goto('/ajustes')
      await outra.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click({ timeout: 25_000 })
      await outra.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
      await expect(outra.getByText('Tudo apagado deste aparelho')).toBeVisible()
      await page.reload()
      await expect(titulo(page)).toBeVisible({ timeout: 25_000 })
      await page.waitForTimeout(600)
      expect(await guardado(page)).toMatchObject({ partidas: [], missoes: [], dias: [] })
    })

  test('apagar tudo em outra aba: o quiz que ficou no resultado não volta, e desfazer traz tudo', async ({ page, context }) => {
    await page.goto('/quiz?modo=dia')
    await jogar(page, Array(5).fill(true))
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    const outra = await context.newPage()
    await outra.goto('/ajustes')
    await outra.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click({ timeout: 25_000 })
    await outra.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
    await expect(outra.getByText('Tudo apagado deste aparelho')).toBeVisible()
    await page.reload()
    await expect(titulo(page)).toHaveText('Você acertou todas as 5', { timeout: 25_000 })
    await page.waitForTimeout(600)
    expect(await guardado(page)).toMatchObject({ partidas: [], missoes: [], respostas: [], dias: [] })
    await outra.getByRole('button', { name: 'Desfazer' }).click()
    await expect(outra.getByText('Voltou a ser como antes')).toBeVisible()
    await page.reload()
    await expect(titulo(page)).toHaveText('Você acertou todas as 5', { timeout: 25_000 })
    const g = await guardado(page)
    expect([g.partidas.length, g.missoes.length, g.respostas.length, g.dias.length]).toEqual([1, 1, 5, 1])
  })

  test('o resultado que a versão anterior do app já tinha guardado não conta de novo', async ({ page }) => {
    await treino(page)
    await jogar(page, Array(9).fill(true))
    await responder(page)
    await expect.poll(async () => (await guardado(page)).partidas.length).toBe(1)
    // A versão anterior guardava a hora do fim.
    await page.evaluate(async () => {
      const r = indexedDB.open('graoagrao')
      await new Promise((ok) => (r.onsuccess = ok))
      const loja = r.result.transaction('partidas', 'readwrite').objectStore('partidas')
      const p = loja.getAll()
      await new Promise((ok) => (p.onsuccess = ok))
      loja.clear()
      loja.put({ ...p.result.find((x) => x.jogo === 'quiz'), em: Date.now() })
      await new Promise((ok) => (loja.transaction.oncomplete = ok))
      r.result.close()
    })
    await page.reload()
    await seguir(page)
    await expect(titulo(page)).toHaveText('Você acertou todas as 10')
    expect((await guardado(page)).partidas).toHaveLength(1)
  })
})

test('apagar tudo leva os nomes do grupo e o desafio pela metade, e desfazer traz de volta', async ({ page }) => {
  await page.goto('/grupo')
  await page.getByRole('textbox', { name: 'Nome da equipe 1' }).fill('Turma da Joana', { timeout: 25_000 })
  await page.getByRole('button', { name: 'Começar a partida' }).click()
  await expect(page.getByRole('button', { name: 'Começar a partida' })).toHaveCount(0)
  await page.goto('/quiz?modo=dia')
  await jogar(page, [true])
  await page.goto('/ajustes')
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click({ timeout: 25_000 })
  await expect(page.getByRole('dialog')).toContainText('O modo grupo e os jogos pela metade também saem')
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(page.getByText('Tudo apagado deste aparelho')).toBeVisible()
  const oQueFicou = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
  expect(await oQueFicou()).not.toMatch(/Joana|graoagrao\.(grupo|quiz)/)

  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByText('Voltou a ser como antes')).toBeVisible()
  expect(await oQueFicou()).toMatch(/Joana/)
  await page.goto('/jogar')
  await expect(cartao(page).getByRole('link', { name: 'Continuar' })).toBeVisible({ timeout: 25_000 })

  await page.goto('/ajustes')
  await page.getByRole('button', { name: 'Apagar tudo deste aparelho' }).click({ timeout: 25_000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(page.getByText('Tudo apagado deste aparelho')).toBeVisible()
  await page.goto('/grupo')
  await expect(page.getByRole('textbox', { name: 'Nome da equipe 1' })).not.toHaveValue(/Joana/, { timeout: 25_000 })
  await page.goto('/jogar')
  await expect(cartao(page).getByRole('link', { name: 'Começar' })).toBeVisible({ timeout: 25_000 })
})
