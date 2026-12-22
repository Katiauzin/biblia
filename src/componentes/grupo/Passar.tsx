'use client'
import { useEffect, useRef, type CSSProperties } from 'react'
import { vezAtual, type Partida } from '@/nucleo/grupo'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { PONTOS } from '@/nucleo/quiz'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { CORES, emPontos, Pano, vezDe } from './equipe'
import css from './Passar.module.css'
import { Topo } from './Topo'

export const nomeDaRodada = (p: Partida) => {
  const { rodada, extra } = vezAtual(p)
  return extra ? `Pergunta extra ${rodada - p.rodadas + 1}` : `Rodada ${rodada + 1} de ${p.rodadas}`
}

/** A tela para passar o aparelho. A pergunta e o relógio só começam quando a equipe diz que está pronta. */
export function Passar({ partida, aoSair, aoSeguir }: { partida: Partida; aoSair: () => void; aoSeguir: () => void }) {
  const { equipe, extra, questao } = vezAtual(partida)
  const { nivel } = questao.pergunta
  const nome = partida.equipes[equipe]
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  const s = Math.ceil(partida.resta / 1000)
  return (
    <Campo cor={CORES[equipe].cor} largura={1200}>
      <Topo aoSair={aoSair}>{nomeDaRodada(partida)}</Topo>
      <div className={css.bandeira}>
        <Pano equipe={equipe} grande />
      </div>
      <div className={css.dentro}>
        <h1 ref={alto} tabIndex={-1} style={{ '--t': nome.length, '--l': Math.max(...nome.split(' ').map((x) => x.length), nome.length / 2.2) } as CSSProperties}>
          <small>{vezDe(nome)}</small> {nome}
        </h1>
        <p>
          {extra ? 'Vale o desempate.' : `Pergunta de nível ${NOME_DO_NIVEL[nivel].toLowerCase()}, vale ${emPontos(PONTOS[nivel])}.`}
          {partida.relogio > 0 && ` Vocês têm ${s} ${s === 1 ? 'segundo' : 'segundos'} para responder.`}
        </p>
        <Botao cheio className={css.pronto} onClick={aoSeguir}>
          Estamos prontos
        </Botao>
      </div>
    </Campo>
  )
}
