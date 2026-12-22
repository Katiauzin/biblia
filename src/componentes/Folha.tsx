'use client'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { BotaoIcone } from './Botao'
import css from './Folha.module.css'

const abrir = (d: HTMLDialogElement, modal: boolean) => (modal ? d.showModal() : d.show())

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
    if (!d.open) abrir(d, modal)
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

  // O teclado do celular cobre a base da tela: a folha sobe junto com ele.
  useEffect(() => {
    const tela = visualViewport
    if (!tela) return
    const subir = () => {
      // O iPhone, além de abrir o teclado, pode deslizar a tela para mostrar o campo. Já o zoom com dois dedos também encolhe a parte à vista, e ele não é teclado.
      const coberto = innerHeight - tela.height * tela.scale - (tela.scale === 1 ? tela.offsetTop : 0)
      ref.current?.style.setProperty('--teclado', `${Math.max(0, Math.round(coberto))}px`)
    }
    tela.addEventListener('resize', subir)
    tela.addEventListener('scroll', subir)
    return () => {
      tela.removeEventListener('resize', subir)
      tela.removeEventListener('scroll', subir)
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`${css.folha} ${modal ? '' : css.solta} ${className}`}
      aria-labelledby={id}
      // Sem isto, a folha solta não recebe o pedido de fechar do navegador, e o voltar do Android sai da tela.
      closedby="closerequest"
      onCancel={(e) => {
        e.preventDefault()
        aoFechar()
      }}
      onClose={(e) => {
        // No segundo voltar sem um toque no meio, o navegador fecha sem perguntar. Quem decide é a tela, que pode ter texto por guardar.
        const d = e.currentTarget
        if (d.open || !d.isConnected) return
        abrir(d, modal)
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
