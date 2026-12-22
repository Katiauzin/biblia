import { normalizar, pesosDasPalavras } from './texto'

/** As contas da imagem de um versículo: onde cada coisa fica e de que tamanho. Quem pinta é componentes/compartilhar/pintar.ts. */

export interface Formato {
  id: 'quadrado' | 'retrato' | 'status'
  nome: string
  w: number
  h: number
  /** Faixas que o aplicativo cobre com botões e nomes. O texto fica fora delas. `base` inclui a margem. */
  topo: number
  base: number
}
export const FORMATOS: readonly Formato[] = [
  { id: 'quadrado', nome: 'Quadrado', w: 1080, h: 1080, topo: 0, base: 78 },
  { id: 'retrato', nome: 'Retrato', w: 1080, h: 1350, topo: 0, base: 78 },
  { id: 'status', nome: 'Status', w: 1080, h: 1920, topo: 250, base: 340 },
]

/** `cor` e `letra` são tintas de base.css. O texto fica sobre a cor cheia, com a trama bem de leve. */
export const FUNDOS = [
  { id: 'rede', nome: 'Rede', cor: 'jenipapo', letra: 'claro' },
  { id: 'trama', nome: 'Trama', cor: 'mate', letra: 'claro' },
  { id: 'franja', nome: 'Franja', cor: 'algodao', letra: 'jenipapo' },
  { id: 'novelo', nome: 'Novelo', cor: 'urucum', letra: 'jenipapo' },
] as const
export type Fundo = (typeof FUNDOS)[number]

/** Largura de um texto com a letra em tamanho 1. */
export type Medir = (s: string) => number

/** Quantas linhas são precisas, no mínimo. */
function contarLinhas(larguras: readonly number[], espaco: number, largura: number): number {
  let linhas = 0
  let x = Infinity
  for (const w of larguras) {
    x += espaco + w
    if (x <= largura) continue
    linhas++
    x = w
  }
  return linhas
}

/** Um travessão solto acompanha a palavra de antes: ele nunca começa uma linha. */
const separar = (texto: string) => texto.split(/\s+(?![—–-](?:\s|$))/).filter(Boolean)

/** Linhas de comprimento parecido, sem gastar uma a mais. É o que evita a palavra sozinha no fim. */
export function quebrar(texto: string, largura: number, medir: Medir): string[] {
  const palavras = separar(texto)
  const larguras = palavras.map(medir)
  const espaco = medir(' ')
  // melhor[j]: o jeito de menor sobra para as j primeiras palavras, com uma linha a mais a cada volta.
  let melhor: { sobra: number; cortes: number[] }[] = [{ sobra: 0, cortes: [] }]
  for (let n = contarLinhas(larguras, espaco, largura); n > 0; n--) {
    const antes = melhor
    melhor = []
    for (let j = 1; j <= palavras.length; j++) {
      let x = -espaco
      for (let i = j - 1; i >= 0; i--) {
        x += espaco + larguras[i]
        // Uma palavra maior que a linha fica nela sozinha.
        if (x > largura && i < j - 1) break
        const sobra = antes[i] && antes[i].sobra + (largura - x) ** 2
        if (sobra !== undefined && !(melhor[j]?.sobra <= sobra)) melhor[j] = { sobra, cortes: [...antes[i].cortes, i] }
      }
    }
  }
  const { cortes } = melhor[palavras.length]
  return cortes.map((c, i) => palavras.slice(c, cortes[i + 1]).join(' '))
}

export const MAIOR = 148
/** Em um celular, a imagem aparece com um terço do tamanho: esta letra fica com uns 14 px. */
export const MENOR = 40
const LADO = 78
export const LETRA_REF = 46
export const LINHA_REF = 56
const LINHA_CREDITO = 48

export interface Composicao {
  lado: number
  corpo: number
  /** De uma linha à outra. */
  entre: number
  linhas: string[]
  ref: string[]
  /** O tecido vai do alto até aqui. */
  tecido: number
  /** O alto de cada bloco. */
  yTexto: number
  yRef: number
  fim: number
}

/** A maior letra que cabe. Nulo quando nem a menor cabe: o texto nunca sai cortado. */
export function compor(texto: string, referencia: string, f: Formato, medir: { texto: Medir; ref: Medir }): Composicao | null {
  const largura = f.w - 2 * LADO
  const ref = quebrar(referencia, largura / LETRA_REF, medir.ref)
  const fim = f.h - f.base
  const yRef = fim - ref.length * LINHA_REF - LINHA_CREDITO
  const larguras = separar(texto).map(medir.texto)
  const maior = Math.max(...larguras)
  const espaco = medir.texto(' ')
  let achada: Composicao | null = null
  for (let corpo = MAIOR; corpo >= MENOR; corpo -= 2) {
    if (maior * corpo > largura) continue
    // Letra grande pede linhas mais juntas e deixa o tecido respirar. Com texto comprido, o tecido cede o lugar.
    const folga = Math.min(1, (corpo - MENOR) / 44)
    const entre = Math.round(corpo * (1.34 - 0.0015 * (corpo - MENOR)))
    const yTexto = yRef - 34 - contarLinhas(larguras, espaco, largura / corpo) * entre
    const tecido = yTexto - 60
    if (tecido < Math.max(f.topo, f.h * (0.13 + 0.27 * folga))) continue
    const c = { lado: LADO, corpo, entre, linhas: quebrar(texto, largura / corpo, medir.texto), ref, tecido, yTexto, yRef, fim }
    // Uma palavra sozinha no fim? Vale diminuir um pouco a letra para ela ter companhia.
    if (c.linhas.length === 1 || c.linhas.at(-1)!.includes(' ')) return c
    achada ??= c
    if (corpo < achada.corpo * 0.8) break
  }
  return achada
}

/** As larguras das listras: o tamanho das palavras. Versículo curto se repete, e o comprido para antes de virar risco fino. */
export function pesosDoTecido(texto: string): number[] {
  const p = pesosDasPalavras(texto).slice(0, 60)
  return Array.from({ length: Math.ceil(12 / p.length) }, () => p).flat()
}

/** "João 3:16" vira joao-3-16.png */
export const nomeDoArquivo = (referencia: string) =>
  `${normalizar(referencia)
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/-$/, '')}.png`

export interface Escolha {
  fundo: Fundo['id']
  formato: Formato['id']
}

/** Aceita só o que o app conhece. */
export function limparEscolha(x: unknown): Escolha {
  const o = (typeof x === 'object' && x ? x : {}) as Partial<Record<string, unknown>>
  return { fundo: (FUNDOS.find((f) => f.id === o.fundo) ?? FUNDOS[0]).id, formato: (FORMATOS.find((f) => f.id === o.formato) ?? FORMATOS[0]).id }
}
