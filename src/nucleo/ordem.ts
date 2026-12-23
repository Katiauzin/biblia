import { embaralhar, menosVistos, type Acaso } from './acaso'
import { foraDeOrdem, livrosParaOrdenar, ordemCerta, pontosDaLinha, TRECHOS_DE_LIVROS, type Embaralhado } from './jogos'
import type { Nivel } from './perguntas'
import { PONTOS } from './quiz'

// As regras dos três jogos de pôr em ordem. Uma ordem é uma lista de lugares: [2, 0, 1].

const conta = (n: number) => Array.from({ length: n }, (_, i) => i)

/** Leva um item de um lugar para outro. Os que ficam no meio andam um lugar. */
export function mover<T>(lista: readonly T[], de: number, para: number): T[] {
  const r = [...lista]
  r.splice(para, 0, ...r.splice(de, 1))
  return r
}

/** Confere o que estava guardado na aba: cada lugar de 0 a n - 1, uma vez só. */
export const ehOrdem = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && conta(n).every((i) => x.includes(i))

/** Uma história bem fora de ordem: começar quase pronta não tem graça. */
export function embaralharLinha(n: number, acaso: Acaso = Math.random): number[] {
  for (;;) {
    const r = foraDeOrdem(conta(n), acaso)
    if (pontosDaLinha(r) <= 6) return r
  }
}

/** Dois fáceis, dois médios e um difícil, dos que a pessoa menos viu. */
export const escolherEmbaralhados = (lista: readonly Embaralhado[], vistos: ReadonlyMap<string, number>, acaso: Acaso = Math.random) =>
  (['facil', 'medio', 'dificil'] as const).flatMap((nivel, i) => menosVistos(lista.filter((e) => e.nivel === nivel), vistos, acaso).slice(0, i < 2 ? 2 : 1))

export function embaralharPedacos({ cortes, tambem }: Pick<Embaralhado, 'cortes' | 'tambem'>, acaso: Acaso = Math.random): number[] {
  const certos = conta(cortes.length + 1)
  // Um pedaço só não tem outra ordem para sortear.
  if (certos.length < 2) return certos
  for (;;) {
    const r = embaralhar(certos, acaso)
    if (!ordemCerta(r.map(String), certos.map(String), tambem)) return r
  }
}

/** Quantos pedaços, a partir do primeiro, já estão no lugar. */
export function comecoCerto(tentativa: readonly string[], certos: readonly string[], tambem: readonly (readonly number[])[] = []): number {
  const ate = (o: readonly string[]) => {
    const i = tentativa.findIndex((x, k) => x !== o[k])
    return i < 0 ? tentativa.length : i
  }
  return Math.max(ate(certos), ...tambem.map((o) => ate(o.map((i) => certos[i]))))
}

/** Montou de primeira, montou depois de conferir, ou pediu para ver o versículo. */
export type ComoMontou = 'primeira' | 'depois' | 'viu'
export const pontosDoEmbaralhado = (nivel: Nivel, como: ComoMontou) => (como === 'viu' ? 0 : como === 'primeira' ? PONTOS[nivel] : Math.floor(PONTOS[nivel] / 2))

/** Livros seguidos de uma parte da Bíblia. Os `postos` primeiros já estão na estante. */
export interface GrupoDeLivros {
  parte: string
  livros: string[]
  opcoes: string[]
  postos: number
  engano: boolean
}

export function novoGrupo(parte: string, acaso: Acaso = Math.random): GrupoDeLivros {
  const livros = livrosParaOrdenar(TRECHOS_DE_LIVROS.find((t) => t.id === parte)!, 6, acaso).map((l) => l.id)
  return { parte, livros, opcoes: foraDeOrdem(livros, acaso), postos: 0, engano: false }
}

export function tocarLivro(g: GrupoDeLivros, livro: string): GrupoDeLivros {
  if (livro === g.livros[g.postos]) return { ...g, postos: g.postos + 1 }
  return g.livros.indexOf(livro) < g.postos ? g : { ...g, engano: true }
}

export const completo = (g: GrupoDeLivros) => g.postos === g.livros.length

/** 10 pontos por grupo sem engano e 5 com engano. O grupo que só apareceu na tela não foi começado. */
export function saldoDosLivros(grupos: readonly GrupoDeLivros[]) {
  const feitos = grupos.filter(completo)
  return { pontos: feitos.reduce((s, g) => s + (g.engano ? 5 : 10), 0), certas: feitos.length, total: grupos.filter((g) => g.postos || g.engano).length }
}
