'use client'
import { useState, type CSSProperties, type MouseEvent } from 'react'
import { useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { cortes } from '@/nucleo/decor'
import { pedacos } from '@/nucleo/jogos'
import { Botao } from '../Botao'
import { Painel } from '../ordem/Painel'
import css from './decor.module.css'
import { Moldura, tamanho, type DoPasso } from './Moldura'

const CORES = ['var(--pau)', 'var(--acafrao)', 'var(--mate)', 'var(--urucum)', 'var(--algodao)']

/** Passo 4: um pano cobre o versículo. A pessoa diz de cor e levanta o pano para conferir, um pedaço de cada vez. */
export function LevantarPano({ chave, texto, referencia, barra, h1, feito, retorno, aoTerminar }: DoPasso & { aoTerminar: (lembrou: boolean) => void }) {
  const linhas = pedacos(texto, cortes(texto))
  const [lido, mudar] = useNaAba<number>(chave, () => 0, (x): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= linhas.length)
  const [disse, setDisse] = useState('')
  const subiu = retorno ? linhas.length : (lido ?? 0)
  const tudo = subiu === linhas.length

  const levantar = (e: MouseEvent) => {
    if (tudo) return
    som('toque')
    setDisse(linhas[subiu])
    mudar(subiu + 1)
    // No último pedaço, o botão de levantar sai da tela: quem usa o teclado segue no que entra no lugar.
    if (!e.detail && subiu + 1 === linhas.length) requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-lembrei]')?.focus())
  }

  return (
    <Moldura
      {...{ barra, h1, texto, feito }}
      titulo="Diga o versículo de cor"
      ajuda="Depois levante o pano para conferir, um pedaço de cada vez."
      embaixo={
        retorno ?? (
          <Painel
            acoes={
              tudo ? (
                <>
                  <Botao variante="contorno" onClick={() => aoTerminar(false)}>
                    Quero treinar mais
                  </Botao>
                  <Botao data-lembrei onClick={() => aoTerminar(true)}>
                    Lembrei
                  </Botao>
                </>
              ) : (
                <Botao cheio onClick={levantar}>
                  {subiu ? 'Levantar mais um pedaço' : 'Levantar o pano'}
                </Botao>
              )
            }
          >
            {tudo ? 'Como foi?' : subiu ? 'Foi assim que você disse?' : 'Sem pressa. Se puder, diga em voz alta.'}
          </Painel>
        )
      }
    >
      <p className="so" role="status">
        {disse}
      </p>
      {/* O toque no próprio pano também levanta. Quem usa o teclado tem o botão. */}
      <ol className={css.coberto} style={{ '--tam': tamanho(texto) } as CSSProperties} onClick={levantar}>
        {linhas.map((t, i) => (
          <li key={i} data-subiu={i < subiu} style={{ '--k': CORES[i % CORES.length] } as CSSProperties}>
            <span>{t}</span>
            <i aria-hidden="true" />
          </li>
        ))}
      </ol>
      <p className={css.ref}>{referencia}</p>
    </Moldura>
  )
}
