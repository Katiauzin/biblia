import type { Ponto } from '@/dados/trilha'
import { pontoDe } from '@/dados/trilha'
import { embaralhar, type Acaso } from '@/nucleo/acaso'
import { foraDeOrdem } from '@/nucleo/jogos'
import { ehOrdem, embaralharLinha } from '@/nucleo/ordem'
import { montarRevisao, pontosDaLicao, type Passo } from '@/nucleo/trilha'
import type { Passo as NaBarra } from '../jogo/Barra'

/** Um exercício da aula. O conteúdo fica no arquivo: aqui vai só o lugar dele. */
export interface Item {
  /** A lição de que ele veio: na revisão, são várias. */
  l: string
  n: number
  /** A ordem sorteada: das alternativas, dos acontecimentos ou do lado direito dos pares. */
  ordem: number[]
  /** O lado esquerdo dos pares. */
  esquerda?: number[]
  /** Acertou na primeira vez. Sem valor até responder. */
  primeira?: boolean
  /** Já acertou, de primeira ou depois. */
  certa?: boolean
}

/** O que a pessoa fez no exercício da tela. */
export interface Vez {
  /** Já respondeu, e se acertou. */
  certa?: boolean
  escolhida?: string
  /** Pôr na ordem: como está agora. O certo é 0, 1, 2... */
  ordem?: number[]
  /** Pares já ligados. */
  ligados?: number[]
  /** Pares: alguma tentativa não combinou. */
  errou?: boolean
}

export type Etapa = 'abertura' | 'ler' | 'fazer' | 'fim'
const ETAPAS: readonly Etapa[] = ['abertura', 'ler', 'fazer', 'fim']

export interface Aula {
  id: string
  etapa: Etapa
  /** A hora em que ela saiu da abertura: a marca da partida. */
  inicio: number
  /** A lição já tinha sido feita antes desta vez. */
  jaFez: boolean
  itens: Item[]
  /** Os que faltam, na ordem. O primeiro está na tela, e o que não deu certo vai para o fim. */
  fila: number[]
  vez: Vez
  /** Quantos já passaram pela tela, contando os que voltaram. */
  passou: number
  /** Falso quando o aparelho não deixou guardar. */
  guardou?: boolean
}

export const VF = ['Verdadeiro', 'Falso']
export const passoDe = ({ l, n }: Pick<Item, 'l' | 'n'>): Passo => pontoDe(l)!.licao!.passos[n]

/** As alternativas, com a ordem do arquivo. */
export function alternativasDe(p: Passo): readonly string[] {
  switch (p.t) {
    case 'escolha':
      return p.alternativas
    case 'vf':
      return VF
    case 'lacuna':
      return [p.palavra, ...p.outras]
    case 'disse':
      return [p.quem, ...p.outros]
    default:
      return []
  }
}
export const respostaDe = (p: Passo) => (p.t === 'escolha' ? p.resposta : p.t === 'vf' ? VF[p.verdade ? 0 : 1] : p.t === 'lacuna' ? p.palavra : p.t === 'disse' ? p.quem : '')
/** O que o sorteio decidiu, sem dizer de onde o exercício veio. */
export type Sorteio = Pick<Item, 'ordem' | 'esquerda'>
export function opcoesDo(p: Passo, { ordem }: Sorteio) {
  const l = alternativasDe(p)
  return ordem.map((n) => l[n])
}
export const opcoesDe = (i: Item) => opcoesDo(passoDe(i), i)

const conta = (n: number) => Array.from({ length: n }, (_, i) => i)
/** Quantas coisas o exercício tem para pôr em ordem. */
export const tamanho = (p: Passo) => (p.t === 'ordem' ? p.eventos.length : p.t === 'pares' ? p.pares.length : alternativasDe(p).length)

export function sortear(p: Passo, acaso: Acaso): Sorteio {
  const n = tamanho(p)
  if (p.t === 'vf') return { ordem: conta(n) }
  if (p.t === 'ordem') return { ordem: embaralharLinha(n, acaso) }
  if (p.t !== 'pares') return { ordem: embaralhar(conta(n), acaso) }
  const esquerda = embaralhar(conta(n), acaso)
  // Todos já frente a frente entregariam a resposta.
  return { esquerda, ordem: foraDeOrdem(esquerda, acaso) }
}
const vezNova = (i: Item | undefined): Vez => (i && passoDe(i).t === 'ordem' ? { ordem: i.ordem } : {})

export function novaAula(p: Ponto, jaFez: boolean, acaso: Acaso = Math.random, agora = Date.now()): Aula {
  const passos = p.licao ? p.licao.passos : montarRevisao(p.unidade, acaso)
  const itens = passos.map((x): Item => {
    const l = p.licao ?? p.unidade.licoes.find((l) => l.passos.includes(x))!
    return { l: l.id, n: l.passos.indexOf(x), ...sortear(x, acaso) }
  })
  return { id: p.id, etapa: 'abertura', inicio: agora, jaFez, itens, fila: conta(itens.length), vez: vezNova(itens[0]), passou: 0 }
}

export const daVez = (a: Aula) => a.itens[a.fila[0]]

/** Só a primeira resposta diz se foi de primeira. */
export function responder(a: Aula, certa: boolean, vez: Omit<Vez, 'certa'> = {}): Aula {
  if (a.vez.certa !== undefined) return a
  const itens = a.itens.map((i, n) => (n === a.fila[0] ? { ...i, primeira: i.primeira ?? certa, ...(certa && { certa }) } : i))
  return { ...a, itens, vez: { ...a.vez, ...vez, certa } }
}

/** O que não deu certo volta no fim da fila, embaralhado de novo. Sem mais nenhum, a aula acabou. */
export function seguir(a: Aula, acaso: Acaso = Math.random): Aula {
  if (a.vez.certa === undefined) return a
  const [este, ...resto] = a.fila
  const itens = a.vez.certa ? a.itens : a.itens.map((i, n) => (n === este ? { ...i, ...sortear(passoDe(i), acaso) } : i))
  const fila = a.vez.certa ? resto : [...resto, este]
  return { ...a, itens, fila, vez: vezNova(itens[fila[0]]), passou: a.passou + 1, ...(!fila.length && { etapa: 'fim' }) }
}

export const acabou = (a: Aula) => a.itens.every((i) => i.certa)

export function saldo(a: Aula) {
  const certas = a.itens.filter((i) => i.primeira).length
  return { modo: a.id, pontos: pontosDaLicao(certas, a.jaFez), certas, total: a.itens.length }
}

/** A tracejada é a que ainda volta. */
export const naBarra = (a: Aula): NaBarra[] => a.itens.map((i, n) => (i.certa ? 'certa' : n === a.fila[0] && a.vez.certa === undefined ? 'agora' : i.primeira === false ? 'errada' : 'falta'))

const lista = (x: unknown, max: number): x is number[] => Array.isArray(x) && new Set(x).size === x.length && x.every((n) => Number.isInteger(n) && n >= 0 && n < max)

/** O sorteio e a resposta guardados na aba combinam com o exercício. */
export const sorteioBom = (p: Passo, i: Sorteio) => ehOrdem(i.ordem, tamanho(p)) && (p.t !== 'pares' || ehOrdem(i.esquerda, tamanho(p)))
export function vezBoa(p: Passo, i: Sorteio, { escolhida, ordem, ligados, certa }: Vez): boolean {
  if (p.t === 'ordem') return ehOrdem(ordem, tamanho(p))
  if (p.t === 'pares') return ligados === undefined || lista(ligados, tamanho(p))
  return certa === undefined || opcoesDo(p, i).includes(escolhida!)
}

/** Recusa o que ficou na aba de uma versão com outros exercícios ou outro formato. */
export function confere(x: unknown): x is Aula {
  const a = x as Aula | null
  const p = pontoDe(a?.id)
  if (!a || !p || !ETAPAS.includes(a.etapa) || !Number.isFinite(a.inicio) || !Number.isInteger(a.passou) || typeof a.jaFez !== 'boolean' || !Array.isArray(a.itens) || !a.itens.length) return false
  if (p.licao && a.itens.length !== p.licao.passos.length) return false
  const itensBons = a.itens.every((i) => {
    const passo = i && pontoDe(i.l)?.unidade === p.unidade && pontoDe(i.l)?.licao?.passos[i.n]
    return passo && sorteioBom(passo, i)
  })
  if (!itensBons || !lista(a.fila, a.itens.length) || typeof a.vez !== 'object' || !a.vez) return false
  if (a.etapa === 'fim') return acabou(a)
  const i = daVez(a)
  return Boolean(i) && vezBoa(passoDe(i), i, a.vez)
}

/** Tira as aspas sem par: a fala começou ou acabou em outro versículo. */
export function semAspasSoltas(texto: string): string {
  const letras = [...texto]
  const soltas = new Set<number>()
  for (const [abre, fecha] of ['“”', '‘’', '«»']) {
    const abertas: number[] = []
    letras.forEach((x, i) => {
      if (x === abre) abertas.push(i)
      else if (x === fecha && abertas.pop() === undefined) soltas.add(i)
    })
    for (const i of abertas) soltas.add(i)
  }
  // Sem a aspa do meio, "!”." viraria "!.".
  return letras.filter((x, i) => !soltas.has(i) && !(x === '.' && soltas.has(i - 1) && /[.!?…]/.test(letras[i - 2] ?? ''))).join('').trim()
}
