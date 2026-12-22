'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { NomeIcone } from './Icone'
import { Icone } from './Icone'
import { Marca } from './Marca'
import css from './Navegacao.module.css'

/** Uma aba só entra aqui quando a etapa dela fica pronta. */
const ABAS: { href: string; nome: string; icone: NomeIcone; tambem?: string[] }[] = [
  { href: '/', nome: 'Início', icone: 'inicio' },
  { href: '/biblia', nome: 'Bíblia', icone: 'biblia', tambem: ['/guardados', '/ler'] },
  { href: '/voce', nome: 'Você', icone: 'voce', tambem: ['/sobre'] },
]

export function Navegacao() {
  const rota = usePathname()
  return (
    <nav className={css.nav} aria-label="Principal">
      <span className={css.marca}>
        <Marca tamanho={48} />
      </span>
      {ABAS.map((a) => (
        <Link key={a.href} href={a.href} aria-current={rota === a.href || a.tambem?.includes(rota) ? 'page' : undefined}>
          <Icone nome={a.icone} tamanho={26} />
          {a.nome}
        </Link>
      ))}
    </nav>
  )
}
