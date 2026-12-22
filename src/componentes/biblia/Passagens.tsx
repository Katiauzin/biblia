import { enderecoLeitura } from '@/nucleo/referencia'
import type { PassagemConhecida } from '@/nucleo/passagens'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import css from './Passagens.module.css'

/** Os trechos conhecidos pelo nome digitado, como "filho pródigo", que o texto da Bíblia não usa. */
export function Passagens({ passagens }: { passagens: PassagemConhecida[] }) {
  if (!passagens.length) return null
  return (
    <ul className={css.passagens} aria-label="Passagens com esse nome">
      {passagens.map(({ nome, onde }) => (
        <li key={nome}>
          <h2>{nome}</h2>
          <div className={css.lugares}>
            {onde.map(({ ref }, i) => {
              const trecho = lerTrecho(ref)!
              return (
                <Botao key={ref} variante={i ? 'suave' : 'ler'} href={enderecoLeitura(trecho)}>
                  {nomeTrecho(trecho)}
                </Botao>
              )
            })}
          </div>
        </li>
      ))}
    </ul>
  )
}
