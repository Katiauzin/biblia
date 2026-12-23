'use client'
import { useEffect, useRef, useState } from 'react'
import { comecar, type Estado, type Falha } from '@/dados/sala'
import { tocar as som } from '@/dados/som'
import { pontosDaSala } from '@/nucleo/naSala'
import { lugares, type Config, type Visao } from '@/nucleo/sala'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import { Ajustes } from './Ajustes'
import { Convidar } from './Convidar'
import css from './Fim.module.css'
import { comoAcabou, listar, POR_QUE } from './frases'
import { Moldura } from './Moldura'
import { Placar } from './Placar'

/** O fim: o placar de todos, outra partida e tudo o que caiu, para rever e ler. */
export function Fim({ sala, eu, respostas, guardou, rede, recado, config, aoSair }: { sala: Visao; eu: string; respostas: Record<number, string>; guardou: boolean; rede: Estado['rede']; recado?: string; config: Config; aoSair: () => void }) {
  const [indo, setIndo] = useState(false)
  const [falha, setFalha] = useState<Falha | null>(null)
  const alto = useRef<HTMLHeadingElement>(null)
  const endereco = useEnderecoDoTrecho()
  const linhas = sala.placar.filter((x) => sala.jogam.includes(x.id))
  const chegaram = sala.placar.filter((x) => !sala.jogam.includes(x.id) && !x.saiu)
  const primeiros = linhas.filter((x, i) => x.pontos > 0 && lugares(linhas)[i] === 1)
  const minha = linhas.find((x) => x.id === eu)
  const joguei = minha && Object.keys(respostas).length > 0
  const sozinha = sala.placar.filter((x) => !x.saiu).length < 2
  useEffect(() => {
    som('fim')
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])

  return (
    <Moldura cor="jenipapo" aoSair={aoSair} rede={rede} recado={recado}>
      <div className={css.fim}>
        <div className={css.alto}>
          {primeiros.length > 0 && (
            <div className={css.varal} aria-hidden="true">
              {primeiros.map((x) => (
                <PanoDoNivel key={x.id} id={x.pano} className={css.pano} />
              ))}
            </div>
          )}
          <h1 ref={alto} tabIndex={-1}>
            {comoAcabou(linhas, eu)}
          </h1>
          <p>
            {joguei
              ? `Você acertou ${minha.certas} de ${sala.total}. ${guardou ? `Esta partida somou ${pontosDaSala(minha.certas)} pontos ao seu nível.` : 'Este aparelho não deixou guardar os pontos desta partida.'}`
              : minha
                ? 'Você não respondeu nesta partida. Na próxima, conte com todos.'
                : 'Você chegou agora e entra na próxima partida.'}
          </p>
        </div>
        <div className={css.lado}>
          <Placar linhas={linhas} eu={eu} teto={Math.max(1, ...linhas.map((x) => x.pontos))} comLugar />
          {chegaram.length > 0 && minha && (
            <p className={css.recado}>
              {listar(chegaram.map((x) => x.nome))} {chegaram.length > 1 ? 'chegaram e entram' : 'chegou e entra'} na próxima.
            </p>
          )}
          <div className={css.acoes}>
            {falha && <p role="alert">{POR_QUE[falha]}</p>}
            {sozinha ? (
              <>
                <p className={css.recado}>Os outros já saíram. Convide alguém para jogar de novo.</p>
                <Convidar codigo={sala.codigo} />
              </>
            ) : (
              <>
                <Ajustes config={config} podeMudar={sala.dono === eu} />
                <Botao
                  variante="claro"
                  cheio
                  aria-disabled={indo || undefined}
                  onClick={async () => {
                    if (indo) return
                    setIndo(true)
                    setFalha(await comecar())
                    setIndo(false)
                  }}
                >
                  {indo ? 'Começando...' : 'Jogar de novo'}
                </Botao>
              </>
            )}
            <Botao variante="contorno" cheio onClick={aoSair}>
              Sair
            </Botao>
          </div>
        </div>
      </div>
      <section className={css.revisao}>
        <h2>O que caiu nesta partida</h2>
        <ol>
          {sala.revisao!.map((x, i) => {
            const [antes, depois] = x.texto?.split('____') ?? []
            const dei = respostas[i]
            // O aparelho lembra o toque, mas só o servidor sabe se a resposta chegou a tempo.
            const tarde = x.responderam && !x.responderam.includes(eu)
            return (
              <li key={i}>
                <p>{x.pergunta}</p>
                {x.texto && <p className={css.texto}>{depois === undefined ? `“${x.texto}”` : `${antes}${x.resposta}${depois}`}</p>}
                <p className={css.resposta}>
                  Resposta: <b>{x.resposta}</b>. {dei !== undefined && (tarde ? 'Sua resposta não chegou a tempo.' : dei === x.resposta ? 'Você acertou.' : `Você escolheu ${dei}.`)}
                </p>
                <p className={css.explicacao}>{x.explicacao}</p>
                <Botao variante="contorno" href={endereco(x.ref)} className={css.ler}>
                  Ler {nomeTrecho(lerTrecho(x.ref)!)}
                </Botao>
              </li>
            )
          })}
        </ol>
      </section>
    </Moldura>
  )
}
