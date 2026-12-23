import { diaCorrido } from '@/nucleo/calendario'
import { deHoje, depois, errado, INTERVALOS, type Revisao } from '@/nucleo/rever'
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

/** O resultado de um item revisto. Devolve como ele ficou. `quando` é a hora da resposta: guardada de novo depois de recarregar, ela conta uma vez só. */
export async function revisto(item: string, certa: boolean, quando = new Date()): Promise<Revisao | null> {
  const dia = diaCorrido(quando)
  let ficou: Revisao | null = null
  await gravar(() =>
    banco.transaction('rw', banco.rever, async () => {
      const r = await banco.rever.get(item)
      if (r) await banco.rever.put((ficou = r.visto === dia ? r : depois(r, certa, dia, quando.getTime())))
    }),
  )
  return ficou
}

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

export const itemDeCor = (ref: string) => `decor/${ref}`

/** Guarda até onde a pessoa chegou em um versículo. No quarto passo, ele entra na lista de rever e volta amanhã. */
export const guardarPassoDeCor = (ref: string, feito: number, versao: IdVersao, parte: { de?: number; ate?: number } = {}) =>
  gravar(() =>
    banco.transaction('rw', banco.rever, async () => {
      const item = itemDeCor(ref)
      const ja = await banco.rever.get(item)
      const mesma = ja?.decor?.versao === versao && ja.decor.de === parte.de && ja.decor.ate === parte.ate
      const decor = { feito: mesma ? Math.max(ja!.decor!.feito, feito) : feito, versao, ...parte }
      const pronto = decor.feito === 4
      const jaRevia = mesma && ja!.decor!.feito === 4 && !ja!.fora
      // Enquanto não chega ao quarto passo, fica guardado, mas não aparece em "Para rever".
      await banco.rever.put(jaRevia ? { ...ja!, decor } : { item, passo: 0, vence: hoje() + INTERVALOS[0], em: Date.now(), decor, ...(!pronto && { fora: true as const }) })
    }),
  )
