import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Afirmacao, Fala, Lacuna } from '../../src/nucleo/jogos'
import type { Pergunta } from '../../src/nucleo/perguntas'
import type { Revisao } from '../../src/nucleo/rever'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import type { Passo } from '../../src/nucleo/trilha'
import { BASE, type IdVersao } from '../../src/nucleo/versoes'
import { certaDe, chegarAosExercicios, daVez, LICOES, responder as naLicao, respiro, resposta, seguir, todas } from './licoes'
import { palavrasInteiras } from './palavras'
import { livrosDa, versiculo } from './texto'

const AGORA = new Date('2026-12-24T09:00:00-03:00')
const HOJE = Date.UTC(2026, 11, 24) / 86_400_000
const ler = <T>(f: string) => JSON.parse(readFileSync(`conteudo/${f}.json`, 'utf8')) as T
const PERGUNTAS = ler<Pergunta[]>('perguntas')
const AFIRMACOES = ler<Afirmacao[]>('jogos/afirmacoes')
const LACUNAS = ler<Lacuna[]>('jogos/lacunas')
const FALAS = ler<Fala[]>('jogos/falas')

const QUIZ = PERGUNTAS.find((p) => p.id === 'personagens-013')!
const VF = AFIRMACOES.find((a) => a.id === 'vf-psa-121-2')!
const LACUNA = LACUNAS[0]
const FALA = FALAS[0]
/** A frase vale por três versículos do salmo, e só um deles decide a resposta. */
const DO_VF = lerTrecho(VF.ref)!
const DECIDE = `${DO_VF.l}.${DO_VF.c}.${DO_VF.vs.find((v) => versiculo(DO_VF.l, DO_VF.c, v).includes(VF.evidencia))}`
const LICAO = LICOES[0]
const daLicao = (t: Passo['t']) => `licao/${LICAO.id}/${LICAO.passos.findIndex((p) => p.t === t)}`

const r = (item: string, x: Partial<Revisao> = {}): Revisao => ({ item, passo: 0, vence: HOJE, em: 1, ...x })
/** Na ordem em que aparecem: os que esperam há mais tempo primeiro. */
const emOrdem = (...l: Revisao[]) => l.map((x, i) => ({ ...x, vence: HOJE - l.length + i }))
const CINCO = emOrdem(r(`quiz/${QUIZ.id}`, { passo: 1 }), r(`vf/${VF.id}`, { passo: 3 }), r(`lacuna/${LACUNA.id}`, { passo: 4 }), r(`disse/${FALA.id}`), r(daLicao('ordem'), { passo: 2 }))
const JOAO = r('decor/JHN.3.16', { decor: { feito: 4, versao: BASE } })

const noBanco = <T>(page: Page, tabela: string) =>
  page.evaluate(
    (tabela) =>
      new Promise<unknown[]>((ok, falha) => {
        const a = indexedDB.open('graoagrao')
        a.onerror = () => falha(a.error)
        a.onsuccess = () => {
          const t = a.result.transaction(tabela).objectStore(tabela).getAll()
          t.onsuccess = () => {
            a.result.close()
            ok(t.result)
          }
        }
      }),
    tabela,
  ) as Promise<T[]>
const naLista = async (page: Page, item: string) => (await noBanco<Revisao>(page, 'rever')).find((x) => x.item === item)
/** O dia guardado e as vezes que a missão de jogar foi contada. */
const contado = async (page: Page) => [(await noBanco<{ dia: number }>(page, 'dias')).map((d) => d.dia), (await noBanco<{ jogo: string; modo?: string }>(page, 'partidas')).filter((p) => p.jogo === 'missao').map((p) => p.modo)]

/** Abre a tela com estes itens na lista do aparelho. */
async function abrir(page: Page, itens: readonly Revisao[], quando = AGORA) {
  await page.clock.setFixedTime(quando)
  await page.goto('/sobre')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'graoagrao' && d.version))).toBe(true)
  await page.evaluate(
    (l) =>
      new Promise<void>((ok, falha) => {
        const a = indexedDB.open('graoagrao')
        a.onerror = () => falha(a.error)
        a.onsuccess = () => {
          const t = a.result.transaction('rever', 'readwrite')
          for (const x of l) t.objectStore('rever').put(x)
          t.oncomplete = () => {
            a.result.close()
            ok()
          }
          t.onerror = () => falha(t.error)
        }
      }),
    itens as Revisao[],
  )
  await page.goto('/rever')
}
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })
const ABERTURA = 'Isto você já viu. Vamos passar a agulha de novo?'
async function comecar(page: Page) {
  await expect(h1(page, ABERTURA)).toBeVisible({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Começar' }).click()
}
const opcoes = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
async function tocarEm(page: Page, p: Passo, certo = true) {
  await respiro(page)
  const certa = certaDe(p)
  await opcoes(page).getByText(certo ? certa : todas(p).find((x) => x !== certa)!, { exact: true }).click()
  await expect(resposta(page)).toContainText(certo ? 'Isso!' : 'Não foi essa.')
}
const botao = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
const textoDaRef = (ref: string) => lerTrecho(ref)!.vs.map((v) => versiculo(lerTrecho(ref)!.l, lerTrecho(ref)!.c, v)).join(' ')
const comoPasso = { quiz: { t: 'escolha', ...QUIZ, ref: QUIZ.referencia }, vf: { t: 'vf', ...VF }, lacuna: { t: 'lacuna', ...LACUNA }, disse: { t: 'disse', ...FALA } } as unknown as Record<string, Passo>

test('os cinco de hoje: acerta, erra, vê quando cada um volta, e o fim conta o dia uma vez só', async ({ page }) => {
  test.setTimeout(90_000)
  await abrir(page, CINCO)
  await expect(page.getByText('Hoje são 5, um de cada vez. Dá para parar quando quiser.')).toBeVisible({ timeout: 25_000 })
  await comecar(page)

  // Quiz, certo: a explicação de sempre.
  await expect(h1(page, QUIZ.pergunta)).toBeFocused()
  await expect(page.getByText('1 de 5')).toBeVisible()
  await tocarEm(page, comoPasso.quiz)
  await expect(resposta(page)).toBeFocused()
  await expect(resposta(page)).toContainText(QUIZ.explicacao)
  await expect(resposta(page)).toContainText('Volta daqui a 7 dias.')
  await expect(resposta(page).getByRole('blockquote')).toHaveCount(0)
  await expect.poll(() => naLista(page, CINCO[0].item)).toMatchObject({ passo: 2, vence: HOJE + 7, visto: HOJE })
  await seguir(page)

  // Verdadeiro ou falso, errado: a resposta, o versículo e a volta amanhã.
  await expect(page.getByText(VF.texto)).toBeVisible()
  await tocarEm(page, comoPasso.vf, false)
  await expect(resposta(page)).toContainText('A frase é verdadeira.')
  await expect(resposta(page)).toContainText('Volta amanhã.')
  await expect(resposta(page).getByRole('blockquote')).toHaveText(textoDaRef(DECIDE))
  await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', new RegExp(`l=${DO_VF.l}&c=${DO_VF.c}.*de=rever`))
  await expect.poll(() => naLista(page, CINCO[1].item)).toMatchObject({ passo: 0, vence: HOJE + 1 })
  await seguir(page)

  // Complete, na última volta.
  await tocarEm(page, comoPasso.lacuna)
  await expect(resposta(page)).toContainText('Este já ficou.')
  await expect(resposta(page).getByRole('button', { name: 'Tirar da lista' })).toHaveCount(0)
  await expect.poll(() => naLista(page, CINCO[2].item)).toMatchObject({ fora: true })
  await seguir(page)

  await tocarEm(page, comoPasso.disse)
  await expect(resposta(page)).toContainText('Volta daqui a 3 dias.')
  await seguir(page)

  expect(await contado(page)).toEqual([[], []])
  await naLicao(page, [LICAO])
  await expect(resposta(page)).toContainText('Volta daqui a 15 dias.')
  await expect.poll(() => contado(page)).toEqual([[HOJE], ['jogar']])
  await resposta(page).getByRole('button', { name: 'Terminar' }).click({ delay: 450 })

  await expect(h1(page, 'Costura reforçada')).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveCount(5)
  await expect(page.getByRole('blockquote').nth(1)).toHaveText(textoDaRef(DECIDE))
  for (const ref of [DECIDE, LACUNA.ref, FALA.ref, LICAO.levar]) await expect(page.getByRole('link', { name: `Ler ${nome(ref)}`, exact: true })).toHaveAttribute('href', /de=rever/)

  // Recarregar o fim não conta de novo.
  await page.reload()
  await expect(h1(page, 'Costura reforçada')).toBeVisible({ timeout: 25_000 })
  expect(await contado(page)).toEqual([[HOJE], ['jogar']])
  await page.getByRole('link', { name: 'Voltar ao Início' }).last().click()
  await page.waitForURL((u) => u.pathname === '/')
  // A partida só é esquecida quando a tela sai de verdade.
  await expect(page.getByRole('heading', { name: 'Para hoje' })).toBeVisible({ timeout: 25_000 })
  await page.goto('/rever')
  await expect(h1(page, 'Nada para rever hoje')).toBeVisible({ timeout: 25_000 })
})

test('vai ler na Bíblia e volta para a mesma resposta', async ({ page }) => {
  await abrir(page, CINCO.slice(0, 2))
  await comecar(page)
  await tocarEm(page, comoPasso.quiz, false)
  await expect(resposta(page)).toContainText(`A resposta certa: ${QUIZ.resposta}.`)
  await respiro(page)
  await resposta(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
  await page.waitForURL('**/ler?**')
  await page.getByRole('button', { name: 'Voltar para rever' }).click({ timeout: 25_000 })
  await page.waitForURL('**/rever')
  await expect(resposta(page)).toContainText('Volta amanhã.')
  await expect(page.getByText('1 de 2')).toBeVisible()
  expect(await naLista(page, CINCO[0].item)).toMatchObject({ passo: 0, vence: HOJE + 1 })
})

test('sair no meio e voltar continua de onde parou, e recarregar não conta duas vezes', async ({ page }) => {
  await abrir(page, CINCO.slice(0, 3))
  await comecar(page)
  await tocarEm(page, comoPasso.quiz)
  await seguir(page)
  await expect(page.getByText('2 de 3')).toBeVisible()
  await respiro(page)
  await page.getByRole('link', { name: 'Voltar ao Início' }).click()
  await page.waitForURL((u) => u.pathname === '/')
  // A partida só é esquecida quando a tela sai de verdade.
  await expect(page.getByRole('heading', { name: 'Para hoje' })).toBeVisible({ timeout: 25_000 })
  await page.goto('/rever')
  await expect(page.getByText('2 de 3')).toBeVisible({ timeout: 25_000 })
  await tocarEm(page, comoPasso.vf)
  await page.reload()
  await expect(resposta(page)).toContainText('Volta daqui a 30 dias.', { timeout: 25_000 })
  expect(await naLista(page, CINCO[1].item)).toMatchObject({ passo: 4, vence: HOJE + 30 })
  expect(await naLista(page, CINCO[0].item)).toMatchObject({ passo: 2, vence: HOJE + 7 })
})

test('tirar da lista, e pôr de volta', async ({ page }) => {
  await abrir(page, [r(`vf/${VF.id}`)])
  await expect(page.getByText('Hoje é um só.')).toBeVisible({ timeout: 25_000 })
  await comecar(page)
  await tocarEm(page, comoPasso.vf, false)
  await resposta(page).getByRole('button', { name: 'Tirar da lista' }).click()
  await expect(resposta(page)).toContainText('Saiu da lista.')
  await expect.poll(() => naLista(page, `vf/${VF.id}`)).toMatchObject({ fora: true })
  await respiro(page)
  await resposta(page).getByRole('button', { name: 'Pôr de volta' }).click()
  await expect(resposta(page)).toContainText('Volta amanhã.')
  await expect.poll(async () => 'fora' in (await naLista(page, `vf/${VF.id}`))!).toBe(false)
})

test('no máximo cinco por dia, e o que saiu do app não aparece', async ({ page }) => {
  const seis = AFIRMACOES.slice(0, 6).map((a, i) => r(`vf/${a.id}`, { vence: HOJE - 9 + i }))
  await abrir(page, [r('quiz/saiu-do-app', { vence: HOJE - 20 }), ...seis])
  await comecar(page)
  for (const [i, a] of AFIRMACOES.slice(0, 5).entries()) {
    await expect(page.getByText(`${i + 1} de 5`)).toBeVisible()
    await tocarEm(page, { t: 'vf', ...a } as Passo)
    await resposta(page).getByRole('button', { name: i < 4 ? 'Continuar' : 'Terminar' }).click({ delay: 450 })
  }
  await expect(h1(page, 'Costura reforçada')).toBeVisible()
  await respiro(page)
  await page.getByRole('link', { name: 'Voltar ao Início' }).last().click()
  await page.waitForURL((u) => u.pathname === '/')
  // A partida só é esquecida quando a tela sai de verdade.
  await expect(page.getByRole('heading', { name: 'Para hoje' })).toBeVisible({ timeout: 25_000 })
  await page.goto('/rever')
  // O sexto espera outro dia.
  await expect(h1(page, 'Nada para rever hoje')).toBeVisible({ timeout: 25_000 })
})

/** Com o aparelho sem espaço, nenhuma gravação passa. */
const semEspaco = (page: Page, sim: boolean) =>
  page.evaluate((sim) => {
    const w = window as unknown as { cheio?: boolean }
    if (w.cheio === undefined)
      for (const f of ['put', 'add'] as const) {
        const antes = IDBObjectStore.prototype[f]
        IDBObjectStore.prototype[f] = function (...x) {
          if (w.cheio) throw new DOMException('cheio', 'QuotaExceededError')
          return antes.apply(this, x)
        }
      }
    w.cheio = sim
  }, sim)
const NAO_GUARDOU = 'Este aparelho não deixou guardar.'
const VALEU = 'Já valeu como o jogo do dia.'

test('se o aparelho não deixa guardar, a tela avisa e não diz que valeu', async ({ page }) => {
  const itens = CINCO.slice(0, 2)
  await abrir(page, itens)
  await comecar(page)
  await semEspaco(page, true)
  await tocarEm(page, comoPasso.quiz)
  await expect(resposta(page)).toContainText(NAO_GUARDOU)
  await expect(resposta(page)).not.toContainText('Volta ')
  await expect(resposta(page).getByRole('button', { name: 'Tirar da lista' })).toHaveCount(0)
  await seguir(page)
  await tocarEm(page, comoPasso.vf, false)
  await expect(resposta(page)).toContainText(NAO_GUARDOU)
  await resposta(page).getByRole('button', { name: 'Terminar' }).click({ delay: 450 })
  await expect(h1(page, 'Costura reforçada')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'Este aparelho não deixou guardar o dia de hoje.' })).toBeVisible()
  await expect(page.getByText(VALEU)).toHaveCount(0)
  expect(await contado(page)).toEqual([[], []])
  expect((await noBanco<Revisao>(page, 'rever')).map((x) => x.vence)).toEqual(itens.map((x) => x.vence))

  // Recarregar guarda de novo, agora com espaço: o aviso sai, e as duas respostas entram.
  await page.reload()
  await expect(page.getByText(VALEU)).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText(NAO_GUARDOU.slice(0, -1))).toHaveCount(0)
  expect(await naLista(page, itens[0].item)).toMatchObject({ passo: 2, vence: HOJE + 7 })
  expect(await naLista(page, itens[1].item)).toMatchObject({ passo: 0, vence: HOJE + 1 })
  expect(await contado(page)).toEqual([[HOJE], ['jogar']])
})

test('quando o aparelho volta a guardar, o que faltou vai junto com a resposta seguinte', async ({ page }) => {
  await abrir(page, CINCO.slice(0, 2))
  await comecar(page)
  await semEspaco(page, true)
  await tocarEm(page, comoPasso.quiz)
  await expect(resposta(page)).toContainText(NAO_GUARDOU)
  await semEspaco(page, false)
  await seguir(page)
  await tocarEm(page, comoPasso.vf, false)
  await expect(resposta(page)).toContainText('Volta amanhã.')
  await expect.poll(() => naLista(page, CINCO[0].item)).toMatchObject({ passo: 2, vence: HOJE + 7 })
  // Tirar da lista também pode falhar: a tela não diz que saiu.
  await semEspaco(page, true)
  await respiro(page)
  await resposta(page).getByRole('button', { name: 'Tirar da lista' }).click()
  await expect(resposta(page)).toContainText(NAO_GUARDOU)
  await expect(resposta(page)).not.toContainText('Saiu da lista.')
})

test('aberta de um dia para o outro, a tela mostra a lista do dia novo', async ({ page }) => {
  /** O app volta do segundo plano nesta hora. */
  const voltar = async (quando: string) => {
    await page.clock.setFixedTime(new Date(quando))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  }
  await abrir(page, [r(`vf/${VF.id}`, { vence: HOJE + 1 }), r(`quiz/${QUIZ.id}`, { vence: HOJE + 2 })], new Date('2026-12-24T23:55:00-03:00'))
  await expect(h1(page, 'Nada para rever hoje')).toBeVisible({ timeout: 25_000 })
  await voltar('2026-12-25T07:00:00-03:00')
  await comecar(page)
  await tocarEm(page, comoPasso.vf)
  await seguir(page)
  await expect(h1(page, 'Costura reforçada')).toBeVisible()
  // No mesmo dia, o fim continua na tela. No dia seguinte, ele já não é o de hoje.
  await voltar('2026-12-25T21:00:00-03:00')
  await expect(h1(page, 'Costura reforçada')).toBeVisible()
  await voltar('2026-12-26T07:00:00-03:00')
  await expect(h1(page, ABERTURA)).toBeVisible()
  await expect(page.getByText('Hoje é um só.')).toBeVisible()
  // Deixada no meio, também: o que faltou responder continua na lista.
  await comecar(page)
  await expect(h1(page, QUIZ.pergunta)).toBeVisible()
  await voltar('2026-12-27T07:00:00-03:00')
  await expect(h1(page, ABERTURA)).toBeFocused()
  await expect(page.getByText('Hoje é um só.')).toBeVisible()
})

/** Do que aparece só com as primeiras letras até levantar o pano: a pessoa lembrou de tudo. */
async function dizerDeCor(page: Page) {
  await botao(page, 'Lembrei de todas').click()
  await expect(h1(page, 'Diga o versículo de cor')).toBeFocused()
  await respiro(page)
  while (await page.getByRole('button', { name: /^Levantar/ }).isVisible()) {
    await page.getByRole('button', { name: /^Levantar/ }).click()
    await respiro(page)
  }
  await botao(page, 'Lembrei').click()
}

test('um versículo guardado de cor: as letras, o pano e o que a pessoa diz', async ({ page }) => {
  const texto = versiculo('JHN', 3, 16)
  await abrir(page, emOrdem({ ...JOAO, passo: 2 }, r('decor/PSA.23.1', { passo: 1, decor: { feito: 4, versao: BASE } })))
  await comecar(page)
  await expect(h1(page, 'Diga o versículo')).toBeFocused()
  // O resto de cada palavra está lá, escondido, para segurar o lugar: vale o que aparece.
  await expect(page.locator('main')).not.toContainText(texto, { useInnerText: true })
  await respiro(page)
  await dizerDeCor(page)
  await expect(resposta(page)).toContainText('Você lembrou!')
  await expect(resposta(page)).toContainText('Volta daqui a 15 dias.')
  await expect.poll(() => naLista(page, JOAO.item)).toMatchObject({ passo: 3, vence: HOJE + 15, decor: { feito: 4 } })
  await seguir(page)

  // Precisou ver quase tudo: o versículo inteiro aparece e volta amanhã.
  await expect(h1(page, 'Diga o versículo')).toBeVisible()
  const letras = page.getByRole('button', { name: /^Começa com/ })
  const n = 4
  for (let i = 0; i < n; i++) await letras.first().click({ delay: 400 })
  await respiro(page)
  await botao(page, `Precisei ver ${n} palavras`).click()
  await expect(resposta(page)).toContainText('Volta amanhã.')
  await expect(page.locator('main')).toContainText(versiculo('PSA', 23, 1), { useInnerText: true })
  await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible()
  await expect.poll(() => naLista(page, 'decor/PSA.23.1')).toMatchObject({ passo: 0, vence: HOJE + 1, decor: { feito: 4 } })
  await seguir(page)
  await expect(page.getByRole('blockquote')).toHaveCount(2)
  await expect(page.getByRole('blockquote').first()).toHaveText(texto)
})

test('guardado de cor em uma versão que saiu do app: volta inteiro, no texto da principal', async ({ page }) => {
  await abrir(page, [{ ...JOAO, passo: 1, decor: { feito: 4, versao: 'blivre' as IdVersao, de: 0, ate: 3 } }])
  await comecar(page)
  await expect(h1(page, 'Diga o versículo')).toBeVisible()
  await respiro(page)
  await dizerDeCor(page)
  await expect(resposta(page)).toContainText('Volta daqui a 7 dias.')
  await expect(page.locator('main')).toContainText(versiculo('JHN', 3, 16), { useInnerText: true })
  await expect.poll(() => naLista(page, JOAO.item)).toMatchObject({ passo: 2, vence: HOJE + 7, decor: { feito: 4 } })
})

test('sem o livro no aparelho e sem internet, este fica para depois e os outros seguem', async ({ page }) => {
  await page.route(livrosDa(BASE, lerTrecho(LACUNA.ref)!.l), (x) => x.abort())
  await abrir(page, emOrdem(r(`lacuna/${LACUNA.id}`), r(`vf/${VF.id}`)))
  await comecar(page)
  await expect(h1(page, 'Falta baixar este versículo')).toBeVisible({ timeout: 25_000 })
  await expect(botao(page, 'Tentar de novo')).toBeVisible()
  await respiro(page)
  await botao(page, 'Deixar este para depois').click()
  await tocarEm(page, comoPasso.vf)
  await seguir(page)
  await expect(h1(page, 'Costura reforçada')).toBeVisible()
  await expect.poll(() => contado(page)).toEqual([[HOJE], ['jogar']])
  expect(await naLista(page, `lacuna/${LACUNA.id}`)).toMatchObject({ vence: HOJE - 2 })
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await abrir(page, CINCO.slice(0, 3))
  await comecar(page)
  await expect(h1(page, QUIZ.pergunta)).toBeVisible()
  await respiro(page)
  await opcoes(page).getByText(QUIZ.resposta, { exact: true }).dblclick()
  await expect(resposta(page)).toContainText('Isso!')
  await expect(page.getByText('1 de 3')).toBeVisible()
  await respiro(page)
  await botao(page, 'Continuar').dblclick()
  await expect(page.getByText('2 de 3')).toBeVisible()
  await expect(resposta(page)).toHaveCount(0)
})

test('do começo ao fim só com o teclado', async ({ page }) => {
  await abrir(page, CINCO.slice(0, 2))
  await expect(h1(page, ABERTURA)).toBeFocused({ timeout: 25_000 })
  await page.keyboard.press('Tab')
  await expect(botao(page, 'Começar')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(h1(page, QUIZ.pergunta)).toBeFocused()
  await page.keyboard.press('1')
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(resposta(page).getByRole('button', { name: 'Tirar da lista' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(resposta(page).getByRole('button', { name: 'Pôr de volta' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(resposta(page).getByRole('link', { name: 'Ler na Bíblia' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(botao(page, 'Continuar')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Verdadeiro ou falso?')).toBeFocused()
  await page.keyboard.press('2')
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Costura reforçada')).toBeFocused()
})

test.describe('o erro em um jogo entra na lista e volta amanhã', () => {
  const amanha = { passo: 0, vence: HOJE + 1 }
  /** Os itens que o jogo sorteou nesta aba. */
  const sorteados = (page: Page, chave: string) => page.evaluate((c) => (JSON.parse(sessionStorage.getItem(c)!) as { itens: { id: string }[] }).itens.map((i) => i.id), chave)
  const errar = async (page: Page, alvo: Locator) => {
    await respiro(page)
    await alvo.click()
    await expect(resposta(page)).toBeVisible()
  }
  test.beforeEach(({ page }) => page.clock.setFixedTime(AGORA))

  test('quiz', async ({ page }) => {
    await page.goto('/quiz')
    await page.getByRole('button', { name: 'Começar' }).click({ timeout: 25_000 })
    await expect(opcoes(page)).toHaveCount(4)
    const pergunta = await page.getByRole('heading', { level: 1 }).innerText()
    const qual = PERGUNTAS.find((x) => x.pergunta === pergunta)!
    await errar(page, opcoes(page).getByText(qual.alternativas.find((a) => a !== qual.resposta)!, { exact: true }))
    await expect.poll(() => naLista(page, `quiz/${qual.id}`)).toMatchObject(amanha)
  })
  for (const [jogo, rota, chave, grupo, acha] of [
    ['vf', '/verdadeiro-ou-falso', 'graoagrao.vf', 'A frase é', (id: string) => (AFIRMACOES.find((a) => a.id === id)!.verdade ? 'Falso' : 'Verdadeiro')],
    ['lacuna', '/complete', 'graoagrao.complete', 'Palavras', (id: string) => LACUNAS.find((l) => l.id === id)!.outras[0]],
    ['disse', '/quem-disse', 'graoagrao.disse', 'Quem disse?', (id: string) => FALAS.find((f) => f.id === id)!.outros[0]],
  ] as const)
    test(jogo, async ({ page }) => {
      await page.goto(rota)
      const botoes = page.getByRole('group', { name: grupo }).getByRole('button')
      await expect(botoes.first()).toBeVisible({ timeout: 25_000 })
      const [primeiro] = await sorteados(page, chave)
      await errar(page, botoes.getByText(acha(primeiro), { exact: true }))
      await expect.poll(() => naLista(page, `${jogo}/${primeiro}`)).toMatchObject(amanha)
      expect(await noBanco(page, 'rever')).toHaveLength(1)
    })

  test('lição: só o primeiro erro de cada exercício', async ({ page }) => {
    test.setTimeout(90_000)
    await chegarAosExercicios(page, LICAO.id)
    const qual = await daVez(page, [LICAO])
    const item = `licao/${LICAO.id}/${LICAO.passos.indexOf(LICAO.passos.find((p) => JSON.stringify(p) === JSON.stringify(qual))!)}`
    await naLicao(page, [LICAO], false)
    await expect.poll(() => naLista(page, item)).toMatchObject(amanha)
    await seguir(page)
    await naLicao(page, [LICAO])
    await seguir(page)
    expect(await noBanco(page, 'rever')).toHaveLength(1)
  })
})

test.describe('cabe em toda tela, nos dois temas', () => {
  for (const [largura, altura] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [1280, 800],
    [195, 422],
  ])
    for (const tema of ['claro', 'escuro'])
      test(`${largura}x${altura} ${tema}`, async ({ page }) => {
        test.setTimeout(120_000)
        await page.setViewportSize({ width: largura, height: altura })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((tema) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema })), tema)
        const conferir = async (onde: string) => {
          await palavrasInteiras(page)
          expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), onde).toEqual([])
          const pequenos = await page.locator('main :is(a, button)').evaluateAll((l) => l.filter((e) => e.checkVisibility() && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.textContent || e.getAttribute('aria-label')))
          expect(pequenos, onde).toEqual([])
        }
        await abrir(page, emOrdem(r(`quiz/${QUIZ.id}`), r(`lacuna/${LACUNA.id}`), JOAO))
        await expect(h1(page, ABERTURA)).toBeVisible({ timeout: 25_000 })
        await conferir('abertura')
        if (largura > 200) await expect(botao(page, 'Começar')).toBeInViewport({ ratio: 1 })
        await comecar(page)
        await expect(h1(page, QUIZ.pergunta)).toBeVisible()
        await conferir('pergunta')
        await tocarEm(page, comoPasso.quiz, false)
        await conferir('resposta errada')
        await seguir(page)
        await tocarEm(page, comoPasso.lacuna)
        await conferir('resposta certa')
        await seguir(page)
        await conferir('de cor, letras')
        await respiro(page)
        await botao(page, 'Lembrei de todas').click()
        await expect(h1(page, 'Diga o versículo de cor')).toBeVisible()
        await conferir('de cor, pano')
        await respiro(page)
        while (await page.getByRole('button', { name: /^Levantar/ }).isVisible()) {
          await page.getByRole('button', { name: /^Levantar/ }).click()
          await respiro(page)
        }
        await botao(page, 'Quero treinar mais').click()
        await expect(botao(page, 'Terminar')).toBeInViewport({ ratio: 1 })
        await conferir('de cor, resposta')
        await seguir(page)
        await expect(page.getByRole('blockquote').first()).toBeVisible()
        expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0)
        await conferir('fim')
      })
  test('nada para rever', async ({ page }) => {
    await page.goto('/rever')
    await expect(h1(page, 'Nada para rever hoje')).toBeVisible({ timeout: 25_000 })
    await palavrasInteiras(page)
    expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    await expect(page.getByRole('link', { name: 'Escolher um jogo' })).toHaveAttribute('href', '/jogar')
  })
})
