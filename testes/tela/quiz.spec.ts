import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Partida, Resposta } from '../../src/nucleo/guardados'
import type { Pergunta } from '../../src/nucleo/perguntas'
import { palavrasInteiras, respostaAVista, teclaNaChegada } from './palavras'
import { quieto } from './quieto'

const PERGUNTAS = JSON.parse(readFileSync('conteudo/perguntas.json', 'utf8')) as Pergunta[]
const TARDE = new Date('2026-12-22T15:00:00-03:00')
const HOJE = Date.UTC(2026, 11, 22) / 86_400_000

/** O que o aparelho guardou. */
const guardado = (page: Page) =>
  page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const t = pedido.result.transaction(['respostas', 'partidas'])
    const ler = async (n: string) => {
      const r = t.objectStore(n).getAll()
      await new Promise((ok) => (r.onsuccess = ok))
      return r.result
    }
    const tudo = { respostas: await ler('respostas'), partidas: await ler('partidas') }
    pedido.result.close()
    // As missões do dia entram na mesma tabela e têm os próprios testes.
    return { respostas: tudo.respostas as Resposta[], partidas: (tudo.partidas as Partida[]).filter((p) => p.jogo !== 'missao') }
  })

const pecas = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
const retorno = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const seguir = (page: Page) => retorno(page).getByRole('button', { name: /Próxima|Ver resultado/ })
const cartao = (page: Page) => page.getByRole('region', { name: 'Desafio do dia' })
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
/** Passa do instante em que a tela ignora o segundo toque de um toque duplo. */
const respirar = (page: Page) => page.waitForTimeout(420)

/** A pergunta da tela, conferida contra o banco. */
async function daTela(page: Page): Promise<Pergunta> {
  await expect(pecas(page)).toHaveCount(4)
  const texto = await titulo(page).innerText()
  const p = PERGUNTAS.find((x) => x.pergunta === texto)
  expect(p, texto).toBeTruthy()
  expect((await pecas(page).allInnerTexts()).map((t) => t.split('\n')[0]).sort()).toEqual([...p!.alternativas].sort())
  return p!
}
async function responder(page: Page, certo = true) {
  const p = await daTela(page)
  await respirar(page)
  await pecas(page).getByText(certo ? p.resposta : p.alternativas.find((a) => a !== p.resposta)!, { exact: true }).click()
  await expect(retorno(page)).toContainText(p.explicacao)
  return p
}
async function avancar(page: Page) {
  await respirar(page)
  await seguir(page).click()
}
/** Responde `como.length` perguntas e segue depois de cada uma. */
async function partida(page: Page, como: boolean[]) {
  const feitas: Pergunta[] = []
  for (const certo of como) {
    feitas.push(await responder(page, certo))
    await avancar(page)
  }
  return feitas
}
async function abrir(page: Page, endereco = '/quiz') {
  await page.goto(endereco)
  await expect(page.getByRole('button', { name: 'Começar' }).or(pecas(page).first())).toBeVisible({ timeout: 25_000 })
}
async function escolher(page: Page, ...nomes: string[]) {
  for (const n of nomes) await page.getByRole('radio', { name: n }).check()
  await page.getByRole('button', { name: 'Começar' }).click()
}
const pontosDe = (l: Pergunta[]) => l.reduce((s, p) => s + { facil: 10, medio: 15, dificil: 20 }[p.nivel], 0)

test.describe('escolha', () => {
  test('diz quantas perguntas há, começa e lembra o que a pessoa escolheu', async ({ page }) => {
    await abrir(page)
    await expect(page.getByRole('radio', { name: 'Desafio do dia' })).toBeChecked()
    await expect(page.getByRole('group', { name: 'Tema' })).toHaveCount(0)
    await page.getByRole('radio', { name: 'Treino' }).check()
    await expect(page.getByRole('status').filter({ hasText: `Há ${PERGUNTAS.length} perguntas. A partida tem 10.` })).toBeVisible()
    await page.getByRole('radio', { name: 'Cartas' }).check()
    await page.getByRole('radio', { name: 'Difícil' }).check()
    const deCartas = PERGUNTAS.filter((p) => p.tema === 'cartas' && p.nivel === 'dificil').length
    const naPartida = Math.min(10, deCartas)
    await expect(page.getByText(deCartas > 10 ? `Há ${deCartas} perguntas. A partida tem 10.` : `Há ${deCartas} perguntas, e a partida tem todas.`)).toBeVisible()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('img', { name: `0 de ${naPartida} respondidas` })).toBeVisible()
    expect((await daTela(page)).tema).toBe('cartas')

    await respirar(page)
    await page.getByRole('link', { name: 'Sair do jogo' }).click()
    await page.waitForURL('**/jogar')
    await page.getByRole('link', { name: 'Quiz', exact: true }).click()
    for (const n of ['Treino', 'Cartas', 'Difícil']) await expect(page.getByRole('radio', { name: n })).toBeChecked()
  })

  test('muda pelo teclado', async ({ page }) => {
    await abrir(page)
    await page.getByRole('radio', { name: 'Desafio do dia' }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('radio', { name: 'Treino' })).toBeChecked()
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Personagens' })).toBeChecked()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Começar' })).toBeFocused()
    await page.keyboard.press('Enter')
    expect((await daTela(page)).tema).toBe('personagens')
    await expect(titulo(page)).toBeFocused()
  })
})

test.describe('partida', () => {
  test('treino inteiro: guarda respostas e partida uma vez, e o resultado leva a reler', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Treino', 'Parábolas')
    const como = [true, false, true, true, false, true, true, true, true, true]
    const feitas = await partida(page, como)
    await expect(titulo(page)).toHaveText('Você acertou 8 de 10')
    await expect(titulo(page)).toBeFocused()
    const pontos = pontosDe(feitas.filter((_, i) => como[i]))
    await expect(page.getByText(`Você ganhou ${pontos} pontos.`)).toBeVisible()
    const reler = page.getByRole('region').or(page.locator('section')).filter({ hasText: 'Para reler' })
    for (const p of [feitas[1], feitas[4]]) {
      await expect(reler.getByText(p.pergunta, { exact: true })).toBeVisible()
      await expect(reler.getByText(`Resposta: ${p.resposta}`, { exact: true })).toBeVisible()
    }
    await expect(reler.getByRole('link')).toHaveCount(2)

    const conferir = async () => {
      const { respostas, partidas } = await guardado(page)
      expect(respostas.sort((a, b) => a.em - b.em).map((r) => [r.id, r.certa])).toEqual(feitas.map((p, i) => [p.id, como[i]]))
      expect(partidas).toHaveLength(1)
      expect(partidas[0]).toMatchObject({ jogo: 'quiz', modo: 'treino', certas: 8, total: 10, pontos })
    }
    await conferir()
    // Os acertos entram no tema, na tela Você, com as erradas na conta.
    await page.goto('/voce')
    await expect(page.getByRole('region', { name: 'Acertos por tema' }).getByRole('listitem')).toHaveText(/^Parábolas\s*8 de 10\s*80%$/)
    await page.goto('/quiz')
    await expect(titulo(page)).toHaveText('Você acertou 8 de 10')
    await reler.getByRole('link').first().click()
    await page.getByRole('button', { name: 'Voltar ao quiz' }).click()
    await expect(titulo(page)).toHaveText('Você acertou 8 de 10')
    await conferir()

    // Quem sai do resultado e volta ao quiz escolhe outra partida.
    await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
    await page.getByRole('region', { name: 'Perguntas' }).getByRole('link', { name: 'Quiz', exact: true }).click()
    await expect(titulo(page)).toHaveText('Como você quer jogar?')
  })

  test('jogar de novo começa outra com o mesmo tema, sem repetir as que acabaram de sair', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Treino', 'Personagens')
    const primeiras = await partida(page, Array(10).fill(true))
    await expect(titulo(page)).toHaveText('Você acertou todas as 10')
    await respirar(page)
    await page.getByRole('button', { name: 'Jogar de novo' }).click()
    const outras = await partida(page, Array(10).fill(false))
    expect(outras.every((p) => p.tema === 'personagens' && !primeiras.includes(p))).toBe(true)
    // Nenhum acerto também termina com acolhimento.
    await expect(titulo(page)).toHaveText('Você foi até o fim')
    await expect(page.getByText('É uma boa hora para reler os trechos.')).toBeVisible()
    await respirar(page)
    await page.getByRole('button', { name: 'Mudar tema ou nível' }).click()
    await expect(page.getByRole('radio', { name: 'Personagens' })).toBeChecked()
    // O botão tocado saiu da tela: o foco vai para o título, não para o nada.
    await expect(titulo(page)).toBeFocused()
  })

  test('ir ler, voltar e recarregar não muda a pergunta, a ordem nem os pontos', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Treino')
    await responder(page, true)
    await avancar(page)
    const p = await responder(page, false)
    const ordem = await pecas(page).allInnerTexts()
    const pontos = await page.getByText(/^\d+ pontos$/).innerText()
    const ler = retorno(page).getByRole('link', { name: 'Ler na Bíblia' })
    const [l, c, v] = p.referencia.split('.')
    await expect(ler).toHaveAttribute('href', `/ler?l=${l}&c=${c}&v=${v}&de=quiz`)
    await respirar(page)
    await ler.click()
    await page.getByRole('button', { name: 'Voltar ao quiz' }).click()
    const igual = async () => {
      await expect(titulo(page)).toHaveText(p.pergunta)
      expect(await pecas(page).allInnerTexts()).toEqual(ordem)
      await expect(page.getByText(pontos, { exact: true })).toBeVisible()
      await expect(retorno(page)).toContainText(p.explicacao)
    }
    await igual()
    await page.reload()
    await igual()
    await avancar(page)
    const outra = await daTela(page)
    const dela = await pecas(page).allInnerTexts()
    await page.reload()
    await expect(titulo(page)).toHaveText(outra.pergunta)
    expect(await pecas(page).allInnerTexts()).toEqual(dela)
    expect((await guardado(page)).respostas).toHaveLength(2)
  })

  test('o X esquece a partida sem guardar nada', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Contra o tempo')
    await responder(page)
    await avancar(page)
    await respirar(page)
    await page.getByRole('link', { name: 'Sair do jogo' }).click()
    await page.waitForURL('**/jogar')
    expect((await guardado(page)).partidas).toEqual([])
    await page.getByRole('link', { name: 'Quiz', exact: true }).click()
    await expect(titulo(page)).toHaveText('Como você quer jogar?')
  })

  test('sair pelo menu não esquece', async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false })).newPage()
    await abrir(page)
    await escolher(page, 'Treino')
    await responder(page)
    await avancar(page)
    const p = await daTela(page)
    await respirar(page)
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' }).click()
    await page.waitForURL((u) => u.pathname === '/')
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Jogar' }).click()
    await page.getByRole('link', { name: 'Quiz', exact: true }).click()
    await expect(titulo(page)).toHaveText(p.pergunta)
    await page.context().close()
  })

  test('toque duplo conta um só: não responde a próxima nem pula a explicação', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Treino')
    await respirar(page)
    const p = await daTela(page)
    // Em tela de celular, a explicação sobe para baixo do dedo que tocou a última alternativa.
    await pecas(page).last().dblclick()
    await expect(titulo(page)).toHaveText(p.pergunta)
    await expect(retorno(page)).toBeVisible()
    await respirar(page)
    await seguir(page).dblclick()
    await expect(titulo(page)).not.toHaveText(p.pergunta)
    await respirar(page)
    await expect(retorno(page)).toHaveCount(0)
    expect((await guardado(page)).respostas).toHaveLength(1)
    await expect(page).toHaveURL(/\/quiz$/)
  })

  test('só com o teclado: 1 a 4 respondem e Enter segue', async ({ page }) => {
    await abrir(page, '/quiz?modo=dia')
    for (let i = 0; i < 5; i++) {
      const p = await daTela(page)
      await expect(titulo(page)).toBeFocused()
      const ordem = await pecas(page).allInnerTexts()
      await page.keyboard.press(String(ordem.indexOf(p.resposta) + 1))
      await expect(page.getByRole('button', { name: `${p.resposta} Certo` })).toBeVisible()
      await expect(retorno(page)).toBeFocused()
      await page.keyboard.press('1')
      await page.keyboard.press('Enter')
      await expect(retorno(page)).toHaveCount(0)
    }
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    expect((await guardado(page)).respostas).toHaveLength(5)
  })

  test('diz com palavras qual é a certa e qual foi a escolhida', async ({ page }) => {
    await abrir(page, '/quiz?modo=dia')
    const p = await daTela(page)
    const outra = p.alternativas.find((a) => a !== p.resposta)!
    await responder(page, false)
    await expect(page.getByRole('button', { name: `${p.resposta} Resposta` })).toBeDisabled()
    await expect(page.getByRole('button', { name: `${outra} Não foi essa` })).toBeDisabled()
    await expect(retorno(page).getByRole('status')).toContainText(`Não foi essa. A resposta é ${p.resposta}.`)
  })

  test('o que ficou de uma versão antiga do app não trava a tela', async ({ page }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem('graoagrao.quiz', JSON.stringify({ modo: 'treino', em: 1, filtro: {}, questoes: [{ id: 'saiu-do-banco', ordem: [0, 1, 2, 3] }], toques: [], aberta: false, resta: 90000, fim: false }))
      sessionStorage.setItem('graoagrao.quiz.escolha', '{"modo":"relampago"}')
    })
    await abrir(page)
    await expect(titulo(page)).toHaveText('Como você quer jogar?')
  })

  test('se o aparelho não guarda, dá para jogar até o fim, e a tela avisa', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('bloqueado', 'SecurityError')
      }
    })
    await abrir(page, '/quiz?modo=dia')
    await partida(page, Array(5).fill(true))
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
    // O de hoje acabou de ser feito: a tela não o oferece de novo.
    await expect(page.getByRole('button', { name: 'Fazer um treino' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fazer o desafio de hoje' })).toHaveCount(0)
  })

  test('a tecla vale desde o instante em que a pergunta aparece', async ({ page }) => {
    await teclaNaChegada(page, 'Alternativas', '2')
    await page.goto('/quiz?modo=dia')
    await expect(retorno(page)).toBeVisible()
    await expect(pecas(page).nth(1)).toContainText(/Certo|Não foi essa/)
  })

  test('com muita coisa guardada, tocar duas vezes em Começar não troca a pergunta que apareceu', async ({ page }) => {
    await abrir(page)
    await page.getByRole('radio', { name: 'Treino' }).check()
    await page.evaluate(async () => {
      const pedido = indexedDB.open('graoagrao')
      await new Promise((ok) => (pedido.onsuccess = ok))
      const t = pedido.result.transaction('respostas', 'readwrite')
      for (let em = 1; em <= 20_000; em++) t.objectStore('respostas').put({ id: `x-${em % 300}`, em, tema: 'reis', nivel: 'facil', certa: true })
      await new Promise((ok) => (t.oncomplete = ok))
      pedido.result.close()
      const vistas: string[] = ((window as unknown as { vistas: string[] }).vistas = [])
      new MutationObserver(() => {
        const h = document.querySelector('[aria-label="Alternativas"]') && document.querySelector('h1')!.textContent!
        if (h && vistas.at(-1) !== h) vistas.push(h)
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    })
    const comecar = page.getByRole('button', { name: 'Começar' })
    await comecar.click()
    await comecar.click({ timeout: 300 }).catch(() => {})
    await expect(pecas(page)).toHaveCount(4)
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => (window as unknown as { vistas: string[] }).vistas)).toHaveLength(1)
  })
})

test.describe('desafio do dia', () => {
  test('do cartão ao fim: conta uma vez por dia e não se refaz', async ({ page }) => {
    await page.clock.setFixedTime(TARDE)
    await page.goto('/jogar')
    await expect(cartao(page)).toContainText('5 perguntas, cerca de 2 minutos', { timeout: 25_000 })
    await cartao(page).getByRole('link', { name: 'Começar' }).click()
    const primeira = await responder(page, true)
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Continuar' }).click()
    await expect(titulo(page)).toHaveText(primeira.pergunta)
    await avancar(page)
    const resto = await partida(page, [false, true, true, true])
    await expect(titulo(page)).toHaveText('Você acertou 4 de 5')
    await expect(page.getByRole('button', { name: 'Jogar de novo' })).toHaveCount(0)

    await respirar(page)
    await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
    await expect(cartao(page)).toContainText('Feito hoje: 4 de 5')
    await expect(cartao(page).getByRole('link')).toHaveAttribute('href', '/quiz')

    // Por endereço direto, mostra o resultado de hoje, com o que vale reler.
    await page.goto('/quiz?modo=dia')
    await expect(titulo(page)).toHaveText('Você acertou 4 de 5')
    await expect(page.getByText(resto[0].pergunta, { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(1)
    const { partidas } = await guardado(page)
    expect(partidas).toHaveLength(1)
    expect(partidas[0]).toMatchObject({ modo: 'dia', certas: 4, total: 5, dia: HOJE })

    await page.getByRole('button', { name: 'Fazer um treino' }).click()
    await expect(page.getByRole('radio', { name: 'Treino' })).toBeChecked()
    await page.getByRole('radio', { name: /Desafio do dia Feito hoje: 4 de 5/ }).check()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(titulo(page)).toHaveText('Você acertou 4 de 5')
  })

  test('é igual em outro aparelho e muda no dia seguinte', async ({ page, browser }) => {
    const cinco = async (p: Page, quando: Date) => {
      await p.clock.setFixedTime(quando)
      await abrir(p, '/quiz?modo=dia')
      const ordem = await pecas(p).allInnerTexts()
      return [ordem, (await partida(p, Array(5).fill(true))).map((x) => x.id)]
    }
    const outro = await (await browser.newContext()).newPage()
    const aqui = await cinco(page, TARDE)
    expect(await cinco(outro, TARDE)).toEqual(aqui)
    expect(await cinco(outro, new Date('2026-12-23T08:00:00-03:00'))).not.toEqual(aqui)
    expect((await guardado(outro)).partidas).toHaveLength(2)
    await outro.context().close()
  })

  test('virar a meia-noite no meio não troca as perguntas, e o de hoje continua à espera', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T23:58:00-03:00'))
    await abrir(page, '/quiz?modo=dia')
    await responder(page)
    await avancar(page)
    const p = await daTela(page)
    await page.clock.setFixedTime(new Date('2026-12-23T00:03:00-03:00'))
    await page.reload()
    await expect(titulo(page)).toHaveText(p.pergunta)
    await partida(page, Array(4).fill(true))
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    expect((await guardado(page)).partidas.map((x) => x.dia)).toEqual([HOJE])
    await respirar(page)
    await page.getByRole('button', { name: 'Fazer o desafio de hoje' }).click()
    await partida(page, Array(5).fill(true))
    await expect(page.getByRole('button', { name: 'Fazer um treino' })).toBeVisible()
    expect((await guardado(page)).partidas.map((x) => x.dia).sort()).toEqual([HOJE, HOJE + 1])
  })

  test('quem sai pelo X no meio continua de onde parou, sem rever o que já respondeu', async ({ page }) => {
    await abrir(page, '/quiz?modo=dia')
    await partida(page, [false, true])
    const terceira = await daTela(page)
    await respirar(page)
    await page.getByRole('link', { name: 'Sair do jogo' }).click()
    await page.waitForURL('**/jogar')
    await cartao(page).getByRole('link', { name: 'Continuar' }).click()
    await expect(titulo(page)).toHaveText(terceira.pergunta)
    await expect(page.getByRole('img', { name: '2 de 5 respondidas' })).toBeVisible()

    // Quem larga de novo e abre o quiz não fica preso no desafio: escolhe, e pode continuar por ali também.
    await respirar(page)
    await page.getByRole('link', { name: 'Sair do jogo' }).click()
    await page.getByRole('link', { name: 'Quiz', exact: true }).click()
    await expect(titulo(page)).toHaveText('Como você quer jogar?')
    await expect(page.getByRole('radio', { name: 'Desafio do dia Continue de onde parou' })).toBeChecked()
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(titulo(page)).toHaveText(terceira.pergunta)
    await page.reload()
    await expect(titulo(page)).toHaveText(terceira.pergunta)
    await partida(page, [true, true, true])
    await expect(titulo(page)).toHaveText('Você acertou 4 de 5')
    const { respostas, partidas } = await guardado(page)
    expect(respostas).toHaveLength(5)
    expect(partidas).toHaveLength(1)
  })

  test('o desafio que a pessoa largou ontem dá lugar ao de hoje', async ({ page }) => {
    await page.clock.setFixedTime(TARDE)
    await abrir(page, '/quiz?modo=dia')
    const [ontem] = await partida(page, [true])
    await respirar(page)
    await page.getByRole('link', { name: 'Sair do jogo' }).click()
    await page.clock.setFixedTime(new Date('2026-12-23T08:00:00-03:00'))
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Começar' }).click()
    await expect(page.getByRole('img', { name: '0 de 5 respondidas' })).toBeVisible()
    expect((await daTela(page)).id).not.toBe(ontem.id)
  })

  test('quem vai ler na última resposta e não volta já fez o de hoje', async ({ page }) => {
    await abrir(page, '/quiz?modo=dia')
    await partida(page, Array(4).fill(true))
    await responder(page, false)
    await respirar(page)
    await retorno(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
    await expect(page.getByRole('button', { name: 'Voltar ao quiz' })).toBeVisible()
    await page.goto('/jogar')
    await expect(cartao(page)).toContainText('Feito hoje: 4 de 5')
    await expect(cartao(page).getByRole('link')).toHaveText('Treinar')
    // O resultado que a pessoa ainda não viu continua lá.
    await cartao(page).getByRole('link').click()
    await seguir(page).click()
    await expect(titulo(page)).toHaveText('Você acertou 4 de 5')
  })

  test('continuado pelo cartão e terminado depois da meia-noite, mostra o resultado', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T23:50:00-03:00'))
    await abrir(page, '/quiz?modo=dia')
    await partida(page, [true])
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Continuar' }).click()
    await partida(page, [true, true])
    await page.clock.setFixedTime(new Date('2026-12-23T00:05:00-03:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await partida(page, [true, true])
    await expect(titulo(page)).toHaveText('Você acertou todas as 5')
    await expect(page.getByRole('button', { name: 'Fazer o desafio de hoje' })).toBeVisible()
  })

  test('quem pediu o desafio não cai no treino pela metade', async ({ page }) => {
    await abrir(page)
    await escolher(page, 'Treino')
    await expect(page.getByRole('img', { name: '0 de 10 respondidas' })).toBeVisible()
    await page.goto('/jogar')
    await cartao(page).getByRole('link', { name: 'Começar' }).click()
    await expect(page.getByRole('img', { name: '0 de 5 respondidas' })).toBeVisible()
  })
})

test.describe('contra o tempo', () => {
  const relogio = (page: Page) => page.getByRole('timer')
  const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })
  /** Um segundo por vez, como o tempo de verdade. */
  const correr = async (page: Page, segundos: number) => page.clock.runFor(segundos * 1000)

  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: TARDE })
    await page.goto('/quiz')
    await expect(page.getByRole('radio', { name: 'Contra o tempo' })).toBeVisible({ timeout: 25_000 })
    await escolher(page, 'Contra o tempo')
    await expect(relogio(page)).toHaveText('1:30')
    await page.clock.pauseAt(new Date(TARDE.getTime() + 600_000))
  })
  const resta = async (page: Page) => {
    // Parado, ele também diz isso ao leitor de tela: "Relógio parado em 1:20".
    const [, m, s] = /(\d+):(\d\d)$/.exec(await relogio(page).innerText())!.map(Number)
    return m * 60 + s
  }
  const toque = async (page: Page, certo = true) => {
    const p = await daTela(page)
    await correr(page, 0.5)
    await pecas(page).getByText(certo ? p.resposta : p.alternativas.find((a) => a !== p.resposta)!, { exact: true }).click()
    await correr(page, 0.5)
    await expect(retorno(page)).toBeVisible()
    return p
  }

  test('o relógio para na explicação, com o app escondido e na leitura, e acaba com calma', async ({ page }) => {
    await correr(page, 10)
    await expect.poll(() => resta(page)).toBeLessThan(82)
    const primeira = await toque(page)
    const parado = await resta(page)
    await correr(page, 30)
    expect(await resta(page)).toBe(parado)

    await retorno(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
    await expect(page.getByRole('button', { name: 'Voltar ao quiz' })).toBeVisible()
    await correr(page, 30)
    await page.getByRole('button', { name: 'Voltar ao quiz' }).click()
    await correr(page, 1)
    await expect(titulo(page)).toHaveText(primeira.pergunta)
    expect(await resta(page)).toBe(parado)
    await seguir(page).click()
    await expect(retorno(page)).toHaveCount(0)

    await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }))
    await correr(page, 30)
    expect(await resta(page)).toBeGreaterThanOrEqual(parado - 1)
    await page.evaluate(() => Reflect.deleteProperty(document, 'visibilityState'))

    await correr(page, parado - 40)
    await expect(aviso(page, 'Faltam')).toHaveCount(0)
    await correr(page, 11)
    await expect(aviso(page, 'Faltam 30 segundos')).toHaveCount(1)
    await correr(page, 20)
    await expect(aviso(page, 'Faltam 10 segundos')).toHaveCount(1)
    const aberta = await daTela(page)
    await correr(page, 11)
    await expect(retorno(page)).toContainText('O tempo acabou, e esta não conta.')
    await expect(relogio(page)).toHaveText('0:00')
    await expect(page.getByRole('button', { name: `${aberta.resposta} Resposta` })).toBeDisabled()
    await correr(page, 1)
    await seguir(page).click()
    await expect(titulo(page)).toHaveText('Você acertou 1 de 1')
    const { respostas, partidas } = await guardado(page)
    expect(respostas.map((r) => r.id)).toEqual([primeira.id])
    expect(partidas).toHaveLength(1)
    expect(partidas[0]).toMatchObject({ modo: 'tempo', certas: 1, total: 1, dia: HOJE })
  })

  test('sem nenhuma resposta, termina bem e não guarda partida', async ({ page }) => {
    await correr(page, 95)
    await expect(retorno(page)).toContainText('O tempo acabou')
    await seguir(page).click()
    await expect(titulo(page)).toHaveText('O tempo passou voando')
    expect((await guardado(page)).partidas).toEqual([])
  })
})

test('contra o tempo: responder todas as perguntas do recorte também termina', async ({ page }) => {
  await abrir(page)
  await escolher(page, 'Contra o tempo', 'Cartas', 'Fácil')
  const todas = PERGUNTAS.filter((p) => p.tema === 'cartas' && p.nivel === 'facil')
  const feitas = await partida(page, Array(todas.length).fill(true))
  expect(feitas.map((p) => p.id).sort()).toEqual(todas.map((p) => p.id).sort())
  await expect(titulo(page)).toHaveText(`Você acertou todas as ${todas.length}`)
  expect((await guardado(page)).partidas[0]).toMatchObject({ modo: 'tempo', certas: todas.length, total: todas.length })
})

test.describe('tamanhos', () => {
  const maisLonga = PERGUNTAS.reduce((a, b) => (b.pergunta.length + b.explicacao.length > a.pergunta.length + a.explicacao.length ? b : a))
  const maiorAlternativa = PERGUNTAS.reduce((a, b) => (Math.max(...b.alternativas.map((x) => x.length)) > Math.max(...a.alternativas.map((x) => x.length)) ? b : a))
  const palavraMaior = (p: Pergunta) => Math.max(...p.alternativas.flatMap((a) => a.split(' ')).map((x) => x.length))
  const maiorPalavra = PERGUNTAS.reduce((a, b) => (palavraMaior(b) > palavraMaior(a) ? b : a))
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]])
    test(`${width}x${height}: nada corta, e a explicação não tapa a resposta`, async ({ browser }) => {
      const page = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: true, reducedMotion: 'reduce' })).newPage()
      await page.goto('/quiz')
      const semSobra = () => palavrasInteiras(page)
      await expect(page.getByRole('button', { name: 'Começar' })).toBeInViewport({ ratio: 1, timeout: 25_000 })
      await page.getByRole('radio', { name: 'Treino' }).check()
      await semSobra()
      for (const p of [maisLonga, maiorAlternativa, maiorPalavra]) {
        await page.evaluate((id) => sessionStorage.setItem('graoagrao.quiz', JSON.stringify({ modo: 'treino', em: Date.now(), filtro: {}, questoes: [{ id, ordem: [3, 1, 2, 0] }], toques: [], aberta: false, resta: 90000, fim: false })), p.id)
        await page.reload()
        await responder(page, false)
        await semSobra()
        const certa = (await page.getByRole('button', { name: `${p.resposta} Resposta` }).boundingBox())!
        const caixa = (await retorno(page).boundingBox())!
        expect(certa.y).toBeGreaterThanOrEqual(0)
        expect(certa.y + certa.height).toBeLessThanOrEqual(caixa.y + 1)
        for (const b of await pecas(page).all()) expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true)
      }
      await page.context().close()
    })

  for (const [width, height] of [[360, 640], [390, 664], [390, 844]])
    test(`${width}x${height}: depois da resposta, a barra do alto fica inteira ou sai inteira`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
      await page.goto('/quiz')
      for (const { id } of PERGUNTAS.filter((_, i) => i % 11 === 0)) {
        await page.evaluate((id) => sessionStorage.setItem('graoagrao.quiz', JSON.stringify({ modo: 'treino', em: Date.now(), filtro: {}, questoes: [{ id, ordem: [3, 1, 2, 0] }], toques: [0], aberta: true, resta: 90000, fim: false })), id)
        await page.reload()
        await expect(retorno(page)).toBeVisible({ timeout: 25_000 })
        await respostaAVista(page, id)
      }
    })

  test('com o celular deitado, a faixa da resposta certa fica no retorno, e não no alto da tela', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await abrir(page)
    await escolher(page, 'Treino')
    await responder(page)
    await quieto(page)
    const [caixa, faixa] = [await retorno(page).boundingBox(), await retorno(page).locator('> span').boundingBox()]
    expect(Math.abs(faixa!.y - caixa!.y)).toBeLessThan(1)
  })

  test('com a letra a 200%, nenhuma palavra quebra no meio', async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width: 195, height: 422 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage()
    await page.goto('/jogar')
    await expect(cartao(page).getByRole('link')).toBeVisible()
    expect(await cartao(page).getByRole('heading').evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(60)
    await abrir(page)
    await page.getByRole('radio', { name: 'Treino' }).check()
    await palavrasInteiras(page)
    for (const [p, modo] of [[maisLonga, 'tempo'], [maiorAlternativa, 'treino'], [maiorPalavra, 'treino']] as const) {
      await page.evaluate(([id, modo]) => sessionStorage.setItem('graoagrao.quiz', JSON.stringify({ modo, em: Date.now(), filtro: {}, questoes: [{ id, ordem: [3, 1, 2, 0] }], toques: [], aberta: false, resta: 90000, fim: false })), [p.id, modo])
      await page.reload()
      await daTela(page)
      await palavrasInteiras(page)
      await responder(page, false)
      await palavrasInteiras(page)
      await avancar(page)
      await palavrasInteiras(page)
    }
    await page.context().close()
  })
})

test.describe('acesso', () => {
  for (const tema of ['claro', 'escuro'])
    test(`sem problemas de acesso no tema ${tema}`, async ({ page }) => {
      test.slow()
      await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
      const conferir = async () => expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
      await abrir(page)
      await escolherSemComecar(page)
      await conferir()
      await page.getByRole('button', { name: 'Começar' }).click()
      await daTela(page)
      await conferir()
      await responder(page, false)
      await conferir()
      await avancar(page)
      await expect(page.locator('main').getByRole('timer')).toBeVisible()
      await page.goto('/quiz?modo=dia')
      await partida(page, [false, true, true, true, true])
      await conferir()
      await page.goto('/jogar')
      await expect(cartao(page)).toContainText('Feito hoje: 4 de 5')
      await conferir()
    })
  const escolherSemComecar = async (page: Page) => {
    for (const n of ['Contra o tempo', 'Milagres']) await page.getByRole('radio', { name: n }).check()
  }

  test('com menos animações, nada se move', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
    await abrir(page, '/quiz?modo=dia')
    const p = await daTela(page)
    await respirar(page)
    const correndo = await page.evaluate((certa) => {
      ;[...document.querySelectorAll('button')].find((b) => b.textContent === certa)!.click()
      return document.getAnimations().length
    }, p.resposta)
    expect(correndo).toBe(0)
  })
})
