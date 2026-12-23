'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { continuar, sair, useSala } from '@/dados/sala'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { useUmToque } from '../quem/toques'
import { useTelaAcesa } from '../useTelaAcesa'
import { Contagem } from './Contagem'
import { Entrada } from './Entrada'
import { Espera } from './Espera'
import { Fim } from './Fim'
import { daPassada } from './frases'
import { Moldura } from './Moldura'
import { Rodada } from './Rodada'
import css from './Sala.module.css'

/** As perguntas passam sem ninguém tocar: durante a partida, o celular não apaga a tela sozinho. */
function TelaAcesa() {
  useTelaAcesa()
  return null
}

/** Jogar com amigos pela internet. O servidor diz em que ponto a sala está, e a tela mostra. */
export function Sala() {
  const { pronta, lugar, sala, rede, convite, outra, saiuPor, envio, antes, config, guardou, passada, parada } = useSala()
  /** A partida em que a pessoa tocou em sair. A pergunta não volta sozinha na partida seguinte. */
  const [saindo, setSaindo] = useState<number>()
  const umToque = useUmToque()
  const router = useRouter()

  const deVez = () => {
    setSaindo(undefined)
    sair()
    router.push('/jogar')
  }
  const noMeio = Boolean(lugar && sala && !['espera', 'fim'].includes(sala.momento.fase))
  const tela = () => {
    if (!pronta)
      return (
        <Moldura cor="mate">
          <h1 className={css.titulo}>Jogar com amigos</h1>
        </Moldura>
      )
    if (!lugar) return <Entrada key={convite} convite={convite} saiuPor={saiuPor} outra={outra} />
    if (!sala)
      return (
        <Moldura cor="mate" rede={rede} aoSair={deVez}>
          <h1 className={css.titulo}>Voltando para a sala</h1>
        </Moldura>
      )
    const { fase, i } = sala.momento
    const comum = { sala, eu: lugar.id, rede, recado: passada && daPassada(passada) }
    const vale = config ?? sala.config
    switch (fase) {
      case 'espera':
        return <Espera {...comum} config={vale} aoSair={deVez} />
      case 'contagem':
        return <Contagem key={sala.partida} {...comum} aoSair={() => setSaindo(sala.partida)} />
      case 'fim':
        return <Fim key={sala.partida} {...comum} respostas={lugar.respostas} guardou={guardou} config={vale} aoSair={deVez} />
      default:
        return <Rodada key={`${sala.partida}/${i}`} {...comum} minha={lugar.respostas[i]} envio={envio} antes={antes} aoSair={() => setSaindo(sala.partida)} />
    }
  }
  return (
    <div {...umToque} className={css.palco} data-sem-avisos={noMeio || undefined}>
      {tela()}
      {noMeio && <TelaAcesa />}
      {noMeio && sala && saindo === sala.partida && (
        <Folha titulo="Sair da partida?" aoFechar={() => setSaindo(undefined)}>
          <p>Os outros continuam jogando. Os pontos que você já fez entram no seu nível quando a partida termina. Para isso, entre de novo com o código {sala.codigo}.</p>
          <div className={css.acoes}>
            <Botao cheio onClick={() => setSaindo(undefined)}>
              Continuar jogando
            </Botao>
            <Botao variante="contorno" cheio onClick={deVez}>
              Sair
            </Botao>
          </div>
        </Folha>
      )}
      {parada && lugar && (
        <Folha titulo="A sala está parada" aoFechar={continuar}>
          <p>Faz meia hora que nada muda por aqui, e este aparelho parou de acompanhar. O seu lugar continua guardado.</p>
          <div className={css.acoes}>
            <Botao cheio onClick={continuar}>
              Continuar na sala
            </Botao>
          </div>
        </Folha>
      )}
    </div>
  )
}
