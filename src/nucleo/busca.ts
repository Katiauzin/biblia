import { LIVROS, infoLivro, type InfoLivro } from './livros'
import { normalizar, textoDe } from './texto'
import type { Livro } from './tipos'

/** Um resultado: o versículo (ou o bloco unido, como Marcos 5:18-19) e o texto dele. */
export interface Achado {
  l: string
  c: number
  v: number
  ate?: number
  texto: string
}
export interface Entrada extends Achado {
  /** O texto em minúsculas, sem acento nem pontuação, com um espaço em volta de cada palavra. */
  limpo: string
}

/** Onde buscar: tudo (''), 'AT', 'NT' ou o código de um livro. */
export type Onde = string

/** Minúsculas, sem acento nem pontuação, com um espaço em volta de cada palavra. */
export const limpar = (s: string) => ` ${normalizar(s).replace(/[^a-z0-9]+/g, ' ').trim()} `

export const montarIndice = (livro: Livro): Entrada[] =>
  livro.capitulos.flatMap((cap, i) =>
    cap.versos.map((x) => {
      const texto = textoDe(x)
      return { l: livro.id, c: i + 1, v: x.v, ate: x.ate, texto, limpo: limpar(texto) }
    }),
  )

/**
 * Os trechos que o versículo precisa ter, prontos para procurar em `limpo`.
 * ' amor' casa com começo de palavra; ' reino de deus ', que veio entre aspas, casa com a frase exata.
 */
export function termosDe(texto: string): string[] {
  // Fora das aspas ficam os pedaços pares. Aspas ainda abertas valem como frase em andamento.
  const pedacos = texto.split(/["“”„«»]/)
  return pedacos.flatMap((p, i) => {
    const limpo = limpar(p)
    if (!limpo.trim()) return []
    if (i % 2 === 0) return limpo.trim().split(' ').map((w) => ` ${w}`)
    return [i < pedacos.length - 1 ? limpo : limpo.trimEnd()]
  })
}

/** Uma letra só não busca: quase todo versículo casaria. */
export const podeBuscar = (texto: string) => termosDe(texto).some((t) => t.trim().length > 1)

export interface Resultado {
  /** Quantos versículos há onde a pessoa escolheu buscar. */
  total: number
  /** Contagem de cada livro na Bíblia toda, para o filtro. */
  porLivro: Record<string, number>
  /** Na ordem da Bíblia, com as palavras exatas primeiro: "amor" antes de "amorreus". */
  itens: Achado[]
  /** Quantos, dos `total`, têm as palavras exatas. */
  exatos: number
}

export const cabeEm = (l: string, onde: Onde) => !onde || onde === l || infoLivro(l)?.testamento === onde

export function buscar(indice: readonly Entrada[], texto: string, onde: Onde = '', ate = 30): Resultado {
  const r: Resultado = { total: 0, exatos: 0, porLivro: {}, itens: [] }
  if (!podeBuscar(texto)) return r
  const termos = termosDe(texto)
  const inteiros = termos.map((t) => `${t.trimEnd()} `)
  const comecos: Entrada[] = []
  const guardar = ({ l, c, v, ate, texto }: Entrada) => r.itens.push({ l, c, v, ate, texto })
  for (const e of indice) {
    if (!termos.every((t) => e.limpo.includes(t))) continue
    r.porLivro[e.l] = (r.porLivro[e.l] ?? 0) + 1
    if (!cabeEm(e.l, onde)) continue
    r.total++
    if (inteiros.every((t) => e.limpo.includes(t))) {
      if (r.exatos++ < ate) guardar(e)
    } else if (comecos.length < ate) comecos.push(e)
  }
  comecos.slice(0, ate - r.itens.length).forEach(guardar)
  return r
}

export interface Pedaco {
  t: string
  marca: boolean
}

/** Divide o texto nos pedaços que casaram com a busca e nos outros. Juntos, dão o texto original. */
export function destacar(original: string, termos: readonly string[]): Pedaco[] {
  const texto = original.normalize('NFC')
  // `normalizar` mantém o número de letras: a posição de cada palavra vale também no original.
  let limpo = ' '
  const palavras = [...normalizar(texto).matchAll(/[a-z0-9]+/g)].map((m) => {
    const p = { de: m.index, ate: m.index + m[0].length, noLimpo: limpo.length }
    limpo += `${m[0]} `
    return p
  })
  const marcas: [number, number][] = []
  for (const termo of termos) {
    // Uma letra solta casa com tudo que começa por ela, mas só vale destacar a palavra igual. Entre outras palavras, "de" também.
    const t = termo.length === 2 || (termo.length === 3 && termos.length > 1) ? `${termo} ` : termo
    for (let i = limpo.indexOf(t); i >= 0; i = limpo.indexOf(t, i + 1)) {
      const fim = i + t.trimEnd().length
      const dentro = palavras.filter((p) => p.noLimpo > i && p.noLimpo < fim)
      marcas.push([dentro[0].de, dentro.at(-1)!.ate])
    }
  }
  const saida: Pedaco[] = []
  let onde = 0
  for (const [de, ate] of marcas.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
    if (ate <= onde) continue
    if (de > onde) saida.push({ t: texto.slice(onde, de), marca: false })
    saida.push({ t: texto.slice(Math.max(de, onde), ate), marca: true })
    onde = ate
  }
  if (onde < texto.length) saida.push({ t: texto.slice(onde), marca: false })
  return saida
}

const junto = (s: string) => limpar(s).replace(/ /g, '')
const NOMES = LIVROS.map((livro) => {
  const nome = junto(livro.nome)
  return { livro, nomes: [nome, nome.replace(/^\d/, ''), junto(livro.abrev), ...livro.apelidos] }
})

/** Livros cujo nome começa pelo que foi digitado: "joa" acha João, 1 João, 2 João e 3 João. */
export function filtrarLivros(texto: string): InfoLivro[] {
  const k = junto(texto)
  return NOMES.filter((n) => n.nomes.some((x) => x.startsWith(k))).map((n) => n.livro)
}
