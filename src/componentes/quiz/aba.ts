import { DE_UMA_VEZ } from '@/dados/jogo'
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
  /** A hora do último toque. Falta na partida que ficou de uma versão anterior do app. */
  tocou?: number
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
  /** O mesmo desafio já tinha terminado em outra aba, com outro resultado: vale aquele. */
  valeOutro?: boolean
}

function espiar(): Partial<Rodada> | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null')
  } catch {
    return null
  }
}

const respondeuTudo = (r: Rodada) => (r.toques?.length ?? 0) >= (r.questoes?.length ?? 0)

/** O desafio terminado, ou largado, é de outro dia: quem pede o desafio quer o de hoje. */
export const deOutroDia = (r: Rodada, hoje: number | null) => Boolean(r.fim || r.largada || respondeuTudo(r)) && diaCorrido(new Date(r.em)) !== hoje

/**
 * O desafio que ficou pela metade em outro dia, sem a pessoa sair pelo X. Só vale perguntar isto a quem chega à tela:
 * quem está jogando segue até o fim, mesmo que a meia-noite passe. Por isso também vale o que começou há pouco, ontem à noite.
 */
export function ficouParaTras(r: Rodada): boolean {
  const agora = new Date()
  return r.modo === 'dia' && !r.fim && !respondeuTudo(r) && diaCorrido(new Date(r.em)) !== diaCorrido(agora) && Math.abs(agora.getTime() - r.em) > DE_UMA_VEZ
}

/** Há um desafio do dia pela metade nesta aba. Com as 5 respondidas ele já valeu, mesmo que falte ver o resultado. */
export function desafioNaAba(hoje: number) {
  const r = espiar() as Rodada | null
  return r?.modo === 'dia' && r.fim === false && !respondeuTudo(r) && !deOutroDia(r, hoje) && !ficouParaTras(r)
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
