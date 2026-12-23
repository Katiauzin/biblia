import { DE_UMA_VEZ } from '@/dados/jogo'
import { deCorDe, exercicioDe } from '@/dados/itensDeRever'
import { contarRevisao, revisto, tirarDaLista } from '@/dados/rever'
import type { Acaso } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import { depois, type Revisao } from '@/nucleo/rever'
import { sortear, sorteioBom, vezBoa, type Sorteio, type Vez } from '../trilha/aula'

/** Um item da lista de hoje, com o que a pessoa já fez nele. */
export interface Ponto extends Sorteio {
  /** Como ele estava na lista quando a pessoa começou. */
  r: Revisao
  vez: Vez
  /** A hora da resposta: guardada de novo depois de recarregar, ela conta uma vez só. */
  em?: number
  /** Daqui a quantos dias volta. Zero: já passou por todas as voltas. */
  volta?: number
  /** Em um versículo guardado de cor, o passo com as primeiras letras já foi: falta o do pano. */
  semLetras?: boolean
  /** A pessoa tirou da lista. */
  fora?: boolean
}
export interface Partida {
  inicio: number
  pontos: Ponto[]
  /** O da vez. Depois do último, o fim. */
  atual: number
}

export const nova = (lista: readonly Revisao[], agora = new Date(), acaso: Acaso = Math.random): Partida => ({
  inicio: agora.getTime(),
  atual: 0,
  pontos: lista.map((r) => {
    const e = exercicioDe(r.item)
    const sorteio = e ? sortear(e, acaso) : { ordem: [] }
    return { r, ...sorteio, vez: e?.t === 'ordem' ? { ordem: sorteio.ordem } : {} }
  }),
})

const noDaVez = (p: Partida, f: (x: Ponto) => Ponto): Partida => ({ ...p, pontos: p.pontos.map((x, i) => (i === p.atual ? f(x) : x)) })

/** O que ainda não é resposta: a ordem de agora, um par ligado, os pedaços que o pano já mostrou. */
export const mexer = (p: Partida, vez: Partial<Vez>) => noDaVez(p, (x) => (x.vez.certa === undefined ? { ...x, vez: { ...x.vez, ...vez } } : x))

export const responder = (p: Partida, certa: boolean, vez: Partial<Vez> = {}, agora = new Date()) =>
  noDaVez(p, (x) => {
    if (x.vez.certa !== undefined) return x
    const [hoje, em] = [diaCorrido(agora), agora.getTime()]
    const ficou = depois(x.r, certa, hoje, em)
    return { ...x, vez: { ...x.vez, ...vez, certa }, em, volta: ficou.fora ? 0 : ficou.vence - hoje }
  })

export const soDeCor = (p: Partida) => noDaVez(p, (x) => ({ ...x, semLetras: true }))
/** O versículo não abriu: este fica para outra hora, sem contar como revisto. */
export const pular = (p: Partida): Partida => ({ ...p, pontos: p.pontos.filter((_, i) => i !== p.atual) })
export const tirar = (p: Partida, fora: boolean) => noDaVez(p, (x) => ({ ...x, fora }))
export const seguir = (p: Partida): Partida => (p.pontos[p.atual]?.vez.certa === undefined ? p : { ...p, atual: p.atual + 1 })
export const acabou = (p: Partida) => p.pontos.every((x) => x.vez.certa !== undefined)

/** Recusa o que ficou na aba de uma versão com outro conteúdo, e o que é de outro dia: cada resposta já está guardada, e a lista de hoje é outra. */
export function confere(x: unknown, agora = new Date()): x is Partida {
  const p = x as Partida | null
  if (!Number.isFinite(p?.inicio) || !Array.isArray(p!.pontos) || !p!.pontos.length || !Number.isInteger(p!.atual) || p!.atual < 0 || p!.atual > p!.pontos.length) return false
  if (diaCorrido(new Date(p!.inicio)) !== diaCorrido(agora) && Math.abs(agora.getTime() - p!.inicio) > DE_UMA_VEZ) return false
  return p!.pontos.every((y, i) => {
    if (typeof y?.r?.item !== 'string' || typeof y.vez !== 'object' || !y.vez || (i < p!.atual && y.vez.certa === undefined)) return false
    const e = exercicioDe(y.r.item)
    return e ? sorteioBom(e, y) && vezBoa(e, y, y.vez) : Boolean(deCorDe(y.r.item))
  })
}

/** Guarda a última resposta e, com todas dadas, o dia e a missão. */
export async function guardar(p: Partida) {
  const x = p.pontos.findLast((y) => y.vez.certa !== undefined)
  if (!x) return
  await revisto(x.r.item, x.vez.certa!, new Date(x.em!))
  if (x.fora) await tirarDaLista(x.r.item)
  if (acabou(p)) await contarRevisao(new Date(x.em!))
}

/** Onde a aba guarda o que a pessoa já fez em um passo do Guardar de cor. */
export const chaveDoPasso = (item: string, passo: 3 | 4) => `graoagrao.rever.${item}.${passo}`
