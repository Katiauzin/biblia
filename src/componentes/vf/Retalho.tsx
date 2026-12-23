import type { ReactNode } from 'react'
import { pesosDasPalavras } from '@/nucleo/texto'
import css from './Retalho.module.css'

/** Letras da palavra mais comprida, para o tamanho da letra. A linha pode virar no hífen. */
export const maiorPalavra = (texto: string) => Math.max(...pesosDasPalavras(texto.replaceAll('-', '- ')))

/** Um pedaço de pano com pesponto na beirada, como os das capas. `costura`: o pesponto dá a volta agora. Falso, ainda está solto. */
export function Retalho({ children, costura, className = '' }: { children: ReactNode; costura?: boolean; className?: string }) {
  return (
    <div className={`${css.retalho} ${className}`}>
      {children}
      {costura !== false && (
        <svg className={css.pesponto} data-agora={costura} aria-hidden="true" focusable="false">
          <rect width="100%" height="100%" />
        </svg>
      )}
    </div>
  )
}
