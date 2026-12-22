'use client'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { useAgora } from '../inicio/useAgora'
import { pedirCortina } from '../jogo/Cortina'
import { CartaoDoDesafio } from '../quiz/CartaoDoDesafio'
import { Capa, TramaDaCapa } from './Capa'
import css from './Jogar.module.css'
import { JOGOS } from './lista'

const CLARAS = ['acafrao', 'urucum', 'algodao']
const tinta = (cor: string) => ({ '--b': `var(--${cor})`, '--c': CLARAS.includes(cor) ? 'var(--jenipapo)' : '#fff' }) as CSSProperties

export function Jogar() {
  const agora = useAgora()
  return (
    <div className={css.jogar}>
      <h1>O que vamos jogar hoje?</h1>
      <CartaoDoDesafio hoje={agora} />
      <TramaDaCapa />
      <ul className={css.grade}>
        {JOGOS.slice(0, 4).map(cartao)}
        <li className={css.largo}>
          <Link href="/grupo" className={css.jogo} data-cor="jenipapo" style={tinta('jenipapo')} onClick={pedirCortina}>
            <Capa de="grupo" />
            <span>
              Modo grupo
              <small>De 2 a 6 equipes, no mesmo aparelho</small>
            </span>
          </Link>
        </li>
        {JOGOS.slice(4).map(cartao)}
      </ul>
    </div>
  )
}

const cartao = ({ id, href, nome, cor }: (typeof JOGOS)[number]) => (
  <li key={id}>
    <Link href={href} className={css.jogo} data-cor={cor} style={tinta(cor)} onClick={pedirCortina}>
      <Capa de={id} />
      <span>{nome}</span>
    </Link>
  </li>
)
