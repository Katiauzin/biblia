import type { ReactNode } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import css from './Pano.module.css'

const A = 'var(--acafrao)'
const U = 'var(--urucum)'
const P = 'var(--pau)'
const B = 'var(--anil)'
const M = 'var(--mate)'
const J = 'var(--jenipapo)'
const L = 'var(--algodao)'
const C = 'var(--claro)'

const n = (x: number) => Number(x.toFixed(2))
export const vezes = <T,>(q: number, f: (i: number) => T) => Array.from({ length: q }, (_, i) => f(i))

/** Listras em pé, no tamanho dos pesos, de `y` até `y + h`. */
function listras(pesos: readonly number[], cores: readonly string[], y = 0, h = 70) {
  const t = pesos.reduce((a, b) => a + b, 0)
  let x = 0
  return pesos.map((p, i) => {
    const r = <rect key={`${y}/${i}`} x={n(x)} y={y} width={n((70 * p) / t + 0.3)} height={h} fill={cores[i % cores.length]} />
    x += (70 * p) / t
    return r
  })
}

/** Ponto de tela: em cada cruzamento, ora passa o fio em pé, ora o deitado. */
function trama(emPe: readonly string[], deitados: readonly string[], y = 0, h = 70) {
  const [w, a] = [70 / emPe.length, h / deitados.length]
  return deitados.flatMap((d, j) => emPe.map((e, i) => <rect key={`${i},${j}`} x={n(i * w)} y={n(y + j * a)} width={n(w + 0.2)} height={n(a + 0.2)} fill={(i + j) % 2 ? d : e} />))
}

const letras = (de: number, ate: number) => TRADUCAO.livros.slice(de, ate).map((l) => Math.sqrt(l.letras))
const repetir = (cores: string[], q: number) => vezes(q, (i) => cores[i % cores.length])
const ziguezague = (y: number, altura: number, passo: number, ate = 70, de = 0) => `M${de} ${y}${vezes(Math.round((ate - de) / passo), (i) => `L${de + (i + 1) * passo} ${i % 2 ? y : y - altura}`).join('')}`

/** O tecido de cada medalha conta o que foi feito. O segundo item são as cores da franja. */
const PANOS: Record<string, [ReactNode, string[]]> = {
  // Os fios do tear e o primeiro que passa por eles.
  'primeiro-fio': [
    <>
      <rect width={70} height={70} fill={M} />
      {vezes(7, (i) => (
        <rect key={i} x={i * 10 + 3} width={4} height={70} fill={L} />
      ))}
      <rect y={28} width={70} height={14} fill={A} />
      {[1, 3, 5].map((i) => (
        <rect key={i} x={i * 10 + 3} y={28} width={4} height={14} fill={L} />
      ))}
    </>,
    [L, M],
  ],
  novelo: [
    <>
      <rect width={70} height={70} fill={P} />
      {[31, 25.5, 20, 14.5, 9, 3.5].map((r, i) => (
        <circle key={i} cx={35 - i * 2.4} cy={35 + i * 2.4} r={r} fill={i % 2 ? P : i === 2 ? U : A} />
      ))}
    </>,
    [P, A],
  ],
  // Metade pronta, metade ainda fio.
  tear: [
    <>
      <rect width={70} height={70} fill={B} />
      {vezes(9, (i) => (
        <rect key={i} x={i * 8 + 1.5} width={3} height={36} fill={L} />
      ))}
      <rect y={5} width={70} height={6} fill={A} />
      {trama(repetir([L, B], 9), [A, U, A, U], 34, 36)}
    </>,
    [L, B],
  ],
  'primeiro-livro': [
    <>
      {listras([1, 1, 1, 1, 1], [A, U, M, U, A])}
      <rect y={14} width={70} height={9} fill={U} />
      <rect y={47} width={70} height={9} fill={A} />
      {[14, 47].map((y, i) => (
        <rect key={y} x={28} y={y} width={14} height={9} fill={i ? P : L} />
      ))}
    </>,
    [A, U],
  ],
  // Quatro retalhos, um para cada evangelho.
  evangelhos: [
    [A, U, L, A].map((cor, q) => (
      <g key={q} transform={`translate(${(q % 2) * 35} ${Math.floor(q / 2) * 35})`}>
        <rect width={35.2} height={35.2} fill={q % 3 ? B : P} />
        {vezes(3, (i) => (q % 3 ? <rect key={i} y={4 + i * 10.5} width={35.2} height={6} fill={cor} /> : <rect key={i} x={4 + i * 10.5} width={6} height={35.2} fill={cor} />))}
      </g>
    )),
    [P, A, B, U],
  ],
  // Os 27 livros, no tamanho real.
  'novo-testamento': [
    <>
      {listras(letras(39, 66), [B, L, B, A])}
      <rect y={31} width={70} height={8} fill={U} />
    </>,
    [B, L],
  ],
  // Os 39 em cima e os 27 embaixo.
  'biblia-inteira': [
    <>
      {listras(letras(0, 39), [P, A, P, U], 0, 41)}
      {listras(letras(39, 66), [M, A, M, L], 41, 29)}
      {[0, 38, 64].map((y) => (
        <rect key={y} y={y} width={70} height={6} fill={A} />
      ))}
      {vezes(7, (i) => (
        <rect key={i} x={i * 10 + 3} y={39} width={4} height={4} fill={P} />
      ))}
    </>,
    [A, P, A, M],
  ],
  // Um degrau por dia.
  plano: [
    <>
      <rect width={70} height={70} fill={M} />
      {vezes(7, (i) => (
        <rect key={i} x={i * 10} y={60 - i * 10} width={10.2} height={10 + i * 10} fill={i % 2 ? L : A} />
      ))}
      {vezes(7, (i) => (
        <rect key={i} x={i * 10 + 3} y={63 - i * 10} width={4} height={4} fill={P} />
      ))}
    </>,
    [A, L],
  ],
  'sete-dias': [
    <>
      {listras([1, 1, 1, 1, 1, 1, 1], [M, A, L, U, M, A, P])}
      {vezes(4, (i) => (
        <rect key={i} x={i * 20} y={31} width={10.2} height={8} fill={C} />
      ))}
    </>,
    [M, A, L, U, M, A, P],
  ],
  // Cinco fios por seis: trinta cruzamentos.
  'trinta-dias': [trama([B, A, B, A, B], [L, U, L, U, L, U]), [B, A]],
  // Dez por dez.
  'cem-dias': [trama([P, A, P, L, P, P, L, P, A, P], [M, A, M, L, M, M, L, M, A, M]), [P, A, P, L]],
  // Linhas escritas com ponto de costura.
  anotacoes: [
    <>
      <rect width={70} height={70} fill={L} />
      <rect x={9} width={3} height={70} fill={U} />
      {[62, 50, 62, 34].map((ate, i) => (
        <path key={i} d={ziguezague(20 + i * 14, 7, 4, ate, 18)} fill="none" stroke={i % 2 ? P : B} strokeWidth={2.6} />
      ))}
    </>,
    [L, B],
  ],
  // O mesmo desenho dos dois lados, como um par da memória.
  'cinquenta-certas': [
    <>
      <rect width={70} height={70} fill={U} />
      {[
        [35, P],
        [25, A],
        [15, B],
        [5, L],
      ].map(([m, cor]) =>
        vezes(7, (i) => {
          const largo = Number(m) - Math.abs(i - 3) * 10
          return largo > 0 && <rect key={`${m}/${i}`} x={35 - largo} y={i * 10} width={largo * 2} height={10.2} fill={String(cor)} />
        }),
      )}
    </>,
    [U, P],
  ],
  // Quinze por dez: um ponto para cada pergunta.
  'todas-as-perguntas': [
    <>
      <rect width={70} height={70} fill={B} />
      {vezes(150, (i) => (
        <rect key={i} x={n((i % 15) * 4.6 + 1)} y={Math.floor(i / 15) * 6.9 + 1} width={3.4} height={5.4} fill={[A, L, U][(Math.abs((i % 15) - 7) + Math.floor(i / 15)) % 3]} />
      ))}
    </>,
    [B, A],
  ],
  desafios: [
    <>
      <rect width={70} height={70} fill={U} />
      {vezes(11, (i) => (
        <path key={i} d={ziguezague(8 + i * 7.6, 12, 11.7, 71)} fill="none" stroke={[J, L, P][i % 3]} strokeWidth={3.8} />
      ))}
    </>,
    [U, P],
  ],
  // Duas dicas abertas e as outras ainda fechadas.
  'poucas-dicas': [
    <>
      <rect width={70} height={70} fill={P} />
      <rect y={5} width={70} height={15} fill={A} />
      <rect y={25} width={70} height={15} fill={L} />
      {[45, 53, 61].map((y) => (
        <rect key={y} y={y} width={70} height={4} fill={U} />
      ))}
      <rect x={46} width={10} height={70} fill={B} />
      <rect x={46} y={5} width={10} height={15} fill={A} />
      <rect x={46} y={45} width={10} height={4} fill={U} />
      <rect x={46} y={61} width={10} height={4} fill={U} />
    </>,
    [P, P, B],
  ],
  // Oito retalhos, um da cor de cada jogo, em volta do seu.
  'todos-os-jogos': [
    [
      [A, U],
      [P, A],
      [B, L],
      [M, A],
      [C, P],
      [U, J],
      [L, P],
      [J, U],
      [A, P],
    ].map(([fundo, fio], i) => (
      <g key={i} transform={`translate(${n((i % 3) * 23.4)} ${n(Math.floor(i / 3) * 23.4)})`}>
        <rect width={23.5} height={23.5} fill={fundo} />
        {i === 4 ? <rect x={6.7} y={6.7} width={10} height={10} fill={fio} /> : i % 2 ? <path d="M0 7.7H23.5M0 15.7H23.5" stroke={fio} strokeWidth={3} /> : <path d="M7.7 0V23.5M15.7 0V23.5" stroke={fio} strokeWidth={3} />}
      </g>
    )),
    [L, J, A],
  ],
}

/** O tecido de uma medalha. */
export function Pano({ id, ...resto }: { id: string; parte?: number; className?: string }) {
  const [desenho, franja] = PANOS[id] ?? PANOS['primeiro-fio']
  return (
    <Quadro franja={franja} {...resto}>
      {desenho}
    </Quadro>
  )
}

/**
 * Um quadrado de pano com a beirada bordada e a franja. `parte` é quanto já foi feito, de 0 a 1. O que falta mostra
 * o contorno, o desenho bem claro, como um convite, e a parte já tecida.
 */
export function Quadro({ franja, parte = 1, className = '', children: desenho }: { franja: readonly string[]; parte?: number; className?: string; children: ReactNode }) {
  const pronto = parte >= 1
  // Um pedaço pequeno demais pareceria um defeito.
  const alto = pronto ? 70 : parte > 0 ? n(Math.max(0.12, Math.min(parte, 0.94)) * 70) : 0
  /** Só de `70 - h` para baixo. */
  const pedaco = (h: number) => (
    <svg y={70 - h} width={70} height={h} viewBox={`0 ${70 - h} 70 ${h}`}>
      {desenho}
      <image href="/pano/trama.png" width={70} height={70} />
    </svg>
  )
  return (
    <svg viewBox="0 0 70 80" className={`${css.pano} ${className}`} aria-hidden="true" focusable="false">
      {!pronto && <g className={css.convite}>{pedaco(70)}</g>}
      {alto > 0 && pedaco(alto)}
      {pronto ? (
        <>
          <rect x={0} y={67} width={70} height={3} opacity={0.3} fill="#0a101e" />
          {/* A beirada bordada, ponto por ponto, e os fios que sobram embaixo. */}
          <rect x={2.5} y={2.5} width={65} height={65} fill="none" stroke={franja[0]} strokeWidth={5} />
          <rect x={2.5} y={2.5} width={65} height={65} className={css.pontos} />
          {vezes(23, (i) => (
            <path key={i} d={`M${i * 3 + 2} 69.5q${i % 3 ? 0.6 : -0.6} 4 0 ${[9, 7.5, 10, 8][i % 4]}`} stroke={franja[Math.floor(i / 2) % franja.length]} className={css.franja} />
          ))}
        </>
      ) : (
        <rect x={1.25} y={1.25} width={67.5} height={67.5} fill="none" className={css.contorno} />
      )}
    </svg>
  )
}
