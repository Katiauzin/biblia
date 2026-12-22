import { useEffect, useRef, useState, type RefObject } from 'react'
import { guardarPosicao } from '@/dados/banco'
import { areaLivre } from './rolagem'

/** Só escreve no histórico se a página ainda for a deste capítulo. */
export function anotarNoHistorico(l: string, c: number, verso: number) {
  const q = new URLSearchParams(location.search)
  if (location.pathname !== '/ler' || q.get('l') !== l || Number(q.get('c')) !== c) return
  try {
    history.replaceState({ ...history.state, verso }, '')
  } catch {}
}

/** Versículo em que a pessoa estava nesta entrada do histórico. Vale ao voltar e ao recarregar. */
export const versoDoHistorico = (): number | undefined => {
  const v: unknown = history.state?.verso
  return typeof v === 'number' ? v : undefined
}

/**
 * Acompanha a rolagem: o versículo do topo e quantos já passaram pela tela.
 * Guarda a posição quando a rolagem para e quando a pessoa sai, nunca a cada pixel.
 */
export function usePosicao(l: string, c: number, texto: RefObject<HTMLElement | null>) {
  const [vistos, setVistos] = useState(0)
  /** `dy` é a distância entre o versículo do topo e o cabeçalho. */
  const topo = useRef({ v: 1, dy: 0 })

  useEffect(() => {
    let quadro = 0
    let espera: ReturnType<typeof setTimeout> | undefined
    let guardado = 0
    let mediu = false

    const guardar = () => {
      clearTimeout(espera)
      const { v } = topo.current
      if (!mediu || v === guardado) return
      guardado = v
      void guardarPosicao(l, c, v)
      anotarNoHistorico(l, c, v)
    }
    const medir = () => {
      quadro = 0
      // O quadro pode chegar depois que o capítulo já saiu da tela.
      if (!texto.current) return
      const area = areaLivre()
      const versos = [...texto.current.querySelectorAll<HTMLElement>('[data-v]')]
      let passou = 0
      let primeiro: { v: number; dy: number } | undefined
      for (const [i, e] of versos.entries()) {
        const r = e.getBoundingClientRect()
        // Uma linha escondida pela metade ainda não conta como versículo do topo.
        if (!primeiro && r.bottom > area.topo + Math.min(24, r.height / 2)) {
          primeiro = { v: Number(e.dataset.v), dy: r.top - area.topo }
          passou = i + 1
        }
        if (r.bottom <= area.base) passou = i + 1
      }
      if (primeiro) topo.current = primeiro
      mediu = true
      setVistos(passou)
      clearTimeout(espera)
      espera = setTimeout(guardar, 800)
    }
    const rolou = () => {
      quadro ||= requestAnimationFrame(medir)
    }
    const saiu = () => document.visibilityState === 'hidden' && guardar()

    rolou()
    const tamanho = new ResizeObserver(rolou)
    tamanho.observe(texto.current!)
    addEventListener('scroll', rolou, { passive: true })
    addEventListener('resize', rolou)
    addEventListener('pagehide', guardar)
    document.addEventListener('visibilitychange', saiu)
    return () => {
      guardar()
      cancelAnimationFrame(quadro)
      tamanho.disconnect()
      removeEventListener('scroll', rolou)
      removeEventListener('resize', rolou)
      removeEventListener('pagehide', guardar)
      document.removeEventListener('visibilitychange', saiu)
    }
  }, [l, c, texto])

  return { vistos, topo }
}
