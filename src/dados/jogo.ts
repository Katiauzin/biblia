import { useSyncExternalStore } from 'react'
import { diaCorrido } from '@/nucleo/calendario'
import { JOGOS, type Jogo, type Partida } from '@/nucleo/guardados'
import type { Pergunta } from '@/nucleo/perguntas'
import { banco, contarDia, cumprir, gravar, insistir, semEsperar } from './banco'

/** Tudo aqui funciona mesmo quando o aparelho não deixa guardar: a pessoa joga, e só o registro se perde. */

const CHAVE_APAGOU = 'graoagrao.apagou'
function lerApagou(): string | null {
  try {
    return localStorage.getItem(CHAVE_APAGOU)
  } catch {
    return null
  }
}
/** Anota que a pessoa acabou de tirar tudo deste aparelho. Devolve como voltar atrás. */
export function anotarApagou(): () => void {
  const por = (x: string | null) => {
    try {
      if (x) localStorage.setItem(CHAVE_APAGOU, x)
      else localStorage.removeItem(CHAVE_APAGOU)
    } catch {
      // Bloqueado: uma partida aberta em outra aba ainda pode voltar.
    }
  }
  const antes = lerApagou()
  por(String(Date.now()))
  return () => por(antes)
}
/** A partida é de antes de a pessoa apagar tudo: a aba em que ela ficou não a traz de volta. Um começo no futuro é de quando o relógio estava errado, e não dá para saber. */
export function foiApagada(inicio: number): boolean {
  const quando = lerApagou()
  return quando !== null && (inicio <= Number(quando) || inicio > Date.now())
}

/** `quando` é a hora do toque, a marca da resposta: guardada de novo depois de recarregar, ela conta uma vez só. */
export const guardarResposta = ({ id, tema, nivel }: Pergunta, certa: boolean, quando?: number) =>
  gravar(() =>
    banco.transaction('rw', banco.respostas, async () => {
      if (quando && (await banco.respostas.get([id, quando]))) return
      // Duas respostas no mesmo milissegundo não podem cair na mesma chave.
      let em = quando ?? Date.now()
      while (await banco.respostas.get([id, em])) em++
      await banco.respostas.add({ id, em, tema, nivel, certa })
    }),
  )

/** A pergunta tem uma resposta guardada desde essa hora. */
export const respondida = (id: string, desde: number) =>
  insistir(() => banco.respostas.where('[id+em]').between([id, desde], [id, Infinity]).count()).then(Boolean, () => false)

/** A marca da partida terminada por último nesta visita: o fim do jogo conta quanto ela somou. `guardando` até o aparelho responder. Sem `fim`, ela já estava guardada. */
type Ultima = 'guardando' | { jogo: string; em: number; fim?: number } | null
let ultima: Ultima = null
const ouvintes = new Set<() => void>()
function anotarUltima(x: Ultima) {
  ultima = x
  ouvintes.forEach((f) => f())
}
/** Antes de procurar no aparelho se esta partida já vale: a tela de fim espera, em vez de contar os pontos da partida anterior. */
export const procurarUltima = () => anotarUltima('guardando')
/** O fim que não guarda nada agora mostra os pontos da partida que já estava guardada ou, sem nenhuma, só o nível. */
export const mostrarGuardada = (p?: Pick<Partida, 'jogo' | 'em'>) => anotarUltima(p ? { jogo: p.jogo, em: p.em } : null)
export const useUltimaPartida = (): Ultima =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => ultima,
    () => null,
  )

/** Quem termina até estas horas depois de começar jogou de uma vez só, mesmo que a meia-noite tenha passado no meio. */
export const DE_UMA_VEZ = 3 * 3_600_000

/**
 * `quando` é a hora em que a partida começou: quem passa da meia-noite termina o desafio do dia em que começou.
 * Essa hora é a marca da partida. Aberta em duas abas, ou guardada de novo depois de recarregar, ela conta uma vez só.
 * `deNovo`: a tela abriu com ela já completa. Pode ter sido guardada por uma versão anterior do app, que usava a hora do fim, ou apagada pela pessoa em outra aba.
 */
export async function guardarPartida(p: Omit<Partida, 'em' | 'dia'>, quando: Date, deNovo = false): Promise<boolean> {
  if (deNovo && foiApagada(quando.getTime())) {
    mostrarGuardada()
    return true
  }
  let marca: Ultima = null
  anotarUltima('guardando')
  const deu = await gravar(() =>
    banco.transaction('rw', banco.partidas, banco.dias, async () => {
      const [agora, inicio, dia] = [new Date(), quando.getTime(), diaCorrido(quando)]
      const igual = (x: Partida) => x.em >= inicio && x.modo === p.modo && x.pontos === p.pontos && x.certas === p.certas && x.total === p.total
      const ja = deNovo && (await banco.partidas.where('[jogo+dia]').equals([p.jogo, dia]).toArray()).find(igual)
      if (ja) return void (marca = { jogo: p.jogo, em: ja.em })
      // O desafio é um por dia e guarda a hora do fim, que separa as respostas dele das de um treino feito depois.
      const desafio = p.modo === 'dia'
      let em = desafio ? agora.getTime() : inicio
      for (let x; (x = await banco.partidas.get([p.jogo, em])); em++) if (!desafio && x.modo === p.modo) return void (marca = { jogo: p.jogo, em })
      marca = { jogo: p.jogo, em, fim: agora.getTime() }
      await banco.partidas.add({ ...p, em, dia })
      if (p.jogo === 'licao') await cumprir('licao', agora)
      else if (p.jogo === 'sala' || JOGOS.includes(p.jogo as Jogo)) await cumprir('jogar', agora)
      // Vale o dia em que a pessoa terminou. O do começo também, quando foi há pouco.
      const passou = agora.getTime() - inicio
      if (passou >= 0 && passou < DE_UMA_VEZ) await contarDia(quando)
      await contarDia(agora)
    }),
  )
  anotarUltima(deu ? marca : null)
  return deu
}

/** Id da pergunta e a última vez em que ela foi respondida. */
export async function perguntasVistas(): Promise<Map<string, number>> {
  const m = new Map<string, number>()
  await semEsperar<unknown>(insistir(() => banco.respostas.orderBy('em').each(({ id, em }) => m.set(id, em))), null)
  return new Map(m)
}

/** A partida do desafio de um dia, ou da palavra do dia, se já foi feita. Vale a primeira. */
export const partidaDoDia = async (dia: number, jogo: Jogo = 'quiz'): Promise<Partida | undefined> =>
  (await insistir(() => banco.partidas.where('[jogo+dia]').equals([jogo, dia]).toArray()).catch(() => [])).filter((p) => p.modo === 'dia').sort((a, b) => a.em - b.em)[0]

/** Os itens de um jogo que já apareceram, sem o nome do jogo na frente, e a última vez. */
export async function itensVistos(jogo: Jogo): Promise<Map<string, number>> {
  const l = await semEsperar(insistir(() => banco.vistos.where('item').startsWith(`${jogo}/`).toArray()), [])
  return new Map(l.map((x) => [x.item.slice(jogo.length + 1), x.em]))
}

export const marcarVistos = (jogo: Jogo, ids: readonly string[]) => {
  const em = Date.now()
  return gravar(() => banco.vistos.bulkPut(ids.map((id) => ({ item: `${jogo}/${id}`, em }))))
}
