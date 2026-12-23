'use client'
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react'

const ESPERA = 350

/** Para a caixa em volta do jogo: dois toques rápidos contam um só, mesmo em botões diferentes, e segurar Enter não repete a ação. */
export function useUmToque() {
  const livre = useRef(0)
  return {
    onClickCapture(e: MouseEvent) {
      if (!(e.target as Element).closest('a, button')) return
      if (e.timeStamp >= livre.current) return void (livre.current = e.timeStamp + ESPERA)
      e.preventDefault()
      e.stopPropagation()
    },
    onKeyDownCapture: (e: KeyboardEvent) => void (e.repeat && e.key === 'Enter' && e.preventDefault()),
  }
}

/** Os números escolhem, na ordem da tela, e Enter segue. `mais` são outras teclas que também escolhem, com o lugar de cada uma. Liga antes de a tela aparecer: a tecla vale desde o primeiro instante. */
export function useTeclas(aoEscolher: (n: number) => void, aoSeguir?: () => void, mais: Readonly<Record<string, number>> = {}) {
  useLayoutEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[1-9]$/.test(e.key)) aoEscolher(Number(e.key) - 1)
      else if (e.key.toLowerCase() in mais) aoEscolher(mais[e.key.toLowerCase()])
      else if (e.key === 'Enter' && !(e.target as Element).closest('a, button')) aoSeguir?.()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })
}

/** No resultado, quem sai para outro lugar que não a leitura encontra uma partida nova quando voltar ao jogo. Vale para o botão, o menu e o gesto de voltar. */
export function useAoDeixar(esquecer: () => void) {
  useEffect(() => {
    const aqui = location.pathname
    return () => {
      if (location.pathname !== aqui && location.pathname !== '/ler') esquecer()
    }
  }, [esquecer])
}

/** Chame depois que o retorno aparece, já com o foco. Em tela baixa ele não fica preso embaixo: é preciso rolar para a ação de seguir aparecer. */
export function mostrarRetorno() {
  const r = document.activeElement
  if (r && getComputedStyle(r).position !== 'sticky') r.scrollIntoView({ block: 'end', behavior: 'instant' })
}
