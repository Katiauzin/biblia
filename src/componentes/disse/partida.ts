import dados from '../../../conteudo/jogos/falas.json'
import { embaralhar, menosVistos, type Acaso } from '@/nucleo/acaso'
import { porNivel, type Fala } from '@/nucleo/jogos'
import type { Nivel } from '@/nucleo/perguntas'
import { pontosDe } from '@/nucleo/quiz'

export const TODAS_AS_FALAS = dados as Fala[]
/** Falas por partida, das mais fáceis às mais difíceis. */
const QUANTAS: Record<Nivel, number> = { facil: 3, medio: 3, dificil: 2 }
export const FALAS = 8
const TODAS = new Map(TODAS_AS_FALAS.map((f) => [f.id, f]))
export const porId = (id: string) => TODAS.get(id)!

export interface Item {
  id: string
  /** Os 4 nomes, na ordem sorteada. */
  nomes: string[]
  escolhido?: string
}
export interface Partida {
  inicio: number
  itens: Item[]
  /** A fala da vez. Depois da última, o resultado. */
  atual: number
  /** Só no fim: se o aparelho deixou guardar. */
  guardou?: boolean
}

/** Versículos diferentes, e a mesma pessoa no máximo duas vezes: muitas falas são de Jesus. */
const combina = (x: Fala, antes: readonly Fala[]) => antes.every((f) => f.ref !== x.ref) && antes.filter((f) => f.quem === x.quem).length < 2

export function novaPartida(vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random, banco: readonly Fala[] = TODAS_AS_FALAS): Partida {
  const lugares: number[] = []
  const itens = porNivel(menosVistos(banco, vistos, acaso), QUANTAS, combina).map((f) => {
    let nomes: string[]
    let certo: number
    // O certo nunca fica 3 vezes seguidas no mesmo lugar.
    do {
      nomes = embaralhar([f.quem, ...f.outros], acaso)
      certo = nomes.indexOf(f.quem)
    } while (lugares.length > 1 && lugares.slice(-2).every((x) => x === certo))
    lugares.push(certo)
    return { id: f.id, nomes }
  })
  return { inicio: agora.getTime(), atual: 0, itens }
}

export const acertou = (i: Item) => i.escolhido === porId(i.id).quem
export const totais = (l: readonly Item[]) => ({
  pontos: pontosDe(l.map((i) => ({ nivel: porId(i.id).nivel, certa: acertou(i) }))),
  certas: l.filter(acertou).length,
  total: l.length,
})

/** "O diabo" no meio da frase: "o diabo". Nome próprio não muda. */
export const noMeio = (nome: string) => nome.replace(/^(Os?|As?|Uma?) /, (a) => a.toLowerCase())

/** Recusa o que ficou na aba de uma versão com outras falas ou outro formato. */
export function confere(x: unknown): x is Partida {
  const p = x as Partida | null
  return (
    Number.isFinite(p?.inicio) &&
    Number.isInteger(p!.atual) &&
    p!.atual >= 0 &&
    p!.atual <= FALAS &&
    Array.isArray(p!.itens) &&
    p!.itens.length === FALAS &&
    p!.itens.every((i, n) => {
      const f = TODAS.get(i?.id)
      return f && Array.isArray(i.nomes) && i.nomes.length === 4 && [f.quem, ...f.outros].every((q) => i.nomes.includes(q)) && (i.escolhido === undefined ? n >= p!.atual : i.nomes.includes(i.escolhido))
    })
  )
}
