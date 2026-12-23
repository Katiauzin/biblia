'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { normalizar } from '@/nucleo/texto'
import type { Casa } from '@/nucleo/palavra'
import { Sinal } from './Retalhos'
import css from './Teclado.module.css'

const LINHAS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
const NOME: Record<Casa, string> = { certa: 'no lugar certo', perto: 'em outro lugar', fora: 'fora da palavra' }

/** As letras na tela, para não abrir o teclado do celular. Acento e cedilha não existem nos jogos de letras. */
export function Teclado({ aoTocar, aoApagar, conhecidas, antes, desligado }: { aoTocar: (letra: string) => void; aoApagar: () => void; conhecidas?: ReadonlyMap<string, Casa>; /** Uma tecla a mais, antes do Z. */ antes?: ReactNode; desligado?: boolean }) {
  return (
    // O foco não fica na tecla tocada: com um teclado de verdade, Enter tocaria nela de novo.
    <div className={css.teclado} role="group" aria-label="Teclado" onMouseDown={(e) => e.preventDefault()}>
      {LINHAS.map((linha, n) => (
        <div key={linha} className={css.linha} data-antes={n === 2 && antes ? true : undefined}>
          {n === 2 && antes}
          {[...linha].map((letra) => {
            const casa = conhecidas?.get(letra)
            return (
              <button key={letra} type="button" data-letra className={css.tecla} data-casa={casa} aria-label={casa ? `${letra}, ${NOME[casa]}` : letra} aria-disabled={desligado} onClick={() => aoTocar(letra)}>
                <span>{letra}</span>
                {casa && <Sinal casa={casa} />}
              </button>
            )
          })}
          {n === 2 && (
            <button type="button" data-letra className={`${css.tecla} ${css.apagar}`} aria-label="Apagar" aria-disabled={desligado} onClick={aoApagar}>
              <svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true" focusable="false">
                <path d="M8 5h13v14H8l-6-7zM11.5 9l6 6M17.5 9l-6 6" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

/** O teclado de verdade, em qualquer lugar da tela. Quem escreve em um campo escreve nele. */
export function useTecladoDeVerdade(ligado: boolean, { letra, apagar, enter, seta }: { letra: (x: string) => void; apagar: () => void; enter?: () => void; seta?: (dl: number, dc: number) => void }) {
  const ouvir = useRef<(e: KeyboardEvent) => void>(null)
  useEffect(() => {
    ouvir.current = (e) => {
      const alvo = e.target as Element
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || alvo.closest?.('input, textarea, select, dialog')) return
      const s = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
      const x = normalizar(e.key).toUpperCase()
      if (/^[A-Z]$/.test(x) && !e.repeat) letra(x)
      else if (e.key === 'Backspace') apagar()
      else if (s && seta) seta(s[0], s[1])
      // Em cima de um botão ou link, Enter é dele.
      else if (e.key === 'Enter' && enter && !e.repeat && !alvo.closest?.('a, button')) enter()
      else return
      e.preventDefault()
    }
  })
  useEffect(() => {
    if (!ligado) return
    const f = (e: KeyboardEvent) => ouvir.current?.(e)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [ligado])
}

/** Dois toques rápidos no mesmo ponto contam um só, menos nas letras: “erros” pede dois toques seguidos na mesma. */
export function useUmToqueForaDasLetras() {
  useEffect(() => {
    let antes = { t: -Infinity, x: 0, y: 0 }
    const olhar = (e: MouseEvent) => {
      if (!e.detail || (e.target as Element).closest('[data-letra]')) return
      if (e.timeStamp - antes.t < 350 && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < 24) {
        e.preventDefault()
        e.stopPropagation()
      }
      antes = { t: e.timeStamp, x: e.clientX, y: e.clientY }
    }
    addEventListener('click', olhar, true)
    return () => removeEventListener('click', olhar, true)
  }, [])
}
