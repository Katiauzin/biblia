import { diaCorrido, doDia } from './calendario'
import { palavrasDe } from './jogos'
import type { IdVersao } from './versoes'

/** O Fio do dia: ler, pensar e orar a partir do versículo de hoje. */

export const TIPOS = ['historia', 'oracao', 'ensino', 'sabedoria'] as const
export type Tipo = (typeof TIPOS)[number]
export interface Passagem {
  ref: string
  trecho: string
  tipo: Tipo
  /** Quem fala e com quem, em até 60 letras, para quem não conhece a Bíblia. Só o que o próprio texto diz. */
  quem: string
}
export type Perguntas = Record<Tipo | 'qualquer', readonly string[]>

/** `pronto` é o fim: a pessoa passou pelos três. */
export const PASSOS = ['ler', 'pensar', 'orar', 'pronto'] as const
export type Passo = (typeof PASSOS)[number]

/** O fio de um dia. `de` e `ate` são a primeira e a última palavra escolhidas, contadas do zero no versículo da `versao`. */
export interface Fio {
  dia: number
  ref: string
  passo: Passo
  em: number
  versao?: IdVersao
  de?: number
  ate?: number
}

export interface DoDia extends Passagem {
  dia: number
  pergunta: string
}

/** A passagem e a pergunta de uma data. Quando a lista de passagens recomeça, a pergunta de cada uma é outra. */
export function fioDoDia(d: Date, passagens: readonly Passagem[], perguntas: Perguntas): DoDia {
  const p = doDia(passagens, d)!
  const dia = diaCorrido(d)
  const todas = [...perguntas[p.tipo], ...perguntas.qualquer]
  const antes = passagens.slice(0, passagens.indexOf(p)).filter((x) => x.tipo === p.tipo).length
  return { ...p, dia, pergunta: todas[(antes + Math.floor(dia / passagens.length)) % todas.length] }
}

/** A parte que a pessoa escolheu, sem a pontuação solta das pontas. Sem escolha, o versículo inteiro. */
export function parteEscolhida(texto: string, f: Pick<Fio, 'de' | 'ate'>): string {
  const palavras = palavrasDe(texto)
  if (f.de === undefined || f.ate === undefined || f.ate >= palavras.length) return texto
  const parte = palavras.slice(f.de, f.ate + 1).join(' ').replace(/^[“‘"'(]+|[,;:”’"')]+$/gu, '')
  // A aspa que ficou sem o seu par também sai, como em "venci o mundo”.".
  return parte.includes('“') === parte.includes('”') ? parte : parte.replace(/[“”]/g, '')
}

/** Entre dois registros do mesmo dia, o que foi mais longe. No mesmo passo, o mais recente. */
export function fioQueFica(a: Fio, b: Fio): Fio {
  const d = PASSOS.indexOf(b.passo) - PASSOS.indexOf(a.passo)
  return d > 0 || (d === 0 && b.em > a.em) ? b : a
}
