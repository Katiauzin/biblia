'use client'
import { useId, type ReactNode } from 'react'
import css from './Controles.module.css'

/** Liga e desliga. */
export function Chave({ rotulo, apoio, ligada, aoMudar }: { rotulo: ReactNode; apoio?: ReactNode; ligada: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} className={css.linha} onClick={() => aoMudar(!ligada)}>
      <span>
        {rotulo}
        {apoio && <small>{apoio}</small>}
      </span>
      <span className={css.chave} aria-hidden="true" />
    </button>
  )
}

/** Uma opção entre 2 a 4. As setas do teclado funcionam porque são botões de rádio de verdade. */
export function Escolha<T extends string | number>({
  titulo,
  opcoes,
  valor,
  aoMudar,
}: {
  titulo: string
  opcoes: readonly { valor: T; nome: string }[]
  valor: T
  aoMudar: (v: T) => void
}) {
  const nome = useId()
  return (
    <fieldset className={css.grupo}>
      <legend>{titulo}</legend>
      <div className={css.opcoes}>
        {opcoes.map((o) => (
          <label key={o.valor} className={css.opcao}>
            <input type="radio" name={nome} checked={o.valor === valor} onChange={() => aoMudar(o.valor)} />
            <span>{o.nome}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
