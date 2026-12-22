import type { ReactNode } from 'react'
import type { Jogo } from '@/nucleo/guardados'
import css from './Capa.module.css'

const A = 'var(--acafrao)'
const U = 'var(--urucum)'
const P = 'var(--pau)'
const B = 'var(--anil)'
const M = 'var(--mate)'
const J = 'var(--jenipapo)'
const L = 'var(--algodao)'
const C = 'var(--claro)'
/** Panos claros levam linha escura. */
const linha = (cor: string) => (cor === C || cor === L || cor === A ? J : C)

const TRAMA = 'url(#trama-da-capa)'
/** A trama das capas, uma vez por tela. Dentro de um retalho torto, ela entorta junto. */
export const TramaDaCapa = () => (
  <svg width={0} height={0} className={css.trama} aria-hidden="true" focusable="false">
    <pattern id="trama-da-capa" width={50} height={50} patternUnits="userSpaceOnUse">
      <image href="/pano/trama.png" width={50} height={50} />
    </pattern>
  </svg>
)

/** Um retalho costurado: a sombra embaixo, o pano e o pesponto na beirada. */
function Retalho({ x, y, w, h, cor, gira = 0, children }: { x: number; y: number; w: number; h: number; cor: string; gira?: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${gira} ${w / 2} ${h / 2})`}>
      <rect x={0.6} y={1.6} width={w + 0.8} height={h + 0.8} rx={1.5} className={css.sombra} />
      <rect width={w} height={h} rx={1} fill={cor} />
      <rect width={w} height={h} rx={1} fill={TRAMA} />
      <rect x={2.6} y={2.6} width={w - 5.2} height={h - 5.2} className={css.ponto} stroke={linha(cor)} />
      {children}
    </g>
  )
}
const Pano = ({ cor, children }: { cor: string; children?: ReactNode }) => (
  <>
    <rect width={342} height={100} fill={cor} />
    {children}
    <rect width={342} height={100} fill={TRAMA} />
  </>
)

const LETRAS = ['TMERPAB', 'SALMOCU', 'OIVNEDL', 'RUFGAHJ']
const BUSTO = 'M83 16c-13 0-20 9-20 20 0 9 4 15 10 19v4c-16 4-28 12-30 29h80c-2-17-14-25-30-29v-4c6-4 10-10 10-19 0-11-7-20-20-20z'

/** Cada capa mostra a regra do jogo em retalhos costurados. */
const DESENHOS: Record<Jogo, ReactNode> = {
  // Alternativas, e a certa.
  quiz: (
    <>
      <Pano cor={P} />
      <Retalho x={14} y={9} w={112} h={20} cor={C} />
      <Retalho x={14} y={34} w={138} h={20} cor={A}>
        <path d="M120 10l4.5 4.5 8-9" className={css.bordado} stroke={J} />
      </Retalho>
      <Retalho x={14} y={59} w={92} h={20} cor={C} />
    </>
  ),
  quem: (
    <>
      <Pano cor={A}>
        {[14, 62].map((y) => (
          <rect key={y} y={y} width={166} height={10} fill={U} />
        ))}
      </Pano>
      <path d={BUSTO} transform="translate(1 2)" className={css.sombra} />
      <path d={BUSTO} fill={J} />
      <path d={BUSTO} fill={TRAMA} />
      <path d="M76 31c0-9 14-9 14 0 0 6-7 5-7 11M83 48v1" className={css.bordado} stroke={A} />
    </>
  ),
  // A palavra que falta, e o retalho que cabe no lugar.
  lacuna: (
    <>
      <Pano cor={A} />
      <Retalho x={12} y={12} w={44} h={24} cor={C} />
      <Retalho x={62} y={12} w={90} h={24} cor={C} />
      <Retalho x={12} y={48} w={34} h={24} cor={C} />
      <rect x={53} y={49} width={56} height={22} className={css.vazio} />
      <Retalho x={60} y={43} w={56} h={24} cor={P} gira={-9} />
      <Retalho x={120} y={48} w={32} h={24} cor={C} />
    </>
  ),
  linha: (
    <>
      <Pano cor={L} />
      <path d="M0 44H166" className={css.fio} />
      {[A, P, B, U].map((cor, i) => (
        <g key={cor}>
          <Retalho x={10 + i * 38} y={i % 2 ? 53 : 10} w={32} h={25} cor={cor} />
          <circle cx={26 + i * 38} cy={44} r={4.5} fill={J} />
          <circle cx={26 + i * 38} cy={44} r={1.6} fill={L} />
        </g>
      ))}
    </>
  ),
  embaralhado: (
    <>
      <Pano cor={J} />
      <Retalho x={8} y={14} w={44} h={24} cor={C} gira={-11} />
      <Retalho x={60} y={9} w={36} h={24} cor={A} gira={9} />
      <Retalho x={106} y={15} w={50} h={24} cor={C} gira={-6} />
      <Retalho x={14} y={51} w={38} h={24} cor={U} gira={8} />
      <Retalho x={62} y={47} w={52} h={24} cor={C} gira={-7} />
      <Retalho x={122} y={50} w={32} h={24} cor={A} gira={13} />
    </>
  ),
  // Lombadas na estante.
  livros: (
    <>
      <Pano cor={M} />
      {(
        [
          [10, 17, 62, P],
          [28, 12, 54, A],
          [41, 21, 66, C],
          [63, 13, 58, U],
          [77, 18, 64, B],
          [96, 12, 52, C],
          [109, 16, 60, P],
        ] as const
      ).map(([x, w, h, cor]) => (
        <Retalho key={x} x={x} y={80 - h} w={w} h={h} cor={cor} />
      ))}
      <Retalho x={133} y={20} w={14} h={59} cor={A} gira={-14} />
      <path d="M0 82H166" className={css.fio} />
    </>
  ),
  // Um par já virado.
  memoria: (
    <>
      <Pano cor={U} />
      {Array.from({ length: 6 }, (_, i) => {
        const virada = i === 0 || i === 4
        return (
          <Retalho key={i} x={14 + (i % 3) * 48} y={8 + Math.floor(i / 3) * 39} w={42} h={34} cor={virada ? C : J}>
            {virada && <path d="M21 26C10 19 11 9 16.5 9c3 0 4.5 3 4.5 3s1.5-3 4.5-3C31 9 32 19 21 26z" fill={P} />}
          </Retalho>
        )
      })}
    </>
  ),
  caca: (
    <>
      <Pano cor={C} />
      <Retalho x={3.5} y={25} w={113} h={21} cor={P} />
      {LETRAS.flatMap((l, y) =>
        [...l].map((letra, x) => (
          <text key={`${x},${y}`} x={16 + x * 22.3} y={20.5 + y * 20.4} className={css.letra} fill={y === 1 && x < 5 ? C : J}>
            {letra}
          </text>
        )),
      )}
    </>
  ),
}

/** Uma bandeira para cada equipe, no varal. */
const BANDEIRAS = [
  [22, 78, A],
  [100, 60, U],
  [178, 70, L],
  [256, 52, M],
] as const

export const Capa = ({ de }: { de: Jogo | 'grupo' }) =>
  de === 'grupo' ? (
    <svg viewBox="0 0 342 90" className={css.capa} aria-hidden="true" focusable="false">
      {BANDEIRAS.map(([x, h, cor], i) => {
        const pano = `M${x} 8h64v${h}l-32 -13l-32 13z`
        return (
          <g key={x}>
            <path d={pano} fill={cor} />
            <path d={pano} fill={TRAMA} />
            <path d={`M${x + 4} 14v${h - 13}l28 -11l28 11v-${h - 13}`} className={css.ponto} stroke={linha(cor)} />
            <text x={x + 32} y={40} className={css.numero} fill={linha(cor)}>
              {i + 1}
            </text>
          </g>
        )
      })}
      {/* Em tela larga, o varal passa também por cima do nome. */}
      <path d="M-9 8H3000" className={css.fio} style={{ stroke: C }} />
    </svg>
  ) : (
    <svg viewBox="0 0 166 100" preserveAspectRatio="xMidYMin slice" className={`${css.capa} ${css.franja}`} aria-hidden="true" focusable="false">
      {DESENHOS[de]}
      <image href="/pano/dobras.png" x={-Object.keys(DESENHOS).indexOf(de) * 31} width={390} height={100} opacity={0.75} preserveAspectRatio="none" />
    </svg>
  )
