import { banco, insistir } from '@/dados/banco'
import { partidaDoDia } from '@/dados/jogo'
import { rodadaDoDia } from '@/nucleo/quiz'
import { PERGUNTAS } from './rodada'

export const perguntasDoDia = (dia: number) => rodadaDoDia(PERGUNTAS, dia).map((q) => q.pergunta)

/** Como foi o desafio de um dia, pelo que o aparelho guardou. Nulo se ainda não foi feito. */
export async function desafioFeito(dia: number) {
  const partida = await partidaDoDia(dia)
  if (!partida) return null
  const perguntas = perguntasDoDia(dia)
  // A resposta que valeu é a última antes do fim da partida: a mesma pergunta pode ter voltado em um treino.
  const respostas = await insistir(() => Promise.all(perguntas.map((p) => banco.respostas.where('[id+em]').between([p.id, 0], [p.id, partida.em], true, true).last()))).catch(() => [])
  return { ...partida, erradas: perguntas.filter((_, i) => respostas[i]?.certa === false) }
}
