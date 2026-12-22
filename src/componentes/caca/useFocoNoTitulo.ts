import { useEffect, useRef } from 'react'

/** Ao trocar de tela dentro do jogo, o botão tocado some. O foco vai para o título novo, no alto. */
export function useFocoNoTitulo() {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return
    scrollTo({ top: 0, behavior: 'instant' })
    titulo.current?.focus({ preventScroll: true })
  }, [])
  return titulo
}
