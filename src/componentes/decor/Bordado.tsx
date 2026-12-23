import type { CSSProperties } from 'react'
import css from './Bordado.module.css'

const CORES = ['var(--acafrao)', 'var(--claro)', 'var(--mate)', 'var(--urucum)', 'var(--pau)']

/**
 * O bordado de um versículo: uma listra por palavra. `feito` é o passo a que a pessoa chegou: no 1 ele está riscado,
 * no 2 vai até a metade, no 3 está cheio e no 4 ganha a franja. Só enfeite: o passo vem sempre escrito também.
 */
export function Bordado({ pesos, feito, altura, className = '' }: { pesos: readonly number[]; feito: number; altura?: number; className?: string }) {
  return (
    <div className={`${css.bordado} ${className}`} data-feito={feito} style={{ height: altura }} aria-hidden="true">
      {pesos.map((w, i) => (
        <i key={i} style={{ '--w': w, '--n': ((i / pesos.length) * 14).toFixed(2), '--k': CORES[i % CORES.length] } as CSSProperties} />
      ))}
    </div>
  )
}
