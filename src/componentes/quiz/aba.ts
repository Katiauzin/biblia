import { diaCorrido } from '@/nucleo/calendario'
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
  /** A pessoa saiu do desafio pelo X. Ele espera na aba, até o fim do dia, e só volta quando ela pede. */
  largada?: boolean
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

/** O resultado, ou o desafio largado, é de outro dia: quem pede o desafio quer o de hoje. */
export const deOutroDia = (r: Pick<Rodada, 'em' | 'fim' | 'largada'>, hoje: number | null) => Boolean(r.fim || r.largada) && diaCorrido(new Date(r.em)) !== hoje

/** Há um desafio do dia pela metade nesta aba. Com as 5 respondidas ele já valeu, mesmo que falte ver o resultado. */
export function desafioNaAba(hoje: number) {
  const r = espiar() as Rodada | null
  return r?.modo === 'dia' && r.fim === false && (r.toques?.length ?? 0) < (r.questoes?.length ?? 0) && !deOutroDia(r, hoje)
}

/** O X no meio do desafio: começar de novo seria responder o que já se viu. */
export function largarDesafio() {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ ...espiar(), largada: true }))
  } catch {
    // Sem espaço ou bloqueado: não havia o que guardar.
  }
}

/** O resultado fica na aba para quem vai ler e volta. Quem já saiu dele começa outra partida. */
export function esquecerTerminada() {
  if (espiar()?.fim) sessionStorage.removeItem(CHAVE)
}
