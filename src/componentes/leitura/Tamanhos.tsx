import { useId } from 'react'
import { mudarAjustes, TAMANHOS, useAjustes } from '@/dados/ajustes'
import css from './Tamanhos.module.css'

/** Quatro tamanhos prontos, cada um com a amostra da letra dele. Quem mudou só a letra, no controle fino, não vê nenhum escolhido. */
export function Tamanhos() {
  const a = useAjustes()
  const nome = useId()
  return (
    <fieldset className={css.tamanhos}>
      <legend>Tamanhos prontos</legend>
      {TAMANHOS.map(({ id, nome: rotulo, letra }) => (
        <label key={id}>
          <input type="radio" name={nome} checked={a.tamanho === id && a.letra === letra} onChange={() => mudarAjustes({ tamanho: id, letra })} />
          <span>
            <b style={{ fontSize: letra }} aria-hidden="true">
              Aa
            </b>
            {rotulo}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
