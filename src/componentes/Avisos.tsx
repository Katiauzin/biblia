'use client'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import css from './Avisos.module.css'
import { Icone } from './Icone'
import { emJogo } from './jogar/lista'

interface Aviso {
  id: number
  texto: string
  /**
   * `focar`: quem apagou pelo teclado vai direto ao botão, porque o aviso fica longe, no fim da página.
   * `soFecha`: o botão é o próprio jeito de fechar. Não há outro ao lado, e a tecla Esc vale como ele.
   */
  acao?: { rotulo: string; fazer: () => void; focar?: boolean; soFecha?: boolean }
  /** Fica até a pessoa agir ou fechar. */
  fixo?: boolean
}

let passageiro: Aviso | null = null
/** Aparece o primeiro. Os outros esperam a vez. */
let fixados: Aviso[] = []
let proximo = 1
const ouvintes = new Set<() => void>()
const mudou = () => ouvintes.forEach((f) => f())
export function fecharAviso(id: number) {
  if (passageiro?.id === id) passageiro = null
  fixados = fixados.filter((a) => a.id !== id)
  mudou()
}

/** Quem segue para outro passo na mesma tela já deixou para trás o que o aviso oferecia. Os fixos ficam. */
export function fecharPassageiro() {
  passageiro = null
  mudou()
}

/** A pessoa está com o foco no aviso ou, onde existe mouse de verdade, com ele em cima. */
const emUso = (id: number) => {
  const e = document.querySelector(`[data-aviso="${id}"]`)
  return Boolean(e?.matches(':focus-within') || (matchMedia('(hover: hover)').matches && e?.matches(':hover')))
}

/**
 * Mensagem curta na base da tela. Com ação (como "Desfazer"), fica mais tempo e espera quem está nela.
 * Um aviso novo troca o anterior. O aviso fixo espera a pessoa: some enquanto outro aparece ou durante um jogo, e volta depois.
 * `antes`: passa na frente dos fixos que já esperavam, porque sem ele a pessoa perderia o que guardou.
 */
export function avisar(texto: string, acao?: Aviso['acao'], fixo: boolean | 'antes' = false): number {
  const id = proximo++
  const novo: Aviso = { id, texto, acao, fixo: Boolean(fixo) }
  if (fixo === 'antes') fixados = [novo, ...fixados]
  else if (fixo) fixados = [...fixados.filter((a) => a.texto !== texto), novo]
  else passageiro = novo
  mudou()
  const fechar = () => void (emUso(id) ? setTimeout(fechar, 2000) : fecharAviso(id))
  if (!fixo) setTimeout(fechar, acao ? 8000 : 3500)
  return id
}

export function Avisos() {
  const jogando = emJogo(usePathname())
  const a = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    // Embaixo estão as alternativas e os botões do jogo, e o relógio não para.
    () => passageiro ?? (jogando ? null : (fixados[0] ?? null)),
    () => null,
  )
  return (
    <div className={css.pilha} role="status">
      {a && <Aberto key={a.id} {...a} />}
    </div>
  )
}

function Aberto({ id, texto, acao, fixo }: Aviso) {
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
        if (e.key === 'Escape') {
          if (acao?.soFecha) acao.fazer()
          fecharAviso(id)
        }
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
      {fixo && !acao?.soFecha && (
        <button type="button" className={css.fecha} aria-label="Fechar aviso" onClick={() => fecharAviso(id)}>
          <Icone nome="fecha" tamanho={20} />
        </button>
      )}
    </div>
  )
}
