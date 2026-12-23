import { useCallback, useEffect, useState } from 'react'
import { carregarCapitulo } from '@/dados/biblia'
import type { Capitulo } from '@/nucleo/tipos'
import { BASE, type IdVersao } from '@/nucleo/versoes'

/** Abre um capítulo. Se faltou internet, tenta de novo sozinho quando ela volta. */
export function useCapitulo(l?: string, c?: number, versao: IdVersao = BASE) {
  const chave = l && c ? `${versao}/${l}.${c}` : ''
  const [r, setR] = useState<{ chave: string; cap?: Capitulo }>()
  const [vez, setVez] = useState(0)
  const tentar = useCallback(() => setVez((n) => n + 1), [])

  useEffect(() => {
    if (!l || !c) return
    let vivo = true
    carregarCapitulo(l, c, versao).then(
      (cap) => vivo && setR({ chave, cap }),
      () => vivo && setR({ chave }),
    )
    return () => void (vivo = false)
  }, [chave, l, c, versao, vez])

  const meu = r?.chave === chave ? r : undefined
  const erro = Boolean(meu && !meu.cap)
  useEffect(() => {
    if (!erro) return
    addEventListener('online', tentar)
    return () => removeEventListener('online', tentar)
  }, [erro, tentar])

  return { cap: meu?.cap, erro, tentar }
}
