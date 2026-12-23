import Link from 'next/link'
import { Icone } from '../Icone'
import css from './Inicio.module.css'

/** Uma linha do Início que leva a outra tela. */
export function LinhaDoInicio({ href, titulo, apoio }: { href: string; titulo: string; apoio?: string }) {
  return (
    <Link href={href} className={css.guardados}>
      <span>
        <b>{titulo}</b>
        <span className="sub">{apoio}</span>
      </span>
      <Icone nome="avanca" tamanho={20} />
    </Link>
  )
}
