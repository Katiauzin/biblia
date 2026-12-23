'use client'
import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import css from './Mesa.module.css'
import { emFileiras, QUATRO } from './partida'

interface Medida {
  cabe: number
  vao: number
  /** Quanto cada retalho pede, com a folga de dentro. */
  largura: ReadonlyMap<string, number>
}

/** Mede as palavras com a letra que está na tela. `todos` são os 16 do quadro: o jeito da mesa não muda no meio do jogo. */
function useMedida(caixa: RefObject<HTMLElement | null>, todos: readonly string[]) {
  const [m, setM] = useState<Medida>()
  useLayoutEffect(() => {
    const e = caixa.current!
    let antes = ''
    const medir = () => {
      const r = e.querySelector('button')
      if (!r) return
      const s = getComputedStyle(r)
      const letra = document.createElement('canvas').getContext('2d')!
      letra.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
      const folga = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + 2
      const largura = new Map(todos.map((x) => [x, Math.ceil(letra.measureText(x).width + folga)]))
      const { paddingLeft, paddingRight, rowGap } = getComputedStyle(e)
      const cabe = e.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
      const agora = [cabe, ...largura.values()].join()
      if (agora === antes) return
      antes = agora
      setM({ cabe, vao: parseFloat(rowGap), largura })
    }
    medir()
    const olho = new ResizeObserver(medir)
    olho.observe(e)
    let vivo = true
    // A letra do app pode chegar depois da primeira medida.
    void document.fonts.ready.then(() => vivo && medir())
    return () => {
      vivo = false
      olho.disconnect()
    }
  }, [caixa, todos])
  return m
}

/**
 * Os retalhos que faltam. Se todos cabem em quatro colunas iguais, é uma grade. Se não, cada retalho tem a largura da
 * sua palavra, como em uma colcha: a letra não encolhe e nenhuma palavra é cortada.
 */
export function Mesa({ caixa, todos, ordem, escolhidos, aoTocar }: { caixa: RefObject<HTMLDivElement | null>; todos: readonly string[]; ordem: readonly string[]; escolhidos: readonly string[]; aoTocar: (item: string) => void }) {
  const m = useMedida(caixa, todos)
  const iguais = m && Math.max(...m.largura.values()) <= (m.cabe - (QUATRO - 1) * m.vao) / QUATRO
  const fileiras = useMemo(() => {
    const quantos = !m || iguais ? ordem.flatMap((_, i) => (i % QUATRO ? [] : [QUATRO])) : emFileiras(ordem.map((x) => m.largura.get(x) ?? 0), m.cabe, m.vao)
    return quantos.map((n, i) => {
      const de = quantos.slice(0, i).reduce((a, b) => a + b, 0)
      return ordem.slice(de, de + n)
    })
  }, [m, iguais, ordem])
  return (
    <div ref={caixa} role="group" aria-label="Retalhos" className={css.mesa} data-iguais={iguais}>
      {fileiras.map((f, i) => (
        <div key={i} className={css.fileira}>
          {f.map((x) => (
            <button key={x} type="button" data-d={x} aria-pressed={escolhidos.includes(x)} className={css.retalho} onClick={() => aoTocar(x)}>
              {x}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
