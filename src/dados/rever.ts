import { diaCorrido } from '@/nucleo/calendario'
import { deHoje, depois, errado, INTERVALOS, type Revisao } from '@/nucleo/rever'
import type { Parte } from '@/nucleo/decor'
import type { IdVersao } from '@/nucleo/versoes'
import { banco, contarDia, cumprir, gravar, insistir } from './banco'
import { useConsulta } from './consulta'

const hoje = () => diaCorrido(new Date())
const NENHUM: Revisao[] = []

/** Tudo o que está para rever, com o que já saiu da lista. Sem valor enquanto lê. */
export const useRever = () => useConsulta(() => insistir(() => banco.rever.toArray()).catch(() => NENHUM), [], NENHUM)

/** Os que cabem hoje, no máximo cinco. `existe` tira o que saiu do conteúdo do app. */
export const lerDeHoje = async (existe: (item: string) => boolean, dia = hoje()): Promise<Revisao[]> =>
  deHoje((await insistir(() => banco.rever.toArray()).catch(() => NENHUM)).filter((r) => existe(r.item)), dia)

/** Quantos cabem hoje, para o Início. Sem valor enquanto lê. */
export const useQuantosRever = (dia: number | null): number | undefined =>
  useConsulta(
    async () => {
      if (dia === null) return undefined
      const quantos = (await lerDeHoje(() => true, dia)).length
      // O conteúdo dos jogos é grande: só vem quando há o que procurar nele.
      const conteudo = quantos ? await import('./itensDeRever').catch(() => null) : null
      return conteudo ? (await lerDeHoje(conteudo.existe, dia)).length : quantos
    },
    [dia],
    dia === null ? undefined : 0,
  )

/** A pessoa errou este item agora: ele volta amanhã. */
export const errou = (item: string) =>
  gravar(() =>
    banco.transaction('rw', banco.rever, async () => {
      const visto = (await banco.rever.get(item))?.visto
      await banco.rever.put({ ...errado(item, hoje(), Date.now()), ...(visto !== undefined && { visto }) })
    }),
  )

/** O resultado de um item revisto. `quando` é a hora da resposta: guardada de novo depois de recarregar, ela conta uma vez só. */
export const revisto = (item: string, certa: boolean, quando = new Date()) =>
  gravar(() =>
    banco.transaction('rw', banco.rever, async () => {
      const dia = diaCorrido(quando)
      const r = await banco.rever.get(item)
      if (r && r.visto !== dia) await banco.rever.put(depois(r, certa, dia, quando.getTime()))
    }),
  )

export const tirarDaLista = (item: string) => gravar(() => banco.rever.where('item').equals(item).modify({ fora: true, em: Date.now() }))
/** Desfaz o de cima. */
export const porDeVolta = (item: string) =>
  gravar(() =>
    banco.rever.where('item').equals(item).modify((r) => {
      delete r.fora
      r.em = Date.now()
    }),
  )

/** A pessoa passou por todos os de hoje: conta o dia e a missão de jogar. `quando` é a hora da última resposta. */
export const contarRevisao = (quando: Date) =>
  gravar(() =>
    banco.transaction('rw', banco.partidas, banco.dias, async () => {
      await cumprir('jogar', quando)
      await contarDia(quando)
    }),
  )

/* ---------- guardar de cor ---------- */

/** Cada parte de um versículo comprido é um treino: `decor/JHN.15.16/10-35`. */
export const itemDeCor = (ref: string, { de, ate }: Partial<Parte> = {}) => `decor/${ref}${de === undefined ? '' : `/${de}-${ate}`}`
export const refDeCor = (item: string) => item.split('/')[1]
/** Dois treinos em partes do mesmo versículo contam um versículo só. */
export const quantosDeCor = (rs: readonly Revisao[]) => new Set(rs.filter((r) => r.decor).map((r) => refDeCor(r.item))).size

/** Guarda até onde a pessoa chegou em um versículo. No quarto passo, ele entra na lista de rever e volta amanhã. */
export const guardarPassoDeCor = (ref: string, feito: number, versao: IdVersao, parte: Partial<Parte> = {}) =>
  gravar(() =>
    banco.transaction('rw', banco.rever, async () => {
      const item = itemDeCor(ref, parte)
      const ja = await banco.rever.get(item)
      const mesma = ja?.decor?.versao === versao
      const decor = { feito: mesma ? Math.max(ja!.decor!.feito, feito) : feito, versao, ...parte }
      const pronto = decor.feito === 4
      const jaRevia = mesma && ja!.decor!.feito === 4 && !ja!.fora
      // Enquanto não chega ao quarto passo, fica guardado, mas não aparece em "Para rever".
      await banco.rever.put(jaRevia ? { ...ja!, decor } : { item, passo: 0, vence: hoje() + INTERVALOS[0], em: Date.now(), decor, ...(!pronto && { fora: true as const }) })
    }),
  )
