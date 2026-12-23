import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useSyncExternalStore } from 'react'
import conteudo from '../../conteudo/trilha.json'
import { diaCorrido } from '@/nucleo/calendario'
import type { Partida } from '@/nucleo/guardados'
import { feitasNaTrilha, idDaRevisao, situacoes, type Licao, type Unidade } from '@/nucleo/trilha'
import { banco, insistir } from './banco'
import { guardarPartida } from './jogo'
import { soNaMemoria } from './naAba'

export const UNIDADES = conteudo as Unidade[]
export const TOTAL_LICOES = UNIDADES.reduce((n, u) => n + u.licoes.length, 0)

/** Uma lição ou a revisão de uma parte, pelo id que vai no endereço. */
export interface Ponto {
  id: string
  unidade: Unidade
  /** Lugar da parte, contando do zero. */
  parte: number
  /** Lugar da lição na parte. A revisão vem depois de todas. */
  i: number
  /** Sem valor na revisão. */
  licao?: Licao
}

const PONTOS = new Map<string, Ponto>(
  UNIDADES.flatMap((unidade, parte) => [
    ...unidade.licoes.map((licao, i): Ponto => ({ id: licao.id, unidade, parte, i, licao })),
    { id: idDaRevisao(unidade.id), unidade, parte, i: unidade.licoes.length },
  ]).map((p) => [p.id, p]),
)
export const pontoDe = (id: string | null | undefined) => (id ? PONTOS.get(id) : undefined)
export const tituloDe = (p: Ponto) => p.licao?.titulo ?? `Revisão: ${p.unidade.titulo}`

type Feitas = ReadonlyMap<string, unknown>
/** A revisão abre com todas as lições da parte feitas. */
export const parteFeita = (u: Unidade, feitas: Feitas) => u.licoes.every((l) => feitas.has(l.id))
export const aberta = ({ unidade, i, licao }: Ponto, feitas: Feitas) => (licao ? situacoes(unidade, feitas)[i] !== 'depois' : parteFeita(unidade, feitas))

/** O que vem depois de terminar um ponto: a lição seguinte da mesma parte ou, com todas feitas, a revisão que falta. */
export function seguinteNaParte({ unidade }: Ponto, partidas: readonly Partida[]): Ponto | undefined {
  const feitas = feitasNaTrilha(partidas)
  const falta = unidade.licoes.find((l) => !feitas.has(l.id))?.id ?? idDaRevisao(unidade.id)
  return feitas.has(falta) ? undefined : pontoDe(falta)
}

/** A primeira parte com todas as lições feitas e a revisão por fazer. */
export const revisaoQueFalta = (feitas: Feitas): Ponto | undefined => UNIDADES.flatMap((u) => (parteFeita(u, feitas) && !feitas.has(idDaRevisao(u.id)) ? [pontoDe(idDaRevisao(u.id))!] : []))[0]

/* ---------- o que a pessoa já fez ---------- */

/** Quando o aparelho não deixa guardar nada, as lições feitas nesta visita ficam aqui, para a seguinte abrir. */
const CHAVE = 'graoagrao.licoes'
const ouvintes = new Set<() => void>()
const naMemoria = () => soNaMemoria.get(CHAVE) ?? '[]'

const semBanco = () => !globalThis.indexedDB
const NENHUMA: Partida[] = []

/** As lições e revisões já terminadas. Sem valor enquanto lê. */
export function useLicoes(): Partida[] | undefined {
  const memoria = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    naMemoria,
    () => '[]',
  )
  // Em um navegador sem banco nenhum, a consulta nunca responde: sem isto, a Trilha não abriria.
  const vazia = useSyncExternalStore(() => () => {}, semBanco, () => false)
  const lidas = useLiveQuery(() => insistir(() => banco.partidas.where('[jogo+em]').between(['licao', -Infinity], ['licao', Infinity]).toArray()).catch(() => []), [])
  const guardadas = lidas ?? (vazia ? NENHUMA : undefined)
  return useMemo(() => guardadas && [...guardadas, ...(JSON.parse(memoria) as Partida[])], [guardadas, memoria])
}

/** Guarda uma lição terminada. Falso quando o aparelho não deixou: aí ela vale só até fechar o app. */
export async function guardarLicao(p: { modo: string; pontos: number; certas: number; total: number }, inicio: number, deNovo = false): Promise<boolean> {
  const ok = await guardarPartida({ jogo: 'licao', ...p }, new Date(inicio), deNovo)
  const tem = JSON.parse(naMemoria()) as Partida[]
  if (!ok && !tem.some((x) => x.modo === p.modo && x.em === inicio)) {
    soNaMemoria.set(CHAVE, JSON.stringify([...tem, { jogo: 'licao', ...p, em: inicio, dia: diaCorrido(new Date(inicio)) }]))
    ouvintes.forEach((f) => f())
  }
  return ok
}

/* ---------- a lição pela metade, que fica na aba ---------- */

export const chaveDaAula = (id: string) => `graoagrao.licao.${id}`

/** Os ids das lições que a pessoa começou nesta aba e ainda não terminou. */
function lerNoMeio(): string {
  try {
    return [...PONTOS.keys()]
      .filter((id) => {
        const s = sessionStorage.getItem(chaveDaAula(id))
        return s && ['ler', 'fazer'].includes(JSON.parse(s)?.etapa)
      })
      .join()
  } catch {
    return ''
  }
}
export function useNoMeio(): ReadonlySet<string> {
  const s = useSyncExternalStore(
    () => () => {},
    lerNoMeio,
    () => '',
  )
  return useMemo(() => new Set(s.split(',')), [s])
}
