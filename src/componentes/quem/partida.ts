import dados from '../../../conteudo/jogos/personagens.json'
import { embaralhar, menosVistos, type Acaso } from '@/nucleo/acaso'
import { PONTOS_DICA, type Personagem } from '@/nucleo/jogos'

export const PERSONAGENS = dados as Personagem[]
/** Personagens por partida. */
export const SEGUIDOS = 3
const DICAS = PONTOS_DICA.length
const TODOS = new Map(PERSONAGENS.map((p) => [p.id, p]))
export const porId = (id: string) => TODOS.get(id)!

/** Um personagem da partida e até onde a pessoa foi com ele. */
export interface Rodada {
  id: string
  /** Os 6 nomes, na ordem sorteada. */
  nomes: string[]
  /** Quantas dicas estão abertas. */
  abertas: number
  /** Nomes que já saíram do jogo. */
  fora: string[]
  fim: boolean
  achou: boolean
}
export interface Partida {
  inicio: number
  rodadas: Rodada[]
  /** O personagem da vez. Depois do último, o resultado. */
  atual: number
  /** Só no fim: se o aparelho deixou guardar. */
  guardou?: boolean
}

export const novaPartida = (vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random): Partida => ({
  inicio: agora.getTime(),
  atual: 0,
  rodadas: menosVistos(PERSONAGENS, vistos, acaso)
    .slice(0, SEGUIDOS)
    .map((p) => ({ id: p.id, nomes: embaralhar([p.nome, ...p.outros], acaso), abertas: 1, fora: [], fim: false, achou: false })),
})

export const abrirDica = (r: Rodada): Rodada => (r.fim || r.abertas === DICAS ? r : { ...r, abertas: r.abertas + 1 })

export function responder(r: Rodada, nome: string): Rodada {
  if (r.fim || r.fora.includes(nome)) return r
  if (nome === porId(r.id).nome) return { ...r, fim: true, achou: true }
  const fora = [...r.fora, nome]
  return r.abertas === DICAS ? { ...r, fora, fim: true } : { ...r, fora, abertas: r.abertas + 1 }
}

/** Quanto vale descobrir agora. */
export const valor = (r: Rodada) => PONTOS_DICA[r.abertas - 1]
export const descobriu = (r: Rodada) => r.fim && r.achou
export const pontosDe = (r: Rodada) => (descobriu(r) ? valor(r) : 0)
export const totais = (l: readonly Rodada[]) => ({
  pontos: l.reduce((s, r) => s + pontosDe(r), 0),
  certas: l.filter(descobriu).length,
  total: l.length,
  poucasDicas: l.filter((r) => descobriu(r) && r.abertas <= 2).length,
})

const inteiro = (x: unknown, de: number, ate: number) => Number.isInteger(x) && (x as number) >= de && (x as number) <= ate

/** Recusa o que ficou na aba de uma versão com outros personagens ou outro formato. */
export function confere(x: unknown): x is Partida {
  const p = x as Partida | null
  return (
    Number.isFinite(p?.inicio) &&
    inteiro(p!.atual, 0, SEGUIDOS) &&
    Array.isArray(p!.rodadas) &&
    p!.rodadas.length === SEGUIDOS &&
    p!.rodadas.every((r, i) => {
      const q = TODOS.get(r?.id)
      const seus = q && [q.nome, ...q.outros]
      return seus && inteiro(r.abertas, 1, DICAS) && [r.nomes, r.fora].every(Array.isArray) && r.nomes.length === seus.length && seus.every((n) => r.nomes.includes(n)) && (i >= p!.atual || r.fim)
    })
  )
}
