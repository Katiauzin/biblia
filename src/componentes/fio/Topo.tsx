import type { ReactNode } from 'react'
import { PASSOS, type Passo } from '@/nucleo/fio'
import { BotaoIcone } from '../Botao'
import css from './Topo.module.css'

const NOMES = [
  ['ler', 'Ler'],
  ['pensar', 'Pensar'],
  ['orar', 'Orar'],
] as const

/** Um ponto de cruz: os quatro furos, a primeira perna no passo de agora e a segunda quando ele termina. */
const Ponto = () => (
  <svg viewBox="0 0 22 22" width={22} height={22} aria-hidden="true" focusable="false">
    <path className={css.furos} d="M3.5 3.5h.01M18.5 3.5h.01M3.5 18.5h.01M18.5 18.5h.01" />
    <path className={css.perna} d="M4 18 18 4" pathLength={1} />
    <path className={css.perna} d="M4 4l14 14" pathLength={1} />
  </svg>
)

/** Sair e os três pontos de costura. O que já foi feito é também o caminho de volta. */
export function Topo({ passo, aoVoltar, children }: { passo?: Passo; aoVoltar?: (p: Passo) => void; children?: ReactNode }) {
  const agora = passo ? PASSOS.indexOf(passo) : 0
  return (
    <div className={css.topo} data-cabecalho>
      <BotaoIcone rotulo="Sair" nome="fecha" href="/" />
      <ol className={css.pontos} aria-label="Os três passos">
        {NOMES.map(([p, nome], i) => (
          <li key={p} data-estado={i < agora ? 'feito' : i === agora ? 'agora' : 'depois'} aria-current={i === agora ? 'step' : undefined}>
            {i < agora ? (
              <button type="button" aria-label={`${nome}, voltar a este passo`} onClick={() => aoVoltar?.(p)}>
                <Ponto />
                {nome}
              </button>
            ) : (
              <span>
                <Ponto />
                {nome}
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className={css.lado}>{children}</div>
    </div>
  )
}
