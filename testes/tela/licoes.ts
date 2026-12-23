import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { idDaRevisao, type Licao, type Passo, type Unidade } from '../../src/nucleo/trilha'

export const UNIDADES = JSON.parse(readFileSync('conteudo/trilha.json', 'utf8')) as Unidade[]
export const LICOES = UNIDADES.flatMap((u) => u.licoes)
/** As que abrem sem nada feito. */
export const PRIMEIRAS = UNIDADES.map((u) => u.licoes[0])
export const revisao = (u: Unidade) => idDaRevisao(u.id)

/** Dois toques seguidos no mesmo ponto contam um só. O teste toca no ritmo de uma pessoa. */
export const respiro = (page: Page) => page.waitForTimeout(400)
export const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
export const seguir = async (page: Page) => {
  await respiro(page)
  await resposta(page).getByRole('button', { name: /^(Continuar|Terminar)$/ }).click()
}

export interface Guardada {
  modo?: string
  em: number
  pontos: number
  certas: number
  total: number
}
/** As lições guardadas no aparelho. */
export const guardadas = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Guardada[]>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction('partidas').objectStore('partidas').getAll()
          t.onsuccess = () => {
            r.result.close()
            ok(t.result.filter((x: { jogo: string }) => x.jogo === 'licao'))
          }
        }
      }),
  )
/** Deixa lições feitas no aparelho: o id e quantas certas de 10. */
export async function deixarFeitas(page: Page, licoes: readonly (readonly [id: string, certas: number])[]) {
  await page.goto('/sobre')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 })
  // O app abre o banco e monta as tabelas. Antes disso, não há onde pôr.
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'graoagrao' && d.version))).toBe(true)
  await page.evaluate(
    (l) =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction('partidas', 'readwrite')
          l.forEach(([modo, certas], i) => t.objectStore('partidas').put({ jogo: 'licao', modo, em: 1000 + i, dia: 1, pontos: 40, certas, total: 10 }))
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
          t.onerror = () => falha(t.error)
        }
      }),
    licoes,
  )
}

const alternativas = (page: Page) => page.getByRole('group', { name: 'Alternativas' }).getByRole('button')
const eventos = (page: Page) => page.locator('main ol li')
const lado = (page: Page, qual: 'a' | 'b') => page.locator(`[data-lado="${qual}"] button`)
const mesmos = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
export const todas = (p: Passo) => (p.t === 'escolha' ? p.alternativas : p.t === 'vf' ? ['Verdadeiro', 'Falso'] : p.t === 'lacuna' ? [p.palavra, ...p.outras] : p.t === 'disse' ? [p.quem, ...p.outros] : [])
export const certaDe = (p: Passo) => (p.t === 'escolha' ? p.resposta : p.t === 'vf' ? (p.verdade ? 'Verdadeiro' : 'Falso') : p.t === 'lacuna' ? p.palavra : p.t === 'disse' ? p.quem : '')

/** Descobre o exercício da vez só pelo que está na tela. */
export async function daVez(page: Page, licoes: readonly Licao[]): Promise<Passo> {
  const main = page.locator('main')
  const h1 = await page.getByRole('heading', { level: 1 }).textContent()
  const passos = licoes.flatMap((l) => l.passos)
  let achados: Passo[]
  if (h1 === 'Ponha na ordem em que aconteceu') {
    const l = await eventos(page).locator('div > span:first-child').allTextContents()
    achados = passos.filter((p) => p.t === 'ordem' && mesmos(p.eventos.map((e) => e.texto), l))
  } else if (h1 === 'Ligue os que combinam') {
    const l = await lado(page, 'b').allTextContents()
    achados = passos.filter((p) => p.t === 'pares' && mesmos(p.pares.map((x) => x.b), l))
  } else {
    const [l, texto] = [await alternativas(page).allTextContents(), await main.innerText()]
    achados = passos.filter((p) => mesmos(todas(p), l) && (p.t === 'escolha' ? p.pergunta === h1 : p.t === 'vf' ? texto.includes(p.texto) : p.t === 'lacuna' ? h1 === 'Complete o versículo' : h1 === 'Quem disse isto?'))
  }
  expect(achados.length, h1!).toBeGreaterThan(0)
  return achados[0]
}

/** Responde o exercício da tela, certo ou não, e espera o retorno. */
export async function responder(page: Page, licoes: readonly Licao[], certo = true): Promise<Passo> {
  const p = await daVez(page, licoes)
  // Logo depois de "Continuar", um toque no mesmo ponto da tela contaria como toque duplo.
  await respiro(page)
  if (p.t === 'ordem') {
    const ordem = () => eventos(page).locator('div > span:first-child').allTextContents()
    if (certo)
      for (const [alvo, { texto }] of p.eventos.entries())
        for (let i = (await ordem()).indexOf(texto); i > alvo; i--) {
          await page.getByRole('button', { name: `Subir: ${texto}`, exact: true }).click()
          await respiro(page)
        }
    await page.getByRole('button', { name: 'Conferir' }).click()
  } else if (p.t === 'pares') {
    const par = async (a: number, b: number) => {
      await lado(page, 'a').getByText(p.pares[a].a, { exact: true }).click()
      // Com a letra grande, a tela rola entre um lado e o outro, e o segundo toque pode cair no mesmo ponto do primeiro.
      await respiro(page)
      await lado(page, 'b').getByText(p.pares[b].b, { exact: true }).click()
      await respiro(page)
    }
    if (!certo) {
      await par(0, 1)
      await expect(page.getByRole('status').filter({ hasText: 'Esses dois não combinam' })).toBeVisible()
    }
    for (const i of p.pares.keys()) await par(i, i)
  } else {
    const certa = certaDe(p)
    await alternativas(page).getByText(certo ? certa : todas(p).find((x) => x !== certa)!, { exact: true }).click()
  }
  await expect(resposta(page)).toContainText(certo ? 'Isso!' : 'Não foi essa.')
  return p
}

/** Da abertura até o primeiro exercício. */
export async function chegarAosExercicios(page: Page, id: string) {
  await page.goto(`/licao?l=${id}`)
  await page.getByRole('button', { name: /^Ler / }).click({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Ir para os exercícios' }).click()
  await expect(page.getByRole('img', { name: /^0 de \d+ respondidas$/ })).toBeVisible()
}
/** Responde tudo o que falta, certo, até o fim. */
export async function terminar(page: Page, licoes: readonly Licao[]) {
  while (true) {
    await responder(page, licoes)
    const ultimo = await resposta(page).getByRole('button', { name: 'Terminar' }).isVisible()
    await seguir(page)
    if (ultimo) return
  }
}
