import dados from '../../../conteudo/jogos/afirmacoes.json'
import { menosVistos, type Acaso } from '@/nucleo/acaso'
import { porNivel, type Afirmacao } from '@/nucleo/jogos'
import type { Nivel } from '@/nucleo/perguntas'

export const AFIRMACOES = dados as Afirmacao[]
/** Frases por partida, das mais fáceis às mais difíceis. */
const QUANTAS: Record<Nivel, number> = { facil: 4, medio: 3, dificil: 3 }
export const FRASES = 10
/** De cada lado: assim, de 4 a 6 frases são verdadeiras. */
const MAXIMO = 6
export const VALE: Record<Nivel, number> = { facil: 5, medio: 8, dificil: 10 }
const TODAS = new Map(AFIRMACOES.map((a) => [a.id, a]))
export const porId = (id: string) => TODAS.get(id)!

export interface Item {
  id: string
  /** O que a pessoa respondeu. */
  disse?: boolean
}
export interface Partida {
  inicio: number
  itens: Item[]
  /** A frase da vez. Depois da última, o resultado. */
  atual: number
  /** Só no fim: se o aparelho deixou guardar. */
  guardou?: boolean
}

/** Duas frases do mesmo trecho na partida: a explicação de uma entregaria a outra. */
const combina = (x: Afirmacao, antes: readonly Afirmacao[]) => antes.every((a) => a.ref !== x.ref) && antes.filter((a) => a.verdade === x.verdade).length < MAXIMO

export const novaPartida = (vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random, banco: readonly Afirmacao[] = AFIRMACOES): Partida => ({
  inicio: agora.getTime(),
  atual: 0,
  itens: porNivel(menosVistos(banco, vistos, acaso), QUANTAS, combina).map(({ id }) => ({ id })),
})

export const acertou = (i: Item) => i.disse === porId(i.id).verdade
export const totais = (l: readonly Item[]) => ({
  pontos: l.reduce((s, i) => s + (acertou(i) ? VALE[porId(i.id).nivel] : 0), 0),
  certas: l.filter(acertou).length,
  total: l.length,
})

/** Recusa o que ficou na aba de uma versão com outras frases ou outro formato. */
export function confere(x: unknown): x is Partida {
  const p = x as Partida | null
  return (
    Number.isFinite(p?.inicio) &&
    Number.isInteger(p!.atual) &&
    p!.atual >= 0 &&
    p!.atual <= FRASES &&
    Array.isArray(p!.itens) &&
    p!.itens.length === FRASES &&
    p!.itens.every((i, n) => TODAS.has(i?.id) && (i.disse === undefined ? n >= p!.atual : typeof i.disse === 'boolean'))
  )
}
