import type { CSSProperties } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import type { Grupo, InfoLivro } from '@/nucleo/livros'
import css from './cores.module.css'

const TINTA: Record<Grupo, string> = {
  Lei: 'pau',
  História: 'urucum',
  'Poesia e sabedoria': 'acafrao',
  Profetas: 'mate',
  Evangelhos: 'anil',
  Atos: 'urucum',
  Cartas: 'mate',
  Apocalipse: 'pau',
}

/** Classe que liga as tintas dos grupos. Fica em volta de quem usa `tinta` ou `estiloDoGrupo`. */
export const comCores = css.cores
export const tinta = (g: Grupo) => `var(--g-${TINTA[g]})`
/** Dá a quem está dentro `--cor` (a tinta do grupo) e `--sobre` (o texto por cima dela). */
export const estiloDoGrupo = ({ grupo }: InfoLivro) => ({ '--cor': tinta(grupo), '--sobre': `var(--s-${TINTA[grupo]})` }) as CSSProperties

const FICHAS = new Map(TRADUCAO.livros.map((l) => [l.id, l]))
export const fichaDe = (id: string) => FICHAS.get(id)!
