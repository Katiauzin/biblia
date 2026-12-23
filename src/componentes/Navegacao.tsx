'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { JOGOS } from './jogar/lista'
import type { NomeIcone } from './Icone'
import { Icone } from './Icone'
import { Marca } from './Marca'
import css from './Navegacao.module.css'

const ABAS: { href: string; nome: string; icone: NomeIcone; tambem?: string[] }[] = [
  { href: '/', nome: 'Início', icone: 'inicio', tambem: ['/fio', '/rever'] },
  { href: '/trilha', nome: 'Trilha', icone: 'trilha', tambem: ['/licao'] },
  { href: '/biblia', nome: 'Bíblia', icone: 'biblia', tambem: ['/guardados', '/ler', '/planos'] },
  { href: '/jogar', nome: 'Jogar', icone: 'jogar', tambem: ['/grupo', '/sala', '/de-cor', ...JOGOS.map((j) => j.href)] },
  { href: '/voce', nome: 'Você', icone: 'voce', tambem: ['/ajustes', '/sobre'] },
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
          <span>{a.nome}</span>
        </Link>
      ))}
    </nav>
  )
}
