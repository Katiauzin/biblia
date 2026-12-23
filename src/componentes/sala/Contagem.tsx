'use client'
import { useEffect, useRef } from 'react'
import { useHora, type Estado } from '@/dados/sala'
import { tocar as som } from '@/dados/som'
import type { Visao } from '@/nucleo/sala'
import css from './Contagem.module.css'
import { comoVaiSer, nomeDoTipo } from './frases'
import { Moldura } from './Moldura'

/** Três, dois, um: tempo para todos olharem para o celular. */
export function Contagem({ sala, rede, recado, aoSair }: { sala: Visao; rede: Estado['rede']; recado?: string; aoSair: () => void }) {
  const { ate } = sala.momento
  const n = useHora((h) => Math.min(3, Math.max(1, Math.ceil((ate - h) / 1000))))
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => som('contagem'), [n])
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  return (
    <Moldura cor="mate" aoSair={aoSair} rede={rede} recado={recado}>
      <div className={css.contagem}>
        <h1 ref={alto} tabIndex={-1}>
          Vai começar
        </h1>
        <p>
          {nomeDoTipo(sala.config.tipo)}, {comoVaiSer(sala.config)}
        </p>
        <strong key={n} className={css.numero} aria-hidden="true">
          {n}
        </strong>
      </div>
    </Moldura>
  )
}
