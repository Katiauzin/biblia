'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'

const PRAZO = 3000
const semBanco = () => !globalThis.indexedDB

/**
 * Uma consulta ao aparelho que a tela não espera para sempre. Sem banco nenhum, ou com um banco que não responde
 * no prazo, vale a reserva, até a resposta chegar. Sem valor enquanto lê.
 */
export function useConsulta<T, R>(f: () => Promise<T | undefined>, deps: unknown[], reserva: R, antes?: T): T | R | undefined {
  const lido = useLiveQuery(f, deps, antes)
  const falta = useSyncExternalStore(() => () => {}, semBanco, () => false)
  const [venceu, setVenceu] = useState(false)
  const espera = lido === undefined
  useEffect(() => {
    if (!espera) return
    const t = setTimeout(setVenceu, PRAZO, true)
    return () => clearTimeout(t)
  }, [espera])
  return espera && (falta || venceu) ? reserva : lido
}
