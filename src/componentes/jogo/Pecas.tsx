import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icone } from '../Icone'
import { Fio } from './Fio'
import css from './Pecas.module.css'

export type Estado = 'livre' | 'certa' | 'errada' | 'fora'

/** As alternativas. `duas` põe em duas colunas, para nomes curtos. */
export const Pecas = ({ children, duas, rotulo }: { children: ReactNode; duas?: boolean; rotulo?: string }) => (
  <div role="group" aria-label={rotulo} className={`${css.pecas} ${duas ? css.duas : ''}`}>
    {children}
  </div>
)

/** Uma alternativa. `selo` diz com palavras o que a cor mostra. `tecla` é o número que a escolhe no teclado. */
export function Peca({ estado = 'livre', selo, tecla, children, className = '', ...resto }: { estado?: Estado; selo?: string; tecla?: number; children: ReactNode } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button type="button" className={`${css.peca} ${css[estado]} ${className}`} data-estado={estado} aria-keyshortcuts={tecla ? String(tecla) : undefined} {...resto}>
      <span>{children}</span>
      {selo && (
        <em>
          {estado === 'certa' && <Icone nome="certo" tamanho={22} traco={3.4} />}
          {selo}
        </em>
      )}
      {estado === 'certa' && <Fio />}
    </button>
  )
}
