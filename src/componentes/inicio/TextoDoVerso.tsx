import type { Versiculo } from '@/nucleo/tipos'

/** Texto do versículo, com as palavras acrescentadas pelo tradutor em itálico. Sem notas. */
export function TextoDoVerso({ verso }: { verso: Versiculo }) {
  return verso.p.map((x, i) => (typeof x === 'string' ? x : 'a' in x ? <i key={i}>{x.a}</i> : null))
}
