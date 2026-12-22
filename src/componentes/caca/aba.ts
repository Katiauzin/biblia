import type { TemaDaGrade } from '@/nucleo/jogos'
import dados from '../../../conteudo/jogos/temas.json'

export const TEMAS = dados as TemaDaGrade[]
/** Palavras por partida. */
export const QUANTAS = 8
export const CHAVE = 'graoagrao.caca'

/** Uma partida de um tema. A semente dá sempre a mesma grade. */
export interface Partida {
  semente: number
  inicio: number
  /** As palavras como aparecem na lista, com acento. */
  achadas: string[]
  dicas: string[]
  /** `fim`: a grade continua na tela, completa. `resultado`: a tela de fim. */
  etapa: 'jogo' | 'fim' | 'resultado'
  guardou?: boolean
}
/** Trocar de tema não apaga o que a pessoa já achou no outro. */
export interface Aba {
  tema: string | null
  partidas: Record<string, Partida>
}

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Recusa o que ficou na aba de uma versão com outros temas ou outro formato. */
export function confere(x: unknown): x is Aba {
  if (!objeto(x) || !objeto(x.partidas) || (x.tema !== null && !((x.tema as string) in x.partidas))) return false
  return Object.entries(x.partidas as Aba['partidas']).every(([id, p]) => {
    const palavras = TEMAS.find((t) => t.id === id)?.palavras.map((w) => w.texto)
    return palavras && objeto(p) && Number.isInteger(p.semente) && Number.isFinite(p.inicio) && ['jogo', 'fim', 'resultado'].includes(p.etapa) && [p.achadas, p.dicas].every((l) => Array.isArray(l) && l.every((w) => palavras.includes(w)))
  })
}

export const semTema = (a: Aba, id: string): Aba => ({ tema: null, partidas: Object.fromEntries(Object.entries(a.partidas).filter(([k]) => k !== id)) })
