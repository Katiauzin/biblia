import dados from '../../../conteudo/jogos/quadros.json'
import { embaralhar, menosVistos, type Acaso } from '@/nucleo/acaso'
import type { Quadro } from '@/nucleo/jogos'
import { NIVEIS } from '@/nucleo/perguntas'

export const QUADROS = dados as Quadro[]
/** Grupos em um quadro, e nomes em um grupo. */
export const QUATRO = 4
const TODOS = new Map(QUADROS.map((q) => [q.id, q]))
export const porId = (id: string) => TODOS.get(id)!

/** Um grupo que já virou faixa. `g` é a posição dele no quadro; `viu`, quando a pessoa pediu para ver. */
export interface Faixa {
  g: number
  viu?: true
}
export interface Partida {
  inicio: number
  id: string
  /** Os retalhos que faltam, na ordem da tela. */
  ordem: string[]
  escolhidos: string[]
  /** Na ordem em que foram costuradas. */
  faixas: Faixa[]
  /** As combinações conferidas que ainda não eram um grupo. */
  enganos: string[]
  /** A faixa com a explicação aberta. */
  aberta?: number
  /** O resultado está na tela. */
  fim: boolean
  /** Só no fim: se o aparelho deixou guardar. */
  guardou?: boolean
}
/** O que a conferida respondeu. */
export type Resposta = 'achou' | 'falta-uma' | 'nao' | 'repetida'

const itensDe = (q: Quadro) => q.grupos.flatMap((g) => g.itens)

/** O quadro nunca visto mais fácil. Com todos vistos, volta o que apareceu há mais tempo. */
export function escolherQuadro(lista: readonly Quadro[], vistos: ReadonlyMap<string, number>, acaso: Acaso = Math.random): Quadro {
  const fila = menosVistos(lista, vistos, acaso)
  const novos = fila.filter((q) => !vistos.has(q.id))
  return NIVEIS.map((n) => novos.find((q) => q.nivel === n)).find(Boolean) ?? fila[0]
}

export function novaPartida(vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random): Partida {
  const q = escolherQuadro(QUADROS, vistos, acaso)
  return { inicio: agora.getTime(), id: q.id, ordem: embaralhar(itensDe(q), acaso), escolhidos: [], faixas: [], enganos: [], fim: false }
}

export const pronto = (p: Partida) => p.faixas.length === QUATRO

/** Escolhe ou solta um retalho. Com quatro escolhidos, só dá para soltar. */
export function tocar(p: Partida, item: string): Partida {
  if (p.escolhidos.includes(item)) return { ...p, escolhidos: p.escolhidos.filter((x) => x !== item) }
  return p.escolhidos.length === QUATRO || !p.ordem.includes(item) ? p : { ...p, escolhidos: [...p.escolhidos, item] }
}

const costurar = (p: Partida, faixa: Faixa): Partida => {
  const { itens } = porId(p.id).grupos[faixa.g]
  return { ...p, faixas: [...p.faixas, faixa], ordem: p.ordem.filter((x) => !itens.includes(x)), escolhidos: p.escolhidos.filter((x) => !itens.includes(x)), aberta: undefined }
}

/** Os grupos que faltam e quantos dos escolhidos são de cada um, do que tem mais para o que tem menos. */
const parecidos = (p: Partida) =>
  porId(p.id)
    .grupos.map(({ itens }, g) => ({ g, quantos: p.escolhidos.filter((x) => itens.includes(x)).length }))
    .filter(({ g }) => !p.faixas.some((f) => f.g === g))
    .sort((a, b) => b.quantos - a.quantos)

export function conferir(p: Partida): { p: Partida; como: Resposta } | null {
  if (p.escolhidos.length !== QUATRO) return null
  const [{ g, quantos }] = parecidos(p)
  if (quantos === QUATRO) return { p: costurar(p, { g }), como: 'achou' }
  const estes = [...p.escolhidos].sort().join('|')
  if (p.enganos.includes(estes)) return { p, como: 'repetida' }
  return { p: { ...p, enganos: [...p.enganos, estes] }, como: quantos === QUATRO - 1 ? 'falta-uma' : 'nao' }
}

/** Mostra um grupo: o que a pessoa parece estar montando ou, sem escolha nenhuma, o primeiro que falta. */
export const verUm = (p: Partida): Partida => (pronto(p) ? p : costurar(p, { g: parecidos(p)[0].g, viu: true }))

export const embaralharRetalhos = (p: Partida, acaso: Acaso = Math.random): Partida => {
  if (p.ordem.length < 2) return p
  for (;;) {
    const ordem = embaralhar(p.ordem, acaso)
    if (ordem.some((x, i) => x !== p.ordem[i])) return { ...p, ordem }
  }
}

const POR_GRUPO = 10
export const SEM_ENGANO = 10
export function totais(p: Partida) {
  const certas = p.faixas.filter((f) => !f.viu).length
  const semEngano = pronto(p) && certas > 0 && !p.enganos.length
  return { pontos: certas * POR_GRUPO + (semEngano ? SEM_ENGANO : 0), certas, total: QUATRO }
}

const textos = (x: unknown): x is string[] => Array.isArray(x) && x.every((t) => typeof t === 'string')

/** Recusa o que ficou na aba de uma versão com outros quadros ou outro formato. */
export function confere(x: unknown): x is Partida {
  const p = x as Partida | null
  const q = TODOS.get(p?.id as string)
  if (!p || !q || !Number.isFinite(p.inicio) || !textos(p.ordem) || !textos(p.escolhidos) || !textos(p.enganos) || !Array.isArray(p.faixas) || typeof p.fim !== 'boolean') return false
  const gs = p.faixas.map((f) => f?.g)
  if (new Set(gs).size !== gs.length || !gs.every((g) => q.grupos[g])) return false
  const faltam = q.grupos.flatMap((g, i) => (gs.includes(i) ? [] : g.itens))
  return faltam.length === p.ordem.length && faltam.every((i) => p.ordem.includes(i)) && p.escolhidos.length <= QUATRO && p.escolhidos.every((i) => p.ordem.includes(i)) && (!p.fim || pronto(p))
}

/**
 * Divide os retalhos em fileiras de até quatro, na ordem dada: o menor número de fileiras em que tudo cabe e, entre elas,
 * a divisão em que a sobra fica mais igual. `larguras` já conta a folga de dentro do retalho.
 */
export function emFileiras(larguras: readonly number[], cabe: number, vao: number): number[] {
  type Jeito = { fileiras: number; sobra: number; quantos: number[] }
  const melhor: Jeito[] = [{ fileiras: 0, sobra: 0, quantos: [] }]
  for (let ate = 1; ate <= larguras.length; ate++) {
    for (let n = 1; n <= Math.min(QUATRO, ate); n++) {
      const soma = larguras.slice(ate - n, ate).reduce((a, b) => a + b, (n - 1) * vao)
      // Um retalho sozinho sempre tem lugar, mesmo maior que a tela.
      if (soma > cabe && n > 1) break
      const antes = melhor[ate - n]
      const jeito = { fileiras: antes.fileiras + 1, sobra: antes.sobra + Math.max(0, cabe - soma) ** 2, quantos: [...antes.quantos, n] }
      const este = melhor[ate]
      if (!este || jeito.fileiras < este.fileiras || (jeito.fileiras === este.fileiras && jeito.sobra < este.sobra)) melhor[ate] = jeito
    }
  }
  return melhor[larguras.length].quantos
}
