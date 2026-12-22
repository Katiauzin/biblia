/** Dias vazios seguidos que não interrompem a sequência. */
export const PAUSA = 2

export interface Sequencia {
  /** Dias com leitura ou jogo na sequência de agora. */
  atual: number
  maior: number
  total: number
  hoje: boolean
  /** Verdade quando a pessoa volta depois de uma pausa longa: a tela só dá as boas-vindas. */
  voltou: boolean
}

/**
 * Conta os dias ativos, em dias corridos. Uma pausa de até 2 dias não interrompe, e hoje ainda sem nada não é pausa.
 * O total e a maior nunca diminuem.
 */
export function sequencia(dias: Iterable<number>, hoje: number): Sequencia {
  const l = [...new Set(dias)].filter((d) => d <= hoje).sort((a, b) => a - b)
  let maior = 0
  let atual = 0
  l.forEach((d, i) => {
    atual = i && d - l[i - 1] - 1 <= PAUSA ? atual + 1 : 1
    maior = Math.max(maior, atual)
  })
  const ultimo = l.at(-1)
  const viva = ultimo !== undefined && hoje - ultimo - 1 <= PAUSA
  return { atual: viva ? atual : 0, maior, total: l.length, hoje: ultimo === hoje, voltou: ultimo !== undefined && !viva }
}
