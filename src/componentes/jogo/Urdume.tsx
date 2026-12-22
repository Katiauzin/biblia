import type { CSSProperties } from 'react'
import css from './Urdume.module.css'

/** Os fios soltos que viram tecido quando a pessoa responde. Cada listra tem a largura de uma palavra. Só enfeite. */
export function Urdume({ pesos, pronto, cores = ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)'] }: { pesos: number[]; pronto: boolean; cores?: string[] }) {
  return (
    <div className={`${css.urdume} ${pronto ? css.pronto : ''}`} aria-hidden="true">
      {pesos.map((w, i) => (
        <i key={i} style={{ '--w': w, '--n': i, '--k': cores[i % cores.length] } as CSSProperties} />
      ))}
    </div>
  )
}
