import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { casasEntre, prender } from '@/nucleo/caca'

const PASSO: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }
const daCasa = (e: { target: EventTarget }) => Number((e.target as Element).closest<HTMLElement>('[data-k]')?.dataset.k ?? NaN)

/**
 * Como a pessoa marca uma linha na grade: arrastando, tocando nas duas pontas, ou com as setas e Enter.
 * `aoMarcar` recebe a primeira e a última casa.
 */
export function useTraco(lado: number, parado: boolean, aoMarcar: (de: number, ate: number) => void, aoComecar: () => void) {
  /** A primeira ponta, quando a pessoa toca em vez de arrastar. */
  const [ponta, setPonta] = useState<number>()
  const [arrasto, setArrasto] = useState<{ de: number; ate: number }>()
  /** A casa que recebe o Tab. */
  const [foco, setFoco] = useState(0)
  const dedo = useRef<{ id: number; de: number; ate: number; andou: boolean } | null>(null)
  /** O navegador manda um clique depois do arrasto. Ele não é um toque. */
  const arrastou = useRef(false)

  const onde = (e: PointerEvent): [y: number, x: number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientY - r.top) / r.height) * lado, ((e.clientX - r.left) / r.width) * lado]
  }
  const soltar = () => {
    dedo.current = null
    setArrasto(undefined)
  }
  const marcar = (k: number) => {
    setFoco(k)
    aoComecar()
    if (ponta === undefined) return setPonta(k)
    // Fora de linha com a primeira: a pessoa mudou de ideia, e esta passa a ser a primeira.
    if (k !== ponta && !casasEntre(lado, ponta, k)) return setPonta(k)
    setPonta(undefined)
    if (k !== ponta) aoMarcar(ponta, k)
  }

  return {
    ponta,
    foco,
    setFoco,
    /** O que aparece pintado agora: o arrasto ou, no teclado, da primeira ponta até onde está o foco. */
    traco: arrasto ?? (ponta === undefined ? undefined : { de: ponta, ate: casasEntre(lado, ponta, foco) ? foco : ponta }),
    eventos: {
      onPointerDown(e: PointerEvent) {
        arrastou.current = false
        if (parado || !e.isPrimary || e.button) return
        const de = daCasa(e)
        if (Number.isNaN(de)) return
        dedo.current = { id: e.pointerId, de, ate: de, andou: false }
        setArrasto({ de, ate: de })
      },
      onPointerMove(e: PointerEvent) {
        const d = dedo.current
        if (!d || d.id !== e.pointerId) return
        if (!e.buttons) return soltar()
        const ate = prender(lado, d.de, ...onde(e))
        if (ate === d.ate) return
        if (!d.andou) {
          d.andou = true
          e.currentTarget.setPointerCapture(e.pointerId)
          setPonta(undefined)
          aoComecar()
        }
        d.ate = ate
        setArrasto({ de: d.de, ate })
      },
      onPointerUp(e: PointerEvent) {
        const d = dedo.current
        if (!d || d.id !== e.pointerId) return
        soltar()
        if (!d.andou) return
        arrastou.current = true
        setFoco(d.ate)
        if (d.ate !== d.de) aoMarcar(d.de, d.ate)
      },
      onPointerCancel: soltar,
      onClick(e: MouseEvent) {
        const k = daCasa(e)
        if (parado || Number.isNaN(k) || (e.detail && arrastou.current)) return
        marcar(k)
      },
      onKeyDown(e: KeyboardEvent<HTMLElement>) {
        const k = daCasa(e)
        if (Number.isNaN(k) || e.altKey || e.ctrlKey || e.metaKey) return
        if (e.key === 'Escape') return setPonta(undefined)
        const l = Math.floor(k / lado)
        const c = k % lado
        const [dl, dc] = PASSO[e.key] ?? [0, e.key === 'Home' ? -c : e.key === 'End' ? lado - 1 - c : 0]
        if (!dl && !dc) return
        e.preventDefault()
        const [nl, nc] = [l + dl, c + dc]
        if (nl < 0 || nl >= lado || nc < 0 || nc >= lado) return
        setFoco(nl * lado + nc)
        e.currentTarget.querySelector<HTMLElement>(`[data-k="${nl * lado + nc}"]`)?.focus()
      },
    },
  }
}
