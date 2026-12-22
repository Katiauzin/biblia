import { infoLivro, ordemLivro } from './livros'
import { formatar, totalVersiculos, trechos } from './referencia'
import { textoDe } from './texto'
import type { Capitulo, Versiculo } from './tipos'

/** A parte da Bíblia em que a pessoa anotou: versículos de um capítulo, seguidos ou não. Sem versículos, é o capítulo inteiro. */
export interface Trecho {
  l: string
  c: number
  vs: readonly number[]
}

const emOrdem = (vs: readonly number[]) => [...new Set(vs)].sort((a, b) => a - b)

/** JHN.3 (capítulo), JHN.3.16 ou JHN.3.16-18,20. O mesmo trecho dá sempre o mesmo código. */
export const codigoTrecho = ({ l, c, vs }: Trecho) => `${l}.${c}${vs.length ? `.${trechos([...vs]).replaceAll(', ', ',')}` : ''}`

/** Nulo quando o código está estragado ou aponta para o que não existe. */
export function lerTrecho(codigo: string): Trecho | null {
  const m = /^([1-3A-Z][A-Z]{1,2}|[1-3][A-Z]{2})\.(\d{1,3})(?:\.(\d{1,3}(?:-\d{1,3})?(?:,\d{1,3}(?:-\d{1,3})?)*))?$/.exec(codigo)
  if (!m || !infoLivro(m[1])) return null
  const [l, c] = [m[1], Number(m[2])]
  const total = totalVersiculos(l, c)
  if (!total) return null
  const vs: number[] = []
  for (const parte of m[3]?.split(',') ?? []) {
    const [de, ate = de] = parte.split('-').map(Number)
    if (de < 1 || ate < de || ate > total) return null
    for (let v = de; v <= ate; v++) vs.push(v)
  }
  return { l, c, vs: emOrdem(vs) }
}

/** "João 3", "João 3:16" ou "João 3:16-18, 20". */
export const nomeTrecho = ({ l, c, vs }: Trecho) => `${formatar({ l, c })}${vs.length ? `:${trechos([...vs])}` : ''}`

/** Dos versículos tocados na tela para o trecho. Um bloco unido, como 18-19, entra inteiro. */
export const trechoDe = (l: string, c: number, versos: readonly Versiculo[]): Trecho => ({
  l,
  c,
  vs: emOrdem(versos.flatMap((x) => Array.from({ length: (x.ate ?? x.v) - x.v + 1 }, (_, i) => x.v + i))),
})

const toca = (x: Versiculo, vs: readonly number[]) => vs.some((v) => v >= x.v && v <= (x.ate ?? x.v))

/** Os versículos do trecho, para mostrar o texto. No capítulo inteiro, nenhum. */
export const versosDoTrecho = (cap: Capitulo, { vs }: Trecho) => cap.versos.filter((x) => toca(x, vs))

/** O texto do trecho. Entre versículos que não são seguidos, [...] mostra que falta algo no meio. */
export function textoDoTrecho(cap: Capitulo, trecho: Trecho) {
  const vs = versosDoTrecho(cap, trecho)
  return vs.map((x, i) => (i && cap.versos[cap.versos.indexOf(x) - 1] !== vs[i - 1] ? '[...] ' : '') + textoDe(x)).join(' ')
}

/** O versículo em que o sinal da anotação aparece: o último do trecho. No capítulo inteiro, nenhum. */
export const ondeTermina = (cap: Capitulo, t: Trecho): number | undefined => versosDoTrecho(cap, t).at(-1)?.v

/** Ordem da Bíblia: a do capítulo inteiro vem antes das dos versículos dele. */
export function compararTrechos(a: Trecho, b: Trecho): number {
  return ordemLivro(a.l) - ordemLivro(b.l) || a.c - b.c || (a.vs[0] ?? 0) - (b.vs[0] ?? 0) || a.vs.length - b.vs.length || (a.vs.at(-1) ?? 0) - (b.vs.at(-1) ?? 0)
}
