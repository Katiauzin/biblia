'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { enderecoLeitura } from '@/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Fio } from './Fio'
import css from './Retorno.module.css'

/** Endereço da leitura no começo do trecho. */
export const enderecoDoTrecho = (ref: string) => {
  const t = lerTrecho(ref)!
  return enderecoLeitura({ l: t.l, c: t.c, v: t.vs[0] ?? 1 })
}

/**
 * O que vem depois da resposta: a explicação, "Ler na Bíblia" e a ação de seguir.
 * O foco vai para cá, para quem usa teclado ou leitor de tela ouvir a explicação e seguir com Enter.
 */
export function Retorno({ children, referencia, acertou, seguir }: { children: ReactNode; referencia?: string; acertou?: boolean; seguir?: { nome: string; aoTocar: () => void } }) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => caixa.current?.focus({ preventScroll: true }), [])
  const t = referencia ? lerTrecho(referencia) : null
  return (
    <div ref={caixa} className={css.retorno} tabIndex={-1} role="group" aria-label="Resposta">
      {acertou && <Fio noTopo />}
      <div className={css.miolo}>
        <div className={css.texto} role="status">
          {children} {t && <strong>{nomeTrecho(t)}</strong>}
        </div>
        <div className={css.acoes}>
          {t && (
            <Botao variante="ler" href={enderecoDoTrecho(referencia!)}>
              Ler na Bíblia
            </Botao>
          )}
          {seguir && <Botao onClick={seguir.aoTocar}>{seguir.nome}</Botao>}
        </div>
      </div>
    </div>
  )
}
