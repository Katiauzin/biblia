import { useEffect, useReducer, useState } from 'react'
import { lerAjustes, useAjustes } from '@/dados/ajustes'
import { carregarLivro } from '@/dados/biblia'
import { banco, CORES, insistir, naOrdem, type Cor, type NotaDoCapitulo } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { itemDeCor, refDeCor } from '@/dados/rever'
import { codigo, lerCodigo } from '@/nucleo/referencia'
import type { Revisao } from '@/nucleo/rever'
import type { Capitulo, Livro, Ref } from '@/nucleo/tipos'
import { compararTrechos, lerTrecho } from '@/nucleo/trecho'

export const LISTAS = ['marcacoes', 'favoritos', 'notas', 'decor'] as const
export type Lista = (typeof LISTAS)[number]

/** Um versículo marcado ou favorito. */
export interface Guardado {
  ref: string
  onde: Ref
  cor?: Cor
  /** O que a pessoa anotou nele: primeiro só nele, depois em trechos maiores de que ele faz parte. */
  notas: readonly NotaDoCapitulo[]
}
/** Um versículo que a pessoa guarda de cor, ou uma parte dele, e até onde ela chegou. */
export type DeCor = { item: string; ref: string; onde: Ref } & NonNullable<Revisao['decor']>
export interface Guardados {
  marcacoes: Guardado[]
  favoritos: Guardado[]
  notas: NotaDoCapitulo[]
  decor: DeCor[]
}

const NENHUMA: readonly NotaDoCapitulo[] = []

/** Fica entre uma visita e outra: ao voltar da leitura, a lista já aparece inteira e no mesmo ponto da rolagem. */
let ultimo: Guardados | undefined

/** Um código estragado fica de fora sem derrubar o resto. O que não mudou continua sendo o mesmo objeto, para não redesenhar centenas de itens a cada toque. */
async function ler(): Promise<Guardados | 'erro'> {
  try {
    const [marcacoes, favoritos, anotadas, revisoes] = await insistir(() => Promise.all([banco.marcacoes.toArray(), banco.favoritos.toArray(), banco.notas.toArray(), banco.rever.where('item').startsWith(itemDeCor('')).toArray()]))

    const lidas = new Map(ultimo?.notas.map((n) => [n.ref, n]))
    const notas = anotadas
      .flatMap((n) => {
        const velha = lidas.get(n.ref)
        if (velha && velha.em === n.em && velha.texto === n.texto) return [velha]
        const trecho = lerTrecho(n.ref)
        return trecho ? [{ ...n, trecho }] : []
      })
      .sort((a, b) => b.em - a.em || compararTrechos(a.trecho, b.trecho))
    const doVerso = new Map<string, NotaDoCapitulo[]>()
    for (const n of [...notas].sort((a, b) => a.trecho.vs.length - b.trecho.vs.length))
      for (const v of n.trecho.vs) {
        const ref = codigo({ ...n.trecho, v })
        doVerso.set(ref, [...(doVerso.get(ref) ?? []), n])
      }

    const cores = new Map(marcacoes.filter((m) => CORES.includes(m.cor)).map((m) => [m.ref, m.cor]))
    const antes = new Map(ultimo && [...ultimo.marcacoes, ...ultimo.favoritos].map((i) => [i.ref, i]))
    const montar = (l: { ref: string; em: number }[]): Guardado[] =>
      // A mais recente primeiro. Os que foram guardados no mesmo toque têm a mesma hora: seguem a ordem de leitura.
      l.sort((a, b) => b.em - a.em || naOrdem(a, b)).flatMap(({ ref }) => {
        const [cor, notas, velho] = [cores.get(ref), doVerso.get(ref) ?? NENHUMA, antes.get(ref)]
        if (velho && velho.cor === cor && velho.notas.length === notas.length && velho.notas.every((n, i) => n === notas[i])) return [velho]
        const onde = lerCodigo(ref)
        return onde ? [{ ref, onde, cor, notas }] : []
      })
    const decor = revisoes
      .sort((a, b) => b.em - a.em)
      .flatMap(({ item, decor }) => {
        const ref = refDeCor(item)
        const onde = lerCodigo(ref)
        return onde && decor ? [{ item, ref, onde, ...decor }] : []
      })
    return (ultimo = { marcacoes: montar(marcacoes), favoritos: montar(favoritos), notas, decor })
  } catch {
    return 'erro'
  }
}

export const useGuardados = (vez: number) => useConsulta(ler, [vez], 'erro' as const, ultimo)

/** O texto aparece na versão em que a pessoa lê: `onbv/JHN`. */
const abertos = new Map<string, Livro>()
export const capituloAberto = (l: string, c: number): Capitulo | undefined => abertos.get(`${lerAjustes().versao}/${l}`)?.capitulos[c - 1]

/**
 * Abre os livros dos itens da lista, na ordem em que aparecem. A cada livro que abre, `falhas` é outra, e a tela se redesenha.
 * `pronto` avisa que os primeiros já chegaram, para o texto não empurrar a tela.
 */
export function useLivros(dosItens: readonly string[]) {
  const [falhas, setFalhas] = useState<ReadonlySet<string>>(new Set())
  const [vez, tentar] = useReducer((n: number) => n + 1, 0)
  const [demorou, setDemorou] = useState(false)
  const livros = [...new Set(dosItens)].join()
  const { versao } = useAjustes()

  useEffect(() => {
    let vivo = true
    const ruins = new Set<string>()
    for (const l of livros.split(',')) {
      const chave = `${versao}/${l}`
      if (!l || abertos.has(chave)) continue
      void carregarLivro(l, versao)
        .then(
          (livro) => abertos.set(chave, livro),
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
  }, [livros, versao, vez])

  return {
    pronto: demorou || dosItens.slice(0, 6).every((l) => abertos.has(`${versao}/${l}`) || falhas.has(l)),
    falhas,
    tentar,
  }
}
