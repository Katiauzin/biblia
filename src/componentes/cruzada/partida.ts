import dados from '../../../conteudo/jogos/pistas.json'
import { menosVistos, type Acaso } from '@/nucleo/acaso'
import { casasDa, LADO, ler, montarCruzada, pontosDaCruzada, QUANTAS, type Montada, type Posta } from '@/nucleo/cruzada'
import { naGrade, type Pista } from '@/nucleo/jogos'

export const PISTAS = dados as Pista[]
/** O nome da palavra entre as que a pessoa já viu. */
export const idDe = (palavra: string) => naGrade(palavra).toLowerCase()
const TODAS = new Map(PISTAS.map((x) => [x.palavra, x]))
export const pistaDe = (palavra: string) => TODAS.get(palavra)!

export interface Partida {
  em: number
  postas: Posta[]
  /** O que está escrito em cada casa. */
  letras: Record<number, string>
  /** As casas que o app revelou, e as palavras que passaram a valer menos por isso. */
  reveladas: number[]
  dicas: string[]
  /** `fim`: a grade continua na tela, completa. `resultado`: a tela de fim. */
  etapa: 'jogo' | 'fim' | 'resultado'
  guardou?: boolean
}

export const novaPartida = (vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random): Partida => ({
  em: agora.getTime(),
  postas: montarCruzada(
    menosVistos(
      PISTAS.map((x) => ({ ...x, id: idDe(x.palavra) })),
      vistos,
      acaso,
    ),
    Math.floor(acaso() * 2 ** 32),
  ),
  letras: {},
  reveladas: [],
  dicas: [],
  etapa: 'jogo',
})

export const certa = (m: Montada, p: Partida, n: number) => m.palavras[n].casas.every((k) => p.letras[k] === m.casas.get(k)!.letra)
export const faltam = (m: Montada, p: Partida) => m.palavras.filter((_, n) => !certa(m, p, n)).length
export const cheia = (m: Montada, p: Partida) => [...m.casas.keys()].every((k) => p.letras[k])

/** A casa não muda mais: foi revelada, ou é de uma palavra que já está certa. */
export function presa(m: Montada, p: Partida, k: number): boolean {
  const { deitada, empe } = m.casas.get(k)!
  return p.reveladas.includes(k) || [deitada, empe].some((n) => n !== undefined && certa(m, p, n))
}

/** Escreve ou, sem letra, apaga. */
export function por(m: Montada, p: Partida, k: number, letra?: string): Partida {
  if (p.etapa !== 'jogo' || presa(m, p, k) || p.letras[k] === letra) return p
  const letras = { ...p.letras }
  if (letra) letras[k] = letra
  else delete letras[k]
  const nova = { ...p, letras }
  return faltam(m, nova) ? nova : { ...nova, etapa: 'fim' }
}

/** Revela uma letra da palavra: a da casa escolhida ou, se ela já estiver certa, a primeira que falta. */
export function revelar(m: Montada, p: Partida, n: number, casa: number): { p: Partida; k: number } | null {
  if (p.etapa !== 'jogo') return null
  const { palavra, casas } = m.palavras[n]
  const erradas = casas.filter((k) => p.letras[k] !== m.casas.get(k)!.letra)
  if (!erradas.length) return null
  const k = erradas.includes(casa) ? casa : erradas[0]
  const depois = por(m, p, k, m.casas.get(k)!.letra)
  return { k, p: { ...depois, reveladas: [...p.reveladas, k], dicas: p.dicas.includes(palavra) ? p.dicas : [...p.dicas, palavra] } }
}

export const contas = (p: Partida) => ({ pontos: pontosDaCruzada(QUANTAS, p.dicas.length), certas: QUANTAS - p.dicas.length, total: QUANTAS })

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const naTela = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < LADO

/** Recusa o que ficou na aba de uma versão com outras palavras ou outro formato. */
export function confere(x: unknown): x is Partida {
  if (!objeto(x)) return false
  const p = x as unknown as Partida
  if (!Number.isFinite(p.em) || !['jogo', 'fim', 'resultado'].includes(p.etapa) || !objeto(p.letras) || ![p.postas, p.reveladas, p.dicas].every(Array.isArray)) return false
  if (p.postas.length !== QUANTAS || !p.postas.every((w) => objeto(w) && TODAS.has(w.palavra) && naTela(w.l) && naTela(w.c) && typeof w.deitada === 'boolean' && naTela((w.deitada ? w.c : w.l) + naGrade(w.palavra).length - 1))) return false
  const m = ler(p.postas)
  const cruzaBem = p.postas.every((w) => casasDa(w).every((k, i) => m.casas.get(k)!.letra === naGrade(w.palavra)[i]))
  return cruzaBem && Object.entries(p.letras).every(([k, v]) => m.casas.has(Number(k)) && /^[A-Z]$/.test(v)) && p.reveladas.every((k) => m.casas.has(k)) && p.dicas.every((w) => p.postas.some((q) => q.palavra === w)) && (p.etapa === 'jogo') === faltam(m, p) > 0
}
