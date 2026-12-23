'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { lugares, pontosDaResposta, type Linha } from '@/nucleo/sala'
import { Icone } from '../Icone'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import { emPontos } from './frases'
import css from './Placar.module.css'

const calmo = () => document.documentElement.dataset.calmo === 'true'
/** O que dá para fazer em uma partida inteira: a faixa cheia. */
export const tetoDaPartida = (perguntas: number, segundos: number) => perguntas * pontosDaResposta(0, segundos)
/** Tempo para a pessoa ver onde estava antes de o placar andar. */
const PARADO = 650

/**
 * O placar: a faixa de cada pessoa cresce com os pontos. Com `antes`, começa como estava e anda até como ficou, com quem
 * passou na frente trocando de lugar à vista.
 */
export function Placar({ linhas, eu, teto, antes, certos, comLugar }: { linhas: readonly Linha[]; eu: string; teto: number; antes?: Record<string, number>; certos?: readonly string[]; comLugar?: boolean }) {
  const [andou, setAndou] = useState(!antes)
  const lista = useRef<HTMLOListElement>(null)
  const tinham = useRef(new Map<string, number>())
  const topos = () => [...lista.current!.children].map((e) => [(e as HTMLElement).dataset.id!, (e as HTMLElement).offsetTop, e] as const)

  useEffect(() => {
    if (andou) return
    const t = setTimeout(
      () => {
        for (const [id, topo] of topos()) tinham.current.set(id, topo)
        setAndou(true)
      },
      calmo() ? 0 : PARADO,
    )
    return () => clearTimeout(t)
  }, [andou])
  useLayoutEffect(() => {
    if (!andou || !tinham.current.size || calmo()) return
    for (const [id, topo, e] of topos()) {
      const foi = (tinham.current.get(id) ?? topo) - topo
      if (foi) e.animate([{ transform: `translateY(${foi}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    }
  }, [andou])

  const tinha = (l: Linha) => Math.min(l.pontos, antes?.[l.id] ?? l.pontos)
  const pontos = (l: Linha) => (andou ? l.pontos : tinha(l))
  const ordem = andou ? linhas : [...linhas].sort((a, b) => tinha(b) - tinha(a))
  const lugar = lugares(linhas)
  return (
    <ol ref={lista} className={css.placar} aria-label="Placar" data-lugar={comLugar} data-muitas={linhas.length > 4 || undefined}>
      {ordem.map((l) => {
        const ganhou = l.pontos - tinha(l)
        return (
          <li key={l.id} data-id={l.id} data-eu={l.id === eu || undefined}>
            {comLugar && <b className={css.lugar}>{lugar[linhas.indexOf(l)]}º</b>}
            <PanoDoNivel id={l.pano} className={css.rosto} />
            <span className={css.nome}>
              <span>
                {l.nome}
                {l.id === eu && <small> você</small>}
                {l.saiu && <small> saiu</small>}
              </span>
              {certos?.includes(l.id) && (
                <span className={css.visto}>
                  <Icone nome="certo" tamanho={18} traco={3.6} />
                  <span className="so">acertou</span>
                </span>
              )}
            </span>
            <span className={css.pontos}>
              {ganhou > 0 && <em>+{ganhou}</em>}
              <strong>
                {pontos(l)}
                <span className="so"> {emPontos(pontos(l)).split(' ')[1]}</span>
              </strong>
            </span>
            <i className={css.faixa} style={{ '--parte': pontos(l) / teto } as CSSProperties} aria-hidden="true" />
          </li>
        )
      })}
    </ol>
  )
}
