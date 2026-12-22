'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** Falso com "Reduzir animações". */
export const semCalma = () => document.documentElement.dataset.calmo !== 'true'
const MOLA = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

const pecas = (caixa: HTMLElement | null) => [...(caixa?.querySelectorAll<HTMLElement>('[data-d]') ?? [])]

/** Chame a função devolvida antes de mudar a ordem: cada [data-d] dentro da caixa desliza de onde estava até o lugar novo. */
export function useDesliza(caixa: RefObject<HTMLElement | null>) {
  const antes = useRef<Map<string, DOMRect>>(null)
  useLayoutEffect(() => {
    const de = antes.current
    antes.current = null
    if (!de || !semCalma()) return
    for (const e of pecas(caixa.current)) {
      const a = de.get(e.dataset.d!)
      if (!a) continue
      for (const x of e.getAnimations()) if (x.id === 'desliza') x.cancel()
      const b = e.getBoundingClientRect()
      const [x, y] = [a.left - b.left, a.top - b.top]
      if (x || y) e.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 260, easing: MOLA, id: 'desliza' })
    }
  })
  return () => void (antes.current = new Map(pecas(caixa.current).map((e) => [e.dataset.d!, e.getBoundingClientRect()])))
}

/** Um balanço curto: não é este ainda. */
export function balancar(e: Element | null | undefined) {
  if (e && semCalma()) e.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: 'ease-out' })
}

/**
 * Dois toques rápidos no mesmo ponto contam um só. Onde a peça ou o item sai debaixo do dedo, o segundo toque cairia em outra coisa.
 * O teclado não passa por aqui.
 */
export function useUmToqueSo(janela = 350) {
  useEffect(() => {
    let antes = { t: -Infinity, x: 0, y: 0 }
    const olhar = (e: MouseEvent) => {
      if (!e.detail) return
      const repetido = e.timeStamp - antes.t < janela && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < 24
      if (repetido) {
        e.preventDefault()
        e.stopPropagation()
      }
      antes = { t: e.timeStamp, x: e.clientX, y: e.clientY }
    }
    addEventListener('click', olhar, true)
    return () => removeEventListener('click', olhar, true)
  }, [janela])
}

/**
 * Para o `ref` do título. O primeiro título é o de quem abriu a tela. Quando aparece outro no lugar dele (outra `key`),
 * a pessoa seguiu um passo: a tela volta ao alto e o foco vai para o título novo.
 * `fim`: o resultado, que tem o próprio título, está na tela. Depois dele, todo título é um passo.
 */
export function useTitulo(fim = false) {
  const primeiro = useRef<HTMLHeadingElement | 'fim'>(null)
  useEffect(() => {
    if (fim) primeiro.current ??= 'fim'
  }, [fim])
  return useCallback((h1: HTMLHeadingElement | null) => {
    if (!h1) return
    primeiro.current ??= h1
    if (primeiro.current === h1) return
    scrollTo({ top: 0, behavior: 'instant' })
    h1.focus({ preventScroll: true })
  }, [])
}
