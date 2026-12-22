'use client'
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { alturaCoberta } from '../leitura/rolagem'

export interface Arrasto {
  de: number
  para: number
  /** Quanto os outros andam para abrir espaço. */
  vao: number
}

/**
 * Arrastar um item de uma lista vertical por uma alça. A página rola sozinha perto das bordas.
 * `arrasto` diz de onde saiu e onde vai cair; `aoSoltar` recebe o mesmo, com o item ainda no lugar do dedo.
 */
export function useArrasto(lista: RefObject<HTMLElement | null>, aoSoltar: (de: number, para: number) => void) {
  const [arrasto, setArrasto] = useState<Arrasto>()
  const gesto = useRef<AbortController>(null)
  useEffect(() => () => gesto.current?.abort(), [])

  const pegar = (e: PointerEvent<HTMLElement>, de: number) => {
    if (!e.isPrimary || e.button || (gesto.current && !gesto.current.signal.aborted)) return
    const itens = [...lista.current!.children] as HTMLElement[]
    const caixas = itens.map((x) => ({ topo: x.offsetTop, fim: x.offsetTop + x.offsetHeight }))
    const meu = caixas[de]
    const vao = meu.fim - meu.topo + caixas[1].topo - caixas[0].fim
    const inicio = e.clientY + scrollY
    let y = e.clientY
    let para = de

    const seguir = () => {
      const d = Math.max(caixas[0].topo - meu.topo - 14, Math.min(caixas.at(-1)!.fim - meu.fim + 14, y + scrollY - inicio))
      itens[de].style.transform = `translateY(${d}px)`
      para = de
      caixas.forEach((c, i) => {
        const meio = (c.topo + c.fim) / 2
        if (i > de && meu.fim + d > meio) para = i
        if (i < de && meu.topo + d < meio) para = Math.min(para, i)
      })
      setArrasto((a) => (a?.para === para ? a : { de, para, vao }))
    }

    const alca: HTMLElement = e.currentTarget
    const fim = new AbortController()
    gesto.current = fim
    const so = { signal: fim.signal }
    alca.setPointerCapture(e.pointerId)
    alca.addEventListener(
      'pointermove',
      (m) => {
        y = m.clientY
        seguir()
      },
      so,
    )
    const largar = (vale: boolean) => {
      fim.abort()
      aoSoltar(de, vale ? para : de)
      itens[de].style.transform = ''
      setArrasto(undefined)
    }
    alca.addEventListener('pointerup', () => largar(true), so)
    alca.addEventListener('pointercancel', () => largar(false), so)

    const rolar = () => {
      if (fim.signal.aborted) return
      const baixo = innerHeight - alturaCoberta() - 48
      const v = y < 56 ? y - 56 : y > baixo ? y - baixo : 0
      if (v) {
        scrollBy({ top: Math.max(-12, Math.min(12, v / 4)), behavior: 'instant' })
        seguir()
      }
      requestAnimationFrame(rolar)
    }
    requestAnimationFrame(rolar)
    seguir()
  }

  /** Quanto o item do lugar `i` anda enquanto outro passa por ele. */
  const desvio = (i: number) => {
    if (!arrasto || i === arrasto.de) return 0
    const { de, para, vao } = arrasto
    return i > de && i <= para ? -vao : i < de && i >= para ? vao : 0
  }
  return { arrasto, pegar, desvio }
}
