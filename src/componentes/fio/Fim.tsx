import { BASE } from '@/nucleo/versoes'
import { parteEscolhida } from '@/nucleo/fio'
import { pesosDasPalavras, textoDe } from '@/nucleo/texto'
import { codigoTrecho, lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Tecido } from '../Tecido'
import css from './Fio.module.css'
import { tamanho, type DoPasso } from './passo'

const CORES = ['var(--acafrao)', 'var(--urucum)', 'var(--mate)', 'var(--algodao)', 'var(--pau)']

/** A frase em um pano, para levar, e para onde ir com ela. */
export function Fim({ hoje, verso, versao, parte, h1, topo, guardou }: DoPasso & { guardou: boolean }) {
  const texto = parteEscolhida(textoDe(verso), parte ?? {})
  const ref = codigoTrecho(lerTrecho(hoje.ref)!)
  return (
    <>
      {topo()}
      <div className={css.fim}>
        <div>
          <h1 ref={h1} tabIndex={-1}>
            Leve esta frase com você
          </h1>
          <figure className={css.pano}>
            <Tecido pesos={pesosDasPalavras(texto)} cores={CORES} altura={40} tecer />
            <div>
              <blockquote data-tamanho={tamanho(texto)}>{texto}</blockquote>
              <figcaption>{nomeTrecho(lerTrecho(hoje.ref)!)}</figcaption>
            </div>
          </figure>
        </div>
        <div className={css.saidas}>
          {!guardou && <p role="alert">Este aparelho não deixou guardar o dia de hoje.</p>}
          <Botao variante="claro" cheio href={`/de-cor?ref=${ref}&de=fio`}>
            Guardar de cor
          </Botao>
          <Botao variante="contorno" cheio href={`/compartilhar?ref=${ref}${versao === BASE ? '' : `&versao=${versao}`}&de=fio`}>
            Compartilhar
          </Botao>
          <Botao variante="contorno" cheio href="/">
            Voltar ao Início
          </Botao>
        </div>
      </div>
    </>
  )
}
