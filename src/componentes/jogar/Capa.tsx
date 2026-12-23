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

export const TRAMA = 'url(#trama-da-capa)'
/** A trama das capas, uma vez por tela. Dentro de um retalho torto, ela entorta junto. */
export const TramaDaCapa = () => (
  <svg width={0} height={0} className={css.trama} aria-hidden="true" focusable="false">
    <pattern id="trama-da-capa" width={50} height={50} patternUnits="userSpaceOnUse">
      <image href="/pano/trama.png" width={50} height={50} />
    </pattern>
  </svg>
)

/** Um retalho costurado: a sombra embaixo, o pano e o pesponto na beirada. */
export function Retalho({ x, y, w, h, cor, gira = 0, children }: { x: number; y: number; w: number; h: number; cor: string; gira?: number; children?: ReactNode }) {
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
export const Pano = ({ cor, children }: { cor: string; children?: ReactNode }) => (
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
  // Duas tentativas: no lugar certo, a letra fica costurada; fora do lugar, só alinhavada; a que não está na palavra deixa um vão.
  palavra: (
    <>
      <Pano cor={U} />
      {[...'SOLTA', ...'SALMO'].map((letra, i) => {
        const [x, y] = [14 + (i % 5) * 28.5, i < 5 ? 9 : 46]
        const como = i < 5 ? ['certa', 'perto', 'certa', 'fora', 'perto'][i] : 'certa'
        const cor = como === 'perto' ? P : A
        return (
          <g key={i}>
            {como === 'fora' ? <rect x={x + 1} y={y + 1} width={22} height={28} className={css.vazio} /> : <Retalho x={x} y={y} w={24} h={30} cor={cor} gira={como === 'perto' ? (i === 1 ? -8 : 7) : 0} />}
            <text x={x + 12} y={y + 22} className={css.numero} fill={como === 'fora' ? J : linha(cor)}>
              {letra}
            </text>
          </g>
        )
      })}
    </>
  ),
  // Dois lados, um certo e um não.
  vf: (
    <>
      <Pano cor={L} />
      <Retalho x={14} y={13} w={64} h={60} cor={M} gira={-3}>
        <path d="M19 31l10 10 17-20" className={css.bordado} stroke={C} />
      </Retalho>
      <Retalho x={89} y={13} w={64} h={60} cor={U} gira={4}>
        <path d="M21 20l22 20M43 20l-22 20" className={css.bordado} stroke={J} />
      </Retalho>
    </>
  ),
  // Uma fala e os três que podem ter dito.
  disse: (
    <>
      <Pano cor={U} />
      <path d="M72 38l9 15 9-15z" fill={C} />
      <Retalho x={14} y={8} w={138} h={33} cor={C}>
        <text x={20} y={36} className={css.aspas} fill={P}>
          “
        </text>
        <path d="M38 12H122M38 21.5H94" className={css.alinhavo} stroke={J} />
      </Retalho>
      {(
        [
          [20, B, C],
          [64, A, J],
          [108, M, C],
        ] as const
      ).map(([x, cor, gente]) => (
        <Retalho key={x} x={x} y={x === 64 ? 53 : 51} w={38} h={30} cor={cor} gira={x === 64 ? 0 : (64 - x) / 14}>
          <path d="M19 6.5a5 5 0 0 1 2.4 9.4v1.3q6.6 1.3 7.2 7.3H9.4q.6-6 7.2-7.3v-1.3A5 5 0 0 1 19 6.5z" fill={gente} />
        </Retalho>
      ))}
    </>
  ),
  // Quatro que combinam já viraram uma faixa. Os outros ainda estão misturados.
  grupos: (
    <>
      <Pano cor={B} />
      <Retalho x={12} y={8} w={142} h={17} cor={A}>
        <path d="M35.5 1v15M71 1v15M106.5 1v15" className={css.ponto} stroke={J} />
      </Retalho>
      {[C, U, P, C, P, C, U, U, U, P, C, P].map((cor, i) => (
        <Retalho key={i} x={12 + (i % 4) * 36.7} y={31 + Math.floor(i / 4) * 18.5} w={32} h={14} cor={cor} gira={[-5, 4, -3, 6][(i * 3 + Math.floor(i / 4)) % 4]} />
      ))}
    </>
  ),
  // Duas palavras que se cruzam.
  cruzada: (
    <>
      <Pano cor={P} />
      {(
        [
          ...[...'TRIGO'].map((letra, i) => [14 + i * 28, 32, letra] as const),
          [70, 6, 'R'],
          [70, 58, 'O'],
        ] as const
      ).map(([x, y, letra]) => (
        <g key={`${x},${y}`}>
          <Retalho x={x} y={y} w={25.5} h={23} cor={x === 70 && y === 32 ? A : C} />
          <text x={x + 12.7} y={y + 17} className={css.letra} fill={J}>
            {letra}
          </text>
        </g>
      ))}
    </>
  ),
}

/** Um celular em cada mão: a pergunta é a mesma e cada um responde no seu. */
const Celular = ({ x, y, gira, cor, qual }: { x: number; y: number; gira: number; cor: string; qual: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${gira} 20 33)`}>
    <rect x={0.8} y={2} width={41} height={67} rx={7} className={css.sombra} />
    <rect width={40} height={66} rx={7} fill={J} />
    <rect x={5} y={9} width={30} height={48} rx={1.5} fill={C} />
    <path d="M9 15H31M9 20H23" stroke={J} strokeWidth={2.2} />
    {[0, 1, 2].map((i) => (
      <rect key={i} x={9} y={26 + i * 9.5} width={22} height={7} rx={1} fill={i === qual ? cor : L} />
    ))}
    <rect width={40} height={66} rx={7} fill={TRAMA} />
    <path d="M17 4.8H23" stroke={C} strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
  </g>
)
const CELULARES = [
  [19, 13, -6, P, 1],
  [107, 11, 5, B, 1],
  [195, 14, -4, U, 0],
  [283, 11, 6, M, 1],
] as const
const sala = (quantos: number) => (
  <>
    <Pano cor={L} />
    {/* um fio só passa por todos e segue para quem ainda vai entrar */}
    <path d={`M-4 58${Array.from({ length: quantos }, (_, i) => `C${10 + i * 88} 12 ${64 + i * 88} 104 ${84 + i * 88} 58`).join('')}`} className={css.linha} stroke={P} />
    {CELULARES.slice(0, quantos).map(([x, y, gira, cor, qual]) => (
      <Celular key={x} x={x} y={y} gira={gira} cor={cor} qual={qual} />
    ))}
  </>
)

/** Uma bandeira para cada equipe, no varal. */
const BANDEIRAS = [
  [9, 70, A],
  [97, 58, U],
  [185, 66, C],
  [273, 54, M],
] as const
const grupo = (quantas: number) => (
  <>
    <Pano cor={B} />
    {BANDEIRAS.slice(0, quantas).map(([x, h, cor], i) => {
      const pano = `M${x} 9h60v${h}l-30 -12l-30 12z`
      return (
        <g key={x}>
          <path d={pano} transform="translate(1 2)" className={css.sombra} />
          <path d={pano} fill={cor} />
          <path d={pano} fill={TRAMA} />
          <path d={`M${x + 4} 14v${h - 11}l26 -10.4l26 10.4v-${h - 11}`} className={css.ponto} stroke={linha(cor)} />
          <text x={x + 30} y={41} className={css.numero} fill={linha(cor)}>
            {i + 1}
          </text>
        </g>
      )
    })}
    <path d="M0 9H342" className={css.fio} style={{ stroke: C }} />
  </>
)

export type DaCapa = Jogo | 'grupo' | 'sala'
/** Os desenhos de um cartão que ocupa duas colunas: a mesma cena, com mais gente e mais palavras. */
const LARGOS: Partial<Record<DaCapa, ReactNode>> = {
  sala: sala(4),
  grupo: grupo(4),
  linha: (
    <>
      <Pano cor={L} />
      <path d="M0 44H342" className={css.fio} />
      {[A, P, B, U, M, J, A, P].map((cor, i) => (
        <g key={i}>
          <Retalho x={14 + i * 40.3} y={i % 2 ? 53 : 10} w={32} h={25} cor={cor} />
          <circle cx={30 + i * 40.3} cy={44} r={4.5} fill={J} />
          <circle cx={30 + i * 40.3} cy={44} r={1.6} fill={L} />
        </g>
      ))}
    </>
  ),
  lacuna: (
    <>
      <Pano cor={A} />
      {(
        [
          [12, 12, 44],
          [62, 12, 90],
          [158, 12, 58],
          [222, 12, 34],
          [262, 12, 68],
          [12, 48, 72],
          [90, 48, 34],
          [204, 48, 48],
          [258, 48, 72],
        ] as const
      ).map(([x, y, w]) => (
        <Retalho key={`${x},${y}`} x={x} y={y} w={w} h={24} cor={C} />
      ))}
      <rect x={131} y={49} width={66} height={22} className={css.vazio} />
      <Retalho x={138} y={42} w={66} h={24} cor={P} gira={-8} />
    </>
  ),
  embaralhado: (
    <>
      <Pano cor={J} />
      {(
        [
          [10, 14, 44, C, -11],
          [62, 9, 36, A, 9],
          [106, 15, 54, C, -6],
          [170, 10, 40, U, 7],
          [218, 14, 60, C, -5],
          [288, 10, 40, A, 10],
          [16, 51, 38, U, 8],
          [64, 47, 56, C, -7],
          [130, 51, 36, A, 13],
          [176, 47, 62, C, 5],
          [248, 50, 34, U, -10],
          [290, 48, 40, C, 7],
        ] as const
      ).map(([x, y, w, cor, gira]) => (
        <Retalho key={`${x},${y}`} x={x} y={y} w={w} h={24} cor={cor} gira={gira} />
      ))}
    </>
  ),
}

/** A capa de um cartão. `larga` é a de duas colunas, com a mesma altura. */
export function Capa({ de, larga, className = '' }: { de: DaCapa; larga?: boolean; className?: string }) {
  const w = larga ? 342 : 166
  return (
    <svg viewBox={`0 0 ${w} 100`} preserveAspectRatio="xMidYMin slice" className={`${css.capa} ${css.franja} ${className}`} aria-hidden="true" focusable="false">
      {(larga && LARGOS[de]) || (de === 'sala' ? sala(2) : de === 'grupo' ? grupo(2) : DESENHOS[de])}
      {/* As dobras mudam de lugar de uma capa para a outra. */}
      <image href="/pano/dobras.png" x={-(Math.max(0, Object.keys(DESENHOS).indexOf(de)) * 31) % (390 - w)} width={390} height={100} opacity={0.75} preserveAspectRatio="none" />
    </svg>
  )
}
