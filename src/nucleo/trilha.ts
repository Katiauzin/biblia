import { embaralhar } from './acaso'
import type { Partida } from './guardados'

/** A Trilha: partes, lições e exercícios. O texto do versículo vem sempre da Bíblia do app; aqui só há referências. */

export type Passo =
  | { t: 'escolha'; pergunta: string; alternativas: string[]; resposta: string; explicacao: string; ref: string; evidencia: string }
  | { t: 'vf'; texto: string; verdade: boolean; explicacao: string; ref: string; evidencia: string }
  /** A palavra que falta, pela posição entre as palavras do versículo. */
  | { t: 'lacuna'; ref: string; i: number; palavra: string; outras: [string, string, string] }
  /** Os acontecimentos já na ordem certa. */
  | { t: 'ordem'; eventos: { texto: string; ref: string }[] }
  /** A fala vai da palavra `de` até a `ate` do versículo. */
  | { t: 'disse'; ref: string; de: number; ate: number; quem: string; outros: [string, string, string]; contexto: string }
  | { t: 'pares'; pares: { a: string; b: string; ref: string }[] }

export interface Licao {
  /** Nunca muda: o que a pessoa fez fica guardado por ele. */
  id: string
  titulo: string
  /** Uma ou duas frases para situar quem nunca leu. */
  abertura: string
  /** O trecho para ler antes dos exercícios, de um capítulo só. Tudo o que se pergunta está nele. */
  ref: string
  passos: Passo[]
  /** Um versículo do trecho para guardar no fim. */
  levar: string
}

export interface Unidade {
  id: string
  titulo: string
  resumo: string
  licoes: Licao[]
}

/** Na primeira vez, 40 pontos e mais 2 por exercício certo de primeira. Refazer vale 10. */
export const PONTOS_DA_LICAO = 40
export const PONTOS_DE_REFAZER = 10
export const pontosDaLicao = (certas: number, jaFez: boolean) => (jaFez ? PONTOS_DE_REFAZER : PONTOS_DA_LICAO + 2 * certas)

/** Três fios para quem acerta quase tudo de primeira. Terminar já dá um. */
export const fiosDe = (certas: number, total: number): 1 | 2 | 3 => (certas >= total * 0.9 ? 3 : certas >= total * 0.6 ? 2 : 1)

export const idDaRevisao = (unidade: string) => `revisao-${unidade}`

/** O melhor resultado de cada lição já terminada, pelo id. A revisão de uma parte também entra. */
export function feitasNaTrilha(partidas: readonly Partida[]): Map<string, { fios: 1 | 2 | 3; vezes: number }> {
  const m = new Map<string, { fios: 1 | 2 | 3; vezes: number }>()
  for (const p of partidas) {
    if (p.jogo !== 'licao' || !p.modo) continue
    const tem = m.get(p.modo)
    const fios = fiosDe(p.certas, p.total)
    m.set(p.modo, { fios: tem && tem.fios > fios ? tem.fios : fios, vezes: (tem?.vezes ?? 0) + 1 })
  }
  return m
}

export type Situacao = 'feita' | 'agora' | 'depois'
/** Dentro de uma parte, as lições vão na ordem: a primeira que falta é a de agora. Uma feita sempre pode ser refeita. */
export function situacoes(u: Unidade, feitas: ReadonlyMap<string, unknown>): Situacao[] {
  const proxima = u.licoes.findIndex((l) => !feitas.has(l.id))
  return u.licoes.map((l, i) => (feitas.has(l.id) ? 'feita' : i === proxima ? 'agora' : 'depois'))
}

/** A lição para fazer agora: segue na parte em que a pessoa está. Nulo quando ela já fez todas. */
export function proximaLicao(unidades: readonly Unidade[], partidas: readonly Partida[]): { unidade: Unidade; licao: Licao; i: number } | null {
  const feitas = feitasNaTrilha(partidas)
  const ultima = partidas.filter((p) => p.jogo === 'licao').reduce<Partida | undefined>((a, b) => (a && a.em > b.em ? a : b), undefined)?.modo
  const onde = Math.max(0, unidades.findIndex((u) => idDaRevisao(u.id) === ultima || u.licoes.some((l) => l.id === ultima)))
  for (const unidade of [...unidades.slice(onde), ...unidades.slice(0, onde)]) {
    const i = unidade.licoes.findIndex((l) => !feitas.has(l.id))
    if (i >= 0) return { unidade, licao: unidade.licoes[i], i }
  }
  return null
}

export const QUANTOS_NA_REVISAO = 10
/** Dois exercícios de cada lição da parte, embaralhados. */
export function montarRevisao(u: Unidade, sorteio: () => number = Math.random): Passo[] {
  const cada = Math.ceil(QUANTOS_NA_REVISAO / u.licoes.length)
  return embaralhar(u.licoes.flatMap((l) => embaralhar(l.passos, sorteio).slice(0, cada)), sorteio).slice(0, QUANTOS_NA_REVISAO)
}
