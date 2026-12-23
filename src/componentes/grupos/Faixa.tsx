'use client'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { Quadro } from '@/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { semCalma } from '../ordem/gestos'
import css from './Faixa.module.css'

/** O pano e o bordado de cada faixa, na ordem em que elas são achadas. */
export const PANOS = [
  { pano: 'pau', linha: 'acafrao' },
  { pano: 'mate', linha: 'algodao' },
  { pano: 'acafrao', linha: 'pau' },
  { pano: 'anil', linha: 'urucum' },
] as const

const vezes = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
/** Um desenho para cada faixa: a cor nunca fala sozinha. */
const BORDADOS = [
  // barras
  'M4 0v24M12 0v24M20 0v24',
  // losangos
  'M12 2l8 10-8 10-8-10zM12 9l2.6 3-2.6 3-2.6-3z',
  // ziguezague
  vezes(3, (i) => `M0 ${i * 8 + 2}l6 5 6-5 6 5 6-5`),
  // xadrez
  vezes(3, (l) => vezes(2, (c) => `M${c * 12 + (l % 2) * 6 + 0.5} ${l * 8 + 4}h5`)),
]
const Bordado = ({ n }: { n: number }) => {
  const id = useId()
  return (
    <svg className={css.bordado} aria-hidden="true" focusable="false">
      <pattern id={id} width={24} height={24} patternUnits="userSpaceOnUse">
        <path d={BORDADOS[n]} fill="none" stroke={`var(--${PANOS[n].linha})`} strokeWidth={n === 3 ? 7 : 3} />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

/** Um grupo achado: os quatro retalhos chegam aqui e a faixa se tece por cima deles. Tocar abre a explicação. */
export function Faixa({ n, grupo, viu, aberta, de, aoTocar }: { n: number; grupo: Quadro['grupos'][number]; viu?: boolean; aberta: boolean; /** De onde vem cada retalho, quando a faixa acabou de ser achada. */ de?: ReadonlyMap<string, DOMRect>; aoTocar: () => void }) {
  const id = useId()
  const endereco = useEnderecoDoTrecho()
  const retalhos = useRef<HTMLSpanElement>(null)
  // De onde ela veio fica guardado aqui: quem acha a próxima faixa depressa não interrompe a chegada desta.
  const [origem] = useState(de)
  const [chegando, setChegando] = useState(() => Boolean(de) && semCalma())
  useEffect(() => {
    if (!chegando || !origem) return
    for (const e of retalhos.current!.children) {
      const [a, b] = [origem.get(e.textContent!), e.getBoundingClientRect()]
      if (a) e.animate([{ transform: `translate(${a.left - b.left + (a.width - b.width) / 2}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' })
    }
  }, [chegando, origem])

  const { pano } = PANOS[n]
  return (
    <li className={css.faixa} style={{ '--p': `var(--${pano})` } as CSSProperties} data-clara={pano === 'acafrao'} data-nova={chegando}>
      {chegando && (
        <span ref={retalhos} className={css.retalhos} aria-hidden="true">
          {grupo.itens.map((x, i) => (
            <i key={x} style={{ '--i': i } as CSSProperties}>
              {x}
            </i>
          ))}
        </span>
      )}
      <div className={css.pano} onAnimationEnd={(e) => e.target === e.currentTarget && setChegando(false)}>
        <Bordado n={n} />
        <span className={css.trama} aria-hidden="true" />
        <button type="button" className={css.alto} aria-expanded={aberta} aria-controls={id} data-faixa={n} onClick={aoTocar}>
          <span className={css.texto}>
            <b>{grupo.nome}</b>
            <span>{grupo.itens.join(', ')}</span>
          </span>
          <Icone nome={aberta ? 'sobe' : 'desce'} tamanho={20} traco={2.6} />
        </button>
        <div id={id} hidden={!aberta} className={css.mais}>
          <p>
            {grupo.explicacao}
            {viu && ' Este grupo foi mostrado e não vale pontos.'}
          </p>
          <p className={css.ler} id={`${id}ler`}>
            Ler na Bíblia
          </p>
          <div className={css.trechos} role="group" aria-labelledby={`${id}ler`}>
            {grupo.refs.map((r) => (
              <Botao key={r} variante="claro" href={endereco(r)} className={css.trecho}>
                {nomeTrecho(lerTrecho(r)!)}
              </Botao>
            ))}
          </div>
        </div>
      </div>
    </li>
  )
}
