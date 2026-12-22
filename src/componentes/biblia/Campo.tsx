'use client'
import { useId, useRef } from 'react'
import { BotaoIcone } from '../Botao'
import { Icone } from '../Icone'
import css from './Campo.module.css'

/** Campo de texto com lupa e botão de limpar. */
export function Campo({
  rotulo,
  exemplo,
  valor,
  aoMudar,
  aoFocar,
  tecla = 'search',
  parado = false,
}: {
  rotulo: string
  exemplo: string
  valor: string
  aoMudar: (v: string) => void
  aoFocar?: () => void
  /** O que a tecla de enviar do celular mostra. */
  tecla?: 'search' | 'go'
  parado?: boolean
}) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className={css.campo}>
      <label htmlFor={id}>
        <span className="so">{rotulo}</span>
        <Icone nome="busca" tamanho={22} />
      </label>
      <input
        ref={ref}
        id={id}
        type="search"
        value={valor}
        placeholder={exemplo}
        readOnly={parado}
        onChange={(e) => aoMudar(e.target.value)}
        onFocus={aoFocar}
        enterKeyHint={tecla}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={200}
      />
      {valor && (
        <BotaoIcone
          rotulo="Limpar"
          nome="fecha"
          onClick={() => {
            aoMudar('')
            ref.current?.focus()
          }}
        />
      )}
    </div>
  )
}
