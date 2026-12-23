'use client'
import { Fragment, useState, type CSSProperties } from 'react'
import { useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { lembrou, primeirasLetras } from '@/nucleo/decor'
import { miolo, palavrasDe } from '@/nucleo/jogos'
import { Botao } from '../Botao'
import { Painel } from '../ordem/Painel'
import css from './decor.module.css'
import { Moldura, tamanho, type DoPasso } from './Moldura'

/** Passo 3: de cada palavra fica a primeira letra. A pessoa diz o versículo e toca só nas que não vieram. */
export function PrimeiraLetra({ chave, texto, referencia, barra, h1, feito, retorno, aoTerminar }: DoPasso & { aoTerminar: (lembrou: boolean, vistas: number) => void }) {
  const total = palavrasDe(texto).length
  const [lidas, mudar] = useNaAba<number[]>(chave, () => [], (x): x is number[] => Array.isArray(x) && x.every((i) => Number.isInteger(i) && i < total))
  const [disse, setDisse] = useState('')
  const vistas = lidas ?? []
  const n = vistas.length

  return (
    <Moldura
      {...{ barra, h1, texto, feito }}
      titulo={retorno ? 'Você disse o versículo' : 'Diga o versículo'}
      ajuda={retorno ? undefined : 'A primeira letra de cada palavra ajuda. Toque só nas que não vierem.'}
      embaixo={
        retorno ?? (
          <Painel
            acoes={
              <Botao
                cheio
                onClick={() => {
                  som('certo')
                  aoTerminar(lembrou(n, texto), n)
                }}
              >
                {n ? `Precisei ver ${n} ${n === 1 ? 'palavra' : 'palavras'}` : 'Lembrei de todas'}
              </Botao>
            }
          >
            Quando chegar ao fim, toque no botão.
          </Painel>
        )
      }
    >
      <p className="so" role="status">
        {disse}
      </p>
      <p className={`${css.verso} ${retorno ? '' : css.letras}`} style={{ '--tam': tamanho(texto) } as CSSProperties}>
        {retorno
          ? texto
          : primeirasLetras(texto).map((p, i) => {
              const palavra = miolo(p.palavra)
              const vista = vistas.includes(i)
              return (
                <Fragment key={i}>
                  <span className={css.junto}>
                    {p.antes}
                    {p.resto < 1 ? (
                      palavra
                    ) : (
                      <button
                        type="button"
                        className={css.letra}
                        data-vista={vista}
                        aria-disabled={vista}
                        aria-label={vista ? palavra : `Começa com ${p.letra}, ${p.resto + 1} letras`}
                        onClick={() => {
                          if (vista) return
                          som('toque')
                          setDisse(palavra)
                          mudar([...vistas, i])
                        }}
                      >
                        {p.letra}
                        <span>
                          <span>{palavra.slice(p.letra.length)}</span>
                        </span>
                      </button>
                    )}
                    {p.depois}
                  </span>{' '}
                </Fragment>
              )
            })}
      </p>
      <p className={css.ref}>{referencia}</p>
    </Moldura>
  )
}
