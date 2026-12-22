import { useEffect, useRef } from 'react'
import { vezAtual, type Partida } from '@/nucleo/grupo'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { Colunas } from './Colunas'
import { daEquipe, maiuscula, vezDe } from './equipe'
import css from './Placar.module.css'
import { nomeDaRodada } from './Passar'
import { Topo } from './Topo'

/** Quem abre o Modo grupo com uma partida pela metade escolhe o que fazer com ela. */
export function Continuar({ partida, aoContinuar, aoTrocar }: { partida: Partida; aoContinuar: () => void; aoTrocar: () => void }) {
  const nome = partida.equipes[vezAtual(partida).equipe]
  const falta = partida.etapa === 'passar' || partida.etapa === 'pergunta'
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  return (
    <Campo cor="jenipapo" largura={1200}>
      <Topo />
      <div className={css.texto}>
        <h1 ref={alto} tabIndex={-1}>
          Há uma partida em andamento
        </h1>
        <p>
          {nomeDaRodada(partida)}. {falta ? `${vezDe(nome)} ${nome}` : `${maiuscula(daEquipe(nome))} acabou de responder`}.
        </p>
      </div>
      <Colunas partida={partida} modo="parado" />
      <div className={css.acao}>
        <Botao variante="claro" cheio onClick={aoContinuar}>
          Continuar a partida
        </Botao>
        <Botao variante="contorno" cheio onClick={aoTrocar}>
          Começar outra
        </Botao>
      </div>
    </Campo>
  )
}
