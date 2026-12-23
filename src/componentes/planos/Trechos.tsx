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
  /** O quadrado responde na hora do toque. O toque vale até ser guardado e a lista de lidos chegar de novo: ela pode chegar antes por causa de outro toque. */
  const [toques, setToques] = useState<{ lidos: Lidos; de: ReadonlyMap<string, { sim: boolean; guardou?: true }> }>({ lidos, de: new Map() })
  if (toques.lidos !== lidos) setToques({ lidos, de: new Map([...toques.de].filter(([, x]) => !x.guardou)) })
  async function mudar(t: string, sim: boolean) {
    const toque = { sim }
    setToques((x) => ({ ...x, de: new Map(x.de).set(t, toque) }))
    const desfazer = await marcar(id, t, sim)
    setToques((x) => {
      // Um toque mais novo no mesmo quadrado é que vale.
      if (x.de.get(t) !== toque) return x
      const de = new Map(x.de)
      if (desfazer) de.set(t, { sim, guardou: true })
      else de.delete(t)
      return { ...x, de }
    })
    if (!desfazer) avisar('Não deu para guardar neste aparelho.')
    else if (sim) aoMarcar?.(t, desfazer)
  }
  return (
    <ul className={css.lista}>
      {ts.map((t) => {
        const { l, c, vs } = lerTrecho(t)!
        const lido = toques.de.get(t)?.sim ?? lidos.has(t)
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
