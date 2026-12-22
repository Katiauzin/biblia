'use client'
import { useEffect, useRef } from 'react'
import { EXTRAS, naFrente, vezAtual, type Partida } from '@/nucleo/grupo'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { Colunas } from './Colunas'
import { daEquipe, listar, maiuscula } from './equipe'
import css from './Placar.module.css'
import { Topo } from './Topo'

/** Até duas equipes aparecem pelo nome. Com mais, a frase fica comprida, e os nomes estão logo embaixo. */
const quem = (nomes: string[]) => (nomes.length > 2 ? `${nomes.length} equipes` : listar(nomes))

/** "A equipe Anil está na frente." */
function quemLidera(p: Partida) {
  const nomes = naFrente(p).map((e) => p.equipes[e])
  if (nomes.length === 1) return `${maiuscula(daEquipe(nomes[0]))} está na frente.`
  return nomes.length === p.equipes.length ? 'Tudo empatado.' : `${quem(nomes)} estão na frente, com os mesmos pontos.`
}

/** O placar depois de cada rodada. Com empate em primeiro no fim, chama para o desempate. */
export function Placar({ partida, aoSair, aoSeguir }: { partida: Partida; aoSair: () => void; aoSeguir: () => void }) {
  const { rodada, extra } = vezAtual(partida)
  const feitas = rodada + 1
  const desempate = feitas >= partida.rodadas
  const restam = partida.rodadas + EXTRAS - feitas
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  return (
    <Campo cor="jenipapo" largura={1200}>
      <Topo aoSair={aoSair}>{desempate ? 'Desempate' : `Rodada ${feitas} de ${partida.rodadas}`}</Topo>
      <div className={`${css.texto} ${css.comLado}`}>
        <h1 ref={alto} tabIndex={-1}>
          {extra ? 'Ainda empatado' : desempate ? 'Empate em primeiro lugar' : `Placar da rodada ${feitas}`}
        </h1>
        <p>
          {desempate
            ? `${quem(naFrente(partida).map((e) => partida.equipes[e]))} respondem ${restam === 1 ? 'a última pergunta extra' : extra ? 'outra pergunta extra' : 'a uma pergunta extra'}. Quem acertar segue na disputa.`
            : quemLidera(partida)}
        </p>
      </div>
      <Colunas partida={partida} modo="rodada" />
      <div className={`${css.acao} ${css.aoLado}`}>
        <Botao variante="claro" cheio onClick={aoSeguir}>
          {extra ? 'Próxima pergunta extra' : desempate ? 'Começar o desempate' : `Começar a rodada ${feitas + 1}`}
        </Botao>
      </div>
    </Campo>
  )
}
