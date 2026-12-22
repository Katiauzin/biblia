'use client'
import { useEffect, useRef } from 'react'

/** Um intervalo maior que este quer dizer que o aparelho dormiu, e esse tempo não conta. */
const SALTO = 1000

/**
 * Tira do relógio o tempo que passa enquanto `correndo`. Chama `aoPassar` com os milissegundos de cada passo.
 * Para com o app escondido e com o aparelho dormindo. Quem usa guarda o que resta junto com a partida, para sobreviver a ir ler e voltar.
 */
export function useRelogio(correndo: boolean, aoPassar: (ms: number) => void) {
  const passar = useRef(aoPassar)
  useEffect(() => void (passar.current = aoPassar))
  useEffect(() => {
    if (!correndo) return
    let antes = performance.now()
    const passo = () => {
      const agora = performance.now()
      const ms = agora - antes
      antes = agora
      if (document.visibilityState === 'visible' && ms <= SALTO) passar.current(ms)
    }
    const t = setInterval(passo, 200)
    return () => clearInterval(t)
  }, [correndo])
}

/** "1:05" */
export const emMinutos = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
