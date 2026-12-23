import Link from 'next/link'
import { Icone } from '../Icone'
import css from './voce.module.css'

/** Uma linha que leva a outra tela. */
export const Linha = ({ id, href, titulo, apoio }: { id?: string; href: string; titulo: string; apoio?: string }) => (
  <Link id={id} href={href} className={css.linha}>
    <span>
      <b>{titulo}</b>
      <span className="sub">{apoio}</span>
    </span>
    <Icone nome="avanca" tamanho={20} />
  </Link>
)
