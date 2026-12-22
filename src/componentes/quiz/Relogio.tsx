import { TEMPO } from '@/nucleo/quiz'
import { Icone } from '../Icone'
import { emMinutos } from '../jogo/useRelogio'
import css from './Relogio.module.css'

/** O relógio, no alto do jogo. O leitor de tela só ouve o aviso em 30 e em 10 segundos. */
export function Relogio({ resta, parado }: { resta: number; parado: boolean }) {
  const s = Math.ceil(resta / 1000)
  return (
    <>
      <span className={css.relogio} role="timer" data-pouco={s <= 10}>
        {parado && resta > 0 && <Icone nome="pausa" tamanho={18} traco={3} />}
        {parado && resta > 0 && <span className="so">Relógio parado em </span>}
        {emMinutos(resta)}
      </span>
      <span className="so" role="status">
        {s > 30 || !s ? '' : s > 10 ? 'Faltam 30 segundos' : 'Faltam 10 segundos'}
      </span>
    </>
  )
}

const FIOS = 45
/** O tempo que resta em fios: um sai a cada 2 segundos. */
export const FiosDoTempo = ({ resta }: { resta: number }) => (
  <div className={css.fios} aria-hidden="true">
    {Array.from({ length: FIOS }, (_, i) => (
      <i key={i} data-foi={resta <= (i * TEMPO * 1000) / FIOS || undefined} />
    ))}
  </div>
)
