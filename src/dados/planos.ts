import { useLiveQuery } from 'dexie-react-hooks'
import planos from '@/conteudo/planos.json' with { type: 'json' }
import { COMECO } from '@/nucleo/backup'
import { diaCorrido } from '@/nucleo/calendario'
import { leituraDeHoje, manterData, noMeuRitmo, seguirDeHoje, type Hoje, type IdPlano, type Lidos, type Plano, type PlanoAtivo } from '@/nucleo/planos'
import { lerTrecho } from '@/nucleo/trecho'
import { banco, contarDia, cumprir, gravar, insistir } from './banco'

export const PLANOS_DE_LEITURA = planos as Plano[]
const acharPlano = (id: IdPlano) => PLANOS_DE_LEITURA.find((p) => p.id === id)!
export const trechosDo = (p: Plano) => p.dias.flatMap((d) => d.t)

/**
 * Hora que fica nos trechos de quem terminou o plano e começou de novo: não contam como lidos agora,
 * mas provam que o plano já foi completado. O app não existia nesse dia, então nenhuma leitura tem esta hora.
 */
const DE_ANTES = COMECO

/** Um plano em andamento e o que já foi lido nele. */
export interface Andamento {
  plano: Plano
  ativo: PlanoAtivo
  lidos: Lidos
}
export interface MeusPlanos {
  /** Primeiro o que foi lido por último ou, sem leitura, o que começou por último. */
  ativos: Andamento[]
  /** Os que a pessoa já leu inteiros alguma vez. */
  completos: ReadonlySet<IdPlano>
}

/* ---------- ler ---------- */

const agora = (lidos: Lidos): Lidos => new Map([...lidos].filter(([, em]) => em !== DE_ANTES))
const completo = (p: Plano, lidos: Lidos) => trechosDo(p).every((t) => lidos.has(t))
const uso = ({ ativo, lidos }: Andamento) => Math.max(ativo.em, ...lidos.values())

/** Fica entre uma visita e outra, para a tela já abrir com o plano. */
let ultimos: MeusPlanos | undefined

export async function lerPlanos(): Promise<MeusPlanos> {
  try {
    const [ativos, lidos] = await insistir(() => Promise.all([banco.planos.toArray(), banco.lidosNoPlano.toArray()]))
    const de = (p: Plano): Lidos => new Map(lidos.filter((x) => x.plano === p.id).map((x) => [x.t, x.em]))
    return (ultimos = {
      ativos: PLANOS_DE_LEITURA.flatMap((plano) => {
        const ativo = ativos.find((a) => a.id === plano.id)
        return ativo ? [{ plano, ativo, lidos: agora(de(plano)) }] : []
      }).sort((a, b) => uso(b) - uso(a) || b.ativo.em - a.ativo.em),
      completos: new Set(PLANOS_DE_LEITURA.filter((p) => completo(p, de(p))).map((p) => p.id)),
    })
  } catch {
    return { ativos: [], completos: new Set() }
  }
}

/** Sem valor só enquanto lê o aparelho pela primeira vez. */
export const usePlanos = () => useLiveQuery(lerPlanos, [], ultimos)

/** Quantos planos a pessoa já leu inteiros. Começar um deles de novo não diminui. */
export const planosCompletos = async () => (await lerPlanos()).completos.size

/**
 * O que foi lido fora da vez não conta como a leitura de hoje: um trecho de "Ler depois" ou, sem data final marcada,
 * um dia lá da frente. Continua contando como lido.
 */
function naVez({ plano, ativo, lidos }: Andamento): Lidos {
  const fora = new Set(ativo.depois)
  if (ativo.fim === undefined) {
    const proximo = plano.dias.findIndex((d) => d.t.some((t) => !lidos.has(t) && !fora.has(t)))
    if (proximo >= 0) plano.dias.slice(proximo + 1).forEach((d) => d.t.forEach((t) => fora.add(t)))
  }
  return new Map([...lidos].map(([t, em]) => [t, fora.has(t) ? 0 : em]))
}
export const hojeNoPlano = (a: Andamento, hoje: number): Hoje => leituraDeHoje(a.plano, a.ativo, naVez(a), hoje)

/* ---------- mudar ---------- */

export type Desfazer = () => Promise<boolean>
/** Um plano como está no aparelho, com o que ficou de uma leitura anterior. */
interface Estado {
  ativo?: PlanoAtivo
  lidos: Lidos
}

const tudo = (f: () => Promise<unknown>) => gravar(() => banco.transaction('rw', banco.planos, banco.lidosNoPlano, f))

async function trocar(id: IdPlano, de: Estado, para: Estado) {
  if (de.ativo !== para.ativo) await (para.ativo ? banco.planos.put(para.ativo) : banco.planos.delete(id))
  await banco.lidosNoPlano.bulkPut([...para.lidos].filter(([t, em]) => de.lidos.get(t) !== em).map(([t, em]) => ({ plano: id, t, em })))
  await banco.lidosNoPlano.bulkDelete([...de.lidos.keys()].filter((t) => !para.lidos.has(t)).map((t) => [id, t]))
}

/** Muda os planos em uma gravação só. Devolve como desfazer, que só mexe no que esta mudança mexeu, ou nulo se não deu para guardar. */
async function mudar(ids: readonly IdPlano[], f: (e: Estado, p: Plano, hoje: number) => Estado): Promise<Desfazer | null> {
  let feitas: [IdPlano, Estado, Estado][] = []
  const deu = await tudo(async () => {
    feitas = []
    for (const id of ids) {
      const lidos = await banco.lidosNoPlano.where('plano').equals(id).toArray()
      const antes: Estado = { ativo: await banco.planos.get(id), lidos: new Map(lidos.map((x) => [x.t, x.em])) }
      const depois = f(antes, acharPlano(id), diaCorrido(new Date()))
      await trocar(id, antes, depois)
      feitas.push([id, antes, depois])
    }
  })
  return deu ? () => tudo(() => Promise.all(feitas.map(([id, antes, depois]) => trocar(id, depois, antes)))) : null
}

/** Começa no dia 1, também para quem já está no plano. */
export const comecar = (id: IdPlano) =>
  mudar([id], ({ ativo, lidos }, p, hoje) => ({
    // Quem começa de novo guarda a hora: juntar um backup de antes não traz de volta o que foi lido na volta que passou.
    ativo: { id, inicio: hoje, depois: [], em: Date.now(), ...((ativo || lidos.size > 0) && { voltas: [...(ativo?.voltas ?? []), Date.now()] }) },
    lidos: new Map(completo(p, lidos) ? trechosDo(p).map((t) => [t, DE_ANTES]) : []),
  }))

/** Tira o plano da tela. O que foi lido nele só fica se o plano já foi completado. */
export const parar = (id: IdPlano) => mudar([id], ({ lidos }, p) => ({ lidos: completo(p, lidos) ? lidos : new Map() }))

export type Ritmo = 'ritmo' | 'data' | 'hoje'
/** `base` é o plano de antes da escolha: trocar de ideia parte sempre dele, e desfazer volta a ele. */
export async function seguir(id: IdPlano, como: Ritmo, base: PlanoAtivo): Promise<Desfazer | null> {
  const deu = await mudar([id], ({ lidos }, plano, hoje) => {
    const l = naVez({ plano, ativo: base, lidos: agora(lidos) })
    const ativo = como === 'ritmo' ? noMeuRitmo(plano, base, l, hoje) : como === 'data' ? manterData(plano, base) : seguirDeHoje(plano, base, l, hoje)
    return { lidos, ativo: { ...ativo, em: Date.now() } }
  })
  return deu && (() => tudo(() => banco.planos.put(base)))
}

/** Marca como lidos, e o dia conta. `marca`: veio de um capítulo lido na Bíblia, e sai junto com ele. Quem lê a leitura de hoje inteira depois de uma pausa, sem escolher nada, continuou de onde parou ou manteve a data. */
async function ler(ids: readonly IdPlano[], ts: (p: Plano) => string[], marca = false): Promise<Desfazer | null> {
  const desfazer = await mudar(ids, ({ ativo, lidos }, plano, hoje) => {
    if (!ativo) return { ativo, lidos }
    const depois = new Map(lidos)
    for (const t of ts(plano)) if ((lidos.get(t) ?? DE_ANTES) === DE_ANTES) depois.set(t, Date.now())
    const { parados, faltam } = hojeNoPlano({ plano, ativo, lidos: agora(lidos) }, hoje)
    const a = { plano, ativo, lidos: agora(depois) }
    const mantem = ativo.fim !== undefined && ativo.fim >= hoje
    const continuou = parados > 0 && !mantem && faltam.every((t) => a.lidos.has(t))
    return { ativo: continuou ? noMeuRitmo(plano, ativo, naVez(a), hoje) : ativo, lidos: depois }
  })
  if (desfazer)
    await gravar(() =>
      banco.transaction('rw', banco.dias, banco.partidas, async () => {
        await cumprir('ler')
        await contarDia(new Date(), marca)
      }),
    )
  return desfazer
}

/** À mão, na tela do plano. */
export const marcar = (id: IdPlano, t: string, sim: boolean) =>
  sim
    ? ler([id], () => [t])
    : mudar([id], (e, p) => {
        const lidos = new Map(e.lidos)
        if (completo(p, lidos)) lidos.set(t, DE_ANTES)
        else lidos.delete(t)
        return { ...e, lidos }
      })

const doCapitulo = (l: string, c: number, t: string) => t === `${l}.${c}` || t.startsWith(`${l}.${c}.`)

/** A parte de capítulo que um plano manda ler a partir do versículo `v`, como PSA.119.89-176. */
export const parteDoPlano = (l: string, c: number, v: number) =>
  PLANOS_DE_LEITURA.flatMap(trechosDo).find((t) => t.startsWith(`${l}.${c}.`) && lerTrecho(t)?.vs[0] === v)

/** O capítulo, ou só `parte` dele, foi lido na Bíblia: conta em todos os planos em andamento. Devolve nulo quando não havia o que marcar. */
export async function lerNosPlanos(l: string, c: number, parte?: string): Promise<Desfazer | null> {
  const ts = (p: Plano) => trechosDo(p).filter((t) => (parte ? t === parte : doCapitulo(l, c, t)))
  const ids = (await lerPlanos()).ativos.filter((a) => ts(a.plano).some((t) => !a.lidos.has(t))).map((a) => a.plano.id)
  return ids.length ? ler(ids, ts, true) : null
}

/* ---------- o plano que a pessoa está usando ---------- */

const CHAVE = 'graoagrao.plano'
/** Quem tem mais de um plano volta da leitura para o plano de onde saiu. Vale para esta aba. */
export function usarPlano(id: IdPlano) {
  try {
    sessionStorage.setItem(CHAVE, id)
  } catch {
    // Sem isto, a tela mostra o plano lido por último.
  }
}
export function planoEmUso(ativos: readonly Andamento[]): Andamento | undefined {
  let id: string | null = null
  try {
    id = sessionStorage.getItem(CHAVE)
  } catch {
    id = null
  }
  return ativos.find((a) => a.plano.id === id) ?? ativos[0]
}
