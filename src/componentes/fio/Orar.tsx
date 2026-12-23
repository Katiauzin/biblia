import { parteEscolhida } from '@/nucleo/fio'
import { textoDe } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import css from './Fio.module.css'
import { Base } from './Ler'
import { tamanho, type DoPasso } from './passo'

/** Nada se mexe aqui, e nada do que a pessoa ora é escrito ou guardado. */
export function Orar({ hoje, verso, parte, h1, topo, seguir }: DoPasso & { seguir: () => void }) {
  const texto = parteEscolhida(textoDe(verso), parte ?? {})
  return (
    <>
      {topo()}
      <div className={css.orar}>
        <div>
          <h1 ref={h1} tabIndex={-1}>
            Um momento para orar
          </h1>
          <blockquote data-tamanho={tamanho(texto)}>{texto}</blockquote>
          <p className={css.ref}>{nomeTrecho(lerTrecho(hoje.ref)!)}</p>
        </div>
        <div>
          <ul>
            <li>Obrigado por...</li>
            <li>Me ajuda com...</li>
            <li>Hoje quero lembrar de...</li>
          </ul>
          <p>Com estas palavras ou com as suas. Se preferir, fique um minuto em silêncio.</p>
        </div>
      </div>
      <Base>
        <Botao variante="claro" cheio onClick={seguir}>
          Terminar
        </Botao>
      </Base>
    </>
  )
}
