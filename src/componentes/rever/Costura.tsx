import type { CSSProperties } from 'react'
import css from './Costura.module.css'

/** Passa do fim da tela mais larga: o que sobra não aparece. */
const VOLTAS = 40
const FROUXA = `M-10 0${' q 24 13 48 0 t 48 0'.repeat(VOLTAS)}`
const FIRME = 'M-10 0H3900'

/** A linha de cada item: uma cor diferente da de cima. */
export const linhas = (n: number) => ['urucum', 'anil', 'mate', 'pau', 'acafrao'].slice(0, n).map((c) => `var(--${c})`)

/** O pano com uma linha para cada item: frouxa na abertura; no fim, esticada e com o segundo ponto por cima. Só enfeite. */
export const Costura = ({ cores, firme = false }: { cores: readonly string[]; firme?: boolean }) => (
  <div className={css.pano} data-firme={firme} aria-hidden="true">
    {cores.map((k, n) => (
      <svg key={n} style={{ '--k': k, '--n': n } as CSSProperties} focusable="false">
        <g>
          <path d={firme ? FIRME : FROUXA} />
          {firme && <path d={FIRME} className={css.segundo} />}
        </g>
      </svg>
    ))}
    {!firme && (
      <svg className={css.agulha} viewBox="0 0 120 20" focusable="false">
        <path d="M2 10 92 4.5c10-.8 24 0 24 5.5s-14 6.3-24 5.5z" />
        <ellipse cx="102" cy="10" rx="8" ry="1.9" />
      </svg>
    )}
  </div>
)
