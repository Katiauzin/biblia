import { pesosDoCapitulo } from '@/nucleo/texto'
import { Tecido } from '../Tecido'
import type { Retomada } from './retomar'
import { useCapitulo } from './useCapitulo'

/** A faixa do capítulo: uma listra por versículo, tecida até onde a pessoa parou. */
export function Mapa({ r }: { r: Retomada }) {
  const { cap } = useCapitulo(r.l, r.c)
  return <Tecido pesos={cap ? pesosDoCapitulo(cap) : [1]} cores={(i) => (cap && cap.versos[i].v <= (r.v ?? 0) ? 'var(--x)' : 'var(--falta)')} altura={18} vao={2} />
}
