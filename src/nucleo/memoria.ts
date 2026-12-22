import type { mesa, Par } from './jogos'

/** Uma partida da memória. O lugar da carta em `cartas` é o número dela, contando do zero. */
export interface Memoria {
  cartas: ReturnType<typeof mesa>
  /** Uma carta, ou as duas que não combinam e vão voltar. Par achado sai daqui. */
  abertas: number[]
  /** Pares achados, na ordem. */
  achados: string[]
  jogadas: number
}

/** Tocar em uma carta. Devolve a mesma partida quando o toque não muda nada. */
export function virar<M extends Memoria>(m: M, i: number): M {
  if (m.abertas.length === 2) {
    const fechadas = { ...m, abertas: [] }
    return m.abertas.includes(i) ? fechadas : virar(fechadas, i)
  }
  const [outra] = m.abertas
  const par = m.cartas[i]?.par
  if (!par || i === outra || m.achados.includes(par)) return m
  if (outra === undefined) return { ...m, abertas: [i] }
  const jogadas = m.jogadas + 1
  return m.cartas[outra].par === par ? { ...m, jogadas, abertas: [], achados: [...m.achados, par] } : { ...m, jogadas, abertas: [outra, i] }
}

export const pontosDaMemoria = (jogadas: number) => Math.max(10, 30 - Math.max(0, jogadas - 10))

/** Quanto tempo a segunda carta fica aberta, em ms: 1,4 s, e um pouco mais para quem tem muito o que ler. */
export const tempoDeLer = (texto: string) => Math.max(1400, 800 + 32 * texto.length)

const lista = (x: unknown): x is unknown[] => Array.isArray(x)

/** A partida que ficou na aba só vale se ainda combina com o conteúdo do app. */
export function confereMemoria(x: unknown, pares: readonly Par[], quantos: number): x is Memoria {
  const m = x as Memoria | null
  if (!m || !lista(m.cartas) || !lista(m.abertas) || !lista(m.achados) || !Number.isInteger(m.jogadas) || m.cartas.length !== 2 * quantos) return false
  const nosCartoes = new Set(m.cartas.map((c) => c?.par))
  return (
    nosCartoes.size === quantos &&
    m.cartas.every((c) => pares.some((p) => p.id === c?.par && p[c.lado] === c.texto)) &&
    m.abertas.length <= 2 &&
    m.abertas.every((i) => i in m.cartas) &&
    m.achados.every((p) => nosCartoes.has(p))
  )
}
