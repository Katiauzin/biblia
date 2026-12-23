import type { ReactNode } from 'react'
import { Barra } from '../jogo/Barra'
import { Campo, type CorDoCampo } from '../jogo/Campo'
import css from './rever.module.css'

/** A abertura, o fim e o "nada para hoje". */
export const Tela = ({ children, cor = 'pau' }: { children: ReactNode; cor?: CorDoCampo }) => (
  <div className={css.tela}>
    <Campo cor={cor}>
      <Barra sair="/" rotulo="Voltar ao Início" titulo="Para rever hoje" />
      {children}
    </Campo>
  </div>
)
