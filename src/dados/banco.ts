import Dexie, { type EntityTable } from 'dexie'
import { useSyncExternalStore } from 'react'
import { ordemLivro } from '@/nucleo/livros'
import { codigo, lerCodigo } from '@/nucleo/referencia'
import type { Ref } from '@/nucleo/tipos'

export const CORES = ['amarelo', 'laranja', 'rosa', 'azul', 'verde'] as const
export type Cor = (typeof CORES)[number]
export const NOME_COR: Record<Cor, string> = { amarelo: 'Amarelo', laranja: 'Laranja', rosa: 'Rosa', azul: 'Azul', verde: 'Verde' }

/** `ref` é sempre o código do versículo (JHN.3.16), sem tradução: vale para qualquer uma. `em` é a hora, em ms. */
export interface Marcacao {
  ref: string
  cor: Cor
  em: number
}
export interface Favorito {
  ref: string
  em: number
}
export interface Nota {
  ref: string
  texto: string
  em: number
}
/** Onde a pessoa parou em cada livro. */
export interface Posicao {
  livro: string
  c: number
  v: number
  em: number
}
/** Capítulo lido até o fim. `cap` é JHN.3. */
export interface Leitura {
  cap: string
  em: number
}

class Banco extends Dexie {
  marcacoes!: EntityTable<Marcacao, 'ref'>
  favoritos!: EntityTable<Favorito, 'ref'>
  notas!: EntityTable<Nota, 'ref'>
  posicoes!: EntityTable<Posicao, 'livro'>
  leituras!: EntityTable<Leitura, 'cap'>
  constructor() {
    super('graoagrao')
    this.version(1).stores({
      marcacoes: 'ref, cor, em',
      favoritos: 'ref, em',
      notas: 'ref, em',
      posicoes: 'livro, em',
      leituras: 'cap, em',
    })
  }
}

export const banco = new Banco()
export const NOTA_MAX = 5000

let falhou = false
const ouvintes = new Set<() => void>()
/** Verdade quando o navegador não deixa guardar nada, como em algumas abas privadas. */
export const useNaoGuarda = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => falhou,
    () => false,
  )

let pediu = false
/** Toda gravação passa por aqui. Devolve false se o aparelho não deixou guardar. */
async function gravar(f: () => Promise<unknown>): Promise<boolean> {
  try {
    await f()
    if (falhou) {
      falhou = false
      ouvintes.forEach((o) => o())
    }
    if (!pediu) {
      pediu = true
      void navigator.storage?.persist?.().catch(() => false)
    }
    return true
  } catch {
    falhou = true
    ouvintes.forEach((o) => o())
    return false
  }
}

/** Pinta os versículos. Sem cor, tira a marcação. */
export const marcar = (refs: Ref[], cor: Cor | null) =>
  gravar(() => {
    const ids = refs.map(codigo)
    const em = Date.now()
    return cor ? banco.marcacoes.bulkPut(ids.map((ref) => ({ ref, cor, em }))) : banco.marcacoes.bulkDelete(ids)
  })

export const favoritar = (refs: Ref[], sim: boolean) =>
  gravar(() => {
    const ids = refs.map(codigo)
    const em = Date.now()
    return sim ? banco.favoritos.bulkPut(ids.map((ref) => ({ ref, em }))) : banco.favoritos.bulkDelete(ids)
  })

/** Guarda a anotação. Texto vazio apaga. */
export const anotar = (ref: Ref, texto: string) =>
  gravar(() => {
    const t = texto.trim().slice(0, NOTA_MAX)
    return t ? banco.notas.put({ ref: codigo(ref), texto: t, em: Date.now() }) : banco.notas.delete(codigo(ref))
  })

export const guardarPosicao = (l: string, c: number, v: number) => gravar(() => banco.posicoes.put({ livro: l, c, v, em: Date.now() }))

export const marcarLido = (l: string, c: number, sim = true) =>
  gravar(async () => {
    const cap = `${l}.${c}`
    if (!sim) return banco.leituras.delete(cap)
    if (!(await banco.leituras.get(cap))) await banco.leituras.add({ cap, em: Date.now() })
  })

type Tabela = 'marcacoes' | 'favoritos' | 'notas'
/** Apaga e devolve como desfazer. */
export async function apagar(tabela: Tabela, ref: string): Promise<(() => Promise<boolean>) | null> {
  const antes = await banco[tabela].get(ref).catch(() => undefined)
  if (!antes || !(await gravar(() => banco[tabela].delete(ref)))) return null
  return () => gravar(() => banco.table(tabela).put(antes))
}

export interface DoCapitulo {
  marcas: Map<number, Cor>
  favoritos: Set<number>
  notas: Map<number, string>
}
export const VAZIO: DoCapitulo = { marcas: new Map(), favoritos: new Set(), notas: new Map() }

/** Tudo o que a pessoa guardou em um capítulo. */
export async function doCapitulo(l: string, c: number): Promise<DoCapitulo> {
  const p = `${l}.${c}.`
  const v = (ref: string) => Number(ref.slice(p.length))
  const [m, f, n] = await Promise.all([
    banco.marcacoes.where('ref').startsWith(p).toArray(),
    banco.favoritos.where('ref').startsWith(p).toArray(),
    banco.notas.where('ref').startsWith(p).toArray(),
  ])
  return {
    marcas: new Map(m.map((x) => [v(x.ref), x.cor])),
    favoritos: new Set(f.map((x) => v(x.ref))),
    notas: new Map(n.map((x) => [v(x.ref), x.texto])),
  }
}

/** Última posição de leitura, de qualquer livro. */
export const ultimaPosicao = () => banco.posicoes.orderBy('em').last()

export async function capitulosLidos(l: string): Promise<Set<number>> {
  const p = `${l}.`
  return new Set((await banco.leituras.where('cap').startsWith(p).toArray()).map((x) => Number(x.cap.slice(p.length))))
}

/** Compara dois códigos na ordem da Bíblia. */
export function naOrdem(a: { ref: string }, b: { ref: string }): number {
  const x = lerCodigo(a.ref)
  const y = lerCodigo(b.ref)
  if (!x || !y) return x ? -1 : y ? 1 : 0
  return ordemLivro(x.l) - ordemLivro(y.l) || x.c - y.c || x.v - y.v
}
