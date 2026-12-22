import type { ReactNode } from 'react'
import css from './Painel.module.css'

/** O que fazer agora, preso embaixo enquanto a pessoa ainda está montando. Depois dele vem o Retorno. */
export const Painel = ({ children, acoes }: { children: ReactNode; acoes: ReactNode }) => (
  <div className={css.painel} data-cobre>
    <div className={css.miolo}>
      <p role="status">{children}</p>
      <div className={css.acoes}>{acoes}</div>
    </div>
  </div>
)
