import type { ReactNode, Ref } from 'react'
import type { DoDia } from '@/nucleo/fio'
import type { Capitulo, Versiculo } from '@/nucleo/tipos'
import type { IdVersao } from '@/nucleo/versoes'
import type { Parte } from './regras'

/** O que todo passo recebe. */
export interface DoPasso {
  hoje: DoDia
  cap: Capitulo
  /** O versículo do dia. */
  verso: Versiculo
  versao: IdVersao
  /** As palavras que a pessoa escolheu, quando valem nesta versão. */
  parte?: Parte
  h1: Ref<HTMLHeadingElement>
  /** O alto da tela, com um botão do passo, se houver. */
  topo: (lado?: ReactNode) => ReactNode
}

/** A letra do versículo: quanto mais comprido, menor. */
export const tamanho = (texto: string) => (texto.length <= 90 ? 'curto' : texto.length <= 170 ? 'medio' : 'longo')
