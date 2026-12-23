'use client'
import { useEffect, type CSSProperties, type ReactNode, type Ref } from 'react'
import { pesosDasPalavras } from '@/nucleo/texto'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { Bordado } from './Bordado'
import css from './decor.module.css'
import { tamanho } from './Moldura'

/** O bordado pronto, o versículo e quando ele volta. `volta` fica sem valor até o aparelho guardar. */
export function Fim({ barra, h1, texto, referencia, versao, ler, compartilhar, volta, guardou }: { barra: ReactNode; h1: Ref<HTMLHeadingElement>; texto: string; referencia: string; versao: IdVersao; ler: string; compartilhar: string; volta?: string; guardou: boolean }) {
  useEffect(() => void scrollTo({ top: 0, behavior: 'instant' }), [])
  return (
    <Campo cor="jenipapo">
      {barra}
      <Bordado pesos={pesosDasPalavras(texto)} feito={4} className={css.pronto} />
      <div className={css.fim}>
        <h1 ref={h1} tabIndex={-1}>
          Guardado de cor
        </h1>
        <blockquote style={{ '--tam': tamanho(texto) } as CSSProperties}>{texto}</blockquote>
        <p className={css.deOnde}>
          <b>{referencia}</b> {infoVersao(versao).curto}
        </p>
        <p role="status" className={css.volta}>
          {guardou ? volta : 'Este aparelho não deixou guardar. O que você treinou vale até fechar o app.'}
        </p>
        <div className={css.acoes}>
          <Botao variante="claro" href="/de-cor">
            Ver meus versículos
          </Botao>
          <Botao variante="contorno" href={ler}>
            Ler o capítulo
          </Botao>
          <Botao variante="contorno" icone="envia" href={compartilhar}>
            Compartilhar
          </Botao>
        </div>
      </div>
    </Campo>
  )
}
