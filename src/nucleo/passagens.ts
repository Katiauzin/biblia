import PASSAGENS from '../../conteudo/passagens.json' with { type: 'json' }
import { limpar } from './busca'

/** Trecho conhecido por um nome que nem sempre está no texto da Bíblia, como "O filho pródigo". */
export interface PassagemConhecida {
  nome: string
  /** Outros jeitos de procurar por ele. */
  outros?: string[]
  /** Cada lugar onde está, com palavras de lá que justificam o nome. */
  onde: { ref: string; traz: string[] }[]
}

/** Palavras que não dizem de qual trecho se trata. */
const SOLTAS = new Set('a o as os e de do da dos das em no na nos nas ao aos um uma parabola historia passagem biblia versiculo'.split(' '))
const palavrasDe = (s: string) =>
  limpar(s)
    .split(' ')
    .filter((w) => w && !SOLTAS.has(w))
const NOMES = (PASSAGENS as PassagemConhecida[]).map((passagem) => ({ passagem, jeitos: [passagem.nome, ...(passagem.outros ?? [])].map(palavrasDe) }))

/**
 * As passagens com esse nome, o mais parecido primeiro. Vale fora de ordem, com "parábola do" na frente e no meio da digitação.
 * Uma palavra só precisa ser o nome inteiro: "jesus" não traz as dezenas que falam dele.
 */
export function acharPassagens(texto: string): PassagemConhecida[] {
  const ditas = palavrasDe(texto)
  const faltam = (jeito: string[]) => {
    const tem = (w: string, i: number) => jeito.includes(w) || (i === ditas.length - 1 && w.length > 3 && jeito.some((x) => x.startsWith(w)))
    return ditas.every(tem) && (ditas.length > 1 || ditas.length === jeito.length) ? jeito.length - ditas.length : Infinity
  }
  return NOMES.map(({ passagem, jeitos }) => ({ passagem, faltam: Math.min(...jeitos.map(faltam)) }))
    .filter((x) => x.faltam < Infinity)
    .sort((a, b) => a.faltam - b.faltam)
    .map((x) => x.passagem)
}
