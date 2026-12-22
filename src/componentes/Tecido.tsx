import type { CSSProperties } from 'react'
import css from './Tecido.module.css'

/** Pano listrado com a largura real das palavras, dos versículos ou dos livros. Só enfeite: não use para dar informação sozinha. */
export function Tecido({
  pesos,
  cores,
  altura,
  vao = 0,
  tecer = false,
  className = '',
}: {
  pesos: readonly number[]
  /** Lista que se repete ou uma função por listra. Use variáveis de base.css. */
  cores: readonly string[] | ((i: number) => string)
  altura: number
  vao?: number
  /** Anima ao aparecer. */
  tecer?: boolean
  className?: string
}) {
  // Fita estreita com vãos mostra quanto já foi lido: ali o fio só atrapalharia.
  const jeito = altura >= 64 ? css.grande : altura >= 30 ? css.medio : vao || altura < 12 ? css.liso : ''
  const cor = typeof cores === 'function' ? cores : (i: number) => cores[i % cores.length]
  return (
    <div className={`${css.tecido} ${jeito} ${vao ? '' : css.junto} ${tecer ? css.tece : ''} ${className}`} style={{ height: altura, gap: vao }} aria-hidden="true">
      {pesos.map((p, i) => (
        <i key={i} style={{ '--p': p, '--n': ((i / pesos.length) * 14).toFixed(2), background: cor(i) } as CSSProperties} />
      ))}
    </div>
  )
}
