import { Pano, Retalho, TRAMA } from '../jogar/Capa'
import css from '../jogar/Capa.module.css'

/** A capa de Guardar de cor: um versículo escrito a linha e o pano que sobe de cima dele. `larga` é a de duas colunas. */
export function Capa({ larga, className = '' }: { larga?: boolean; className?: string }) {
  const w = larga ? 342 : 166
  const x = larga ? 196 : 92
  const pano = `M${x} 3H${w - 8}V84H${x + 30}z`
  return (
    <svg viewBox={`0 0 ${w} 100`} preserveAspectRatio="xMidYMin slice" className={`${css.capa} ${css.franja} ${className}`} aria-hidden="true" focusable="false">
      <Pano cor="var(--mate)" />
      <Retalho x={14} y={9} w={w - 28} h={68} cor="var(--claro)">
        <path d={`M14 18H${w - 44}M14 34H${w - 60}M14 50H${w - 52}`} className={css.alinhavo} stroke="var(--jenipapo)" />
      </Retalho>
      <path d={pano} transform="translate(-1 3)" className={css.sombra} />
      <path d={pano} fill="var(--pau)" />
      {/* a beirada virada mostra o avesso */}
      <path d={`M${x} 3l-24 12 28 66 26 3z`} fill="var(--urucum)" />
      <path d={`M${x} 3l-24 12 28 66 26 3z${pano}`} fill={TRAMA} />
      <path d={`M${x} 3L${x + 30} 84`} className={css.linha} stroke="var(--jenipapo)" strokeOpacity={0.35} />
      <path d={`M${x + 9} 8L${x + 36} 79H${w - 13}V8z`} className={css.ponto} stroke="var(--claro)" />
      <image href="/pano/dobras.png" x={-70} width={410} height={100} opacity={0.75} preserveAspectRatio="none" />
    </svg>
  )
}
