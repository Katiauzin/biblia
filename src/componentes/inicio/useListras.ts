'use client'
import { useState, useSyncExternalStore } from 'react'

const CHAVE = 'graoagrao.listras'
const VEZES = 3
let antes: number | undefined
/** Quantas vezes o app já tinha sido aberto aqui, contadas só até a terceira. Trocar de aba no menu não é outra visita. */
function visitas() {
  if (antes !== undefined) return antes
  try {
    antes = Number(localStorage.getItem(CHAVE)) || 0
    if (antes < VEZES) localStorage.setItem(CHAVE, `${antes + 1}`)
  } catch {
    antes = 0
  }
  return antes
}

/** O que o pano quer dizer aparece sozinho nas primeiras visitas. Depois, para quem toca nele. */
export function useListras(): [explica: boolean, mudar: () => void] {
  const novata = useSyncExternalStore(() => () => {}, () => visitas() < VEZES, () => false)
  const [aberta, setAberta] = useState<boolean>()
  const explica = aberta ?? novata
  return [explica, () => setAberta(!explica)]
}
