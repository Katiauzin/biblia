'use client'
import { useLayoutEffect, useState, type CSSProperties } from 'react'
import css from './Cortina.module.css'

let pedida = false
/** Chame ao tocar em um jogo: a tela dele abre como um tecido que se recolhe. */
export const pedirCortina = () => void (pedida = true)

const FIOS: [largura: number, cor: string][] = [[3, 'acafrao'], [1, 'jenipapo'], [4, 'urucum'], [2, 'mate'], [3, 'acafrao'], [1, 'pau'], [2, 'algodao']]

/** Só aparece para quem veio da tela Jogar. Com "Reduzir animações", nem existe. */
export function Cortina() {
  const [aberta, setAberta] = useState(false)
  useLayoutEffect(() => {
    if (!pedida) return
    pedida = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá para saber de onde a pessoa veio depois de montar
    setAberta(document.documentElement.dataset.calmo !== 'true')
  }, [])
  if (!aberta) return null
  return (
    <div className={css.cortina} aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget.lastChild && setAberta(false)}>
      {FIOS.map(([w, cor], n) => (
        <i key={n} style={{ '--w': w, '--k': `var(--${cor})`, '--n': n } as CSSProperties} />
      ))}
    </div>
  )
}
