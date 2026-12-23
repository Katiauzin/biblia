import { comSemente, embaralhar, type Acaso } from './acaso'
import { LIVROS } from './livros'
import { NIVEIS, type Nivel } from './perguntas'
import { normalizar } from './texto'

// O conteúdo dos jogos guarda referência e palavras de controle. O texto do versículo vem sempre da Bíblia do app.
// Toda referência é um código de trecho, como GEN.37.3 ou LUK.19.2-4.

/** Quem sou eu?: 5 dicas, da mais vaga à que decide. */
export interface Personagem {
  id: string
  nome: string
  dicas: { texto: string; ref: string }[]
  /** 5 nomes para acompanhar o certo. */
  outros: string[]
  /** Uma frase para o fim, com o que essa pessoa viveu. */
  resumo: string
}

/** Complete o versículo: a palavra que falta, pela posição entre as palavras do versículo. */
export interface Lacuna {
  id: string
  nivel: Nivel
  ref: string
  i: number
  palavra: string
  outras: [string, string, string]
}

/** Versículo embaralhado: em que palavra começa cada pedaço, a partir do segundo. */
export interface Embaralhado {
  id: string
  nivel: Nivel
  ref: string
  cortes: number[]
  /** Outras ordens que também formam o versículo com sentido. */
  tambem?: number[][]
}

/** Linha do tempo: os acontecimentos já na ordem certa. */
export interface Linha {
  id: string
  titulo: string
  /** De onde vem a ordem, como "Conforme Gênesis 37 a 45". */
  fonte: string
  eventos: { texto: string; ref: string }[]
}

export interface Par {
  id: string
  personagem: string
  acontecimento: string
  ref: string
}

export interface TemaDaGrade {
  id: string
  titulo: string
  palavras: { texto: string; ref: string }[]
}

/** Verdadeiro ou falso. */
export interface Afirmacao {
  id: string
  nivel: Nivel
  texto: string
  verdade: boolean
  /** O que o texto conta. Na falsa, diz como foi. */
  explicacao: string
  ref: string
  /** Pedaço do texto, letra por letra, que decide. */
  evidencia: string
}

/** Quem disse?: a fala vai da palavra `de` até a `ate`, contando do zero, em um versículo só. */
export interface Fala {
  id: string
  nivel: Nivel
  ref: string
  de: number
  ate: number
  quem: string
  outros: [string, string, string]
  /** Uma frase sobre o momento da fala. */
  contexto: string
}

/** Palavra do dia: 5 letras, como está no versículo. */
export interface PalavraDoDia {
  palavra: string
  ref: string
}

/** Cruzadinha: a palavra e a pista. */
export interface Pista {
  palavra: string
  pista: string
  ref: string
}

/** Grupos de quatro: 16 nomes, 4 grupos, uma solução só. */
export interface Quadro {
  id: string
  nivel: Nivel
  grupos: { nome: string; itens: [string, string, string, string]; /** Cada item aparece em pelo menos uma. */ refs: string[]; explicacao: string }[]
}

export const PONTOS_DICA = [10, 8, 6, 4, 2] as const

/** As palavras de um versículo, com a pontuação que vem grudada. */
export const palavrasDe = (texto: string) => texto.split(/\s+/).filter(Boolean)
/** Só a palavra: “amou,” vira amou. */
export const miolo = (p: string) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/** O versículo com o vão: o que vem antes, a palavra e o que vem depois. A pontuação fica do lado de fora. */
export function comVao(texto: string, i: number): { antes: string; palavra: string; depois: string } {
  const p = palavrasDe(texto)
  const palavra = miolo(p[i] ?? '')
  const de = (p[i] ?? '').indexOf(palavra)
  return {
    antes: p.slice(0, i).map((x) => `${x} `).join('') + (p[i] ?? '').slice(0, de),
    palavra,
    depois: (p[i] ?? '').slice(de + palavra.length) + p.slice(i + 1).map((x) => ` ${x}`).join(''),
  }
}

/** Uma fala tirada do versículo, da palavra `de` até a `ate`: sem a vírgula nem as aspas que sobraram nas pontas. */
export const falaSolta = (texto: string, de: number, ate: number) =>
  palavrasDe(texto)
    .slice(de, ate + 1)
    .join(' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}?!]+$/gu, '')
    .replace(/^\p{L}/u, (l) => l.toUpperCase())

/**
 * Tira da fila tantos itens de cada nível e devolve do mais fácil ao mais difícil. `combina` compara com os que já saíram.
 * Se um nível não tiver o bastante, completa com o que houver.
 */
export function porNivel<T extends { nivel: Nivel }>(fila: readonly T[], quantos: Readonly<Record<Nivel, number>>, combina: (x: T, antes: readonly T[]) => boolean): T[] {
  const r: T[] = []
  const falta = { ...quantos }
  for (const x of fila)
    if (falta[x.nivel] > 0 && combina(x, r)) {
      r.push(x)
      falta[x.nivel]--
    }
  const total = NIVEIS.reduce((s, n) => s + quantos[n], 0)
  for (const serve of [combina, () => true]) for (const x of fila) if (r.length < total && !r.includes(x) && serve(x, r)) r.push(x)
  return NIVEIS.flatMap((n) => r.filter((x) => x.nivel === n))
}

/** Os pedaços do versículo, na ordem certa. */
export function pedacos(texto: string, cortes: readonly number[]): string[] {
  const p = palavrasDe(texto)
  const c = [0, ...cortes, p.length]
  return c.slice(0, -1).map((de, i) => p.slice(de, c[i + 1]).join(' '))
}

/** Embaralha até sair uma ordem diferente da certa. */
export function foraDeOrdem<T>(certa: readonly T[], acaso: Acaso = Math.random): T[] {
  if (new Set(certa).size < 2) return [...certa]
  for (;;) {
    const r = embaralhar(certa, acaso)
    if (r.some((x, i) => x !== certa[i])) return r
  }
}

/** Compara pelo texto do pedaço: dois pedaços iguais podem trocar de lugar. */
export function ordemCerta(tentativa: readonly string[], certos: readonly string[], tambem: readonly (readonly number[])[] = []): boolean {
  return [certos, ...tambem.map((o) => o.map((i) => certos[i]))].some((o) => o.length === tentativa.length && o.every((x, i) => x === tentativa[i]))
}

/** De 0 a 10: quantos pares de acontecimentos estão na ordem certa entre si. */
export function pontosDaLinha(ordem: readonly number[]): number {
  let certos = 0
  let pares = 0
  for (let i = 0; i < ordem.length; i++)
    for (let j = i + 1; j < ordem.length; j++) {
      pares++
      if (ordem[i] < ordem[j]) certos++
    }
  return pares ? Math.round((10 * certos) / pares) : 0
}

export const TRECHOS_DE_LIVROS = [
  { id: 'lei', nome: 'Lei', de: 0, ate: 5 },
  { id: 'historia', nome: 'História', de: 5, ate: 17 },
  { id: 'poesia', nome: 'Poesia e profetas maiores', de: 17, ate: 27 },
  { id: 'menores', nome: 'Profetas menores', de: 27, ate: 39 },
  { id: 'evangelhos', nome: 'Evangelhos e Atos', de: 39, ate: 44 },
  { id: 'paulo', nome: 'Cartas de Paulo', de: 44, ate: 57 },
  { id: 'gerais', nome: 'De Hebreus a Apocalipse', de: 57, ate: 66 },
] as const

/** Livros seguidos de uma parte da Bíblia, no máximo `quantos`. */
export function livrosParaOrdenar(parte: { de: number; ate: number }, quantos: number, acaso: Acaso = Math.random) {
  const n = Math.min(quantos, parte.ate - parte.de)
  const de = parte.de + Math.floor(acaso() * (parte.ate - parte.de - n + 1))
  return LIVROS.slice(de, de + n)
}

/** Mesa da memória: pares sem repetir personagem. */
export function mesa(pares: readonly Par[], quantos: number, acaso: Acaso = Math.random): { par: string; lado: 'personagem' | 'acontecimento'; texto: string }[] {
  const nomes = new Set<string>()
  const escolhidos = pares.filter((p) => !nomes.has(p.personagem) && nomes.add(p.personagem)).slice(0, quantos)
  return embaralhar(
    escolhidos.flatMap((p) => [
      { par: p.id, lado: 'personagem' as const, texto: p.personagem },
      { par: p.id, lado: 'acontecimento' as const, texto: p.acontecimento },
    ]),
    acaso,
  )
}

export interface Achada {
  /** Como aparece na lista, com acento. */
  texto: string
  ref: string
  /** Casas na grade, da primeira à última letra. */
  casas: number[]
}
export interface Grade {
  lado: number
  letras: string[]
  palavras: Achada[]
}

/** Na grade não há acento, espaço nem hífen. */
export const naGrade = (s: string) => normalizar(s).replace(/[^a-z]/g, '').toUpperCase()

const RUMOS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
] as const
/** Letras que mais aparecem em português, para o enchimento não denunciar as palavras. */
const ENCHER = 'AAAAAEEEEEOOOOOIIISSSRRRNNNDDMMUUTTCLPVGHQBFZJX'
/** Pedaços que não podem surgir por acaso no enchimento. */
const FEIOS = ['PUTA', 'MERDA', 'BOSTA', 'FODA', 'FODE', 'PORRA', 'PINTO', 'PAU', 'RABO', 'BUNDA', 'CACETE', 'XOTA', 'VIADO', 'CORNO', 'GAY', 'PEIDO', 'MIJO', 'SEXO', 'BURRO', 'IDIOTA', 'NAZI', 'DIABO']

const linhasDe = (letras: readonly string[], lado: number) => {
  const r: string[] = []
  for (let i = 0; i < lado; i++) {
    r.push(letras.slice(i * lado, (i + 1) * lado).join(''), Array.from({ length: lado }, (_, l) => letras[l * lado + i]).join(''))
  }
  for (let k = -(lado - 1); k < lado; k++) {
    let a = ''
    let b = ''
    for (let l = 0; l < lado; l++) {
      if (l + k >= 0 && l + k < lado) a += letras[l * lado + l + k]
      if (k + lado - 1 - l >= 0 && k + lado - 1 - l < lado) b += letras[l * lado + (k + lado - 1 - l)]
    }
    r.push(a, b)
  }
  return r.flatMap((s) => [s, [...s].reverse().join('')])
}
export const contar = (grade: Pick<Grade, 'letras' | 'lado'>, palavra: string) => linhasDe(grade.letras, grade.lado).reduce((n, s) => n + (s.split(palavra).length - 1), 0)

/** Monta a grade. Cada palavra aparece uma vez só, e a mesma semente dá a mesma grade. */
export function montarGrade(tema: TemaDaGrade, quantas: number, semente: number, lado = 10): Grade {
  const acaso = comSemente(semente)
  for (let tentativa = 0; tentativa < 400; tentativa++) {
    const casas: (string | undefined)[] = Array(lado * lado).fill(undefined)
    const palavras: Achada[] = []
    const fila = embaralhar(tema.palavras, acaso)
      .slice(0, quantas)
      .sort((a, b) => naGrade(b.texto).length - naGrade(a.texto).length)
    for (const p of fila) {
      const w = naGrade(p.texto)
      const lugares: number[][] = []
      for (const [dl, dc] of RUMOS)
        for (let l = 0; l < lado; l++)
          for (let c = 0; c < lado; c++) {
            const fl = l + dl * (w.length - 1)
            const fc = c + dc * (w.length - 1)
            if (fl < 0 || fl >= lado || fc >= lado) continue
            const ks = [...w].map((_, i) => (l + dl * i) * lado + c + dc * i)
            if (ks.every((k, i) => casas[k] === undefined || casas[k] === w[i])) lugares.push(ks)
          }
      if (!lugares.length) break
      const ks = lugares[Math.floor(acaso() * lugares.length)]
      ks.forEach((k, i) => (casas[k] = w[i]))
      palavras.push({ ...p, casas: ks })
    }
    if (palavras.length < fila.length) continue
    for (let enchimento = 0; enchimento < 30; enchimento++) {
      const letras = casas.map((x) => x ?? ENCHER[Math.floor(acaso() * ENCHER.length)])
      const g = { lado, letras }
      const proibidas = FEIOS.filter((f) => !palavras.some((p) => naGrade(p.texto).includes(f)))
      if (palavras.every((p) => contar(g, naGrade(p.texto)) === 1) && !proibidas.some((f) => contar(g, f))) {
        return { lado, letras, palavras: fila.map((p) => palavras.find((x) => x.texto === p.texto)!).sort((a, b) => a.texto.localeCompare(b.texto, 'pt-BR')) }
      }
    }
  }
  throw new Error(`Não deu para montar a grade ${tema.id}`)
}
