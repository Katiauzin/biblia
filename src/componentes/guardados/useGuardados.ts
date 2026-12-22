import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useReducer, useState } from 'react'
import { carregarLivro } from '@/dados/biblia'
import { banco, CORES, naOrdem, type Cor } from '@/dados/banco'
import { lerCodigo } from '@/nucleo/referencia'
import { acharVerso } from '@/nucleo/texto'
import type { Livro, Ref, Versiculo } from '@/nucleo/tipos'

export const LISTAS = ['marcacoes', 'favoritos', 'notas'] as const
export type Lista = (typeof LISTAS)[number]

export interface Guardado {
  ref: string
  onde: Ref
  cor?: Cor
  nota?: string
}
export type Guardados = Record<Lista, Guardado[]>

/** Fica entre uma visita e outra: ao voltar da leitura, a lista já aparece inteira e no mesmo ponto da rolagem. */
let ultimo: Guardados | undefined

async function ler(): Promise<Guardados | 'erro'> {
  try {
    // A mais recente primeiro.
    const [marcacoes, favoritos, notas] = await Promise.all([
      banco.marcacoes.orderBy('em').reverse().toArray(),
      banco.favoritos.orderBy('em').reverse().toArray(),
      banco.notas.orderBy('em').reverse().toArray(),
    ])
    const cores = new Map(marcacoes.filter((m) => CORES.includes(m.cor)).map((m) => [m.ref, m.cor]))
    const textos = new Map(notas.map((n) => [n.ref, n.texto]))
    const antes = new Map(ultimo && LISTAS.flatMap((l) => ultimo![l]).map((i) => [i.ref, i]))
    const montar = (l: { ref: string }[]): Guardado[] =>
      l.flatMap(({ ref }) => {
        const [cor, nota, velho] = [cores.get(ref), textos.get(ref), antes.get(ref)]
        // O que não mudou continua sendo o mesmo objeto, para não redesenhar centenas de itens a cada toque.
        if (velho && velho.cor === cor && velho.nota === nota) return [velho]
        // Um código estragado fica de fora sem derrubar o resto.
        const onde = lerCodigo(ref)
        return onde ? [{ ref, onde, cor, nota }] : []
      })
    return (ultimo = { marcacoes: montar(marcacoes), favoritos: montar(favoritos), notas: montar(notas) })
  } catch {
    return 'erro'
  }
}

export const useGuardados = (vez: number) => useLiveQuery(ler, [vez], ultimo)

export const ordenar = (l: Guardado[], naBiblia: boolean) => (naBiblia ? [...l].sort(naOrdem) : l)

const abertos = new Map<string, Livro>()

/** Abre os livros que a lista pede. `pronto` avisa que os primeiros já chegaram, para o texto não empurrar a tela. */
export function useVersos(itens: Guardado[]) {
  const [falhas, setFalhas] = useState<ReadonlySet<string>>(new Set())
  const [vez, tentar] = useReducer((n: number) => n + 1, 0)
  const [demorou, setDemorou] = useState(false)
  const livros = [...new Set(itens.map((i) => i.onde.l))].join()

  useEffect(() => {
    let vivo = true
    const ruins = new Set<string>()
    for (const l of livros.split(',')) {
      if (!l || abertos.has(l)) continue
      void carregarLivro(l)
        .then(
          (livro) => abertos.set(l, livro),
          () => ruins.add(l),
        )
        .then(() => vivo && setFalhas(new Set(ruins)))
    }
    const t = setTimeout(() => setDemorou(true), 600)
    addEventListener('online', tentar)
    return () => {
      vivo = false
      clearTimeout(t)
      removeEventListener('online', tentar)
    }
  }, [livros, vez])

  return {
    pronto: demorou || itens.slice(0, 6).every(({ onde: { l } }) => abertos.has(l) || falhas.has(l)),
    falhas,
    tentar,
    versoDe({ onde }: Guardado): Versiculo | undefined {
      const cap = abertos.get(onde.l)?.capitulos[onde.c - 1]
      return cap && acharVerso(cap, onde.v)
    },
  }
}
