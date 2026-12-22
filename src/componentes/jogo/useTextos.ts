'use client'
import { useCallback, useEffect, useState } from 'react'
import { carregarCapitulo } from '@/dados/biblia'
import { lerTrecho, textoDoTrecho } from '@/nucleo/trecho'

/** O texto de um trecho (GEN.1.1), sempre da Bíblia do app. */
export async function textoDaBiblia(ref: string): Promise<string> {
  const t = lerTrecho(ref)
  if (!t) throw new Error(`Trecho inválido: ${ref}`)
  return textoDoTrecho(await carregarCapitulo(t.l, t.c), t)
}

/**
 * Busca o texto dos trechos de uma partida. `textos` fica sem valor enquanto carrega.
 * `erro` é verdadeiro quando um livro não está no aparelho e não há internet: ela tenta de novo sozinha quando a internet volta.
 */
export function useTextos(refs: readonly string[] | undefined): { textos?: ReadonlyMap<string, string>; erro: boolean; tentar: () => void } {
  const chave = refs?.join('|') ?? ''
  const [r, setR] = useState<{ chave: string; textos?: ReadonlyMap<string, string> }>()
  const [vez, setVez] = useState(0)
  const tentar = useCallback(() => setVez((n) => n + 1), [])
  useEffect(() => {
    if (!chave) return
    let vivo = true
    const l = chave.split('|')
    Promise.all(l.map(textoDaBiblia)).then(
      (t) => vivo && setR({ chave, textos: new Map(l.map((x, i) => [x, t[i]])) }),
      () => vivo && setR({ chave }),
    )
    return () => void (vivo = false)
  }, [chave, vez])
  const meu = r?.chave === chave ? r : undefined
  const erro = Boolean(meu && !meu.textos)
  useEffect(() => {
    if (!erro) return
    addEventListener('online', tentar)
    return () => removeEventListener('online', tentar)
  }, [erro, tentar])
  return { textos: meu?.textos, erro, tentar }
}
