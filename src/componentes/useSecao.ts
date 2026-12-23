import { useEffect, type RefObject } from 'react'

/**
 * Quem chega por um link para uma parte da tela, como `/voce?ver=tecidos#tecidos`, cai direto nela.
 * O `#` sozinho não basta: ele se perde quando a tela recarrega porque saiu uma versão nova do app.
 */
export function useSecao(nome: string, secao: RefObject<HTMLElement | null>, pronta = true) {
  useEffect(() => {
    if (pronta && (location.hash === `#${nome}` || new URLSearchParams(location.search).get('ver') === nome)) secao.current?.scrollIntoView()
  }, [nome, secao, pronta])
}
