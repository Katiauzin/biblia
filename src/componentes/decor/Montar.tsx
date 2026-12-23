'use client'
import type { CSSProperties, MouseEvent } from 'react'
import { useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { cortes } from '@/nucleo/decor'
import { ordemCerta, pedacos } from '@/nucleo/jogos'
import { comecoCerto, ehOrdem, embaralharPedacos } from '@/nucleo/ordem'
import { Botao } from '../Botao'
import { Painel } from '../ordem/Painel'
import { useMesa } from '../ordem/useMesa'
import css from './decor.module.css'
import { Moldura, tamanho, type DoPasso } from './Moldura'
import { VerVersiculo } from './VerVersiculo'

interface Estado {
  ordem: number[]
  postos: number[]
  firmes: number
  /** Acabou de conferir e ainda não era. */
  conferiu: boolean
}
const VAZIO: Estado = { ordem: [], postos: [], firmes: 0, conferiu: false }

/** Passo 2: os pedaços do versículo, para pôr na ordem. */
export function Montar({ chave, texto, referencia, barra, h1, feito, retorno, aoTerminar }: DoPasso & { aoTerminar: () => void }) {
  const certos = pedacos(texto, cortes(texto))
  const confere = (x: unknown): x is Estado => {
    const e = x as Estado | null
    return Boolean(e && ehOrdem(e.ordem, certos.length) && Array.isArray(e.postos) && new Set(e.postos).size === e.postos.length && e.postos.every((n) => e.ordem.includes(n)) && Number.isInteger(e.firmes))
  }
  const [lido, mudar] = useNaAba<Estado>(chave, () => ({ ...VAZIO, ordem: embaralharPedacos({ cortes: cortes(texto) }) }), confere)
  const e = lido ?? VAZIO
  const { mesa, disse, recuar } = useMesa({ certos, ...e, mudar: (x) => mudar({ ...e, ...x, conferiu: false }) })
  const todos = e.postos.length === certos.length

  function conferir(ev: MouseEvent) {
    const tentativa = e.postos.map((n) => certos[n])
    const certo = ordemCerta(tentativa, certos)
    som(certo ? 'certo' : 'quase')
    if (certo) return aoTerminar()
    recuar(comecoCerto(tentativa, certos), ev)
    mudar((a) => ({ ...a, conferiu: true }))
  }

  return (
    <Moldura
      {...{ barra, h1, texto, feito }}
      titulo={retorno ? 'O versículo está na ordem' : 'Ponha o versículo na ordem'}
      embaixo={
        retorno ?? (
          <Painel
            acoes={
              <>
                <VerVersiculo texto={texto} referencia={referencia} />
                <Botao data-conferir disabled={!todos} onClick={conferir}>
                  Conferir
                </Botao>
              </>
            }
          >
            {e.conferiu
              ? e.firmes
                ? `Ainda não. ${e.firmes === 1 ? 'O primeiro pedaço já está certo' : `Os ${e.firmes} primeiros já estão certos`}. Continue daí.`
                : 'Ainda não. Tente outro começo.'
              : todos
                ? 'Para tirar um pedaço da linha, toque nele.'
                : 'Toque nos pedaços, em ordem.'}
          </Painel>
        )
      }
    >
      <p className="so" role="status">
        {disse}
      </p>
      {retorno ? (
        <>
          <p className={css.verso} style={{ '--tam': tamanho(texto) } as CSSProperties}>
            {texto}
          </p>
          <p className={css.ref}>{referencia}</p>
        </>
      ) : (
        mesa
      )}
    </Moldura>
  )
}
