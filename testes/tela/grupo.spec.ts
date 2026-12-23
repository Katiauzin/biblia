import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { comSemente } from '../../src/nucleo/acaso'
import { novaPartida, paraGuardar, responder as marcar, seguir as andar, vezAtual, type Montagem, type Partida } from '../../src/nucleo/grupo'
import { NIVEIS, NOME_DO_NIVEL, NOME_DO_TEMA, TEMAS, type Pergunta } from '../../src/nucleo/perguntas'
import { respostaAVista } from './palavras'

const PERGUNTAS = JSON.parse(readFileSync('conteudo/perguntas.json', 'utf8')) as Pergunta[]
const PONTOS = { facil: 10, medio: 15, dificil: 20 }
/** Compridos, com artigo, com hífen, com uma palavra só e um que já diz o que é. */
const LONGOS = ['Os Filhos do Trovão', 'Pau-brasil', 'Turma da Dona Marta', 'Leões', 'Extraordinariamente', 'Jovens da Esperança']
const TELAS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 800],
] as const

type Acerta = (v: { equipe: number; rodada: number; extra: boolean }) => boolean | null
/** Uma partida já andada, como o app guarda. Para na primeira tela em que `ate` diz sim. */
function andada(n: number, ate: (p: Partida) => boolean, acerta: Acerta = () => true, resto: Partial<Montagem> = {}): Partida {
  let p = novaPartida(PERGUNTAS, { equipes: LONGOS.slice(0, n), rodadas: 3, relogio: 0, ...resto }, new Map(), comSemente(7))
  while (!ate(p)) {
    if (p.etapa !== 'pergunta') p = andar(p)
    else {
      const v = vezAtual(p)
      const a = acerta(v)
      p = marcar(p, a === null ? null : a ? v.questao.certa : (v.questao.certa + 1) % 4)
    }
  }
  return p
}
/** Deixa a partida no aparelho antes de abrir. `aberta` é a aba em que ela estava na tela. */
const deixar = (page: Page | BrowserContext, partida: Partida | null, aberta = true, montagem?: Partial<Montagem>) =>
  page.addInitScript(
    ([texto, aberta]) => {
      if (sessionStorage.getItem('semeada')) return
      sessionStorage.setItem('semeada', '1')
      localStorage.setItem('graoagrao.grupo', texto)
      if (aberta) sessionStorage.setItem('graoagrao.grupo.aberta', '1')
    },
    [JSON.stringify({ montagem, partida: partida && paraGuardar(partida) }), aberta] as const,
  )
const tema = (page: Page, tema: string) => page.addInitScript((tema) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema })), tema)

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const botao = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const radio = (page: Page, grupo: string, name: string) => page.getByRole('group', { name: grupo }).getByRole('radio', { name, exact: true })
const pecas = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
const retorno = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const nome = (page: Page, i: number) => page.getByRole('textbox', { name: `Nome da equipe ${i}` })
const placar = (page: Page) => page.getByRole('list', { name: 'Placar' }).getByRole('listitem')
/** Passa do instante em que a tela ignora o segundo toque de um toque duplo. */
const respirar = (page: Page) => page.waitForTimeout(420)

async function abrir(page: Page) {
  await page.goto('/grupo')
  await expect(titulo(page)).toBeVisible({ timeout: 25_000 })
}
async function tocar(page: Page, name: string | RegExp) {
  await respirar(page)
  await botao(page, name).click()
}
async function daTela(page: Page): Promise<Pergunta> {
  await expect(pecas(page)).toHaveCount(4)
  const texto = await titulo(page).innerText()
  const p = PERGUNTAS.find((x) => x.pergunta === texto)
  expect(p, texto).toBeTruthy()
  return p!
}
/** Da tela de passar o aparelho até a explicação. */
async function vez(page: Page, equipe: string, certo: boolean) {
  await expect(titulo(page)).toContainText(equipe)
  await tocar(page, 'Estamos prontos')
  const p = await daTela(page)
  await expect(page.locator('main')).toContainText(equipe)
  await respirar(page)
  await pecas(page).getByText(certo ? p.resposta : p.alternativas.find((a) => a !== p.resposta)!, { exact: true }).click()
  await expect(retorno(page)).toContainText(p.explicacao)
  return p
}
/** Nada passa da largura da tela, e nenhuma palavra quebra no meio nem sai do botão. No celular de mentira, innerWidth cresce junto com o que sobra: vale a largura pedida. */
async function inteira(page: Page, largura: number) {
  const ruins = await page.evaluate((largura) => {
    const l: string[] = []
    const passo = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let n = passo.nextNode(); n; n = passo.nextNode()) {
      const dono = n.parentElement!
      // O placar só para o leitor de tela tem 1 px.
      if (dono.closest('.so, [aria-hidden="true"]') || dono.closest('ol')?.offsetWidth === 1) continue
      const caixa = dono.closest('a, button, label')?.getBoundingClientRect() ?? { left: 0, right: largura }
      for (const m of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
        // Com a letra a 200%, uma palavra de 19 letras não cabe em linha nenhuma. Ela parte, mas não some.
        if (largura < 200 && m[0].length > 15) continue
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        const partes = [...r.getClientRects()]
        if (new Set(partes.map((x) => Math.round(x.top))).size > 1 || partes.some((x) => x.left < caixa.left - 1 || x.right > Math.min(caixa.right, largura) + 1)) l.push(m[0])
      }
    }
    return l
  }, largura)
  expect(ruins, `${largura}`).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${largura}`).toBeLessThanOrEqual(largura)
}
/** Quem abre o banco antes do app cria um vazio no lugar dele. */
const comBanco = (page: Page) => expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'graoagrao')), { timeout: 15_000 }).toBe(true)
/** O que o app guardou da pessoa. */
const daPessoa = async (page: Page) => {
  await comBanco(page)
  return page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const db = pedido.result
    const tudo: Record<string, number> = {}
    for (const n of db.objectStoreNames) {
      const r = db.transaction(n).objectStore(n).count()
      await new Promise((ok) => (r.onsuccess = ok))
      if (r.result) tudo[n] = r.result
    }
    db.close()
    return { tudo, medalhas: localStorage.getItem('graoagrao.medalhas') }
  })
}

test.describe('montar', () => {
  test('2 a 6 equipes, e o que foi escolhido volta na próxima vez', async ({ page }) => {
    await abrir(page)
    await expect(titulo(page)).toHaveText('Modo grupo')
    await expect(page.getByRole('textbox')).toHaveCount(2)
    await expect(page.getByText('São 10 perguntas, 5 para cada equipe.')).toBeVisible()
    await radio(page, 'Quantas equipes?', '6').check()
    await expect(page.getByRole('textbox')).toHaveCount(6)
    await nome(page, 6).fill('Netos')
    await radio(page, 'Quantas equipes?', '3').check()
    await radio(page, 'Quantas equipes?', '6').check()
    await expect(nome(page, 6)).toHaveValue('Netos')
    await radio(page, 'Rodadas', '3').check()
    await radio(page, 'Relógio para cada resposta', '30 s').check()
    await tocar(page, 'Começar a partida')
    await expect(page.getByText('Vocês têm 30 segundos para responder.')).toBeVisible()
    await tocar(page, 'Sair do jogo')
    await tocar(page, 'Sair')
    await page.waitForURL('**/jogar')
    await page.getByRole('link', { name: /Modo grupo/ }).click()
    await tocar(page, 'Começar outra')
    await expect(nome(page, 6)).toHaveValue('Netos')
    await expect(radio(page, 'Rodadas', '3')).toBeChecked()
    await expect(radio(page, 'Relógio para cada resposta', '30 s')).toBeChecked()
  })

  test('recorte pequeno avisa quantas rodadas cabem, e o que não dá oferece saída', async ({ page }) => {
    await abrir(page)
    await radio(page, 'Quantas equipes?', '6').check()
    await radio(page, 'Rodadas', '10').check()
    // O primeiro recorte com perguntas para menos de 10 rodadas: de preferência um tema inteiro, que mistura os níveis.
    const cabem = (tema: string, n: string) => Math.floor(PERGUNTAS.filter((p) => p.tema === tema && p.nivel === n).length / 6)
    const recortes = [undefined, ...NIVEIS].flatMap((nivel) => TEMAS.map((tema) => ({ tema, nivel, r: NIVEIS.reduce((s, n) => s + (!nivel || n === nivel ? cabem(tema, n) : 0), 0) })))
    const { tema, nivel, r } = recortes.find((x) => x.r > 1 && x.r < 10)!
    await radio(page, 'Tema', NOME_DO_TEMA[tema]).check()
    if (nivel) await radio(page, 'Nível', NOME_DO_NIVEL[nivel]).check()
    await expect(page.getByText(`Com 6 equipes, ${NOME_DO_TEMA[tema]}${nivel ? ` no nível ${NOME_DO_NIVEL[nivel].toLowerCase()}` : ''} dá para ${r} rodada`)).toBeVisible()
    await expect(page.getByText(`São ${r * 6} perguntas, ${r} para cada equipe.`)).toBeVisible()
    await tocar(page, 'Começar a partida')
    await expect(page.getByText(`Rodada 1 de ${r}`)).toBeVisible()
  })

  test('nome repetido: diz qual, leva até ele e não começa', async ({ page }) => {
    await abrir(page)
    await radio(page, 'Quantas equipes?', '3').check()
    await nome(page, 1).fill('Leões')
    await nome(page, 3).fill(' leoes ')
    await tocar(page, 'Começar a partida')
    await expect(page.locator('main').getByRole('alert')).toHaveText('Outra equipe já tem este nome.')
    await expect(nome(page, 3)).toBeFocused()
    await expect(nome(page, 3)).toHaveAccessibleDescription('Outra equipe já tem este nome.')
    await nome(page, 3).fill('Águias')
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0)
    await tocar(page, 'Começar a partida')
    await expect(titulo(page)).toContainText('Leões')
  })

  test('o Enter do teclado do celular passa de nome em nome e não começa a partida', async ({ page }) => {
    await abrir(page)
    await nome(page, 1).click()
    await page.keyboard.type('Leões')
    await page.keyboard.press('Enter')
    await expect(nome(page, 2)).toBeFocused()
    // O nome que estava lá sai com a primeira letra: ninguém precisa apagar.
    await page.keyboard.type('Águias')
    await page.keyboard.press('Enter')
    await expect(nome(page, 2)).not.toBeFocused()
    await expect(titulo(page)).toHaveText('Modo grupo')
    await expect(nome(page, 1)).toHaveValue('Leões')
    await expect(nome(page, 2)).toHaveValue('Águias')
  })

  test('nome vazio ou com espaço sobrando, com o campo ainda aberto, não estraga a partida', async ({ page }) => {
    await abrir(page)
    await nome(page, 1).fill('Leões ')
    await nome(page, 2).fill('  ')
    // No iPhone, tocar no botão não tira o foco do campo.
    await botao(page, 'Começar a partida').evaluate((b: HTMLButtonElement) => b.click())
    await expect(titulo(page)).toHaveText('Agora é a vez da equipe Leões')
    await page.reload()
    await expect(titulo(page)).toHaveText('Agora é a vez da equipe Leões')
    await vez(page, 'Leões', true)
    await tocar(page, 'Próxima equipe')
    await expect(titulo(page)).toHaveText('Agora é a vez da equipe Urucum')
  })

  test('nome para em 20 letras, e figurinha não parte no meio', async ({ page }) => {
    await abrir(page)
    await nome(page, 1).fill('👨‍👩‍👧 Família Albuquerque de Oliveira')
    await expect(nome(page, 1)).toHaveValue('👨‍👩‍👧 Família Albuquerqu')
  })
})

test.describe('partida', () => {
  test('2 equipes, do começo ao fim, sem mexer no que é da pessoa', async ({ page }) => {
    const semProgresso = async () => {
      await page.goto('/voce')
      await expect(titulo(page)).toHaveText('Seu tecido começa aqui', { timeout: 25_000 })
      await page.waitForTimeout(500)
      await expect(titulo(page)).toHaveText('Seu tecido começa aqui')
    }
    await semProgresso()
    const antes = await daPessoa(page)
    await abrir(page)
    await radio(page, 'Rodadas', '3').check()
    await tocar(page, 'Começar a partida')
    const pontos = [0, 0]
    const reler: Pergunta[] = []
    for (let rodada = 1; rodada <= 3; rodada++) {
      for (const [e, equipe] of ['Açafrão', 'Urucum'].entries()) {
        await expect(page.getByText(`Rodada ${rodada} de 3`)).toBeVisible()
        await expect(titulo(page)).toBeFocused()
        // Açafrão acerta tudo; Urucum, só a primeira.
        const certo = e === 0 || rodada === 1
        const p = await vez(page, equipe, certo)
        if (certo) {
          pontos[e] += PONTOS[p.nivel]
          await expect(retorno(page)).toContainText(`Mais ${PONTOS[p.nivel]} pontos para a equipe ${equipe}.`)
        } else {
          reler.push(p)
          await expect(pecas(page).filter({ hasText: 'Não foi essa' })).toHaveCount(1)
          await expect(pecas(page).filter({ hasText: 'Resposta' })).toContainText(p.resposta)
        }
        await tocar(page, e === 0 ? 'Próxima equipe' : rodada < 3 ? 'Ver o placar' : 'Ver o resultado')
      }
      if (rodada < 3) {
        await expect(titulo(page)).toHaveText(`Placar da rodada ${rodada}`)
        await expect(titulo(page)).toBeFocused()
        await expect(page.getByText(rodada === 1 ? 'Tudo empatado.' : 'A equipe Açafrão está na frente.')).toBeVisible()
        await expect(placar(page).first()).toContainText(`Açafrão${pontos[0]} pontos`)
        await expect(placar(page).last()).toContainText(`Urucum${pontos[1]} pontos`)
        await tocar(page, `Começar a rodada ${rodada + 1}`)
      }
    }
    await expect(titulo(page)).toHaveText('A equipe Açafrão venceu!')
    await expect(titulo(page)).toBeFocused()
    await expect(page.getByText(`${pontos[0]} pontos em 3 rodadas.`)).toBeVisible()
    await expect(placar(page)).toHaveCount(2)
    for (const p of reler) await expect(page.getByText(`Resposta: ${p.resposta}`, { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(2)

    // Recarregar mostra o mesmo fim. Nada foi para o progresso.
    await page.reload()
    await expect(titulo(page)).toHaveText('A equipe Açafrão venceu!')
    expect(await daPessoa(page)).toEqual(antes)
    await semProgresso()
    expect(await daPessoa(page)).toEqual(antes)

    // Jogar de novo traz as mesmas equipes, com placar zerado e outras perguntas.
    await page.goto('/grupo')
    await tocar(page, 'Jogar de novo com as mesmas equipes')
    await expect(titulo(page)).toHaveText('Agora é a vez da equipe Açafrão')
    await expect(page.getByText('Rodada 1 de 3')).toBeVisible()
    const outra = await vez(page, 'Açafrão', true)
    expect(reler.map((p) => p.id)).not.toContain(outra.id)
  })

  test('6 equipes com nomes compridos: a ordem, o placar e o fim', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 320, height: 568 })
    await abrir(page)
    await radio(page, 'Quantas equipes?', '6').check()
    for (const [i, x] of LONGOS.entries()) await nome(page, i + 1).fill(x)
    await radio(page, 'Rodadas', '3').check()
    await tocar(page, 'Começar a partida')
    for (let rodada = 1; rodada <= 3; rodada++) {
      for (const [e, equipe] of LONGOS.entries()) {
        await vez(page, equipe, e === 2 || (e + rodada) % 2 === 0)
        await inteira(page, 320)
        if (e < 5) await tocar(page, 'Próxima equipe')
      }
      await tocar(page, rodada < 3 ? 'Ver o placar' : 'Ver o resultado')
      await expect(placar(page)).toHaveCount(6)
      if (rodada < 3) await tocar(page, `Começar a rodada ${rodada + 1}`)
    }
    await expect(titulo(page)).toHaveText('Turma da Dona Marta venceu!')
    await expect(placar(page).first()).toContainText('1º')
    await expect(placar(page).first()).toContainText('Turma da Dona Marta45 pontos')
    // Quem empata divide o lugar, e o seguinte pula.
    const lugares = await placar(page).evaluateAll((l) => l.map((x) => x.querySelector('b')!.textContent))
    expect(lugares).toEqual(['1º', '2º', '2º', '2º', '5º', '5º'])
  })

  test('dois toques rápidos contam um só, em todo passo', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.etapa === 'passar'))
    await abrir(page)
    await botao(page, 'Estamos prontos').dblclick()
    await respirar(page)
    await expect(pecas(page).first()).toBeEnabled()
    await expect(retorno(page)).toHaveCount(0)
    await pecas(page).first().dblclick()
    await respirar(page)
    await expect(retorno(page)).toBeVisible()
    await botao(page, 'Próxima equipe').dblclick()
    await respirar(page)
    await expect(titulo(page)).toContainText('Pau-brasil')
    await expect(botao(page, 'Estamos prontos')).toBeVisible()
  })

  test('com muita coisa guardada, dois toques em Começar não trocam a partida que apareceu', async ({ page }) => {
    await page.goto('/voce')
    await comBanco(page)
    await abrir(page)
    await page.evaluate(async () => {
      const pedido = indexedDB.open('graoagrao')
      await new Promise((ok) => (pedido.onsuccess = ok))
      const t = pedido.result.transaction('respostas', 'readwrite')
      for (let em = 1; em <= 30_000; em++) t.objectStore('respostas').put({ id: `x-${em % 300}`, em, tema: 'reis', nivel: 'facil', certa: true })
      await new Promise((ok) => (t.oncomplete = ok))
      pedido.result.close()
      const guardadas: string[] = ((window as unknown as { guardadas: string[] }).guardadas = [])
      const guardar = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'graoagrao.grupo') guardadas.push(v)
        guardar.call(this, k, v)
      }
    })
    const b = botao(page, 'Começar a partida')
    await b.click()
    // Toca de novo a cada instante, enquanto o botão ainda estiver na tela.
    for (let i = 0; i < 20 && (await b.count()); i++) {
      await b.click({ timeout: 300, force: true }).catch(() => {})
      await page.waitForTimeout(50)
    }
    await expect(botao(page, 'Estamos prontos')).toBeVisible()
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => (window as unknown as { guardadas: string[] }).guardadas.length)).toBe(1)
  })

  test('uma rodada inteira só com o teclado', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.etapa === 'passar'))
    await abrir(page)
    for (const equipe of ['Os Filhos do Trovão', 'Pau-brasil']) {
      await expect(titulo(page)).toContainText(equipe)
      await expect(titulo(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(botao(page, 'Estamos prontos')).toBeFocused()
      await respirar(page)
      await page.keyboard.press('Enter')
      const p = await daTela(page)
      await expect(titulo(page)).toBeFocused()
      const n = (await pecas(page).allInnerTexts()).indexOf(p.resposta) + 1
      await respirar(page)
      await page.keyboard.press(String(n))
      await expect(retorno(page)).toBeFocused()
      await expect(retorno(page)).toContainText('Mais 10 pontos')
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeFocused()
      await page.keyboard.press('Tab')
      await respirar(page)
      await page.keyboard.press('Enter')
    }
    await expect(titulo(page)).toHaveText('Placar da rodada 1')
    await page.keyboard.press('Tab')
    await expect(botao(page, 'Começar a rodada 2')).toBeFocused()
  })

  test('ao abrir pela tela Jogar, o foco vai para o título', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.respostas.length === 1), false)
    await page.goto('/jogar')
    await page.getByRole('link', { name: /^Modo grupo/ }).press('Enter')
    await expect(titulo(page)).toHaveText('Há uma partida em andamento')
    await expect(titulo(page)).toBeFocused()
    await tocar(page, 'Começar outra')
    await expect(titulo(page)).toHaveText('Modo grupo')
    await expect(titulo(page)).toBeFocused()
  })

  test('ir ler na Bíblia e voltar: a mesma pergunta, já respondida', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.etapa === 'passar'))
    await abrir(page)
    const p = await vez(page, 'Os Filhos do Trovão', true)
    await respirar(page)
    await page.getByRole('link', { name: 'Ler na Bíblia' }).click()
    await page.waitForURL(/\/ler\?.*de=grupo/)
    await page.getByRole('button', { name: 'Voltar ao modo grupo' }).or(page.getByRole('link', { name: 'Voltar ao modo grupo' })).click()
    await expect(titulo(page)).toHaveText(p.pergunta)
    await expect(retorno(page)).toContainText('Mais 10 pontos para a equipe Os Filhos do Trovão.')
    await tocar(page, 'Próxima equipe')
    await expect(titulo(page)).toContainText('Pau-brasil')
  })
})

test.describe('desempate', () => {
  test('empate em primeiro: só as empatadas respondem, até uma vencer', async ({ page }) => {
    // As equipes 1 e 3 empatam; a 2 não pontua.
    await deixar(page, andada(3, (p) => p.etapa === 'placar' && p.respostas.length === 9, (v) => v.equipe !== 1))
    await abrir(page)
    await expect(titulo(page)).toHaveText('Empate em primeiro lugar')
    await expect(page.getByText('Os Filhos do Trovão e Turma da Dona Marta respondem a uma pergunta extra. Quem acertar segue na disputa.')).toBeVisible()
    await tocar(page, 'Começar o desempate')
    // As duas acertam: continua empatado.
    await expect(page.getByText('Pergunta extra 1')).toBeVisible()
    await expect(page.getByText('Vale o desempate.')).toBeVisible()
    await vez(page, 'Os Filhos do Trovão', true)
    await expect(retorno(page)).toContainText('Certo para a equipe Os Filhos do Trovão.')
    await tocar(page, 'Próxima equipe')
    await vez(page, 'Turma da Dona Marta', true)
    await tocar(page, 'Ver o placar')
    await expect(titulo(page)).toHaveText('Ainda empatado')
    await tocar(page, 'Próxima pergunta extra')
    await vez(page, 'Os Filhos do Trovão', false)
    await tocar(page, 'Próxima equipe')
    await vez(page, 'Turma da Dona Marta', true)
    await tocar(page, 'Ver o resultado')
    await expect(titulo(page)).toHaveText('Turma da Dona Marta venceu!')
    await expect(page.getByText('45 pontos, com o primeiro lugar decidido no desempate.')).toBeVisible()
    expect(await placar(page).evaluateAll((l) => l.map((x) => x.querySelector('b')!.textContent))).toEqual(['1º', '2º', '3º'])
  })

  test('depois de 3 perguntas extras sem decidir, a vitória é dividida', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.etapa === 'pergunta' && p.respostas.length === 11))
    await abrir(page)
    const p = await daTela(page)
    await respirar(page)
    await pecas(page).getByText(p.resposta, { exact: true }).click()
    await tocar(page, 'Ver o resultado')
    await expect(titulo(page)).toHaveText('Vitória dividida!')
    await expect(page.getByText('Os Filhos do Trovão e Pau-brasil chegaram juntas ao primeiro lugar, com 45 pontos.')).toBeVisible()
  })

  test('ninguém pontuou: também termina, sem culpa', async ({ page }) => {
    await deixar(page, andada(6, (p) => p.etapa === 'fim', () => false))
    await abrir(page)
    await expect(titulo(page)).toHaveText('Vitória dividida!')
    await expect(page.locator('main')).not.toContainText(/perde|errou|falh/i)
    await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(5)
    await tocar(page, /^Ver mais \d+$/)
    // 18 perguntas e 3 extras para cada uma das 6.
    await expect(page.getByRole('link', { name: /^Ler / })).toHaveCount(36)
  })
})

test.describe('relógio', () => {
  const relogio = (page: Page) => page.getByRole('timer')

  test('só anda na pergunta, para com a folha de sair aberta e acaba sem culpa', async ({ page }) => {
    await page.clock.install()
    await deixar(page, andada(2, (p) => p.etapa === 'passar', undefined, { relogio: 30 }))
    await page.goto('/grupo')
    await expect(page.getByText('Vocês têm 30 segundos para responder.')).toBeVisible({ timeout: 25_000 })
    await page.clock.runFor(20_000)
    await botao(page, 'Estamos prontos').click()
    await expect(relogio(page)).toContainText('0:30')
    await page.clock.runFor(12_000)
    await expect(relogio(page)).toContainText('0:18')
    await botao(page, 'Sair do jogo').click()
    await page.clock.runFor(60_000)
    await botao(page, 'Continuar jogando').click()
    await expect(relogio(page)).toContainText('0:18')
    await page.clock.runFor(8_400)
    await expect(page.getByText('Faltam 10 segundos')).toHaveCount(1)
    await page.clock.runFor(10_400)
    await expect(retorno(page)).toContainText('O tempo acabou.')
    await expect(relogio(page)).toContainText('0:00')
    await expect(pecas(page).filter({ hasText: 'Resposta' })).toHaveCount(1)
    await expect(pecas(page).filter({ hasText: 'Não foi essa' })).toHaveCount(0)
    await page.clock.runFor(500)
    await botao(page, 'Próxima equipe').click()
    await expect(page.getByText('Vocês têm 30 segundos para responder.')).toBeVisible()
  })

  test('recarregar não devolve o tempo, e quem sai e volta recebe o aparelho de novo antes de o relógio andar', async ({ page }) => {
    await page.clock.install()
    await deixar(page, andada(2, (p) => p.etapa === 'pergunta', undefined, { relogio: 30 }))
    await page.goto('/grupo')
    await expect(relogio(page)).toBeVisible({ timeout: 25_000 })
    await page.clock.runFor(10_200)
    await expect(relogio(page)).toContainText('0:20')
    await page.reload()
    await expect(relogio(page)).toContainText('0:20')
    await botao(page, 'Sair do jogo').click()
    await botao(page, 'Sair').click()
    await page.waitForURL('**/jogar')
    await page.goto('/grupo')
    await expect(titulo(page)).toHaveText('Há uma partida em andamento')
    await page.clock.runFor(30_000)
    await botao(page, 'Continuar a partida').click()
    await expect(page.getByText('Vocês têm 20 segundos para responder.')).toBeVisible()
  })
})

test.describe('sair, recarregar e continuar', () => {
  for (const etapa of ['passar', 'pergunta', 'resposta', 'placar', 'fim'] as const)
    test(`recarregar em "${etapa}" não muda nada`, async ({ page }) => {
      await deixar(page, andada(3, (p) => p.etapa === etapa && (etapa === 'fim' || p.respostas.length > 2), (v) => v.equipe !== v.rodada))
      await abrir(page)
      // Enquanto as perguntas não chegam, a tela só diz "Modo grupo".
      const texto = async () => {
        await expect(page.getByText(/Rodada|pontos/).first()).toBeAttached()
        return page.locator('main').innerText()
      }
      const antes = await texto()
      await page.reload()
      expect(await texto()).toBe(antes)
    })

  test('sair pede confirmação, e a partida espera', async ({ page }) => {
    await deixar(page, andada(3, (p) => p.etapa === 'passar' && p.respostas.length === 4))
    await abrir(page)
    await tocar(page, 'Sair do jogo')
    const folha = page.getByRole('dialog', { name: 'Sair da partida?' })
    await expect(folha).toBeVisible()
    await folha.getByRole('button', { name: 'Continuar jogando' }).click()
    await expect(titulo(page)).toContainText('Pau-brasil')
    await botao(page, 'Sair do jogo').click()
    await page.keyboard.press('Escape')
    await expect(folha).toHaveCount(0)
    await expect(botao(page, 'Sair do jogo')).toBeFocused()
    await botao(page, 'Sair do jogo').click()
    await folha.getByRole('button', { name: 'Sair', exact: true }).click()
    await page.waitForURL('**/jogar')

    // Em outra aba, no outro dia: a mesma partida.
    await page.evaluate(() => sessionStorage.removeItem('graoagrao.grupo.aberta'))
    await page.goto('/grupo')
    await expect(titulo(page)).toHaveText('Há uma partida em andamento')
    await expect(page.getByText('Rodada 2 de 3. Agora é a vez da equipe Pau-brasil.')).toBeVisible()
    await expect(placar(page)).toHaveCount(3)
    await tocar(page, 'Continuar a partida')
    await expect(titulo(page)).toContainText('Pau-brasil')
    await expect(page.getByText('Rodada 2 de 3')).toBeVisible()
  })

  test('"Começar outra" só troca a guardada quando a nova começa', async ({ page }) => {
    await deixar(page, andada(3, (p) => p.etapa === 'passar' && p.respostas.length === 4), false)
    await abrir(page)
    await tocar(page, 'Começar outra')
    await expect(titulo(page)).toHaveText('Modo grupo')
    await page.reload()
    await expect(titulo(page)).toHaveText('Há uma partida em andamento')
    await tocar(page, 'Começar outra')
    await tocar(page, 'Começar a partida')
    await expect(page.getByText('Rodada 1 de 5')).toBeVisible()
  })

  test('partida guardada por outra versão do app, ou estragada, dá lugar a uma nova', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('graoagrao.grupo', JSON.stringify({ montagem: { quantas: 40, nomes: 'x' }, partida: { versao: 0, equipes: ['a'] }, vistas: null }))
      sessionStorage.setItem('graoagrao.grupo.aberta', '1')
    })
    await abrir(page)
    await expect(titulo(page)).toHaveText('Modo grupo')
    await tocar(page, 'Começar a partida')
    await expect(titulo(page)).toContainText('Açafrão')
  })

  test('aparelho que não guarda: joga do mesmo jeito, e a saída avisa que o placar se perde', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('', 'QuotaExceededError')
      }
    })
    await abrir(page)
    await tocar(page, 'Começar a partida')
    await vez(page, 'Açafrão', true)
    await tocar(page, 'Próxima equipe')
    await tocar(page, 'Sair do jogo')
    await expect(page.getByText('Se vocês saírem agora, o placar se perde.')).toBeVisible()
  })

  test('trocar equipes no fim volta para a montagem', async ({ page }) => {
    await deixar(page, andada(2, (p) => p.etapa === 'fim', (v) => v.equipe === 1), true, { nomes: LONGOS, rodadas: 3 })
    await abrir(page)
    await expect(titulo(page)).toHaveText('A equipe Pau-brasil venceu!')
    await tocar(page, 'Trocar equipes')
    await expect(titulo(page)).toHaveText('Modo grupo')
    await expect(nome(page, 2)).toHaveValue('Pau-brasil')
    await page.reload()
    await expect(titulo(page)).toHaveText('Modo grupo')
  })
})

const NA_TELA: Record<string, [Partida, boolean?]> = {}
for (const n of [2, 4, 6]) {
  const mistura: Acerta = (v) => (v.equipe * 7 + v.rodada * 5) % 4 !== 1
  NA_TELA[`placar com ${n}`] = [andada(n, (p) => p.etapa === 'placar' && p.respostas.length === 2 * n, mistura)]
  NA_TELA[`continuar com ${n}`] = [andada(n, (p) => p.etapa === 'passar' && p.respostas.length === n + 1, mistura), false]
  NA_TELA[`fim com ${n}`] = [andada(n, (p) => p.etapa === 'fim', (v) => v.equipe === 1 || (mistura(v) && v.rodada > 0))]
}
NA_TELA.desempate = [andada(6, (p) => p.etapa === 'placar' && p.respostas.length === 18)]
NA_TELA['vitória dividida'] = [andada(6, (p) => p.etapa === 'fim', () => false)]
NA_TELA.passar = [andada(6, (p) => p.etapa === 'passar' && p.respostas.length === 5, undefined, { relogio: 60 })]
NA_TELA.pergunta = [andada(6, (p) => p.etapa === 'pergunta' && p.respostas.length === 2, undefined, { relogio: 60 })]
NA_TELA.resposta = [andada(6, (p) => p.etapa === 'resposta' && p.respostas.length === 5, () => false, { relogio: 60 })]

test.describe('cabe na tela', () => {
  for (const [qual, [partida, aberta = true]] of Object.entries(NA_TELA))
    test(qual, async ({ page }) => {
      await tema(page, 'claro')
      await deixar(page, partida, aberta)
      await abrir(page)
      for (const [width, height] of [...TELAS, [568, 320], [195, 422]] as const) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(300)
        const onde = `${width}x${height}`
        await inteira(page, width)
        const pequenos = await page.locator('main :is(a, button)').evaluateAll((l) => l.map((e) => [e.textContent || e.ariaLabel, e.getBoundingClientRect()] as const).filter(([, r]) => r.width < 44 || r.height < 44).map(([t]) => t))
        expect(pequenos, onde).toEqual([])
        // O botão que faz a partida andar está à vista, sem rolar.
        if (width > 195 && /placar|continuar|passar|desempate/.test(qual)) {
          await page.evaluate(() => scrollTo(0, 0))
          await expect(botao(page, /^(Começar|Continuar|Estamos)/).first(), onde).toBeInViewport({ ratio: 1 })
        }
      }
    })

  /** Com a pergunta ou a explicação mais compridas, a certa e a escolhida não cabiam juntas em 320 px. */
  const APERTADAS = ['milagres-005', 'parabolas-009', 'parabolas-023', 'reis-002', 'reis-027', 'profetas-018']
  for (const [width, height] of [...TELAS, [390, 664]] as const)
    test(`${width}x${height}: a resposta aparece inteira, e o nome da equipe e os pontos não ficam pela metade`, async ({ page }) => {
      // Abre a tela de novo para cada uma das 37 perguntas.
      test.slow()
      await page.setViewportSize({ width, height })
      await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
      await page.goto('/grupo')
      const p = andada(2, (p) => p.etapa === 'resposta', () => false, { relogio: 60 })
      for (const pergunta of [...PERGUNTAS.filter((p) => APERTADAS.includes(p.id)), ...PERGUNTAS.filter((_, i) => i % 15 === 0)]) {
        const [certa, escolha] = [3, 0]
        p.questoes[0] = { pergunta, alternativas: [...pergunta.alternativas.filter((a) => a !== pergunta.resposta), pergunta.resposta], certa }
        await page.evaluate((texto) => {
          localStorage.setItem('graoagrao.grupo', texto)
          sessionStorage.setItem('graoagrao.grupo.aberta', '1')
        }, JSON.stringify({ partida: paraGuardar({ ...p, respostas: [escolha] }) }))
        await page.reload()
        await expect(retorno(page)).toBeVisible({ timeout: 25_000 })
        await respostaAVista(page, pergunta.id)
      }
    })

  test('montar, com 6 equipes', async ({ page }) => {
    await deixar(page, null, false, { quantas: 6, nomes: LONGOS, rodadas: 10, nivel: 'dificil' })
    await abrir(page)
    for (const [width, height] of [...TELAS, [195, 422]] as const) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      await inteira(page, width)
      const fora = await page.locator('main :is(button, label, input[type="text"], input:not([type]))').evaluateAll((l, w) => l.map((e) => [e.textContent || e.ariaLabel, e.getBoundingClientRect()] as const).filter(([, r]) => r.right > w || r.width < 44 || r.height < 44).map(([t]) => t), width)
      expect(fora, `${width}`).toEqual([])
    }
  })
})

for (const t of ['claro', 'escuro'])
  test(`acessível em todas as telas, no tema ${t}`, async ({ page, context }) => {
    test.setTimeout(90_000)
    await tema(page, t)
    await abrir(page)
    const conferir = async (p: Page, qual: string) => {
      await expect(p.getByRole('heading', { level: 1 })).toHaveCount(1)
      await p.waitForTimeout(1200)
      const { violations } = await new AxeBuilder({ page: p }).exclude('nextjs-portal').analyze()
      expect(violations.map((v) => `${qual} ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([])
    }
    await radio(page, 'Quantas equipes?', '6').check()
    await nome(page, 2).fill('Açafrão')
    await conferir(page, 'montar')
    for (const qual of ['passar', 'pergunta', 'resposta', 'placar com 6', 'continuar com 4', 'fim com 6']) {
      const [partida, aberta = true] = NA_TELA[qual]
      const outra = await context.newPage()
      await tema(outra, t)
      await deixar(outra, partida, aberta)
      await abrir(outra)
      await conferir(outra, qual)
      if (qual === 'passar') {
        await tocar(outra, 'Sair do jogo')
        await conferir(outra, 'sair')
      }
      await outra.close()
    }
  })

test('com "Reduzir animações", nada se move', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await deixar(page, NA_TELA['fim com 6'][0])
  await abrir(page)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await tocar(page, 'Jogar de novo com as mesmas equipes')
  await expect(botao(page, 'Estamos prontos')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})
