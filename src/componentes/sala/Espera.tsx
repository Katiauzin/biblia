'use client'
import { useEffect, useRef, useState } from 'react'
import { comecar, type Estado, type Falha } from '@/dados/sala'
import { MAX_PESSOAS, type Config, type Visao } from '@/nucleo/sala'
import { Botao } from '../Botao'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import { Ajustes } from './Ajustes'
import { Codigo } from './Codigo'
import { Convidar } from './Convidar'
import css from './Espera.module.css'
import { listar, POR_QUE } from './frases'
import { Moldura } from './Moldura'

/** Quem entrou e quem saiu desde a última vez, em uma frase, para o leitor de tela. */
function useChegadas(nomes: string[]) {
  const [frase, setFrase] = useState('')
  const antes = useRef(nomes)
  const chave = nomes.join('\n')
  useEffect(() => {
    const agora = chave.split('\n')
    const novos = agora.filter((n) => !antes.current.includes(n))
    const foram = antes.current.filter((n) => !agora.includes(n))
    antes.current = agora
    const diz = (l: string[], um: string, varios: string) => (l.length ? `${listar(l)} ${l.length > 1 ? varios : um}. ` : '')
    if (novos.length || foram.length) setFrase((diz(novos, 'entrou na sala', 'entraram na sala') + diz(foram, 'saiu da sala', 'saíram da sala')).trim())
  }, [chave])
  return frase
}

/** Antes da partida: o código para chamar os outros, quem já chegou e o botão de começar. Para quem não cuida da sala ele vem mais discreto: serve quando a outra pessoa guardou o celular. */
export function Espera({ sala, eu, rede, config, aoSair }: { sala: Visao; eu: string; rede: Estado['rede']; config: Config; aoSair: () => void }) {
  const [indo, setIndo] = useState(false)
  const [falha, setFalha] = useState<Falha | null>(null)
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  const gente = sala.placar.filter((x) => !x.saiu)
  const cuido = sala.dono === eu
  const dono = gente.find((x) => x.id === sala.dono)?.nome
  const criou = sala.criou ?? sala.dono
  const sozinha = gente.length < 2
  const chegadas = useChegadas(gente.map((x) => x.nome))

  return (
    <Moldura cor="mate" aoSair={aoSair} rede={rede} lado={`${gente.length} de ${MAX_PESSOAS}`} largura={9999}>
      <div className={css.espera}>
        <div className={css.miolo}>
          <section className={css.chamar}>
            <h1 ref={alto} tabIndex={-1}>
              {cuido ? 'Chame os amigos' : dono ? `Esperando ${dono} começar` : 'Esperando a partida começar'}
            </h1>
            <p>{cuido ? 'Mande o convite ou dite este código. Cada um joga no próprio celular.' : `${dono ? `${dono} ${criou === sala.dono ? 'criou a sala' : 'está cuidando da sala'}. ` : ''}Para chamar mais gente, dite este código.`}</p>
            <Codigo codigo={sala.codigo} />
            <Convidar codigo={sala.codigo} />
          </section>
          <section className={css.sala}>
            <h2>{sozinha ? 'Só você chegou' : 'Já chegaram'}</h2>
            <ul className={css.gente}>
              {gente.map((x) => (
                <li key={x.id}>
                  <PanoDoNivel id={x.pano} className={css.pano} />
                  <b>{x.nome}</b>
                  {x.id === eu ? <small>Você</small> : x.id === criou && <small>Criou a sala</small>}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className={css.rodape}>
          <div>
            <Ajustes config={config} podeMudar={cuido} />
            <Botao
              variante={cuido ? 'principal' : 'contorno'}
              cheio
              disabled={sozinha}
              aria-disabled={indo || undefined}
              onClick={async () => {
                if (indo) return
                setIndo(true)
                setFalha(await comecar())
                setIndo(false)
              }}
            >
              {indo ? 'Começando...' : cuido ? 'Começar' : 'Começar sem esperar'}
            </Botao>
            <p className={css.recado} role={falha ? 'alert' : undefined}>
              {falha ? POR_QUE[falha] : sozinha ? 'Falta chegar mais alguém.' : ''}
            </p>
          </div>
        </div>
      </div>
      <p className="so" role="status">
        {chegadas}
      </p>
    </Moldura>
  )
}
