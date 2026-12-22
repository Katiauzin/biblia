/** Dias corridos no calendário da pessoa. Date.UTC tira fuso e horário de verão da conta: todo dia vale exatamente um. */
export const diaCorrido = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000

/** O item do dia: um por dia, na ordem da lista, igual para todos que estão na mesma data. */
export function doDia<T>(lista: readonly T[], d: Date): T | undefined {
  const n = lista.length
  return lista[((diaCorrido(d) % n) + n) % n]
}

/** "terça-feira, 22 de dezembro" */
export const porExtenso = (d: Date) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(' 1 de ', ' 1º de ')

export function saudacao(d: Date): string {
  const h = d.getHours()
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'
}
