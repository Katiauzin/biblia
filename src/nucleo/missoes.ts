import type { Partida } from './guardados'

/** Três convites por dia. Nenhum some nem cobra: amanhã há outros três. */
export const MISSOES = ['ler', 'licao', 'jogar'] as const
export type Missao = (typeof MISSOES)[number]
export const PONTOS_DA_MISSAO = 15
/** A mais, para quem faz as três no mesmo dia. */
export const PONTOS_DAS_TRES = 30
export const NOME_DA_MISSAO: Record<Missao, string> = { ler: 'Leia um capítulo ou faça o Fio do dia', licao: 'Faça uma lição da Trilha', jogar: 'Termine um jogo' }

/** O modo do prêmio de quem fez as três. */
export const TODAS = 'todas'
const noDia = (partidas: readonly Partida[], dia: number) => partidas.filter((p) => p.jogo === 'missao' && p.dia === dia)

/** As missões já feitas em um dia, na ordem de MISSOES. */
export function feitasNoDia(partidas: readonly Partida[], dia: number): Missao[] {
  const modos = new Set(noDia(partidas, dia).map((p) => p.modo))
  return MISSOES.filter((m) => modos.has(m))
}

/** O que guardar quando a pessoa cumpre uma missão. Vazio quando ela já estava feita. */
export function aoCumprir(deHoje: readonly Partida[], qual: Missao): { modo: string; pontos: number }[] {
  const modos = new Set(deHoje.filter((p) => p.jogo === 'missao').map((p) => p.modo))
  if (modos.has(qual)) return []
  const tres = !modos.has(TODAS) && MISSOES.every((m) => m === qual || modos.has(m))
  return [{ modo: qual, pontos: PONTOS_DA_MISSAO }, ...(tres ? [{ modo: TODAS, pontos: PONTOS_DAS_TRES }] : [])]
}
/** Dias em que fez as três. */
export const diasCompletos = (partidas: readonly Partida[]) => new Set(partidas.filter((p) => p.jogo === 'missao' && p.modo === TODAS).map((p) => p.dia)).size
