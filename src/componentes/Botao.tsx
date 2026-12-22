import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import css from './Botao.module.css'
import { Icone, type NomeIcone } from './Icone'

type Comum = { children: ReactNode; variante?: 'principal' | 'claro' | 'ler' | 'contorno' | 'suave' | 'texto'; cheio?: boolean; icone?: NomeIcone; className?: string }
type Props = Comum & (({ href: string } & { onClick?: () => void }) | ({ href?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>))

/** `principal` para a ação da tela, `ler` para tudo que leva ao texto bíblico, `claro` sobre fundo colorido. */
export function Botao({ children, variante = 'principal', cheio, icone, className = '', ...resto }: Props) {
  const classe = `${css.botao} ${variante === 'principal' ? '' : css[variante]} ${cheio ? css.cheio : ''} ${className}`
  const dentro = (
    <>
      {icone && <Icone nome={icone} />}
      {children}
    </>
  )
  if (resto.href !== undefined)
    return (
      <Link className={classe} href={resto.href} onClick={resto.onClick}>
        {dentro}
      </Link>
    )
  return (
    <button type="button" className={classe} {...resto}>
      {dentro}
    </button>
  )
}

type PropsIcone = { rotulo: string; nome?: NomeIcone; children?: ReactNode; className?: string; cheio?: boolean }
type PropsBotaoIcone = PropsIcone & (({ href: string } & { onClick?: () => void }) | ({ href?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>))

/** Botão só com ícone ou sigla. `rotulo` é o nome lido pelo leitor de tela. */
export function BotaoIcone({ rotulo, nome, children, className = '', cheio, ...resto }: PropsBotaoIcone) {
  const dentro = nome ? <Icone nome={nome} cheio={cheio} /> : children
  const classe = `${css.icone} ${className}`
  if (resto.href !== undefined)
    return (
      <Link className={classe} href={resto.href} onClick={resto.onClick} aria-label={rotulo} title={rotulo}>
        {dentro}
      </Link>
    )
  return (
    <button type="button" className={classe} aria-label={rotulo} title={rotulo} {...resto}>
      {dentro}
    </button>
  )
}
