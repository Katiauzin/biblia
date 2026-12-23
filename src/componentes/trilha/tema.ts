import type { CSSProperties } from 'react'
import type { CorDoCampo } from '../jogo/Campo'

/** As cores de cada parte: o pano, o retalho da lição de agora e os três fios que entram no tecido. */
const TEMAS: readonly { cor: CorDoCampo; retalho: CorDoCampo; fios: readonly [CorDoCampo, CorDoCampo, CorDoCampo] }[] = [
  { cor: 'mate', retalho: 'acafrao', fios: ['acafrao', 'algodao', 'urucum'] },
  { cor: 'acafrao', retalho: 'pau', fios: ['pau', 'anil', 'jenipapo'] },
  { cor: 'pau', retalho: 'acafrao', fios: ['acafrao', 'algodao', 'urucum'] },
  { cor: 'anil', retalho: 'acafrao', fios: ['acafrao', 'urucum', 'algodao'] },
  { cor: 'urucum', retalho: 'anil', fios: ['jenipapo', 'algodao', 'pau'] },
]
const ESCURAS: readonly CorDoCampo[] = ['pau', 'anil', 'mate', 'jenipapo']
const letra = (c: CorDoCampo) => (ESCURAS.includes(c) ? '#fff' : 'var(--jenipapo)')

export const temaDe = (parte: number) => TEMAS[parte % TEMAS.length]
/** Os fios que combinam com uma cor de fundo, para os exercícios que não são de uma parte. */
export const temaDaCor = (cor: CorDoCampo) => TEMAS.find((t) => t.cor === cor)!
export const cor = (c: CorDoCampo) => `var(--${c})`

/** As cores da parte, para o estilo da tela. */
export function coresDe(parte: number) {
  const { cor: k, retalho, fios } = temaDe(parte)
  return { '--k': cor(k), '--sobre-k': letra(k), '--r': cor(retalho), '--sobre-r': letra(retalho), '--f1': cor(fios[0]), '--f2': cor(fios[1]), '--f3': cor(fios[2]) } as CSSProperties
}

/** Um título que já é pergunta não leva ponto depois. */
export const pontoFinal = (titulo: string) => (titulo.endsWith('?') ? '' : '.')
