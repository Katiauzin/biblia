import dados from '../../../conteudo/jogos/lacunas.json'
import { embaralhar, menosVistos, type Acaso } from '@/nucleo/acaso'
import type { Lacuna } from '@/nucleo/jogos'
import { NIVEIS } from '@/nucleo/perguntas'
import { pontosDe } from '@/nucleo/quiz'

export const LACUNAS = dados as Lacuna[]
const POR_NIVEL = 2
/** Versículos por partida. */
export const VERSICULOS = POR_NIVEL * NIVEIS.length
const TODAS = new Map(LACUNAS.map((l) => [l.id, l]))
export const porId = (id: string) => TODAS.get(id)!

export interface Item {
  id: string
  /** As 4 palavras, na ordem sorteada. */
  palavras: string[]
  escolhida?: string
}
export interface Partida {
  inicio: number
  itens: Item[]
  /** O versículo da vez. Depois do último, o resultado. */
  atual: number
  /** Só no fim: se o aparelho deixou guardar. */
  guardou?: boolean
}

export function novaPartida(vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random, banco: readonly Lacuna[] = LACUNAS): Partida {
  const fila = menosVistos(banco, vistos, acaso)
  const escolhidas: Lacuna[] = []
  for (const nivel of NIVEIS)
    for (let n = 0; n < POR_NIVEL; n++) {
      // Dois itens do mesmo versículo na partida: um entregaria a palavra do outro.
      const l = fila.find((x) => x.nivel === nivel && escolhidas.every((e) => e.ref !== x.ref))
      if (l) escolhidas.push(l)
    }
  const lugares: number[] = []
  const itens = escolhidas.map((l) => {
    let palavras: string[]
    let certa: number
    // A certa nunca fica 3 vezes seguidas no mesmo lugar.
    do {
      palavras = embaralhar([l.palavra, ...l.outras], acaso)
      certa = palavras.indexOf(l.palavra)
    } while (lugares.length > 1 && lugares.slice(-2).every((x) => x === certa))
    lugares.push(certa)
    return { id: l.id, palavras }
  })
  return { inicio: agora.getTime(), atual: 0, itens }
}

export const acertou = (i: Item) => i.escolhida === porId(i.id).palavra
export const totais = (l: readonly Item[]) => ({
  pontos: pontosDe(l.map((i) => ({ nivel: porId(i.id).nivel, certa: acertou(i) }))),
  certas: l.filter(acertou).length,
  total: l.length,
})

/** Letra grande para o versículo curto. O comprido precisa caber com as 4 palavras no celular pequeno. */
export const tamanhoDaLetra = (letras: number) => (letras <= 60 ? 38 : letras <= 100 ? 33 : letras <= 145 ? 29 : 26)

/** Recusa o que ficou na aba de uma versão com outros versículos ou outro formato. */
export function confere(x: unknown): x is Partida {
  const p = x as Partida | null
  return (
    Number.isFinite(p?.inicio) &&
    Number.isInteger(p!.atual) &&
    p!.atual >= 0 &&
    p!.atual <= VERSICULOS &&
    Array.isArray(p!.itens) &&
    p!.itens.length === VERSICULOS &&
    p!.itens.every((i, n) => {
      const l = TODAS.get(i?.id)
      return l && Array.isArray(i.palavras) && i.palavras.length === 4 && [l.palavra, ...l.outras].every((w) => i.palavras.includes(w)) && (i.escolhida === undefined ? n >= p!.atual : i.palavras.includes(i.escolhida))
    })
  )
}
