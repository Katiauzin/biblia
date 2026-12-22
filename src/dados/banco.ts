import Dexie, { type EntityTable, type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import { diaCorrido } from '@/nucleo/calendario'
import type { PlanoAtivo } from '@/nucleo/planos'
import { codigo } from '@/nucleo/referencia'
import type { Ref } from '@/nucleo/tipos'
import { codigoTrecho, compararTrechos, lerTrecho, type Trecho } from '@/nucleo/trecho'
import { juntarTextos, NOTA_MAX, type Cor, type DiaAtivo, type Favorito, type Leitura, type LidoNoPlano, type Marcacao, type Nota, type Partida, type Posicao, type Resposta, type Visto } from '@/nucleo/guardados'

export * from '@/nucleo/guardados'

class Banco extends Dexie {
  marcacoes!: EntityTable<Marcacao, 'ref'>
  favoritos!: EntityTable<Favorito, 'ref'>
  notas!: EntityTable<Nota, 'ref'>
  posicoes!: EntityTable<Posicao, 'livro'>
  leituras!: EntityTable<Leitura, 'cap'>
  respostas!: Table<Resposta, [string, number]>
  partidas!: Table<Partida, [string, number]>
  vistos!: EntityTable<Visto, 'item'>
  dias!: EntityTable<DiaAtivo, 'dia'>
  planos!: EntityTable<PlanoAtivo, 'id'>
  lidosNoPlano!: Table<LidoNoPlano, [string, string]>
  constructor() {
    super('graoagrao')
    this.version(1).stores({
      marcacoes: 'ref, cor, em',
      favoritos: 'ref, em',
      notas: 'ref, em',
      posicoes: 'livro, em',
      leituras: 'cap, em',
    })
    this.version(2)
      .stores({
        respostas: '[id+em], em',
        partidas: '[jogo+em], [jogo+dia], em',
        vistos: 'item',
        dias: 'dia',
        planos: 'id',
        lidosNoPlano: '[plano+t], plano',
      })
      // Quem já lia no app começa com os dias em que terminou capítulos.
      .upgrade(async (t) => {
        const dias = new Map<number, DiaAtivo>()
        for (const { em } of await t.table<Leitura>('leituras').orderBy('em').toArray()) {
          const dia = diaCorrido(new Date(em))
          if (!dias.has(dia)) dias.set(dia, { dia, em })
        }
        await t.table('dias').bulkPut([...dias.values()])
      })
  }
}

export const banco = new Banco()

/** Depois de uma falha ao abrir, o Dexie só tenta de novo se for fechado antes. */
export const reabrir = () => banco.close({ disableAutoOpen: false })

let falhou = false
const ouvintes = new Set<() => void>()
export const naoGuarda = () => falhou
/** Verdade quando o navegador não deixa guardar nada, como em algumas abas privadas. */
export const useNaoGuarda = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    naoGuarda,
    () => false,
  )

let pediu = false
/**
 * Toda gravação passa por aqui, em uma transação só. Devolve false se o aparelho não deixou guardar.
 * O iPhone derruba a ligação com o banco quando o app fica em segundo plano, e o que estava sendo gravado falha: vale uma segunda tentativa.
 */
export async function gravar(f: () => Promise<unknown>): Promise<boolean> {
  try {
    await f().catch(() => {
      reabrir()
      return f()
    })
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
    if (!banco.isOpen()) reabrir()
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

export type NotaAtual = Pick<Nota, 'texto' | 'em'>
export const SEM_NOTA: NotaAtual = { texto: '', em: 0 }

/**
 * Guarda a anotação de um trecho e devolve como ela ficou. Texto vazio apaga. Nulo se não deu para guardar.
 * `base` é a anotação que a pessoa estava vendo: se ela mudou em outra aba nesse meio-tempo, as duas são juntadas.
 * Quando não cabem juntas, nada muda e a resposta é nula: cortar seria perder.
 */
export async function anotar(trecho: Trecho, texto: string, base?: NotaAtual): Promise<NotaAtual | null> {
  const ref = codigoTrecho(trecho)
  const meu = texto.trim()
  let ficou: NotaAtual | null = SEM_NOTA
  const deu = await gravar(() =>
    banco.transaction('rw', banco.notas, async () => {
      const la = await banco.notas.get(ref)
      const novo = base && la && la.texto !== base.texto ? juntarTextos(la.texto, meu) : meu
      if (novo === null || novo.length > NOTA_MAX) return void (ficou = null)
      if (!novo) return banco.notas.delete(ref)
      if (novo === la?.texto) return void (ficou = { texto: novo, em: la.em })
      ficou = { texto: novo, em: Date.now() }
      return banco.notas.put({ ref, ...ficou })
    }),
  )
  return deu ? ficou : null
}

export const guardarPosicao = (l: string, c: number, v: number) => gravar(() => banco.posicoes.put({ livro: l, c, v, em: Date.now() }))

/** Conta o dia em que a pessoa leu ou jogou. Vale a primeira vez de cada dia. */
export async function contarDia(quando = new Date()) {
  const dia = diaCorrido(quando)
  if (!(await banco.dias.get(dia))) await banco.dias.put({ dia, em: quando.getTime() })
}

export const marcarLido = (l: string, c: number, sim = true) =>
  gravar(() =>
    banco.transaction('rw', banco.leituras, banco.dias, async () => {
      const cap = `${l}.${c}`
      if (!sim) return banco.leituras.delete(cap)
      if (!(await banco.leituras.get(cap))) await banco.leituras.add({ cap, em: Date.now() })
      await contarDia()
    }),
  )

type Tabela = 'marcacoes' | 'favoritos' | 'notas'
/** Apaga e devolve como desfazer. */
export async function apagar(tabela: Tabela, ref: string): Promise<(() => Promise<boolean>) | null> {
  const antes = await banco[tabela].get(ref).catch(() => undefined)
  if (!antes || !(await gravar(() => banco[tabela].delete(ref)))) return null
  return async () => {
    const la = await banco[tabela].get(ref).catch(() => undefined)
    if (!la) return gravar(() => banco.table(tabela).put(antes))
    // Entre apagar e desfazer, a pessoa guardou outra coisa aqui. A anotação nova fica junto com a que volta.
    const trecho = tabela === 'notas' && lerTrecho(ref)
    return !trecho || Boolean(await anotar(trecho, (antes as Nota).texto, SEM_NOTA))
  }
}

export interface DoCapitulo {
  marcas: Map<number, Cor>
  favoritos: Set<number>
  /** Na ordem do capítulo: a do capítulo inteiro vem primeiro. */
  notas: NotaDoCapitulo[]
}
export interface NotaDoCapitulo extends Nota {
  trecho: Trecho
}
export const VAZIO: DoCapitulo = { marcas: new Map(), favoritos: new Set(), notas: [] }

/** Tudo o que a pessoa guardou em um capítulo. */
export async function doCapitulo(l: string, c: number): Promise<DoCapitulo> {
  const p = `${l}.${c}.`
  const v = (ref: string) => Number(ref.slice(p.length))
  const [m, f, n, doTodo] = await Promise.all([
    banco.marcacoes.where('ref').startsWith(p).toArray(),
    banco.favoritos.where('ref').startsWith(p).toArray(),
    banco.notas.where('ref').startsWith(p).toArray(),
    banco.notas.get(`${l}.${c}`),
  ])
  return {
    marcas: new Map(m.map((x) => [v(x.ref), x.cor])),
    favoritos: new Set(f.map((x) => v(x.ref))),
    notas: [...(doTodo ? [doTodo] : []), ...n]
      .flatMap((x) => {
        const trecho = lerTrecho(x.ref)
        return trecho ? [{ ...x, trecho }] : []
      })
      .sort((a, b) => compararTrechos(a.trecho, b.trecho)),
  }
}

/** Última posição de leitura, de qualquer livro. */
export const ultimaPosicao = () => banco.posicoes.orderBy('em').last()

export async function capitulosLidos(l: string): Promise<Set<number>> {
  const p = `${l}.`
  return new Set((await banco.leituras.where('cap').startsWith(p).toArray()).map((x) => Number(x.cap.slice(p.length))))
}

/** Compara dois códigos, de versículo ou de trecho, na ordem da Bíblia. */
export function naOrdem(a: { ref: string }, b: { ref: string }): number {
  const x = lerTrecho(a.ref)
  const y = lerTrecho(b.ref)
  if (!x || !y) return x ? -1 : y ? 1 : 0
  return compararTrechos(x, y)
}
