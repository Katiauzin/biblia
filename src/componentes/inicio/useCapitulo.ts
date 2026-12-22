import { useCallback, useEffect, useState } from 'react'
import { carregarCapitulo } from '@/dados/biblia'
import type { Capitulo } from '@/nucleo/tipos'

/** Abre um capítulo. Se faltou internet, tenta de novo sozinho quando ela volta. */
export function useCapitulo(l?: string, c?: number) {
  const chave = l && c ? `${l}.${c}` : ''
  const [r, setR] = useState<{ chave: string; cap?: Capitulo }>()
  const [vez, setVez] = useState(0)
  const tentar = useCallback(() => setVez((n) => n + 1), [])

  useEffect(() => {
    if (!l || !c) return
    let vivo = true
    carregarCapitulo(l, c).then(
      (cap) => vivo && setR({ chave: `${l}.${c}`, cap }),
      () => vivo && setR({ chave: `${l}.${c}` }),
    )
    return () => void (vivo = false)
  }, [l, c, vez])

  const meu = r?.chave === chave ? r : undefined
  const erro = Boolean(meu && !meu.cap)
  useEffect(() => {
    if (!erro) return
    addEventListener('online', tentar)
    return () => removeEventListener('online', tentar)
  }, [erro, tentar])

  return { cap: meu?.cap, erro, tentar }
}
