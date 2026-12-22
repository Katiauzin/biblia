import type { ReactNode } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import type { Jogo } from '@/nucleo/guardados'

const A = 'var(--acafrao)'
const U = 'var(--urucum)'
const P = 'var(--pau)'
const B = 'var(--anil)'
const M = 'var(--mate)'
const J = 'var(--jenipapo)'
const L = 'var(--algodao)'
const C = 'var(--claro)'
const CINZA = '#34616e'

/** Soma o que veio antes: onde cada listra começa. */
const comecos = (l: readonly number[]) => l.map((_, i) => l.slice(0, i).reduce((a, b) => a + b, 0))
const n = (x: number) => Number(x.toFixed(2))

function livros() {
  const pesos = TRADUCAO.livros.map((l) => Math.sqrt(l.letras))
  const t = pesos.reduce((a, b) => a + b, 0)
  const x = comecos(pesos)
  return pesos.map((p, i) => <rect key={i} x={n((166 * x[i]) / t)} y={(i * 37) % 23} width={n(Math.max(0.4, (166 * p) / t - 0.5))} height={96} fill={i < 39 ? (i % 5 === 2 ? U : P) : i % 4 === 1 ? U : B} />)
}

const LACUNA = [14, 30, 9, 40, 22, 28, 23]
const PEDACOS = [26, 18, 34, 22, 30, 36]

/** Cada capa desenha a regra do jogo com o mesmo tecido. */
const DESENHOS: Record<Jogo | 'grupo', ReactNode> = {
  quiz: (
    <>
      <rect width={166} height={96} fill={P} />
      {[104, 150, 78, 126].map((w, i) => (
        <rect key={i} y={i * 24 + 4} width={w} height={16} fill={i === 1 ? A : C} />
      ))}
    </>
  ),
  quem: [A, J, L, U, A].map((f, i) => <rect key={i} x={i === 2 ? 70 : 0} y={i * 19.2} width={166} height={19.4} fill={f} />),
  lacuna: comecos(LACUNA).map((x, i) => (i === 3 ? <path key={i} d={`M${x + 3} 90H${x + LACUNA[i] - 3}`} stroke="#fff" strokeWidth={5} /> : <rect key={i} x={x} width={LACUNA[i]} height={96} fill={[A, L][i % 2]} />)),
  linha: (
    <>
      <rect y={44} width={166} height={8} fill={C} />
      {[8, 50, 92, 134].map((x, i) => (
        <rect key={i} x={x} y={[24, 38, 18, 32][i]} width={26} height={[42, 30, 56, 36][i]} fill={[A, U, A, C][i]} />
      ))}
    </>
  ),
  embaralhado: comecos(PEDACOS).map((x, i) => <rect key={i} x={x} y={[0, 22, -20, 14, -10, 28][i]} width={PEDACOS[i]} height={78} fill={[CINZA, A, C, P, A, CINZA][i]} />),
  livros: livros(),
  memoria: Array.from({ length: 6 }, (_, i) => {
    const x = 10 + (i % 3) * 50
    const y = 8 + Math.floor(i / 3) * 42
    const virada = i % 4 === 0
    return (
      <g key={i}>
        <rect x={x} y={y} width={42} height={36} fill={virada ? A : CINZA} />
        {virada && <path d={`M${x + 7} ${y}v36M${x + 20} ${y}v36`} stroke={P} strokeWidth={6} />}
      </g>
    )
  }),
  caca: Array.from({ length: 40 }, (_, i) => <rect key={i} x={(i % 8) * 21} y={Math.floor(i / 8) * 19.4} width={19} height={17.4} fill={i % 9 === 0 ? P : C} />),
  grupo: [88, 60, 72, 44].map((h, i) => <rect key={i} x={i * 41.5} y={100 - h} width={41.6} height={h} fill={[A, U, L, M][i]} />),
}

export const Capa = ({ de }: { de: Jogo | 'grupo' }) => (
  <svg viewBox={`0 0 166 ${de === 'grupo' ? 100 : 96}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
    {DESENHOS[de]}
  </svg>
)
