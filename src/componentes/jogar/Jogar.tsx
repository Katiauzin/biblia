'use client'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { useAgora } from '../inicio/useAgora'
import { pedirCortina } from '../jogo/Cortina'
import { CartaoDaPalavra } from '../palavra/CartaoDaPalavra'
import { CartaoDoDesafio } from '../quiz/CartaoDoDesafio'
import { Capa, TramaDaCapa, type DaCapa } from './Capa'
import css from './Jogar.module.css'
import { AMIGOS, PARTES, type ItemDeJogar } from './lista'

const CLARAS = ['acafrao', 'urucum', 'algodao']
const tinta = (cor: string) => ({ '--b': `var(--${cor})`, '--c': CLARAS.includes(cor) ? 'var(--jenipapo)' : '#fff' }) as CSSProperties

/** O de hoje, depois os amigos, depois os jogos em partes pequenas. */
export function Jogar() {
  const agora = useAgora()
  return (
    <div className={css.jogar}>
      <h1>O que vamos jogar hoje?</h1>
      <div className={css.hoje}>
        <CartaoDoDesafio hoje={agora} />
        <CartaoDaPalavra hoje={agora ?? undefined} />
      </div>
      <TramaDaCapa />
      <Parte titulo="Com amigos">
        {AMIGOS.map(({ id, ...j }) => (
          <Cartao key={id} de={id} {...j} />
        ))}
      </Parte>
      {PARTES.map((p) => (
        <Parte key={p.titulo} titulo={p.titulo}>
          {p.jogos.map(({ id, ...j }) => (
            <Cartao key={id} de={id} {...j} />
          ))}
        </Parte>
      ))}
    </div>
  )
}

const Parte = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className={css.parte} aria-label={titulo}>
    <h2>{titulo}</h2>
    <ul className={css.grade}>{children}</ul>
  </section>
)

const Cartao = ({ de, href, nome, como, cor, largo }: Omit<ItemDeJogar, 'id'> & { de: DaCapa; como?: string }) => (
  <li data-largo={largo}>
    <Link href={href} className={css.jogo} data-cor={cor} style={tinta(cor)} onClick={pedirCortina}>
      {largo !== 'sempre' && <Capa de={de} className={largo && css.estreita} />}
      {largo && <Capa de={de} larga className={largo === 'na-tela-larga' ? css.larga : ''} />}
      <span>
        {nome}
        {como && <small>{como}</small>}
      </span>
    </Link>
  </li>
)
