import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { guardarPosicao } from '@/dados/banco'
import { acharVerso } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'
import { areaLivre, elementoDoVerso, irAoVerso } from './rolagem'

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

/** Versículo do topo e a distância dele até o cabeçalho. `fim` é a distância do fim dele, para quem já passou do texto. */
interface Topo {
  v: number
  dy: number
  fim: number
}

/** Teclas que rolam a página. */
const ROLA = /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/

/**
 * Acompanha a rolagem: o versículo do topo e quantos já passaram pela tela.
 * Guarda a posição quando a rolagem para e quando a pessoa sai, nunca a cada pixel.
 * `consulta` é a tela aberta em um versículo pedido, como o achado na busca: o lugar da leitura só muda se a pessoa rolar ou ouvir.
 */
export function usePosicao(l: string, c: number, texto: RefObject<HTMLElement | null>, consulta: boolean, ouvindo: boolean) {
  const [vistos, setVistos] = useState(0)
  const topo = useRef<Topo>({ v: 1, dy: 0, fim: 1 })
  const lendo = useRef(!consulta)

  /** Depois que as linhas mudam de largura, ou o texto é o de outra versão (`novo`), devolve a pessoa ao que ela estava vendo. */
  const voltarAoLugar = useCallback((novo?: Capitulo) => {
    // O bloco 18-19 de uma versão pode ser dois versículos na outra.
    if (novo) topo.current.v = acharVerso(novo, topo.current.v)?.v ?? topo.current.v
    const { v, dy, fim } = topo.current
    if (fim <= 0) irAoVerso(v, false, 1, fim)
    else irAoVerso(v, false, 0, Math.max(dy, 40 - (elementoDoVerso(v)?.offsetHeight ?? 0)))
  }, [])

  useEffect(() => {
    let quadro = 0
    let espera: ReturnType<typeof setTimeout> | undefined
    let guardado = 0
    let mediu = false
    let largura = innerWidth

    const guardar = () => {
      clearTimeout(espera)
      const { v } = topo.current
      if (!mediu || !lendo.current || v === guardado) return
      guardado = v
      void guardarPosicao(l, c, v)
      anotarNoHistorico(l, c, v)
    }
    const medir = () => {
      quadro = 0
      // O quadro pode chegar depois que o capítulo já saiu da tela.
      if (!texto.current) return
      const area = areaLivre()
      const caixas = [...texto.current.querySelectorAll<HTMLElement>('[data-v]')].map((e) => ({ v: Number(e.dataset.v), r: e.getBoundingClientRect() }))
      // Uma linha escondida pela metade ainda não conta como versículo do topo.
      let i = caixas.findIndex(({ r }) => r.bottom > area.topo + Math.min(24, r.height / 2))
      if (i < 0) i = caixas.length - 1
      // No texto corrido, o versículo que começa na linha em que o anterior termina é o que a pessoa vê no topo.
      const seguinte = caixas[i + 1]?.r
      if (seguinte && caixas[i].r.top < area.topo && seguinte.top >= area.topo && seguinte.top < caixas[i].r.bottom - 4) i++
      const { v, r } = caixas[i]
      topo.current = { v, dy: r.top - area.topo, fim: r.bottom - area.topo }
      mediu = true
      setVistos(Math.max(i, caixas.findLastIndex(({ r }) => r.bottom <= area.base)) + 1)
      agendar()
    }
    const agendar = () => {
      clearTimeout(espera)
      espera = setTimeout(guardar, 800)
    }
    const rolou = () => {
      quadro ||= requestAnimationFrame(medir)
    }
    const redimensionou = () => {
      if (mediu && innerWidth !== largura) voltarAoLugar()
      largura = innerWidth
      rolou()
    }
    const mexeu = (e: Event) => {
      if (lendo.current || (e instanceof KeyboardEvent && !ROLA.test(e.key))) return
      lendo.current = true
      agendar()
    }
    const saiu = () => document.visibilityState === 'hidden' && guardar()

    rolou()
    const tamanho = new ResizeObserver(rolou)
    tamanho.observe(texto.current!)
    addEventListener('scroll', rolou, { passive: true })
    addEventListener('wheel', mexeu, { passive: true })
    addEventListener('touchmove', mexeu, { passive: true })
    addEventListener('keydown', mexeu)
    addEventListener('resize', redimensionou)
    addEventListener('pagehide', guardar)
    document.addEventListener('visibilitychange', saiu)
    return () => {
      guardar()
      cancelAnimationFrame(quadro)
      tamanho.disconnect()
      removeEventListener('scroll', rolou)
      removeEventListener('wheel', mexeu)
      removeEventListener('touchmove', mexeu)
      removeEventListener('keydown', mexeu)
      removeEventListener('resize', redimensionou)
      removeEventListener('pagehide', guardar)
      document.removeEventListener('visibilitychange', saiu)
    }
  }, [l, c, texto, voltarAoLugar])

  useEffect(() => {
    if (ouvindo) lendo.current = true
  }, [ouvindo])

  return { vistos, topo, voltarAoLugar }
}
