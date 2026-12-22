'use client'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import css from './Avisos.module.css'

interface Aviso {
  id: number
  texto: string
  /** `focar`: quem apagou pelo teclado vai direto ao botão, porque o aviso fica longe, no fim da página. */
  acao?: { rotulo: string; fazer: () => void; focar?: boolean }
}

let passageiro: Aviso | null = null
let fixado: Aviso | null = null
let proximo = 1
const ouvintes = new Set<() => void>()
const mudou = () => ouvintes.forEach((f) => f())
export function fecharAviso(id: number) {
  if (passageiro?.id === id) passageiro = null
  if (fixado?.id === id) fixado = null
  mudou()
}

/** A pessoa está com o foco no aviso ou, onde existe mouse de verdade, com ele em cima. */
const emUso = (id: number) => {
  const e = document.querySelector(`[data-aviso="${id}"]`)
  return Boolean(e?.matches(':focus-within') || (matchMedia('(hover: hover)').matches && e?.matches(':hover')))
}

/**
 * Mensagem curta na base da tela. Com ação (como "Desfazer"), fica mais tempo e espera quem está nela.
 * Um aviso novo troca o anterior. O aviso fixo espera a pessoa: some enquanto outro aparece e volta depois.
 */
export function avisar(texto: string, acao?: Aviso['acao'], fixo = false): number {
  const id = proximo++
  if (fixo) fixado = { id, texto, acao }
  else passageiro = { id, texto, acao }
  mudou()
  const fechar = () => void (emUso(id) ? setTimeout(fechar, 2000) : fecharAviso(id))
  if (!fixo) setTimeout(fechar, acao ? 8000 : 3500)
  return id
}

export function Avisos() {
  const a = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => passageiro ?? fixado,
    () => null,
  )
  return (
    <div className={css.pilha} role="status">
      {a && <Aberto key={a.id} {...a} />}
    </div>
  )
}

function Aberto({ id, texto, acao }: Aviso) {
  const ref = useRef<HTMLDivElement>(null)
  /** Onde a pessoa estava antes de entrar no aviso. */
  const antes = useRef<HTMLElement | null>(null)
  const focar = acao?.focar

  useLayoutEffect(() => {
    const e = ref.current!
    if (focar) {
      antes.current = document.activeElement as HTMLElement
      e.querySelector('button')!.focus()
    }
    return () => {
      if (!e.contains(document.activeElement)) return
      const volta = antes.current?.isConnected ? antes.current : document.querySelector<HTMLElement>('h1')
      volta?.focus({ preventScroll: true })
    }
  }, [focar])

  return (
    <div
      ref={ref}
      className={css.aviso}
      data-aviso={id}
      onFocus={(e) => {
        const de = e.relatedTarget as HTMLElement | null
        if (de && !e.currentTarget.contains(de)) antes.current = de
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') fecharAviso(id)
        // Quem foi trazido para cá segue de onde estava, e não do fim da página.
        else if (e.key === 'Tab' && focar && antes.current?.isConnected) antes.current.focus()
        else return
        e.preventDefault()
      }}
    >
      <span id={`aviso-${id}`}>{texto}</span>
      {acao && (
        <button
          type="button"
          aria-describedby={`aviso-${id}`}
          onClick={() => {
            acao.fazer()
            fecharAviso(id)
          }}
        >
          {acao.rotulo}
        </button>
      )}
    </div>
  )
}
