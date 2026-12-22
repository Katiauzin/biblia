import type { CSSProperties } from 'react'
import type { CorDoCampo } from '../jogo/Campo'
import css from './equipe.module.css'

/** A cor de cada equipe, na ordem de NOMES em src/nucleo/grupo.ts. `fios` tecem a resposta sobre o campo dessa cor. */
export const CORES: readonly { cor: CorDoCampo; fios: string[] }[] = [
  { cor: 'acafrao', fios: ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)'] },
  { cor: 'urucum', fios: ['var(--jenipapo)', 'var(--claro)', 'var(--pau)', 'var(--acafrao)'] },
  { cor: 'pau', fios: ['var(--acafrao)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)'] },
  { cor: 'anil', fios: ['var(--claro)', 'var(--acafrao)', 'var(--jenipapo)', 'var(--urucum)'] },
  { cor: 'mate', fios: ['var(--acafrao)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)'] },
  { cor: 'algodao', fios: ['var(--anil)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)'] },
]

/** O tecido da equipe. Cada uma tem um desenho diferente, porque a cor nunca fala sozinha. `grande` é a bandeira, com dobras e franja. */
export const Pano = ({ equipe, grande, className = '', style }: { equipe: number; grande?: boolean; className?: string; style?: CSSProperties }) => (
  <i className={`${css.pano} ${grande ? css.grande : ''} ${className}`} data-equipe={equipe} style={{ '--n': equipe, ...style } as CSSProperties} aria-hidden="true" />
)

const JA_DIZ = /^(equipe|time|grupo|turma|família)(?=\s|$)/i
/** "a equipe Anil". Quem escreveu "Time da Ana" não vira "a equipe Time da Ana". */
export const daEquipe = (nome: string) => (JA_DIZ.test(nome) ? nome : `a equipe ${nome}`)
/** O que vem antes do nome em "Agora é a vez". */
export const vezDe = (nome: string) => (JA_DIZ.test(nome) ? 'Agora é a vez de' : 'Agora é a vez da equipe')
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const listar = (nomes: string[]) => new Intl.ListFormat('pt-BR').format(nomes)
export const emPontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`
