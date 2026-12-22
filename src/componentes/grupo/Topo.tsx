import type { ReactNode } from 'react'
import { BotaoIcone } from '../Botao'
import { Pano } from './equipe'
import css from './Topo.module.css'

/** O alto da tela: sair, de quem é a vez e, ao lado, o relógio ou a rodada. Durante a partida, sair pede confirmação. */
export function Topo({ equipe, nome, aoSair, children }: { equipe?: number; nome?: string; aoSair?: () => void; children?: ReactNode }) {
  return (
    <div className={css.topo}>
      {aoSair ? <BotaoIcone rotulo="Sair do jogo" nome="fecha" onClick={aoSair} /> : <BotaoIcone rotulo="Sair do jogo" nome="fecha" href="/jogar" />}
      {equipe !== undefined && <Pano equipe={equipe} className={css.pano} />}
      <span className={css.nome}>{nome}</span>
      <span className={css.lado}>{children}</span>
    </div>
  )
}
