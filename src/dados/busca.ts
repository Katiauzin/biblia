import { useEffect, useState, useSyncExternalStore } from 'react'
import { TOTAL_LIVROS } from './biblia'
import { economia, iniciarDownload } from './semInternet'
import { podeBuscar, type Onde, type Resultado } from '@/nucleo/busca'

/** Mensagens entre a tela e o trabalhador da busca. Com `poupar`, só entram os livros que já estão no aparelho. */
export type ParaBusca = ({ tipo: 'preparar' } | { tipo: 'buscar'; id: number; texto: string; onde: Onde; ate: number }) & { poupar: boolean }
type DoTrabalhador = { tipo: 'resposta'; id: number; livros: number; ms: number } & Resultado
export type DaBusca = { tipo: 'andamento'; livros: number } | { tipo: 'preparada'; livros: number } | DoTrabalhador

export interface Preparo {
  /** Livros que já entraram na busca. */
  livros: number
  /** Aumenta a cada vez que o preparo termina, para refazer a busca com os livros novos. */
  vez: number
  carregando: boolean
  falhou: boolean
}
export interface Resposta extends Resultado {
  texto: string
  onde: Onde
  ate: number
  /** Quantos dos 66 livros entraram nesta busca. */
  livros: number
}

let preparo: Preparo = { livros: 0, vez: 0, carregando: false, falhou: false }
const ouvintes = new Set<() => void>()
const mudar = (parte: Partial<Preparo>) => {
  preparo = { ...preparo, ...parte }
  ouvintes.forEach((f) => f())
}
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}
export const usePreparo = () =>
  useSyncExternalStore(
    assinar,
    () => preparo,
    () => preparo,
  )

let pediu = false
/** Em economia de dados, o app não baixa a Bíblia sem perguntar. Verdade até a pessoa pedir. */
export const devePerguntar = () => !pediu && economia()

let trabalhador: Worker | null = null
let pedidos = 0
let esperando: { id: number; responder: (r: DoTrabalhador) => void } | null = null

/** O arquivo sai de busca.worker.ts, por scripts/montar-busca.ts. */
function abrir(): Worker | null {
  if (trabalhador) return trabalhador
  try {
    const t = new Worker('/busca.js')
    t.onmessage = ({ data }: MessageEvent<DaBusca>) => {
      if (data.tipo === 'andamento') mudar({ livros: data.livros })
      else if (data.tipo === 'preparada') mudar({ livros: data.livros, vez: preparo.vez + 1, carregando: false, falhou: false })
      else if (data.id === esperando?.id) esperando.responder(data)
    }
    t.onerror = () => {
      t.terminate()
      trabalhador = null
      mudar({ falhou: true, carregando: false, livros: 0 })
    }
    // Voltou a internet? Os livros que faltavam podem entrar.
    addEventListener('online', prepararBusca)
    return (trabalhador = t)
  } catch {
    mudar({ falhou: true, carregando: false })
    return null
  }
}

/** Deixa a busca pronta. Vale chamar mais de uma vez: só carrega o que falta. */
export function prepararBusca() {
  if (preparo.livros === TOTAL_LIVROS) return
  mudar({ carregando: true, falhou: false })
  abrir()?.postMessage({ tipo: 'preparar', poupar: devePerguntar() } satisfies ParaBusca)
}

/** A pessoa pediu os livros que faltam: guarda no aparelho e depois busca neles. */
export async function guardarEPreparar() {
  await iniciarDownload(true)
  // Se o navegador não deixa guardar, os livros vêm só para esta busca.
  pediu = true
  prepararBusca()
}

/** Última resposta, para a tela já abrir com ela quando a pessoa volta da leitura. */
let ultima: Resposta | null = null

/** Resultado da busca. Enquanto a resposta nova não chega, devolve a anterior: compare `texto` com o que foi pedido. */
export function useBusca(texto: string, onde: Onde, ate: number): Resposta | null {
  const [resposta, setResposta] = useState(() => (ultima?.texto === texto && ultima.onde === onde ? ultima : null))
  const { vez } = usePreparo()
  useEffect(() => {
    if (!podeBuscar(texto)) return
    const id = ++pedidos
    esperando = {
      id,
      responder: ({ total, exatos, porLivro, itens, saidas, livros }) => {
        ultima = { texto, onde, ate, total, exatos, porLivro, itens, saidas, livros }
        setResposta(ultima)
      },
    }
    abrir()?.postMessage({ tipo: 'buscar', id, texto, onde, ate, poupar: devePerguntar() } satisfies ParaBusca)
    return () => {
      if (esperando?.id === id) esperando = null
    }
  }, [texto, onde, ate, vez])
  return resposta
}
