import type { CSSProperties } from 'react'
import type { Lidos, Plano } from '@/nucleo/planos'
import css from './Faixa.module.css'
import { listras } from './fichas'

const parte = (n: number, total: number) => (n ? Math.max(0.14, n / total) : 0)

/** O tecido do plano, que ganha cor conforme a pessoa lê. A leitura de hoje fica clara. Só enfeite: o dia e o total vêm sempre em palavras. */
export function Faixa({ plano, lidos, faltam, className = '' }: { plano: Plano; lidos: Lidos; faltam: readonly string[]; className?: string }) {
  const todas = listras(plano)
  return (
    <div className={`${css.faixa} ${className}`} aria-hidden="true">
      {todas.map(({ peso, ts }, i) => {
        const lido = parte(ts.filter((t) => lidos.has(t)).length, ts.length)
        const hoje = parte(ts.filter((t) => faltam.includes(t)).length, ts.length)
        return <i key={i} style={{ '--p': peso, '--n': ((i / todas.length) * 14).toFixed(2), '--lido': `${lido * 100}%`, '--hoje': `${(lido + hoje) * 100}%` } as CSSProperties} />
      })}
    </div>
  )
}
