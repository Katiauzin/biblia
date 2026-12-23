import type { Capitulo, Parte, Versiculo } from './tipos'

/** Só o versículo: sem notas, sem citações de outros trechos e sem a observação que fecha algumas cartas. */
export function textoDasPartes(p: Parte[]): string {
  let s = ''
  for (const x of p) {
    if (typeof x === 'string') s += x
    else if ('a' in x) s += x.a
  }
  return s.trim()
}

/** O que o app diz no lugar de um versículo que a versão não traz no texto. */
export const observacaoDe = (v: Versiculo) => v.p.flatMap((p) => (typeof p === 'object' && 'o' in p ? [p.o] : [])).join(' ')

export const textoDe = (v: Versiculo) => textoDasPartes(v.p)

/** "16" ou "18-19", quando o original une versículos. */
export const numeroDe = (v: Versiculo) => (v.ate ? `${v.v}-${v.ate}` : `${v.v}`)

/** O bloco que contém o versículo pedido. Marcos 5:19 está dentro de 5:18-19. */
export function acharVerso(cap: Capitulo, v: number): Versiculo | undefined {
  return cap.versos.find((x) => v >= x.v && v <= (x.ate ?? x.v))
}

/** Letras de cada versículo: a largura das listras do capítulo. */
export const pesosDoCapitulo = (cap: Capitulo) => cap.versos.map((v) => Math.max(1, textoDe(v).length))

/** Letras de cada palavra: a largura das listras de um versículo. */
export const pesosDasPalavras = (texto: string) => texto.split(/\s+/).filter(Boolean).map((w) => w.length)

/** Tira acentos e maiúsculas, para comparar. Mantém o mesmo número de letras do original. */
export function normalizar(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\u00C0-\u017F]/g, (c) => c.normalize('NFD').charAt(0))
    .toLowerCase()
}
