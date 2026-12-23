import type { CSSProperties } from 'react'
import { naGrade } from '@/nucleo/jogos'
import { conferir, LETRAS, type Casa } from '@/nucleo/palavra'
import css from './Retalhos.module.css'

/** O sinal de cada estado: certo, trocar de lugar, e a letra riscada, que já diz sozinha que está fora. */
export const Sinal = ({ casa }: { casa: Casa }) =>
  casa === 'fora' ? null : (
    <svg className={css.sinal} viewBox="0 0 16 10" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden="true" focusable="false">
      <path d={casa === 'certa' ? 'M3.5 5l3.2 3.4L13 1.4' : 'M4.5 1.5l-3 3.5 3 3.5M11.5 1.5l3 3.5-3 3.5M2 5h12'} />
    </svg>
  )

/** Uma letra em retalho. Presa pelo pesponto, está no lugar certo; torta, é de outro lugar; sem pano e riscada, está fora. */
export const Retalho = ({ letra, casa, n = 0 }: { letra?: string; casa?: Casa; n?: number }) => (
  <i className={css.retalho} data-casa={casa} data-cheia={Boolean(letra)} style={{ '--n': n } as CSSProperties}>
    <b>{letra}</b>
    {casa && <Sinal casa={casa} />}
  </i>
)

const NOME: Record<Casa, string> = { certa: 'no lugar certo', perto: 'em outro lugar', fora: 'fora da palavra' }
/** “P no lugar certo, A em outro lugar”: o que a cor e a forma mostram, em palavras. */
export const porEscrito = (tentativa: string, palavra: string) =>
  conferir(tentativa, palavra)
    .map((c, i) => `${tentativa[i]} ${NOME[c]}`)
    .join(', ')

/** As tentativas, uma por linha. `quantas` completa com linhas vazias. `nova` é a linha que acaba de ser conferida. `palavra` vem como na Bíblia, com acento. */
export function Tentativas({ tentativas, palavra, letras = '', quantas = 0, nova, mini }: { tentativas: readonly string[]; palavra: string; letras?: string; quantas?: number; nova?: number; mini?: boolean }) {
  const vazias = Math.max(0, quantas - tentativas.length)
  const certa = naGrade(palavra)
  return (
    <div className={`${css.tabuleiro} ${mini ? css.mini : ''}`}>
      <ol aria-label="Tentativas">
        {tentativas.map((t, l) => (
          <li key={l} className={css.linha} data-nova={l === nova} data-certa={t === certa}>
            <span className="so">{porEscrito(t, certa)}</span>
            <span aria-hidden="true">
              {conferir(t, certa).map((c, i) => (
                // Descoberta, a palavra aparece com os acentos dela.
                <Retalho key={i} letra={t === certa ? [...palavra.normalize('NFC')][i].toLocaleUpperCase('pt-BR') : t[i]} casa={c} n={i} />
              ))}
            </span>
          </li>
        ))}
      </ol>
      {Array.from({ length: vazias }, (_, l) => (
        <div key={l} className={css.linha} data-vez={l === 0} aria-hidden="true">
          <span>
            {Array.from({ length: LETRAS }, (_, i) => (
              <Retalho key={i} letra={l === 0 ? letras[i] : undefined} />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

export const Legenda = () => (
  <ul className={css.legenda} aria-label="O que cada letra mostra">
    <li>
      <Retalho casa="certa" /> <span>Lugar certo</span>
    </li>
    <li>
      <Retalho casa="perto" /> <span>Outro lugar</span>
    </li>
    <li>
      <Retalho letra="A" casa="fora" /> <span>Fora</span>
    </li>
  </ul>
)
