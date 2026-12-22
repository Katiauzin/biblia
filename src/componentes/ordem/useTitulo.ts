import { useCallback, useEffect, useRef } from 'react'

/**
 * Para o `ref` do título. Quem abre a tela encontra o foco nele, sem rolar: na volta da leitura, a página fica onde estava.
 * Quando aparece outro título no lugar (outra `key`), a pessoa seguiu um passo: a tela volta ao alto e o foco vai para o novo.
 * `fim`: o resultado, que tem o próprio título, está na tela. Depois dele, todo título é um passo.
 */
export function useTitulo(fim = false) {
  const antes = useRef<HTMLHeadingElement | 'fim'>(null)
  useEffect(() => {
    if (fim) antes.current = 'fim'
  }, [fim])
  return useCallback((h1: HTMLHeadingElement | null) => {
    if (!h1 || h1 === antes.current) return
    if (antes.current) scrollTo({ top: 0, behavior: 'instant' })
    if (antes.current || document.activeElement === document.body) h1.focus({ preventScroll: true })
    antes.current = h1
  }, [])
}
