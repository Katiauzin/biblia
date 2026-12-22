import { useSyncExternalStore } from 'react'
import { baixarTudo, livrosGuardados, temTextoAnterior, TOTAL_LIVROS, type FimDoDownload } from './biblia'

export interface SemInternet {
  /** `esperando`: aparelho em economia de dados, a pessoa decide. */
  estado: 'verificando' | 'esperando' | 'baixando' | FimDoDownload
  livros: number
  total: number
  /** O próprio app (telas, letras, busca) já está guardado. */
  app: boolean
  /** Chegou um texto corrigido, e a Bíblia inteira de antes continua no aparelho até ele ficar inteiro. */
  trocando: boolean
}

let atual: SemInternet = { estado: 'verificando', livros: 0, total: TOTAL_LIVROS, app: false, trocando: false }
const ouvintes = new Set<() => void>()
let controle: AbortController | null = null

function mudar(parte: Partial<SemInternet>) {
  atual = { ...atual, ...parte }
  ouvintes.forEach((f) => f())
}

const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}
const NO_SERVIDOR = atual

export const useSemInternet = () =>
  useSyncExternalStore(
    assinar,
    () => atual,
    () => NO_SERVIDOR,
  )

/** O que dizer enquanto um texto corrigido chega. A pessoa que tinha a Bíblia inteira continua com ela, e não pode ler que tem "9 de 66 livros". */
export function recadoDaTroca({ trocando, estado, livros, total }: SemInternet): string | null {
  if (!trocando || estado === 'pronto' || estado === 'verificando') return null
  return `Chegou uma versão corrigida do texto da Bíblia: ${livros} de ${total} livros. ${estado === 'sem-espaco' ? 'Faltou espaço no aparelho para o resto. ' : ''}A de antes continua aqui, inteira, até a nova chegar.`
}

/** Verdade só quando tudo está no aparelho: o app e os 66 livros. */
export const tudoPronto = (s: SemInternet) => s.app && s.estado === 'pronto' && s.livros === s.total

/** A pessoa pediu ao aparelho para gastar menos internet. */
export const economia = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return Boolean(c?.saveData)
}

export function appGuardado() {
  if (!atual.app) mudar({ app: true })
}

export async function iniciarDownload(pedido = false) {
  if (controle) return
  const meu = (controle = new AbortController())
  try {
    const { size } = await livrosGuardados()
    mudar({ trocando: size < TOTAL_LIVROS && (await temTextoAnterior()) })
    if (size < TOTAL_LIVROS && economia() && !pedido) return mudar({ estado: 'esperando', livros: size })
    if (size < TOTAL_LIVROS) mudar({ estado: 'baixando', livros: size })
    const fim = await baixarTudo((livros) => mudar({ livros }), meu.signal)
    mudar({ estado: fim, ...(fim === 'pronto' && { trocando: false }) })
  } catch {
    mudar({ estado: 'indisponivel' })
  } finally {
    controle = null
  }
}

export const pararDownload = () => controle?.abort()
