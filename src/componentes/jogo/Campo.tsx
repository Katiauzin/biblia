import type { CSSProperties, ReactNode } from 'react'
import { Navegacao } from '../Navegacao'
import css from './Campo.module.css'
import { Cortina } from './Cortina'

export type CorDoCampo = 'acafrao' | 'urucum' | 'pau' | 'anil' | 'mate' | 'jenipapo' | 'algodao'
const ESCURA: Record<CorDoCampo, boolean> = { acafrao: false, urucum: false, algodao: false, pau: true, anil: true, mate: true, jenipapo: true }

/** A tela de um jogo: um campo de cor inteira, com o retorno preso embaixo. No celular, sem o menu. */
export function Campo({ cor, children, retorno, largura = 640 }: { cor: CorDoCampo; children: ReactNode; retorno?: ReactNode; largura?: number }) {
  return (
    <>
      <main className={css.campo} data-escuro={ESCURA[cor]} style={{ '--b': `var(--${cor})`, '--largura': `${largura}px` } as CSSProperties}>
        <div className={css.miolo}>{children}</div>
        {retorno}
      </main>
      <Cortina />
      <div data-menu="largo">
        <Navegacao />
      </div>
    </>
  )
}
