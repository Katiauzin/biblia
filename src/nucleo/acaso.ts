/** Devolve um número de 0 até quase 1, como Math.random. */
export type Acaso = () => number

/** Sorteio que dá sempre a mesma sequência para a mesma semente (mulberry32). */
export function comSemente(semente: number): Acaso {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Nova lista em ordem sorteada (Fisher-Yates). */
export function embaralhar<T>(lista: readonly T[], acaso: Acaso = Math.random): T[] {
  const r = [...lista]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(acaso() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

/** Primeiro o que a pessoa nunca viu, em ordem sorteada; depois, o que ela viu há mais tempo. */
export function menosVistos<T extends { id: string }>(lista: readonly T[], vistos: ReadonlyMap<string, number>, acaso: Acaso = Math.random): T[] {
  return embaralhar(lista, acaso).sort((a, b) => (vistos.get(a.id) ?? 0) - (vistos.get(b.id) ?? 0))
}
