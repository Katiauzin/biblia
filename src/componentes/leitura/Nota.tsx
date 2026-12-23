import { Folha } from '@/componentes/Folha'
import css from './Folhas.module.css'

/** Nota do tradutor. As siglas são das edições gregas que as notas citam. */
export function Nota({ titulo, texto, trecho, aoFechar }: { titulo: string; texto: string; trecho?: string; aoFechar: () => void }) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar} className={css.folha}>
      <div className={css.pilha}>
        <p className={css.nota}>
          {trecho && <strong>“{trecho}”: </strong>}
          {texto}
        </p>
        {/\b(RP|TR|NU|MT|TM|FH)\b/.test(texto) && <p className="sub">As letras como TR, NU e MT indicam edições do texto grego que o tradutor comparou.</p>}
        {/\bLXX\b/.test(texto) && <p className="sub">LXX é a Septuaginta, a tradução grega antiga do Antigo Testamento.</p>}
      </div>
    </Folha>
  )
}
