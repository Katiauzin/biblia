import type { ReactNode } from 'react'
import { PANO_INICIAL } from '@/nucleo/niveis'
import { listras, Quadro, vezes } from './Pano'

const A = 'var(--acafrao)'
const U = 'var(--urucum)'
const P = 'var(--pau)'
const B = 'var(--anil)'
const M = 'var(--mate)'
const J = 'var(--jenipapo)'
const L = 'var(--algodao)'
const C = 'var(--claro)'

const n = (x: number) => Number(x.toFixed(2))
const fundo = (cor: string) => <rect width={70} height={70} fill={cor} />
/** Linha bordada, sem preenchimento. */
const linha = (d: string, cor: string, grossura: number, pontos?: string) => <path key={d + cor} d={d} fill="none" stroke={cor} strokeWidth={grossura} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={pontos} />
const folha = (x: number, y: number, gira: number, cor: string, rx = 9, ry = 4.4) => <ellipse key={`${x},${y},${gira}`} cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${gira} ${x} ${y})`} fill={cor} />
/** Várias casas da mesma cor em um desenho só, em uma grade de `q` por `q`. */
const casas = (q: number, cor: string, tem: (x: number, y: number) => boolean, vao = 0) => {
  const l = 70 / q
  return <path d={vezes(q * q, (i) => (tem(i % q, Math.floor(i / q)) ? `M${n((i % q) * l + vao)} ${n(Math.floor(i / q) * l + vao)}h${n(l - vao * 2)}v${n(l - vao * 2)}h-${n(l - vao * 2)}z` : '')).join('')} fill={cor} />
}
/** Estrela de `pontas`, com o raio de fora e o de dentro. */
const estrela = (x: number, y: number, pontas: number, fora: number, dentro: number, cor: string, gira = 0) => (
  <polygon
    key={`${x},${y},${fora}`}
    fill={cor}
    points={vezes(pontas * 2, (i) => {
      const [r, a] = [i % 2 ? dentro : fora, (Math.PI * i) / pontas - Math.PI / 2 + gira]
      return `${n(x + r * Math.cos(a))},${n(y + r * Math.sin(a))}`
    }).join(' ')}
  />
)
const losango = (x: number, y: number, rx: number, ry: number, cor: string) => <path key={`${x},${y},${rx}`} d={`M${x} ${n(y - ry)}L${n(x + rx)} ${y}L${x} ${n(y + ry)}L${n(x - rx)} ${y}z`} fill={cor} />

const CORACAO = ['.........', '.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....']

/** Um pano para cada nível, do mais simples ao mais trabalhado. O segundo item são as cores da franja. */
const PANOS: Record<string, [ReactNode, string[]]> = {
  /* No campo: uma figura só em pano liso. */
  semente: [
    <>
      {fundo(J)}
      <g transform="rotate(32 35 35)">
        <path d="M35 11c14 11 15 34 0 48-15-14-14-37 0-48z" fill={A} />
        {linha('M35 19c3 9 3 20 0 30', J, 2.6)}
      </g>
    </>,
    [L, J],
  ],
  broto: [
    <>
      {fundo(L)}
      <rect y={53} width={70} height={17} fill={J} />
      {linha('M35 56V34', M, 4.5)}
      <path d="M35 40C17 41 11 30 12 18c14-1 23 7 23 22z" fill={M} />
      <path d="M35 34c0-13 8-20 21-19 1 12-6 20-21 19z" fill={M} />
    </>,
    [M, L],
  ],
  ramo: [
    <>
      {fundo(A)}
      {linha('M35 64V16', M, 3.6)}
      {[54, 42, 30].flatMap((y) => [folha(24.5, y - 5, 35, M, 10.5, 4.8), folha(45.5, y - 5, -35, M, 10.5, 4.8)])}
      {folha(35, 14, 90, M, 7, 4)}
    </>,
    [M, A],
  ],
  // Ainda fechado.
  botao: [
    <>
      {fundo(U)}
      {linha('M35 66V46', M, 4.5)}
      <path d="M35 9c13 10 15 27 8 39H27C20 36 22 19 35 9z" fill={P} />
      <path d="M35 9c5 12 5 27 0 39-5-12-5-27 0-39z" fill={A} />
      <path d="M21 36c3 9 8 13 14 13s11-4 14-13c1 14-4 21-14 21s-15-7-14-21z" fill={M} />
    </>,
    [P, U],
  ],
  // E aberta.
  flor: [
    <>
      {fundo(P)}
      {vezes(8, (i) => (
        <ellipse key={i} cx={35} cy={20} rx={6.6} ry={11.5} transform={`rotate(${i * 45} 35 35)`} fill={i % 2 ? L : C} />
      ))}
      <circle cx={35} cy={35} r={8} fill={A} />
    </>,
    [A, P],
  ],
  algodao: [
    <>
      {fundo(B)}
      {linha('M35 64V50', M, 4)}
      <path d="M12 40c9 1 16 5 23 14 7-9 14-13 23-14-3 12-11 19-23 19S15 52 12 40z" fill={A} />
      {[
        [35, 21, C],
        [21.5, 31, L],
        [48.5, 31, L],
        [28, 42, C],
        [42, 42, C],
        [35, 32, L],
      ].map(([x, y, cor]) => (
        <circle key={`${x},${y}`} cx={Number(x)} cy={Number(y)} r={10.5} fill={String(cor)} />
      ))}
    </>,
    [C, B],
  ],
  /* Na roca: do fiapo ao fio enrolado. */
  fibra: [
    <>
      {fundo(M)}
      {[
        'M-2 12c14-9 20 8 36 2s22-9 38 1',
        'M-2 20c10 8 26-6 38 1s20 8 36-2',
        'M4 30c12-9 24 5 34 1s16-9 28-3',
        'M-2 36c16 8 22-5 36 0s24 9 38-1',
        'M-2 47c12-7 18 5 32 1s26-10 42 0',
        'M6 55c14 6 22-6 34-2s16 6 26 0',
        'M-2 63c12-7 26 4 36 1s22-6 38-1',
      ].map((d, i) => linha(d, i % 3 === 1 ? A : i % 3 ? L : C, i % 2 ? 2.4 : 3.4))}
    </>,
    [M, L],
  ],
  // Um fio só, do começo ao fim.
  fio: [
    <>
      {fundo(L)}
      {linha('M-4 50C18 50 32 14 21 13 9 12 13 50 33 50S62 14 51 13C39 12 43 50 76 50', P, 5)}
    </>,
    [P, L],
  ],
  // Muitas voltas soltas, amarradas dos lados.
  meada: [
    <>
      {fundo(J)}
      {vezes(5, (i) => (
        <ellipse key={i} cx={35} cy={35} rx={25 - i * 3.6} ry={27 - i * 3.6} fill="none" stroke={i % 2 ? U : A} strokeWidth={3.9} />
      ))}
      <path d="M7 31h21v3H7zM7 36h21v3H7zM42 31h21v3H42zM42 36h21v3H42z" fill={C} />
    </>,
    [P, A],
  ],
  carretel: [
    <>
      {fundo(A)}
      <rect x={22} y={16} width={26} height={38} fill={B} />
      {vezes(5, (i) => linha(`M22 ${23 + i * 6.6}l26-3.4`, L, 1.8))}
      <rect x={16} y={10} width={38} height={9} rx={2} fill={J} />
      <rect x={16} y={51} width={38} height={9} rx={2} fill={J} />
      {linha('M48 46c9 0 12-7 8-13', B, 2.4)}
    </>,
    [B, A],
  ],
  fuso: [
    <>
      {fundo(B)}
      <g transform="rotate(45 35 35)">
        <rect x={32.8} y={-3} width={4.4} height={76} rx={2} fill={U} />
        <path d="M35 6c12 14 14 26 0 40-14-14-12-26 0-40z" fill={C} />
        {vezes(6, (i) => linha(`M${[31, 28, 26, 25.6, 27, 30][i]} ${15 + i * 5}L${[39, 42, 44, 44.4, 43, 40][i]} ${12 + i * 5}`, P, 1.8))}
        <rect x={24} y={50} width={22} height={7} rx={3.5} fill={A} />
      </g>
    </>,
    [U, B],
  ],
  roca: [
    <>
      {fundo(U)}
      {vezes(4, (i) => (
        <rect key={i} x={33.6} y={10} width={2.8} height={50} transform={`rotate(${i * 45} 35 35)`} fill={J} />
      ))}
      <circle cx={35} cy={35} r={24} fill="none" stroke={J} strokeWidth={5.5} />
      <circle cx={35} cy={35} r={24} fill="none" stroke={A} strokeWidth={1.4} />
      <circle cx={35} cy={35} r={7} fill={C} />
      <circle cx={35} cy={35} r={2.4} fill={J} />
    </>,
    [M, U, J],
  ],
  /* No tear: a trama aparece no próprio pano. */
  pente: [
    <>
      {fundo(M)}
      <path d={vezes(4, (i) => `M0 ${49 + i * 5.4}h70v2.8H0z`).join('')} fill={C} />
      <path d={`M9 10h52v13H9z${vezes(7, (i) => `M${9 + i * 8} 22h4v36h-4z`).join('')}`} fill={A} />
      {linha('M14 16.5h42', P, 1.8, '3 3')}
    </>,
    [A, M],
  ],
  // Cada pisada sobe um fio, e o desenho sai em diagonal.
  pedal: [
    <>
      {fundo(L)}
      {casas(14, B, (x, y) => (x + y) % 6 < 3)}
      {casas(14, U, (x, y) => (x + y) % 6 === 0)}
    </>,
    [B, L],
  ],
  lancadeira: [
    <>
      {fundo(J)}
      {vezes(9, (i) => (
        <rect key={i} x={i * 8 + 1.6} width={3.6} height={70} fill={L} />
      ))}
      <rect y={48} width={70} height={22} fill={P} />
      <path d="M0 55h70M0 62h70" stroke={U} strokeWidth={3} />
      <g transform="rotate(-14 35 28)">
        <path d="M1 28C16 20 26 18.5 35 18.5S54 20 69 28C54 36 44 37.5 35 37.5S16 36 1 28z" fill={A} />
        <rect x={21} y={22.5} width={28} height={11} fill={J} />
        <rect x={23.5} y={24.5} width={19} height={7} fill={U} />
        <path d="M27 24.5v7M31.5 24.5v7M36 24.5v7M40.5 24.5v7" stroke={C} strokeWidth={1.5} />
      </g>
    </>,
    [A, J, P],
  ],
  // Só os fios em pé, esticados.
  urdume: [
    <>
      {listras([3, 1, 2, 1, 5, 1, 2, 4, 1, 1, 1, 4, 2, 1, 5, 1, 2, 1, 3], [P, C, A, C, B, C, A, P, A, U, A, P, A, C, B, C, A, C, P])}
      <path d={vezes(24, (i) => `M${n(i * 3)} ${i % 2 ? 60 : 57}h3`).join('')} stroke={J} strokeWidth={2.4} />
    </>,
    [P, B, A],
  ],
  // Um fio passa por cima, o outro por baixo.
  trama: [
    <>
      {fundo(J)}
      <path d={vezes(5, (i) => `M${i * 14 + 2} 0h10v70h-10z`).join('')} fill={U} />
      <path d={vezes(5, (j) => vezes(5, (i) => ((i + j) % 2 ? `M${i * 14 - 1} ${j * 14 + 2}h16v10h-16z` : '')).join('')).join('')} fill={C} />
      <path d={vezes(5, (j) => vezes(5, (i) => ((i + j) % 2 ? `M${i * 14 - 1} ${j * 14 + 7}h16` : `M${i * 14 + 7} ${j * 14 - 1}v16`)).join('')).join('')} stroke={J} strokeWidth={1.2} opacity={0.4} />
    </>,
    [U, C],
  ],
  tecido: [
    <>
      {fundo(C)}
      <path d="M8 0h14v70H8zM28 0h14v70H28zM48 0h14v70H48z" fill={P} opacity={0.62} />
      <path d="M0 8h70v14H0zM0 28h70v14H0zM0 48h70v14H0z" fill={P} opacity={0.62} />
      <path d="M25 0v70M45 0v70M0 25h70M0 45h70" stroke={A} strokeWidth={2.2} />
    </>,
    [P, C],
  ],
  /* Na costura: o pano e a linha por cima. */
  agulha: [
    <>
      {fundo(M)}
      {casas(7, J, (x, y) => (x + y) % 2 === 0, 4)}
      {linha('M51 17C74 32 48 50 34 40S8 32 12 60', A, 3.4)}
      <path d="M57 9c3 2 3 5 1 8L15 62 53 11c1-2 2-3 4-2z" fill={C} />
      <path d="M52.5 15.5l2.5-3" stroke={M} strokeWidth={2} strokeLinecap="round" />
    </>,
    [A, M],
  ],
  ponto: [
    <>
      {fundo(L)}
      {[P, M].map((cor, k) => (
        <path
          key={cor}
          d={vezes(121, (i) => {
            const [x, y] = [i % 11, Math.floor(i / 11)]
            const tem = k ? x === 0 || y === 0 || x === 10 || y === 10 : CORACAO[y - 1]?.[x - 1] === '#'
            return tem ? `M${n(5.4 + x * 5.4)} ${n(5.4 + y * 5.4)}l4.4 4.4m0-4.4l-4.4 4.4` : ''
          }).join('')}
          stroke={cor}
          strokeWidth={2.1}
        />
      ))}
    </>,
    [M, P],
  ],
  // Ondas de linha, ponto por ponto.
  pesponto: [
    <>
      {fundo(J)}
      {vezes(5, (j) =>
        vezes(j % 2 ? 4 : 3, (i) => {
          const [x, y] = [i * 23.4 + (j % 2 ? 0 : 11.7), 14 + j * 12]
          return (
            <g key={`${i},${j}`}>
              <circle cx={x} cy={y} r={11.7} fill={J} />
              {[10.8, 6.6, 2.4].map((r, k) => linha(`M${n(x - r)} ${y}a${r} ${r} 0 0 1 ${n(r * 2)} 0`, k === 1 ? A : C, 2, '3 2.6'))}
            </g>
          )
        }),
      )}
    </>,
    [B, C],
  ],
  // Os fios puxados e amarrados que fecham a beirada.
  bainha: [
    <>
      {fundo(U)}
      <rect y={13} width={70} height={18} fill={J} />
      <rect y={41} width={70} height={12} fill={J} />
      <path d={vezes(6, (i) => `M${i * 12 - 0.5} 12h11l-3.5 10 3.5 10h-11l3.5-10z`).join('')} fill={C} />
      <path d={vezes(10, (i) => `M${i * 7.2} 40h5.4l-1.8 7 1.8 7h-5.4l1.8-7z`).join('')} fill={C} />
      <path d={vezes(6, (i) => `M${i * 12 + 2.6} 22h4.8`).join('')} stroke={P} strokeWidth={2.6} />
      {linha('M3 36h66', P, 2.4, '4 3.6')}
      {linha('M3 60h66', P, 2.4, '4 3.6')}
    </>,
    [C, U],
  ],
  // Sobras de tamanhos diferentes, sem desperdiçar nenhuma.
  retalho: [
    <>
      {fundo(A)}
      <path d="M38 0H70V25L27 28z" fill={P} />
      <path d="M0 33L27 28 38 50 0 60z" fill={B} />
      <path d="M27 28L70 25V52L38 50z" fill={L} />
      <path d="M38 50L70 52V70H24z" fill={U} />
      <path d="M0 60L38 50 24 70H0z" fill={M} />
      <path d="M9 0v32M18 0v30M27 0v28" stroke={U} strokeWidth={3} />
      {[
        [44, 11],
        [54, 9],
        [64, 11],
        [40, 20],
        [50, 18],
        [60, 18],
      ].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={2} fill={C} />
      ))}
      <path d="M0 42l30-7M0 51l34-8" stroke={A} strokeWidth={2.4} />
      <path d="M40 32l28-2M42 38l26-1M44 44l24 1" stroke={P} strokeWidth={2.2} />
      {linha('M38 0L27 28 70 25M0 33L27 28 38 50 70 52M0 60L38 50 24 70', J, 1.8, '3 2.4')}
    </>,
    [B, A, P, M],
  ],
  colcha: [
    <>
      {fundo(L)}
      <path d="M0 0h22L0 22zM70 0v22L48 0zM0 70V48l22 22zM70 70H48l22-22z" fill={M} />
      {estrela(35, 35, 8, 29, 18, B)}
      {estrela(35, 35, 8, 21.5, 13.5, U)}
      {estrela(35, 35, 8, 14, 9, A)}
      {estrela(35, 35, 8, 7, 4.4, P)}
      {linha('M23 5h24M23 65h24M5 23v24M65 23v24', P, 2, '3 2.6')}
    </>,
    [M, L, B],
  ],
  /* Na casa: a peça inteira, com barra e canto. */
  lenco: [
    <>
      {fundo(P)}
      <path d="M8 8h54v54H8z" fill="none" stroke={C} strokeWidth={2} />
      <path d="M12 12h46v46H12z" fill="none" stroke={A} strokeWidth={1.4} strokeDasharray="2 2" />
      {vezes(4, (i) => (
        <g key={i} transform={`rotate(${i * 90} 35 35)`}>
          <path d="M16 16c9-1 13 4 11 9s-9 3-7-1c-3 0-5-4-4-8z" fill={C} />
          <circle cx={35} cy={16.5} r={1.9} fill={A} />
          <circle cx={29.5} cy={19} r={1.5} fill={C} />
          <circle cx={40.5} cy={19} r={1.5} fill={C} />
        </g>
      ))}
      {vezes(8, (i) => (
        <ellipse key={i} cx={35} cy={27.5} rx={2.7} ry={5.2} transform={`rotate(${i * 45} 35 35)`} fill={i % 2 ? A : C} />
      ))}
      <circle cx={35} cy={35} r={3.4} fill={U} />
    </>,
    [C, P],
  ],
  // Dobrado em ponta, com franja nos dois lados.
  xale: [
    <>
      {fundo(L)}
      <path d={vezes(9, (i) => `M${5 + i * 3.5} ${13 + i * 6}l-4 5M${65 - i * 3.5} ${13 + i * 6}l4 5`).join('')} stroke={U} strokeWidth={2} strokeLinecap="round" />
      <path d="M2 4H68L35 64z" fill={M} />
      <path d="M9 7H61L35 55z" fill={A} />
      <path d="M15 10H55L35 47z" fill={P} />
      <path d="M22 13H48L35 38z" fill={U} />
      <path d="M28 16H42L35 29z" fill={C} />
      {linha('M7 8L35 59 63 8', C, 1.6, '2 2.4')}
      <path d="M19.5 14l3 5 3-5M44.5 14l3 5 3-5M32 40l3 5 3-5" fill="none" stroke={A} strokeWidth={1.8} />
    </>,
    [U, M, A],
  ],
  // Estrelas no alto, e a barra larga embaixo.
  manto: [
    <>
      {fundo(B)}
      <path d="M12 0h8v46h-8zM34 0h6v46h-6zM54 0h9v46h-9z" fill={J} opacity={0.38} />
      {vezes(4, (j) => vezes(j % 2 ? 3 : 4, (i) => estrela(i * 15 + (j % 2 ? 20 : 12.5), 12 + j * 9.5, 4, 4.2, 1.5, j % 2 ? C : A)))}
      <rect y={47} width={70} height={23} fill={A} />
      <path d="M0 49.5h70M0 64h70" stroke={P} strokeWidth={2} />
      {vezes(7, (i) => losango(i * 11 + 2, 56.8, 5, 5, P))}
      {vezes(7, (i) => losango(i * 11 + 2, 56.8, 2, 2, C))}
      {vezes(6, (i) => (
        <circle key={i} cx={i * 11 + 7.5} cy={56.8} r={1.5} fill={B} />
      ))}
    </>,
    [A, B, A, P],
  ],
  tapete: [
    <>
      {fundo(J)}
      <path d={`M5 12${vezes(10, () => `l3-6 3 6`).join('')}V5H5zM5 58${vezes(10, () => `l3 6 3-6`).join('')}V65H5z`} fill={A} />
      <rect x={5} y={14} width={60} height={42} fill={P} />
      <path d="M5 14h14L5 25zM65 14v11L51 14zM5 56V45l14 11zM65 56H51l14-11z" fill={B} />
      {losango(35, 35, 28, 20, J)}
      {losango(35, 35, 24, 17, A)}
      {losango(35, 35, 18.5, 13, U)}
      {losango(35, 35, 13, 9, C)}
      {losango(35, 35, 7, 5, P)}
      {[14.5, 55.5].map((x) => [losango(x, 35, 2.6, 2.6, C)])}
      {[21, 49].flatMap((x) => [20, 50].map((y) => losango(x, y, 2.6, 2.6, A)))}
      <path d="M35 14.5v3.5M35 52v3.5M31 16h8M31 54h8" stroke={C} strokeWidth={1.6} />
    </>,
    [L, A, P],
  ],
  // Armada à noite, com a porta aberta.
  tenda: [
    <>
      {fundo(J)}
      {[
        [12, 13, 3.6],
        [22, 22, 2.2],
        [57, 12, 3.2],
        [50, 23, 2],
        [11, 31, 2],
        [61, 28, 2.2],
      ].map(([x, y, r]) => estrela(x, y, 4, r, r * 0.38, r > 3 ? A : C))}
      <rect y={57} width={70} height={13} fill={M} />
      <path d="M35 11L63 59H7z" fill={A} />
      <path d="M35 11L17.5 59H7zM35 11L28 59H22.5zM35 11L63 59H52.5zM35 11L47.5 59H42z" fill={P} />
      <path d="M35 28L45 59H25z" fill={J} />
      <path d="M35 28C35 42 31 52 25 59L35 28zM35 28c0 14 4 24 10 31L35 28z" fill={C} />
      <path d={`M24 30${vezes(4, () => 'q2.75 5 5.5 0').join('')}L43 25H27z`} fill={C} />
      <circle cx={35} cy={10.5} r={2.8} fill={U} />
      <path d="M7 59l-4 5M63 59l4 5" stroke={L} strokeWidth={1.6} />
      {linha('M8 63.5h56', A, 1.8, '1.5 3')}
    </>,
    [P, A, J],
  ],
  // A árvore, os pássaros, o chão florido e a barra de contas em volta.
  tapecaria: [
    <>
      {fundo(A)}
      <path d={vezes(14, (i) => (i % 2 ? '' : `M${i * 5} 5h5v5h-5zM${i * 5} 60h5v5h-5zM5 ${i * 5}h5v5h-5zM60 ${i * 5}h5v5h-5z`)).join('')} fill={P} />
      <rect x={10} y={10} width={50} height={50} fill={B} />
      <path d="M11.5 11.5h47v47h-47z" fill="none" stroke={C} strokeWidth={1.2} strokeDasharray="2 1.6" />
      <rect x={13.5} y={13.5} width={43} height={43} fill={L} />
      <path d="M13.5 51q5-4 11 0t11 0 11 0 10-.5v6h-43z" fill={M} />
      <path d="M32.5 34h5c0 8 1 13 5 18h-15c4-5 5-10 5-18z" fill={P} />
      {[
        [35, 21],
        [26, 25.5],
        [44, 25.5],
        [30, 33],
        [40, 33],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={7.4} fill={M} />
      ))}
      {[
        [35, 18, A],
        [28, 22, U],
        [42.5, 22, U],
        [35, 26, U],
        [23, 28, A],
        [47, 28, A],
        [30, 31, A],
        [40.5, 31, A],
        [35, 34.5, U],
      ].map(([x, y, cor]) => (
        <circle key={`${x},${y}`} cx={Number(x)} cy={Number(y)} r={2} fill={String(cor)} />
      ))}
      {[1, -1].map((s) => (
        <g key={s} transform={`translate(35 0) scale(${s} 1)`}>
          <path d="M-21 42l4 1.5c1-3 5-3.5 6.5-1l3 .5-2.8 1.5c-.7 4-6 5.5-8.7 2z" fill={s > 0 ? B : U} />
          <path d="M-13.5 47v4" stroke={J} strokeWidth={1.2} />
          <path d="M-15.5 44.5c1.5 1.8 3 1.6 4-.2" stroke={C} strokeWidth={1.2} fill="none" />
        </g>
      ))}
      {[17, 25, 45, 53].map((x, i) => (
        <circle key={x} cx={x} cy={54} r={1.6} fill={i % 3 ? C : A} />
      ))}
    </>,
    [P, A, B, A, M],
  ],
}

/** O tecido de um nível, pelo id de src/nucleo/niveis.ts. `parte` menor que 1 mostra um que ainda vai ser ganho. */
export function PanoDoNivel({ id, ...resto }: { id: string; parte?: number; className?: string }) {
  const [desenho, franja] = PANOS[id] ?? PANOS[PANO_INICIAL]
  return (
    <Quadro franja={franja} {...resto}>
      {desenho}
    </Quadro>
  )
}
