import { diaCorrido } from '@/nucleo/calendario'
import type { Jogo, Partida } from '@/nucleo/guardados'
import type { Pergunta } from '@/nucleo/perguntas'
import { banco, contarDia, gravar } from './banco'

/** Tudo aqui funciona mesmo quando o aparelho não deixa guardar: a pessoa joga, e só o registro se perde. */

export const guardarResposta = ({ id, tema, nivel }: Pergunta, certa: boolean) =>
  gravar(() =>
    banco.transaction('rw', banco.respostas, async () => {
      // Duas respostas no mesmo milissegundo não podem cair na mesma chave.
      let em = Date.now()
      while (await banco.respostas.get([id, em])) em++
      await banco.respostas.add({ id, em, tema, nivel, certa })
    }),
  )

/** `quando` é a hora em que a partida começou: quem passa da meia-noite termina o desafio do dia em que começou. */
export const guardarPartida = (p: Omit<Partida, 'em' | 'dia'>, quando: Date) =>
  gravar(() =>
    banco.transaction('rw', banco.partidas, banco.dias, async () => {
      let em = Date.now()
      while (await banco.partidas.get([p.jogo, em])) em++
      await banco.partidas.add({ ...p, em, dia: diaCorrido(quando) })
      await contarDia(quando)
    }),
  )

/** Id da pergunta e a última vez em que ela foi respondida. */
export async function perguntasVistas(): Promise<Map<string, number>> {
  const m = new Map<string, number>()
  await banco.respostas
    .orderBy('em')
    .each(({ id, em }) => m.set(id, em))
    .catch(() => {})
  return m
}

/** A partida do desafio de um dia, se já foi feita. Vale a primeira. */
export const partidaDoDia = async (dia: number): Promise<Partida | undefined> =>
  (await banco.partidas.where('[jogo+dia]').equals(['quiz', dia]).toArray().catch(() => [])).filter((p) => p.modo === 'dia').sort((a, b) => a.em - b.em)[0]

/** Os itens de um jogo que já apareceram, sem o nome do jogo na frente, e a última vez. */
export async function itensVistos(jogo: Jogo): Promise<Map<string, number>> {
  const l = await banco.vistos.where('item').startsWith(`${jogo}/`).toArray().catch(() => [])
  return new Map(l.map((x) => [x.item.slice(jogo.length + 1), x.em]))
}

export const marcarVistos = (jogo: Jogo, ids: readonly string[]) => {
  const em = Date.now()
  return gravar(() => banco.vistos.bulkPut(ids.map((id) => ({ item: `${jogo}/${id}`, em }))))
}
