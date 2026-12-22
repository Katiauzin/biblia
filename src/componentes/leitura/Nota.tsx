import { Folha } from '@/componentes/Folha'
import css from './Folhas.module.css'

/** Nota do tradutor. As siglas são das edições gregas citadas no original. */
export function Nota({ titulo, texto, trecho, aoFechar }: { titulo: string; texto: string; trecho?: string; aoFechar: () => void }) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar} className={css.folha}>
      <div className={css.pilha}>
        <p className={css.nota}>
          {trecho && <strong>“{trecho}”: </strong>}
          {texto}
        </p>
        {/\b(N4|RP|TR|F35)\b/.test(texto) && <p className="sub">As letras como N4, RP e TR indicam edições do texto grego que o tradutor comparou.</p>}
      </div>
    </Folha>
  )
}
