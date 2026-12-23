import type { ReactNode } from 'react'
import { Folha } from '@/componentes/Folha'
import css from './Folhas.module.css'

/** Nota do tradutor. As siglas são das edições gregas citadas no original. */
export function Nota({ titulo, texto, trecho, aoFechar, children }: { titulo: string; texto: string; trecho?: string; aoFechar: () => void; children?: ReactNode }) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar} className={css.folha}>
      <div className={css.pilha}>
        <p className={css.nota}>
          {trecho && <strong>“{trecho}”: </strong>}
          {texto}
        </p>
        {/\b(N4|RP|TR|F35|NU|MT|TM|FH)\b/.test(texto) && <p className="sub">As letras como N4, RP, TR e NU indicam edições do texto grego que o tradutor comparou.</p>}
        {/\bLXX\b/.test(texto) && <p className="sub">LXX é a Septuaginta, a tradução grega antiga do Antigo Testamento.</p>}
        {children}
      </div>
    </Folha>
  )
}
