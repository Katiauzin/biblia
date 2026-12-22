import blivre from '@/conteudo/blivre.json' with { type: 'json' }
import { filtrarLivros } from './busca'
import { infoLivro, LIVROS, type InfoLivro } from './livros'
import { normalizar } from './texto'
import type { Ref, Traducao } from './tipos'

const FICHAS = new Map((blivre as Traducao).livros.map((l) => [l.id, l]))

export const totalCapitulos = (l: string) => FICHAS.get(l)?.versiculos.length ?? 0
export const totalVersiculos = (l: string, c: number) => FICHAS.get(l)?.versiculos[c - 1] ?? 0

/** Código único do versículo, igual em todas as partes do app: JHN.3.16 */
export const codigo = ({ l, c, v }: Ref) => `${l}.${c}.${v}`

export function lerCodigo(s: string): Ref | null {
  const m = /^([1-3]?[A-Z]{2,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s)
  if (!m || m[1].length !== 3) return null
  const ref = { l: m[1], c: Number(m[2]), v: Number(m[3]) }
  return ref.v >= 1 && ref.v <= totalVersiculos(ref.l, ref.c) ? ref : null
}

/** "João 3:16", "Jo 3:16-18", "Salmo 23". */
export function formatar(r: { l: string; c?: number; v?: number; ate?: number }, curto = false): string {
  const info = infoLivro(r.l)
  if (!info) return ''
  const nome = curto ? info.abrev : r.c ? info.singular : info.nome
  if (!r.c) return nome
  if (!r.v) return `${nome} ${r.c}`
  return `${nome} ${r.c}:${r.v}${r.ate && r.ate > r.v ? `-${r.ate}` : ''}`
}

/** Junta versículos soltos em trechos: [1,2,3,5] vira "1-3, 5". */
export function trechos(vs: readonly number[]): string {
  const o = [...new Set(vs)].sort((a, b) => a - b)
  const saida: string[] = []
  for (let i = 0; i < o.length; ) {
    let j = i
    while (o[j + 1] === o[j] + 1) j++
    saida.push(j > i ? `${o[i]}-${o[j]}` : `${o[i]}`)
    i = j + 1
  }
  return saida.join(', ')
}
/** O mesmo sem espaços, para endereços e códigos: "1-3,5". */
export const trechosJuntos = (vs: readonly number[]) => trechos(vs).replaceAll(', ', ',')

export type Pedido =
  | { tipo: 'ok'; l: string; c?: number; v?: number; ate?: number; outros: string[] }
  | { tipo: 'fora'; l: string; c?: number; mensagem: string }

const chave = (s: string) => normalizar(s).replace(/[^a-z0-9]/g, '')

const NOMES = new Map<string, string>()
for (const l of LIVROS) {
  for (const n of [l.nome, l.singular, l.abrev, ...l.apelidos]) {
    const k = chave(n)
    if (k && !NOMES.has(k)) NOMES.set(k, l.id)
  }
}
// Sem acento, "jo" é a abreviação de João e também o nome de Jó. João é o mais comum.
NOMES.set('jo', 'JHN')

const ORDINAL: Record<string, string> = { i: '1', ii: '2', iii: '3', primeira: '1', segunda: '2', terceira: '3', primeiro: '1', segundo: '2' }

function acharLivro(bruto: string): string[] {
  const limpo = bruto.trim().replace(/\.$/, '')
  if (/^jó$/i.test(limpo.normalize('NFC'))) return ['JOB']
  const partes = normalizar(limpo).split(/\s+/)
  if (partes.length > 1 && ORDINAL[partes[0]]) partes[0] = ORDINAL[partes[0]]
  const k = chave(partes.join('').replace(/^([123])[aoªº]/, '$1'))
  if (!k) return []
  const exato = NOMES.get(k)
  if (exato) return k === 'jo' ? ['JHN', 'JOB'] : [exato]
  if (k.replace(/^\d/, '').length < 3) return []
  const comeco = LIVROS.filter((l) => chave(l.nome).startsWith(k))
  // "coríntios 13", sem dizer qual: valem os dois.
  return (comeco.length ? comeco : LIVROS.filter((l) => chave(l.nome).replace(/^\d/, '').startsWith(k))).map((l) => l.id)
}

/** Deixa em um jeito só o que se diz ou se digita: "João, capítulo 3, versículo 16." vira "João 3:16". */
const arrumar = (texto: string) =>
  texto
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/,? ?cap(?:[íi]tulos?|\.)? ?(?=\d)/gi, ' ')
    .replace(/(\d),? ?v(?:ers[íi]culos?|ers?\.?|s?\.?) ?(?=\d)/gi, '$1:')
    // o que ainda está sendo digitado: "João 3:", "Mateus 5 a", "João 3 v"
    .replace(/(\d) (?:at?é?|e|v[a-zí]*)\.?$/i, '$1')
    .replace(/^ | ?[ :.,;–—-]+$/g, '')

/** Entende o que a pessoa digitou. Devolve null quando não parece uma referência. */
export function interpretar(texto: string): Pedido | null {
  // Depois do capítulo vem o versículo ou, como em "Mateus 5 a 7", outro capítulo: aí vale o primeiro.
  // "Gênesis 1:1-2:3" também passa para outro capítulo: vale o trecho até o fim do primeiro.
  const m =
    /^((?:[1-3]|i{1,3}(?=\s))?\s?[ªºao]?\s?[^\d:]*?[^\d\s:.,][^\d:,]*?)[\s.,]*(?:(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3})(?:\s*(?:-|–|—|a|até)\s*(\d{1,3})([:.]\d)?)?.*|\s*(?:-|–|—|a|e|até)\s*\d{1,3}.*)?)?$/i.exec(
      arrumar(texto),
    )
  if (!m) return null
  const achados = acharLivro(m[1])
  if (!achados.length) return null
  let c = m[2] ? Number(m[2]) : undefined
  let v = m[3] ? Number(m[3]) : undefined
  const temCapitulo = (x: string) => c !== undefined && c <= totalCapitulos(x)
  const temTudo = (x: string) => temCapitulo(x) && (!v || v <= totalVersiculos(x, c!))
  // "jo 30" só pode ser Jó: João vai até o 21. "timóteo 3:17" só pode ser o segundo.
  const l = achados.find(temTudo) ?? achados.find(temCapitulo) ?? achados[0]
  const outros = achados.filter((x) => x !== l)
  let ate = m[5] ? Infinity : m[4] ? Number(m[4]) : undefined
  // "san" sozinho pode ser uma palavra. Só vale como livro se for o nome todo ou se tiver número.
  if (c === undefined) return achados.length === 1 || chave(m[1]) === 'jo' ? { tipo: 'ok', l, outros } : null
  const caps = totalCapitulos(l)
  if (caps === 1 && v === undefined && c > 1) {
    v = c
    c = 1
  }
  const { nome, singular } = infoLivro(l)!
  if (c < 1 || c > caps) return { tipo: 'fora', l, mensagem: `${nome} tem ${caps} ${caps === 1 ? 'capítulo' : 'capítulos'}.` }
  const total = totalVersiculos(l, c)
  if (v !== undefined && (v < 1 || v > total)) return { tipo: 'fora', l, c, mensagem: `${singular} ${c} tem ${total} versículos.` }
  if (ate !== undefined) ate = v !== undefined && ate > v ? Math.min(ate, total) : undefined
  return { tipo: 'ok', l, c, v, ate, outros: outros.filter(temTudo) }
}

/** Primeiro o livro que o texto diz ("jó" é Jó, "II Reis" é 2 Reis); depois os outros cujo nome começa igual. */
export function sugerirLivros(texto: string): InfoLivro[] {
  const p = interpretar(texto)
  const certos = p?.tipo === 'ok' ? [p.l, ...p.outros].map((l) => infoLivro(l)!) : []
  return [...new Set([...certos, ...filtrarLivros(texto)])]
}

/**
 * O endereço da leitura, sempre montado aqui e lido por lerEndereco: /ler?l=JHN&c=3&v=2-4,7.
 * Os versículos vêm em `v`, com `ate` se for um trecho, ou todos em `vs`, como em Trecho.
 * `de` é a tela para onde a pessoa volta, uma das chaves de origens.ts.
 */
export function enderecoLeitura({ l, c = 1, v, ate, vs, de }: { l: string; c?: number; v?: number; ate?: number; vs?: readonly number[]; de?: string }): string {
  const versos = vs ? trechosJuntos(vs) : v && ate && ate > v ? `${v}-${ate}` : v
  return `/ler?l=${l}&c=${c}${versos ? `&v=${versos}` : ''}${de ? `&de=${de}` : ''}`
}

/** Capítulo antes e depois, passando de um livro para outro. */
export function vizinhos(l: string, c: number): { antes?: { l: string; c: number }; depois?: { l: string; c: number } } {
  const i = LIVROS.findIndex((x) => x.id === l)
  const ant = LIVROS[i - 1]
  const prox = LIVROS[i + 1]
  return {
    antes: c > 1 ? { l, c: c - 1 } : ant && { l: ant.id, c: totalCapitulos(ant.id) },
    depois: c < totalCapitulos(l) ? { l, c: c + 1 } : prox && { l: prox.id, c: 1 },
  }
}
