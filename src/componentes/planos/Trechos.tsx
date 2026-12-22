import Link from 'next/link'
import { useState } from 'react'
import { marcar, usarPlano, type Desfazer } from '@/dados/planos'
import type { IdPlano, Lidos } from '@/nucleo/planos'
import { totalVersiculos } from '@/nucleo/referencia'
import { lerTrecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import { Icone } from '../Icone'
import { enderecoDoTrecho, nomeDoTrecho } from './fichas'
import css from './Trechos.module.css'

/** Trechos do plano: o quadrado marca à mão, e o resto da linha abre a leitura. */
export function Trechos({ id, ts, lidos, aoMarcar }: { id: IdPlano; ts: readonly string[]; lidos: Lidos; aoMarcar?: (t: string, desfazer: Desfazer) => void }) {
  /** O quadrado responde na hora do toque. Vale até o aparelho guardar e a lista de lidos chegar de novo. */
  const [toques, setToques] = useState<{ lidos: Lidos; de: ReadonlyMap<string, boolean> }>()
  const tocado = toques?.lidos === lidos ? toques.de : undefined
  async function mudar(t: string, sim: boolean) {
    setToques({ lidos, de: new Map(tocado).set(t, sim) })
    const desfazer = await marcar(id, t, sim)
    if (!desfazer) {
      setToques(undefined)
      avisar('Não deu para guardar neste aparelho.')
    } else if (sim) aoMarcar?.(t, desfazer)
  }
  return (
    <ul className={css.lista}>
      {ts.map((t) => {
        const { l, c, vs } = lerTrecho(t)!
        const lido = tocado?.get(t) ?? lidos.has(t)
        return (
          <li key={t} data-lido={lido}>
            <label className={css.marca}>
              <input type="checkbox" checked={lido} aria-label={`${nomeDoTrecho(t)} lido`} onChange={(e) => mudar(t, e.target.checked)} />
              <span>{lido && <Icone nome="certo" tamanho={20} traco={3.4} />}</span>
            </label>
            <Link href={enderecoDoTrecho(t)} onClick={() => usarPlano(id)}>
              <span>
                <b>{nomeDoTrecho(t)}</b>
                <small>{lido ? 'Lido' : `${vs.length || totalVersiculos(l, c)} versículos`}</small>
              </span>
              <Icone nome="avanca" tamanho={20} />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
