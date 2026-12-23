'use client'
import { useCallback, useEffect, useState } from 'react'
import { carregarCapitulo } from '@/dados/biblia'
import type { Capitulo } from '@/nucleo/tipos'
import { lerTrecho } from '@/nucleo/trecho'

const chaveDe = (ref: string) => {
  const { l, c } = lerTrecho(ref)!
  return `${l}.${c}`
}

/**
 * Os capítulos dos trechos de uma lição. `de` fica sem valor enquanto carrega.
 * `erro` é verdadeiro quando um livro não está no aparelho e não há internet: ela tenta de novo sozinha quando a internet volta.
 */
export function useCapitulos(refs: readonly string[]): { de?: (ref: string) => Capitulo; erro: boolean; tentar: () => void } {
  const chave = [...new Set(refs.map(chaveDe))].join('|')
  const [r, setR] = useState<{ chave: string; caps?: ReadonlyMap<string, Capitulo> }>()
  const [vez, setVez] = useState(0)
  const tentar = useCallback(() => setVez((n) => n + 1), [])
  useEffect(() => {
    let vivo = true
    const l = chave.split('|')
    Promise.all(l.map((x) => carregarCapitulo(lerTrecho(x)!.l, lerTrecho(x)!.c))).then(
      (caps) => vivo && setR({ chave, caps: new Map(l.map((x, i) => [x, caps[i]])) }),
      () => vivo && setR({ chave }),
    )
    return () => void (vivo = false)
  }, [chave, vez])
  const { caps } = r?.chave === chave ? r : {}
  const erro = r?.chave === chave && !caps
  useEffect(() => {
    if (!erro) return
    addEventListener('online', tentar)
    return () => removeEventListener('online', tentar)
  }, [erro, tentar])
  return { de: caps && ((ref) => caps.get(chaveDe(ref))!), erro, tentar }
}
