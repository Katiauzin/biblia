'use client'
import { Children, isValidElement, useEffect, useRef, type ReactNode } from 'react'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Tecido } from '../Tecido'
import { PontosDaPartida } from './PontosDaPartida'
import { useEnderecoDoTrecho } from './Retorno'
import css from './Resultado.module.css'

const CORES = ['var(--acafrao)', 'var(--urucum)', 'var(--algodao)', 'var(--mate)']

/**
 * O fim de uma partida, dentro de <Campo cor="jenipapo">. `pesos` é o tamanho das palavras que apareceram no jogo:
 * viram o tecido da partida. `reler` são os trechos que valem uma volta ao texto. Nunca use palavra de culpa no título.
 */
export function Resultado({
  titulo,
  children,
  pesos,
  cores = CORES,
  reler = [],
  tituloReler = 'Para reler',
  novo,
  guardou = true,
}: {
  titulo: string
  children?: ReactNode
  pesos: number[]
  cores?: string[]
  reler?: { texto: string; apoio?: string; ref: string }[]
  tituloReler?: string
  novo: { nome: string; aoTocar: () => void } | null
  /** Falso quando o aparelho não deixou guardar a partida. */
  guardou?: boolean
}) {
  const alto = useRef<HTMLHeadingElement>(null)
  const endereco = useEnderecoDoTrecho()
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  // Os pontos vêm logo depois da frase, à vista de quem termina, e não embaixo de uma lista comprida.
  const partes = Children.toArray(children)
  const corte = partes.findIndex((x) => isValidElement(x) && x.type !== 'p')
  const [frase, resto] = corte < 0 ? [partes, []] : [partes.slice(0, corte), partes.slice(corte)]
  return (
    <div className={css.resultado}>
      <div className={css.pano}>
        <Tecido pesos={pesos} cores={cores} altura={200} tecer />
      </div>
      <div className={css.dentro}>
        <h1 ref={alto} tabIndex={-1}>
          {titulo}
        </h1>
        {frase.length > 0 && <div className={css.texto}>{frase}</div>}
        {guardou ? <PontosDaPartida /> : <p className={css.texto}>Este aparelho não deixou guardar os pontos desta partida.</p>}
        {resto.length > 0 && <div className={css.texto}>{resto}</div>}
        {reler.length > 0 && (
          <section className={css.reler}>
            <h2>{tituloReler}</h2>
            <ul>
              {reler.map((r, i) => (
                <li key={i}>
                  <p>{r.texto}</p>
                  {r.apoio && <p className={css.apoio}>{r.apoio}</p>}
                  <Botao variante="contorno" href={endereco(r.ref)} className={css.ler}>
                    Ler {nomeTrecho(lerTrecho(r.ref)!)}
                  </Botao>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className={css.acoes}>
          {novo && (
            <Botao variante="claro" cheio onClick={novo.aoTocar}>
              {novo.nome}
            </Botao>
          )}
          <Botao variante={novo ? 'contorno' : 'claro'} cheio href="/jogar">
            Escolher outro jogo
          </Botao>
        </div>
      </div>
    </div>
  )
}
