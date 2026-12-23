import type { ReactNode } from 'react'
import { BotaoIcone } from '../Botao'
import css from './Barra.module.css'

export type Passo = 'certa' | 'errada' | 'agora' | 'falta'
const COMO: Record<Passo, string> = { certa: css.certa, errada: css.errada, agora: css.agora, falta: '' }

/** O alto do jogo: sair, quanto já andou e os pontos (ou o relógio). A errada é tracejada: a cor nunca fala sozinha. */
export function Barra({ sair = '/jogar', rotulo = 'Sair do jogo', aoSair, passos, titulo, children }: { sair?: string; rotulo?: string; aoSair?: () => void; passos?: Passo[]; titulo?: string; children?: ReactNode }) {
  const feitos = passos?.filter((p) => p === 'certa' || p === 'errada').length ?? 0
  return (
    <div className={css.barra}>
      <BotaoIcone rotulo={rotulo} nome="fecha" href={sair} onClick={aoSair} />
      {passos ? (
        <div className={css.passos} role="img" aria-label={`${feitos} de ${passos.length} respondidas`}>
          {passos.map((p, i) => (
            <i key={i} className={COMO[p]} />
          ))}
        </div>
      ) : (
        <span className={css.titulo}>{titulo}</span>
      )}
      <span className={css.lado}>{children}</span>
    </div>
  )
}
