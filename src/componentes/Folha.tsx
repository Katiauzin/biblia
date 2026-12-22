'use client'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { BotaoIcone } from './Botao'
import css from './Folha.module.css'

/**
 * Painel que sobe da base da tela.
 * `modal` (padrão) escurece o fundo e prende o foco. Sem modal, a pessoa continua mexendo no texto.
 * Fecha com Esc, com o X, com o voltar do Android e, se for modal, tocando fora.
 */
export function Folha({
  titulo,
  aoFechar,
  modal = true,
  children,
  className = '',
}: {
  titulo: ReactNode
  aoFechar: () => void
  modal?: boolean
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const fechar = useRef(aoFechar)
  useEffect(() => {
    fechar.current = aoFechar
  })

  useEffect(() => {
    const d = ref.current!
    const antes = document.activeElement as HTMLElement | null
    if (!d.open) {
      if (modal) d.showModal()
      else d.show()
    }
    d.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal && !document.querySelector('dialog:modal')) fechar.current()
    }
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('keydown', esc)
      if (d.contains(document.activeElement) || document.activeElement === document.body) antes?.focus({ preventScroll: true })
      d.close()
    }
  }, [modal])

  return (
    <dialog
      ref={ref}
      className={`${css.folha} ${modal ? '' : css.solta} ${className}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        aoFechar()
      }}
      onClick={(e) => {
        if (modal && e.target === e.currentTarget) aoFechar()
      }}
    >
      <div className={css.fita} aria-hidden="true" />
      <div className={css.topo}>
        <h2 id={id} tabIndex={-1}>
          {titulo}
        </h2>
        <BotaoIcone rotulo="Fechar" nome="fecha" onClick={aoFechar} />
      </div>
      <div className={css.corpo}>{children}</div>
    </dialog>
  )
}
