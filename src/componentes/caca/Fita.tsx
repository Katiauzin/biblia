import type { CSSProperties } from 'react'
import css from './Fita.module.css'

const misturar = (a: string, b: string) => `color-mix(in srgb, var(--${a}), var(--${b}))`
/** Uma cor para cada uma das 8 palavras, na ordem da lista: as tintas do app e a mistura delas. */
const CORES = ['var(--urucum)', 'var(--anil)', 'var(--mate)', 'var(--pau)', misturar('mate', 'acafrao'), 'var(--jenipapo)', misturar('anil', 'pau'), misturar('pau', 'urucum')]
export const corDaFita = (i: number) => ({ '--k': CORES[i % CORES.length] }) as CSSProperties

/**
 * A tira de tecido que passa por baixo das letras, em um desenho em que cada casa mede 1.
 * O fundo é claro para a letra ter contraste, também onde duas tiras se cruzam: a de cima cobre a de baixo, como em uma trama.
 */
export function Fita({ lado, de, ate, tipo = 'achada', cor }: { lado: number; de: number; ate: number; tipo?: 'achada' | 'mostrada' | 'agora' | 'falhou'; cor?: CSSProperties }) {
  const [y, x] = [Math.floor(de / lado), de % lado]
  const [dy, dx] = [Math.floor(ate / lado) - y, (ate % lado) - x]
  const n = Math.max(Math.abs(dy), Math.abs(dx))
  const comprido = Math.hypot(dy, dx)
  const passo = n ? comprido / n : 1
  return (
    <g transform={`translate(${x + 0.5} ${y + 0.5}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`} style={cor}>
      <g className={css[tipo]}>
        <rect className={css.pano} x={-0.42} y={-0.4} width={comprido + 0.84} height={0.8} />
        <rect className={css.ponta} x={-0.42} y={-0.4} width={0.09} height={0.8} />
        <rect className={css.ponta} x={comprido + 0.33} y={-0.4} width={0.09} height={0.8} />
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} className={css.fio} x={(i + 0.5) * passo - 0.03} y={-0.4} width={0.06} height={0.8} />
        ))}
      </g>
    </g>
  )
}
