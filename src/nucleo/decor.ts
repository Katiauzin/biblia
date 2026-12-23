import { embaralhar, type Acaso } from './acaso'
import { miolo, palavrasDe } from './jogos'

/** Guardar de cor: o mesmo versículo em quatro passos, cada um com menos apoio. */

export const PASSOS_DE_COR = ['completar', 'montar', 'letras', 'decor'] as const
export type PassoDeCor = (typeof PASSOS_DE_COR)[number]
/** Mais do que isto não cabe em uma sentada: a tela oferece uma parte. */
export const MAX_PALAVRAS = 30

const fecha = (p: string) => /[.!?;:,][”’)]*$/.test(p)

/**
 * O versículo em pedaços de 3 a 6 palavras, cortados na pontuação quando dá. Devolve onde cada pedaço começa,
 * como os cortes do Versículo embaralhado: [4, 9] são três pedaços.
 */
export function cortes(texto: string): number[] {
  const palavras = palavrasDe(texto)
  const n = palavras.length
  if (n < 7) return n > 1 ? [Math.ceil(n / 2)] : []
  const saida: number[] = []
  let i = 0
  while (n - i > 6) {
    // O corte não pode deixar menos de 3 palavras no fim.
    const ate = Math.min(6, n - i - 3)
    const naPontuacao = [6, 5, 4, 3].find((k) => k <= ate && fecha(palavras[i + k - 1]))
    i += naPontuacao ?? Math.min(ate, n - i <= 9 ? Math.ceil((n - i) / 2) : 5)
    saida.push(i)
  }
  return saida
}

/**
 * As palavras que faltam no passo 1: de 3 a 5, com mais de 3 letras, todas diferentes e nunca duas seguidas, na ordem do texto.
 * As que aparecem uma vez só vêm antes: "fiel", duas vezes no versículo, só entra quando não há outra.
 */
export function faltas(texto: string, acaso: Acaso = Math.random): number[] {
  const palavras = palavrasDe(texto).map((p) => miolo(p).toLocaleLowerCase('pt-BR'))
  const quantas = palavras.length <= 10 ? 3 : palavras.length <= 20 ? 4 : 5
  const longas = palavras.flatMap((p, i) => (p.length > 3 ? [i] : []))
  const soUma = (i: number) => palavras.indexOf(palavras[i]) === palavras.lastIndexOf(palavras[i])
  const saida: number[] = []
  for (const i of [...embaralhar(longas.filter(soUma), acaso), ...embaralhar(longas.filter((i) => !soUma(i)), acaso)])
    if (saida.length < quantas && !saida.some((x) => Math.abs(x - i) < 2 || palavras[x] === palavras[i])) saida.push(i)
  return saida.sort((a, b) => a - b)
}

/** Cada palavra só com a primeira letra. A pontuação fica, para dar o ritmo. */
export const primeirasLetras = (texto: string) =>
  palavrasDe(texto).map((p) => {
    const m = miolo(p)
    const [antes, fim] = m ? [p.slice(0, p.indexOf(m)), p.slice(p.indexOf(m) + m.length)] : ['', p]
    return { antes, letra: [...m][0] ?? '', resto: [...m].length - 1, depois: fim, palavra: p }
  })
