import { useCallback, useEffect, useState } from 'react'
import { carregarLivro } from '@/dados/biblia'
import { daParte } from '@/nucleo/decor'
import { lerCodigo } from '@/nucleo/referencia'
import type { Revisao } from '@/nucleo/rever'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { IdVersao } from '@/nucleo/versoes'

/** Um versículo e, se for comprido, a parte dele que a pessoa guarda, na versão em que ela treina. */
export type Pedido = { ref: string } & Pick<NonNullable<Revisao['decor']>, 'versao' | 'de' | 'ate'>
const chave = (p: Pedido) => `${p.versao}/${p.ref}`

async function textoDo({ ref, versao }: Pedido): Promise<string> {
  const { l, c, v } = lerCodigo(ref)!
  const verso = acharVerso((await carregarLivro(l, versao)).capitulos[c - 1], v)
  return verso ? textoDe(verso) : ''
}

/**
 * O texto de cada versículo de uma lista, cada um na sua versão. Sem valor, ainda está abrindo; vazio, não deu para abrir.
 * Tenta de novo sozinha quando a internet volta.
 */
export function useVersos(pedidos: readonly Pedido[]): (p: Pedido) => string | undefined {
  const [textos, setTextos] = useState<ReadonlyMap<string, string>>(new Map())
  const [vez, setVez] = useState(0)
  const quais = pedidos.map(chave).join()
  useEffect(() => {
    let vivo = true
    for (const k of quais ? quais.split(',') : []) {
      const [versao, ref] = k.split('/') as [IdVersao, string]
      void textoDo({ ref, versao })
        .catch(() => '')
        .then((t) => vivo && setTextos((m) => (m.get(k) === t ? m : new Map(m).set(k, t))))
    }
    const outra = () => setVez((n) => n + 1)
    addEventListener('online', outra)
    return () => {
      vivo = false
      removeEventListener('online', outra)
    }
  }, [quais, vez])
  return useCallback(
    (p) => {
      const t = textos.get(chave(p))
      return t && daParte(t, p)
    },
    [textos],
  )
}
