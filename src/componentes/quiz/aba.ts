import type { Filtro, Modo } from '@/nucleo/quiz'

/** A partida do quiz como fica na aba. À parte das perguntas, para o Início não carregar o banco inteiro. */
export const CHAVE = 'graoagrao.quiz'

export interface Rodada {
  modo: Modo
  /** A hora em que começou. O desafio é o desse dia, mesmo depois da meia-noite. */
  em: number
  filtro: Filtro
  /** `ordem` diz em que lugar da tela fica cada alternativa do banco. */
  questoes: { id: string; ordem: number[] }[]
  /** O lugar tocado em cada pergunta respondida. */
  toques: number[]
  /** A explicação da última resposta está na tela. */
  aberta: boolean
  /** Quanto falta no relógio, em milissegundos. Só vale no contra o tempo. */
  resta: number
  /** O resultado está na tela. */
  fim: boolean
  /** O aparelho não deixou guardar os pontos. */
  naoGuardou?: boolean
}

function espiar(): Partial<Rodada> | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null')
  } catch {
    return null
  }
}

/** Há um desafio do dia pela metade nesta aba. */
export function desafioNaAba() {
  const r = espiar()
  return r?.modo === 'dia' && r.fim === false
}

/** O resultado fica na aba para quem vai ler e volta. Quem já saiu dele começa outra partida. */
export function esquecerTerminada() {
  if (espiar()?.fim) sessionStorage.removeItem(CHAVE)
}
