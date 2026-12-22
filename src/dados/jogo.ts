import { diaCorrido } from '@/nucleo/calendario'
import type { Jogo, Partida } from '@/nucleo/guardados'
import type { Pergunta } from '@/nucleo/perguntas'
import { banco, contarDia, gravar, insistir } from './banco'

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

/** A pergunta tem uma resposta guardada desde essa hora. */
export const respondida = (id: string, desde: number) =>
  insistir(() => banco.respostas.where('[id+em]').between([id, desde], [id, Infinity]).count()).then(Boolean, () => false)

/** Quem termina até estas horas depois de começar jogou de uma vez só, mesmo que a meia-noite tenha passado no meio. */
export const DE_UMA_VEZ = 3 * 3_600_000

/**
 * `quando` é a hora em que a partida começou: quem passa da meia-noite termina o desafio do dia em que começou.
 * Essa hora é a marca da partida. Aberta em duas abas, ou guardada de novo depois de recarregar, ela conta uma vez só.
 * `deNovo`: pode ter sido guardada por uma versão anterior do app, que usava a hora do fim.
 */
export const guardarPartida = (p: Omit<Partida, 'em' | 'dia'>, quando: Date, deNovo = false) =>
  gravar(() =>
    banco.transaction('rw', banco.partidas, banco.dias, async () => {
      const [agora, inicio, dia] = [new Date(), quando.getTime(), diaCorrido(quando)]
      const igual = (x: Partida) => x.em >= inicio && x.modo === p.modo && x.pontos === p.pontos && x.certas === p.certas && x.total === p.total
      if (deNovo && (await banco.partidas.where('[jogo+dia]').equals([p.jogo, dia]).toArray()).some(igual)) return
      // O desafio é um por dia e guarda a hora do fim, que separa as respostas dele das de um treino feito depois.
      const desafio = p.modo === 'dia'
      let em = desafio ? agora.getTime() : inicio
      for (let x; (x = await banco.partidas.get([p.jogo, em])); em++) if (!desafio && x.modo === p.modo) return
      await banco.partidas.add({ ...p, em, dia })
      // Vale o dia em que a pessoa terminou. O do começo também, quando foi há pouco.
      const passou = agora.getTime() - inicio
      if (passou >= 0 && passou < DE_UMA_VEZ) await contarDia(quando)
      await contarDia(agora)
    }),
  )

/** Id da pergunta e a última vez em que ela foi respondida. */
export async function perguntasVistas(): Promise<Map<string, number>> {
  const m = new Map<string, number>()
  await insistir(() => banco.respostas.orderBy('em').each(({ id, em }) => m.set(id, em))).catch(() => {})
  return m
}

/** A partida do desafio de um dia, se já foi feita. Vale a primeira. */
export const partidaDoDia = async (dia: number): Promise<Partida | undefined> =>
  (await insistir(() => banco.partidas.where('[jogo+dia]').equals(['quiz', dia]).toArray()).catch(() => [])).filter((p) => p.modo === 'dia').sort((a, b) => a.em - b.em)[0]

/** Os itens de um jogo que já apareceram, sem o nome do jogo na frente, e a última vez. */
export async function itensVistos(jogo: Jogo): Promise<Map<string, number>> {
  const l = await insistir(() => banco.vistos.where('item').startsWith(`${jogo}/`).toArray()).catch(() => [])
  return new Map(l.map((x) => [x.item.slice(jogo.length + 1), x.em]))
}

export const marcarVistos = (jogo: Jogo, ids: readonly string[]) => {
  const em = Date.now()
  return gravar(() => banco.vistos.bulkPut(ids.map((id) => ({ item: `${jogo}/${id}`, em }))))
}
