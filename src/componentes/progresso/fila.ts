/** O que a pessoa acabou de ganhar, para avisar em qualquer tela: um de cada vez, o nível antes das medalhas. */
export type Novidade = { tipo: 'nivel'; nivel: number } | { tipo: 'medalhas'; ids: readonly string[] }

/** O primeiro da fila é o que está na tela e não muda mais. No resto, dois avisos do mesmo tipo viram um. */
export function enfileirar(fila: readonly Novidade[], nivel: number | null, medalhas: readonly string[]): readonly Novidade[] {
  const [naTela, ...espera] = fila
  const ids = [...espera.flatMap((x) => (x.tipo === 'medalhas' ? x.ids : [])), ...medalhas]
  const n = nivel ?? espera.find((x) => x.tipo === 'nivel')?.nivel
  return [...(naTela ? [naTela] : []), ...(n ? [{ tipo: 'nivel', nivel: n } as const] : []), ...(ids.length ? [{ tipo: 'medalhas', ids } as const] : [])]
}
