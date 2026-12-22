import { menosVistos, type Acaso } from './acaso'
import { NIVEIS, TEMAS, type Nivel, type Pergunta } from './perguntas'
import { filtrar, montar, PONTOS, type Filtro, type Questao } from './quiz'
import { normalizar } from './texto'

/** As equipes na ordem em que entram. Cada lugar tem um nome pronto, que a pessoa pode trocar. */
export const NOMES = ['Açafrão', 'Urucum', 'Pau-brasil', 'Anil', 'Mate', 'Algodão'] as const
export const QUANTAS = [2, 3, 4, 5, 6] as const
export const RODADAS = [3, 5, 10] as const
export const RELOGIOS = [0, 30, 60] as const
export const NOME_MAX = 20
/** Rodadas de desempate, no máximo. */
export const EXTRAS = 3

type Rodadas = (typeof RODADAS)[number]
type Relogio = (typeof RELOGIOS)[number]

/** O que se escolhe antes de jogar. Guarda sempre os 6 nomes: quem diminui e aumenta de novo não digita outra vez. */
export interface Montagem extends Filtro {
  quantas: number
  nomes: string[]
  rodadas: Rodadas
  /** Segundos para responder. 0 é sem relógio. */
  relogio: Relogio
}
export const MONTAGEM: Montagem = { quantas: 2, nomes: [...NOMES], rodadas: 5, relogio: 0 }

export type Etapa = 'passar' | 'pergunta' | 'resposta' | 'placar' | 'fim'

export interface Partida extends Filtro {
  equipes: string[]
  /** As que couberam no recorte, que podem ser menos que as pedidas. */
  rodadas: number
  relogio: Relogio
  /** Rodada por rodada, uma para cada equipe. */
  questoes: Questao[]
  /** Para o desempate: em cada rodada extra, uma para cada equipe que ainda estiver nela. */
  extras: Questao[][]
  /** A alternativa escolhida em cada vez. Nulo é sem resposta. */
  respostas: (number | null)[]
  etapa: Etapa
  /** Quanto falta no relógio desta vez, em milissegundos. */
  resta: number
}

/** A vez de uma equipe. */
export interface Vez {
  equipe: number
  /** Conta de 0. As rodadas extras continuam a conta. */
  rodada: number
  extra: boolean
  questao: Questao
}

const letras = new Intl.Segmenter('pt-BR')
/** Corta no limite sem partir uma letra composta ou uma figurinha. */
export const cortarNome = (s: string) => [...letras.segment(s)].slice(0, NOME_MAX).map((x) => x.segment).join('')
export const limparNome = (s: string) => cortarNome(s.trim().replace(/\s+/g, ' ')).trim()

/** O lugar de cada nome que repete um anterior. */
export function nomesRepetidos(nomes: readonly string[]): number[] {
  const l = nomes.map((n) => normalizar(limparNome(n)))
  return l.flatMap((n, i) => (l.indexOf(n) < i ? [i] : []))
}

const cabemPorNivel = (perguntas: readonly Pergunta[], equipes: number) => NIVEIS.map((n) => Math.floor(perguntas.filter((p) => p.nivel === n).length / equipes))

/** Quantas rodadas o recorte aguenta: em cada uma, todas as equipes precisam de uma pergunta do mesmo nível. */
export const rodadasPossiveis = (banco: readonly Pergunta[], filtro: Filtro, equipes: number) => cabemPorNivel(filtrar(banco, filtro), equipes).reduce((a, b) => a + b, 0)

/** O nível de cada rodada: um de cada por vez, enquanto houver, e depois do mais fácil para o mais difícil. */
function niveisDasRodadas(perguntas: readonly Pergunta[], equipes: number, rodadas: number): Nivel[] {
  const cabem = cabemPorNivel(perguntas, equipes)
  const l: number[] = []
  while (l.length < rodadas && cabem.some(Boolean))
    for (let i = 0; i < cabem.length && l.length < rodadas; i++)
      if (cabem[i]) {
        cabem[i]--
        l.push(i)
      }
  return l.sort((a, b) => a - b).map((i) => NIVEIS[i])
}

export function novaPartida(
  banco: readonly Pergunta[],
  { equipes, rodadas, relogio, tema, nivel }: Pick<Montagem, 'rodadas' | 'relogio'> & Filtro & { equipes: string[] },
  vistas: ReadonlyMap<string, number>,
  acaso: Acaso = Math.random,
): Partida {
  const n = equipes.length
  const usadas = new Set<string>()
  const fila = menosVistos(banco, vistas, acaso)
  /** Uma pergunta para cada equipe, todas do mesmo nível. Vazio se não houver o bastante. */
  const tirar = (filtro: Filtro, de: Nivel) => {
    const l = filtrar(fila, filtro).filter((p) => p.nivel === de && !usadas.has(p.id)).slice(0, n)
    if (l.length < n) return []
    l.forEach((p) => usadas.add(p.id))
    return l
  }
  const normais = niveisDasRodadas(filtrar(banco, { tema, nivel }), n, rodadas).flatMap((de) => tirar({ tema, nivel }, de))
  // O desempate fica no mesmo recorte enquanto der. Depois abre o tema e, por último, o nível.
  const extras: Pergunta[] = []
  for (let k = 0; k < EXTRAS; k++)
    for (const filtro of [{ tema, nivel }, { nivel }, {}]) {
      const r = (['medio', 'dificil', 'facil'] as const).reduce<Pergunta[]>((r, de) => (r.length ? r : tirar(filtro, de)), [])
      extras.push(...r)
      if (r.length) break
    }
  const todas = montar([...normais, ...extras], acaso)
  return {
    equipes,
    rodadas: normais.length / n,
    relogio,
    ...(tema && { tema }),
    ...(nivel && { nivel }),
    questoes: todas.slice(0, normais.length),
    extras: Array.from({ length: extras.length / n }, (_, k) => todas.slice(normais.length + k * n, normais.length + (k + 1) * n)),
    respostas: [],
    etapa: 'passar',
    resta: relogio * 1000,
  }
}

/** Todas as vezes até a rodada de agora, quem ainda disputa o primeiro lugar e até que rodada extra cada equipe foi. */
function percorrer(p: Partida) {
  const n = p.equipes.length
  const vezes: Vez[] = p.questoes.map((questao, i) => ({ equipe: i % n, rodada: Math.floor(i / n), extra: false, questao }))
  const certa = (i: number) => p.respostas[i] === vezes[i].questao.certa
  const pontos = p.equipes.map((_, e) => vezes.reduce((s, v, i) => s + (v.equipe === e && certa(i) ? PONTOS[v.questao.pergunta.nivel] : 0), 0))
  let vivas = p.equipes.flatMap((_, e) => (pontos[e] === Math.max(...pontos) ? [e] : []))
  const foi = p.equipes.map(() => 0)
  for (const [k, perguntas] of p.extras.entries()) {
    const de = vezes.length
    if (vivas.length < 2 || p.respostas.length < de) break
    vezes.push(...vivas.map((equipe, j) => ({ equipe, rodada: p.rodadas + k, extra: true, questao: perguntas[j] })))
    if (p.respostas.length < vezes.length) break
    const certas = vivas.filter((_, j) => certa(de + j))
    if (certas.length) vivas = certas
    for (const e of vivas) foi[e] = k + 1
  }
  return { vezes, pontos, vivas, foi }
}

/** A vez que está na tela. Na resposta e no placar, a que acabou de passar. */
export const vezAtual = (p: Partida): Vez => percorrer(p).vezes[p.respostas.length - (p.etapa === 'passar' || p.etapa === 'pergunta' ? 0 : 1)]

/** Se a resposta de número `i` foi a certa. */
export const acertou = (p: Partida, i: number) => p.respostas[i] === percorrer(p).vezes[i].questao.certa

export const responder = (p: Partida, escolha: number | null): Partida => (p.etapa === 'pergunta' ? { ...p, respostas: [...p.respostas, escolha], etapa: 'resposta' } : p)

/** O que vem depois da resposta: a próxima equipe, o placar da rodada ou o resultado. */
function depois(p: Partida): 'passar' | 'placar' | 'fim' {
  const { vezes } = percorrer(p)
  const i = p.respostas.length
  if (!vezes[i]) return 'fim'
  return i && vezes[i].rodada !== vezes[i - 1].rodada ? 'placar' : 'passar'
}

/** Passa para a tela seguinte. Na pergunta, quem anda é `responder`. */
export function seguir(p: Partida): Partida {
  if (p.etapa === 'passar') return { ...p, etapa: 'pergunta' }
  if (p.etapa === 'resposta') return { ...p, etapa: depois(p), resta: p.relogio * 1000 }
  if (p.etapa === 'placar') return { ...p, etapa: 'passar' }
  return p
}

export const proximaEtapa = (p: Partida) => seguir(p).etapa

export interface Lugar {
  equipe: number
  pontos: number
  /** Quem empata fica no mesmo lugar, e o seguinte pula: 1, 2, 2, 4. */
  lugar: number
  /** Os pontos feitos na última rodada jogada. */
  ganhou: number
}

/** Da primeira à última. No empate em pontos, vale quem foi mais longe no desempate. */
export function colocacao(p: Partida): Lugar[] {
  const { vezes, pontos, foi } = percorrer(p)
  const rodada = vezes[p.respostas.length - 1]?.rodada
  const ganhou = p.equipes.map((_, e) => vezes.reduce((s, v, i) => s + (v.equipe === e && v.rodada === rodada && !v.extra && p.respostas[i] === v.questao.certa ? PONTOS[v.questao.pergunta.nivel] : 0), 0))
  const compara = (a: number, b: number) => pontos[b] - pontos[a] || foi[b] - foi[a]
  const ordem = p.equipes.map((_, e) => e).sort(compara)
  return ordem.map((e) => ({ equipe: e, pontos: pontos[e], lugar: ordem.findIndex((x) => !compara(x, e)) + 1, ganhou: ganhou[e] }))
}

/** Os pontos de cada acerto de cada equipe, na ordem: os pedaços que formam a coluna dela no placar. */
export function acertosDasEquipes(p: Partida): number[][] {
  const l = p.equipes.map((): number[] => [])
  percorrer(p).vezes.forEach((v, i) => !v.extra && p.respostas[i] === v.questao.certa && l[v.equipe].push(PONTOS[v.questao.pergunta.nivel]))
  return l
}

/** Quantos pontos uma equipe faria acertando tudo. */
export const maximo = (p: Partida) => p.questoes.reduce((s, q, i) => s + (i % p.equipes.length ? 0 : PONTOS[q.pergunta.nivel]), 0)

/** Quem está em primeiro. No fim, quem venceu: mais de uma é vitória dividida. */
export const naFrente = (p: Partida) => percorrer(p).vivas

/** As perguntas que não foram acertadas, na ordem em que apareceram. */
export const semAcerto = (p: Partida) => percorrer(p).vezes.flatMap((v, i) => (i < p.respostas.length && p.respostas[i] !== v.questao.certa ? [v.questao] : []))

/** Muda quando o formato guardado muda. A partida de outra versão é descartada. */
const VERSAO = 1
type Carta = [id: string, ordem: number[]]
const carta = ({ pergunta, alternativas }: Questao): Carta => [pergunta.id, alternativas.map((a) => pergunta.alternativas.indexOf(a))]

/** Guarda só o código das perguntas e a ordem das alternativas: o texto vem sempre do conteúdo do app. */
export const paraGuardar = (p: Partida) => ({ versao: VERSAO, ...p, questoes: p.questoes.map(carta), extras: p.extras.map((r) => r.map(carta)) })

const objeto = (x: unknown) => (typeof x === 'object' && x ? x : {}) as Record<string, unknown>
const um = <T,>(x: unknown, lista: readonly T[]): x is T => lista.includes(x as T)

/** Nulo quando está estragada, veio de outra versão ou usa uma pergunta que não existe mais. */
export function lerPartida(x: unknown, banco: readonly Pergunta[]): Partida | null {
  const { versao, equipes, rodadas, relogio, tema, nivel, questoes, extras, respostas, etapa, resta } = objeto(x)
  const questao = (c: unknown): Questao | null => {
    const [id, ordem] = Array.isArray(c) ? c : []
    const pergunta = banco.find((p) => p.id === id)
    if (!pergunta || !Array.isArray(ordem) || ordem.length !== 4 || ![0, 1, 2, 3].every((i) => ordem.includes(i))) return null
    const alternativas = ordem.map((i: number) => pergunta.alternativas[i])
    return { pergunta, alternativas, certa: alternativas.indexOf(pergunta.resposta) }
  }
  const lista = (l: unknown, quantas: number): Questao[] | null => {
    const r = Array.isArray(l) && l.length === quantas ? l.map(questao) : [null]
    return r.every((q) => q !== null) ? r : null
  }
  if (versao !== VERSAO) return null
  if (!Array.isArray(equipes) || !um(equipes.length, QUANTAS) || !equipes.every((e) => typeof e === 'string' && e && limparNome(e) === e) || nomesRepetidos(equipes).length) return null
  if (!Number.isInteger(rodadas) || !(Number(rodadas) >= 1 && Number(rodadas) <= Math.max(...RODADAS)) || !um(relogio, RELOGIOS)) return null
  if (!um(tema, [undefined, ...TEMAS]) || !um(nivel, [undefined, ...NIVEIS]) || !um(etapa, ['passar', 'pergunta', 'resposta', 'placar', 'fim'] as const)) return null
  if (typeof resta !== 'number' || !(resta >= 0 && resta <= relogio * 1000)) return null
  if (!Array.isArray(respostas) || !respostas.every((r) => um(r, [null, 0, 1, 2, 3]))) return null
  const normais = lista(questoes, Number(rodadas) * equipes.length)
  const desempate = Array.isArray(extras) && extras.length <= EXTRAS ? extras.map((r) => lista(r, equipes.length)) : [null]
  if (!normais || !desempate.every((r) => r !== null)) return null
  const p: Partida = { equipes, rodadas: Number(rodadas), relogio, ...(tema && { tema }), ...(nivel && { nivel }), questoes: normais, extras: desempate, respostas, etapa, resta }
  // A tela precisa combinar com o que já foi respondido.
  const [i, agora] = [respostas.length, depois(p)]
  if (i > percorrer(p).vezes.length) return null
  const combina = { passar: agora !== 'fim', pergunta: agora !== 'fim', resposta: i > 0, placar: agora === 'placar', fim: agora === 'fim' }
  return combina[etapa] ? p : null
}

/** O que estiver estragado volta ao padrão, peça por peça. */
export function lerMontagem(x: unknown): Montagem {
  const { quantas, nomes, rodadas, relogio, tema, nivel } = objeto(x)
  return {
    quantas: um(quantas, QUANTAS) ? quantas : MONTAGEM.quantas,
    nomes: NOMES.map((padrao, i) => (Array.isArray(nomes) && typeof nomes[i] === 'string' && limparNome(nomes[i])) || padrao),
    rodadas: um(rodadas, RODADAS) ? rodadas : MONTAGEM.rodadas,
    relogio: um(relogio, RELOGIOS) ? relogio : MONTAGEM.relogio,
    ...(um(tema, TEMAS) && { tema }),
    ...(um(nivel, NIVEIS) && { nivel }),
  }
}
