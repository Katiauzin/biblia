import type { ReactNode, Ref } from 'react'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Campo } from '../jogo/Campo'
import { Bordado } from './Bordado'
import css from './decor.module.css'

export { zerar } from './treinos'

/** O que todo passo recebe. Quem usa um passo fora daqui, como a tela Rever, dá o alto e o que vem depois. */
export interface DoPasso {
  /** Onde a aba guarda o que a pessoa já fez neste passo. Para começar de novo, `zerar(chave)`. */
  chave: string
  /** O que ela está guardando: o versículo ou a parte dele. */
  texto: string
  /** João 3:16 */
  referencia: string
  /** O alto da tela, com o sair. */
  barra: ReactNode
  /** De useTitulo(), chamado em quem mostra o passo. */
  h1?: Ref<HTMLHeadingElement>
  /** Até onde o bordado já foi, de 0 a 4. */
  feito?: number
  /** O que aparece embaixo depois que o passo terminou. Sem ele, o passo está acontecendo. */
  retorno?: ReactNode
}

/** A tela de um passo: o que fazer, o versículo e, no que sobra dela, o bordado. */
export function Moldura({ barra, h1, titulo, ajuda, texto, feito = 0, embaixo, children }: Pick<DoPasso, 'barra' | 'h1' | 'texto' | 'feito'> & { titulo: string; ajuda?: string; embaixo: ReactNode; children: ReactNode }) {
  return (
    <Campo cor="jenipapo" retorno={embaixo}>
      {barra}
      <h1 ref={h1} tabIndex={-1} className={css.titulo}>
        {titulo}
      </h1>
      {ajuda && <p className={css.ajuda}>{ajuda}</p>}
      {children}
      <Bordado pesos={pesosDasPalavras(texto)} feito={feito} className={css.sobra} />
    </Campo>
  )
}

/** O tamanho da letra do versículo: quanto mais curto, maior. */
export const tamanho = (texto: string) => (texto.length <= 60 ? '32px' : texto.length <= 110 ? '28px' : '25px')
