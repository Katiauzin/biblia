import type { Perguntas, Tipo } from './fio'
import { infoLivro, type Grupo } from './livros'

/**
 * Letras por minuto de quem lê com calma, com os espaços. Em português do Brasil, adultos de 18 a 35 anos leram em média 1100,
 * com desvio de 167 (Messias e outros, Arquivos Brasileiros de Oftalmologia, 2008, 71(4):553-8). Aqui vale o lado mais calmo: 1100 menos 167.
 */
const LETRAS_POR_MINUTO = 933

export function tempoDeLeitura(letras: number): string {
  const n = Math.round(letras / LETRAS_POR_MINUTO)
  return `${n > 1 ? `Uns ${n} minutos` : n ? 'Mais ou menos 1 minuto' : 'Menos de 1 minuto'} de leitura`
}

const DO_GRUPO: Record<Grupo, Tipo> = { Lei: 'historia', História: 'historia', 'Poesia e sabedoria': 'sabedoria', Profetas: 'ensino', Evangelhos: 'historia', Atos: 'historia', Cartas: 'ensino', Apocalipse: 'historia' }
const DO_LIVRO: Record<string, Tipo> = { LEV: 'ensino', DEU: 'ensino', PSA: 'oracao', SNG: 'oracao', LAM: 'oracao', DAN: 'historia', JON: 'historia' }
/** Partes conhecidas em que a pergunta do livro ficaria fora de lugar: leis no Êxodo, o sermão do monte, a oração de João 17. */
const PARTES: readonly [l: string, de: number, ate: number, tipo: Tipo][] = [
  ['EXO', 20, 31, 'ensino'],
  ['DEU', 34, 34, 'historia'],
  ['JOB', 1, 2, 'historia'],
  ['JOB', 42, 42, 'historia'],
  ['ISA', 36, 39, 'historia'],
  ['MAT', 5, 7, 'ensino'],
  ['JHN', 14, 16, 'ensino'],
  ['JHN', 17, 17, 'oracao'],
  ['REV', 2, 3, 'ensino'],
]

export const tipoDoCapitulo = (l: string, c: number): Tipo =>
  PARTES.find((p) => p[0] === l && c >= p[1] && c <= p[2])?.[3] ?? DO_LIVRO[l] ?? DO_GRUPO[infoLivro(l)!.grupo]

/** Uma pergunta para o fim do capítulo. Muda no capítulo seguinte e, para quem relê, no outro dia. */
export function perguntaDoCapitulo(l: string, c: number, dia: number, perguntas: Perguntas): string {
  const lista = [...perguntas[tipoDoCapitulo(l, c)], ...perguntas.qualquer]
  return lista[(c + dia) % lista.length]
}
