import type { KeyboardEvent } from 'react'

const PASSO: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }

/** Setas do teclado entre os botões marcados com `data-celula`. O Tab continua passando por todos. */
export function andarComSetas(e: KeyboardEvent<HTMLElement>) {
  const passo = PASSO[e.key]
  const daqui = (e.target as HTMLElement).closest<HTMLElement>('[data-celula]')
  if (!passo || !daqui || e.altKey || e.ctrlKey || e.metaKey) return
  e.preventDefault()
  const todas = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-celula]')]
  if (passo[0]) return todas[todas.indexOf(daqui) + passo[0]]?.focus()
  // Para cima e para baixo vale o que se vê: a célula mais perto na linha seguinte. Contar em linhas, e não em pixels, serve também enquanto elas se mexem.
  const a = daqui.getBoundingClientRect()
  let melhor: HTMLElement | undefined
  let menor = Infinity
  for (const c of todas) {
    const b = c.getBoundingClientRect()
    const linhas = Math.round(((b.top - a.top) * passo[1]) / a.height)
    if (linhas < 1) continue
    const distancia = linhas * 1e5 + Math.abs(b.left - a.left)
    if (distancia < menor) {
      menor = distancia
      melhor = c
    }
  }
  melhor?.focus()
}
