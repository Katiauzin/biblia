import type { Nivel } from './perguntas'

/**
 * A sala para jogar com amigos, cada um no próprio aparelho. Aqui só há regras: quem guarda é src/servidor/salas.ts.
 * Depois que a partida começa, ninguém manda na vez: a hora do servidor e as respostas dizem em que ponto o jogo está.
 * Este arquivo não importa nada de verdade, só tipos, porque também roda no servidor.
 */

export const TIPOS = ['quiz', 'vf', 'disse', 'quem', 'lacuna'] as const
export type Tipo = (typeof TIPOS)[number]
export const MAX_PESSOAS = 8
export const QUANTAS = [5, 10, 15] as const
export const SEGUNDOS = [15, 20, 30] as const
export const NOME_MAX = 16
/** Sem letras que se confundem ao ditar, nem vogais, para o código nunca formar palavra. */
export const LETRAS = 'BCDFGHJKLMNPQRSTVWXZ'
export const TAMANHO_DO_CODIGO = 5

export const CONTAGEM = 3500
/** Tempo para ver a resposta e a explicação. Quem criou a sala pode seguir antes. */
export const PAUSA = 9000
/** Uma resposta que saiu a tempo e chegou um pouco depois ainda vale. */
export const FOLGA = 1500
/** Em Quem sou eu?, uma dica nova a cada tanto do tempo. */
export const passoDaDica = (segundos: number, dicas: number) => (segundos * 1000 * 0.8) / dicas

export interface Config {
  /** Sem tipo, mistura todos. */
  tipo?: Tipo
  nivel?: Nivel
  quantas: (typeof QUANTAS)[number]
  segundos: (typeof SEGUNDOS)[number]
}
export const CONFIG: Config = { quantas: 10, segundos: 20 }

export interface Rodada {
  id: string
  tipo: Tipo
  pergunta: string
  /** A fala, ou o versículo com ____ no lugar da palavra. */
  texto?: string
  dicas?: string[]
  alternativas: string[]
  certa: number
  explicacao: string
  ref: string
}
/** O que todos veem enquanto o tempo corre. */
export type RodadaNoAr = Omit<Rodada, 'certa' | 'explicacao' | 'ref'>

export interface Jogador {
  id: string
  /** Só o aparelho da pessoa e o servidor sabem. */
  chave: string
  nome: string
  pano: string
  entrou: number
  saiu?: number
  /** A primeira rodada desta partida em que ela joga. */
  desde: number
  /** Por rodada: a alternativa e a hora em que chegou. */
  respostas: Record<number, [alternativa: number, em: number]>
}

export interface Sala {
  /** Sobe a cada mudança. O aparelho ignora uma resposta mais velha do que a que já mostrou. */
  v: number
  codigo: string
  criada: number
  dono: string
  config: Config
  jogadores: Jogador[]
  /** Quantas partidas já começaram nesta sala. Uma resposta atrasada da partida anterior não entra na nova. */
  partida: number
  comeca?: number
  rodadas: Rodada[]
  /** Quando fechou cada rodada que já passou. Guardado para que alguém sair ou voltar não mude o que já foi. */
  fins: number[]
  /** Rodadas em que quem criou a sala tocou em seguir. */
  seguiu: Record<number, number>
  /** O que já apareceu nesta sala, para não repetir. */
  usadas: string[]
}

export type Fase = 'espera' | 'contagem' | 'pergunta' | 'resposta' | 'fim'
export interface Momento {
  fase: Fase
  /** A rodada, de 0 em diante. Na contagem, a que vem. */
  i: number
  de: number
  /** Quando esta fase acaba. Na espera e no fim, nada marca a hora. */
  ate: number
}

/** Quem não respondeu as duas últimas já não é esperado: um celular guardado não segura a sala. */
function esperado(j: Jogador, i: number, inicio: number): boolean {
  if (j.desde > i || (j.saiu !== undefined && j.saiu <= inicio)) return false
  return i - j.desde < 2 || Boolean(j.respostas[i - 1] || j.respostas[i - 2])
}

/** Quando a rodada fecha: assim que todos os esperados respondem ou saem, ou quando o tempo acaba. */
function fecha(s: Sala, i: number, inicio: number): number {
  const limite = inicio + s.config.segundos * 1000
  const horas = s.jogadores.filter((j) => esperado(j, i, inicio)).map((j) => j.respostas[i]?.[1] ?? j.saiu ?? Infinity)
  return horas.length ? Math.min(limite, Math.max(...horas)) : limite
}

/** De quando a quando foi a rodada `i`, que começou em `de`, e até quando fica a resposta. */
function rodada(s: Sala, i: number, de: number) {
  const fim = s.fins[i] ?? fecha(s, i, de)
  return { fim, volta: Math.min(fim + PAUSA, Math.max(fim, s.seguiu[i] ?? Infinity)) }
}
/** Anota as rodadas que já fecharam. Quem muda a sala chama isto antes. */
export function assentar(s: Sala, agora: number): void {
  if (s.comeca === undefined) return
  let de = s.comeca + CONTAGEM
  for (let i = 0; i < s.rodadas.length; i++) {
    const { fim, volta } = rodada(s, i, de)
    if (fim > agora) return
    s.fins[i] = fim
    de = volta
  }
}

/** Em que ponto a sala está. Sempre o mesmo resultado para a mesma sala e a mesma hora. */
export function momento(s: Sala, agora: number): Momento {
  if (s.comeca === undefined) return { fase: 'espera', i: 0, de: 0, ate: Infinity }
  let de = s.comeca + CONTAGEM
  if (agora < de) return { fase: 'contagem', i: 0, de: s.comeca, ate: de }
  for (let i = 0; i < s.rodadas.length; i++) {
    const { fim, volta } = rodada(s, i, de)
    if (agora < fim) return { fase: 'pergunta', i, de, ate: de + s.config.segundos * 1000 }
    if (agora < volta) return { fase: 'resposta', i, de: fim, ate: volta }
    de = volta
  }
  return { fase: 'fim', i: s.rodadas.length - 1, de, ate: Infinity }
}

/** Acertar vale 10. Acertar logo soma até mais 10. */
export const pontosDaResposta = (levou: number, segundos: number) => 10 + Math.round(10 * Math.min(1, Math.max(0, 1 - levou / (segundos * 1000))))

export interface Linha {
  id: string
  nome: string
  pano: string
  pontos: number
  certas: number
  saiu: boolean
}
/** O placar até a rodada `ate`, sem ela. Empate fica na ordem de chegada à sala. */
export function placar(s: Sala, ate: number): Linha[] {
  const inicios: number[] = []
  let de = (s.comeca ?? 0) + CONTAGEM
  for (let i = 0; i < ate; i++) {
    inicios.push(de)
    de = rodada(s, i, de).volta
  }
  return s.jogadores
    .map((j) => {
      const boas = inicios.flatMap((inicio, i) => (j.respostas[i]?.[0] === s.rodadas[i].certa ? [pontosDaResposta(j.respostas[i][1] - inicio, s.config.segundos)] : []))
      return { id: j.id, nome: j.nome, pano: j.pano, pontos: boas.reduce((a, b) => a + b, 0), certas: boas.length, saiu: j.saiu !== undefined }
    })
    .sort((a, b) => b.pontos - a.pontos)
}
/** O lugar de cada um. Quem empata divide o mesmo. */
export const lugares = (l: readonly { pontos: number }[]) => l.map((x) => l.findIndex((y) => y.pontos === x.pontos) + 1)

/** O que vai para os aparelhos. Nunca leva as chaves, nem a resposta antes da hora. */
export interface Visao {
  v: number
  codigo: string
  dono: string
  config: Config
  partida: number
  total: number
  /** Quando a partida começou, na hora do servidor. É a marca dela no aparelho de cada um. */
  comecou?: number
  momento: Momento
  placar: Linha[]
  rodada?: RodadaNoAr
  /** Quem pode responder a rodada que está no ar ou, no fim, quem jogou a partida. Quem chegou no meio espera a próxima. */
  jogam: string[]
  /** Quem já respondeu a rodada que está no ar. */
  responderam: string[]
  revelada?: Pick<Rodada, 'certa' | 'explicacao' | 'ref'> & { respostas: Record<string, number> }
  /** No fim, tudo o que passou, para rever e ler. */
  revisao?: (Pick<Rodada, 'tipo' | 'pergunta' | 'texto' | 'explicacao' | 'ref'> & { resposta: string })[]
  /** A hora do servidor. O aparelho acerta o relógio por ela. */
  agora: number
}
/** O JSON não tem infinito. */
const finito = (n: number) => (Number.isFinite(n) ? n : 0)

export function ver(s: Sala, agora: number): Visao {
  const m = momento(s, agora)
  const r = m.fase === 'pergunta' || m.fase === 'resposta' ? s.rodadas[m.i] : undefined
  const daqui = r ? s.jogadores.filter((j) => j.respostas[m.i]) : []
  return {
    v: s.v,
    codigo: s.codigo,
    dono: s.dono,
    config: s.config,
    partida: s.partida,
    total: s.rodadas.length,
    ...(s.comeca !== undefined && { comecou: s.comeca }),
    momento: { ...m, ate: finito(m.ate) },
    placar: m.fase === 'espera' ? s.jogadores.map((j) => ({ id: j.id, nome: j.nome, pano: j.pano, pontos: 0, certas: 0, saiu: j.saiu !== undefined })) : placar(s, m.fase === 'fim' ? s.rodadas.length : m.fase === 'resposta' ? m.i + 1 : m.i),
    ...(r && { rodada: { id: r.id, tipo: r.tipo, pergunta: r.pergunta, ...(r.texto && { texto: r.texto }), ...(r.dicas && { dicas: r.dicas }), alternativas: r.alternativas } }),
    jogam: s.jogadores.filter((j) => j.desde <= m.i && (m.fase === 'fim' || j.saiu === undefined)).map((j) => j.id),
    responderam: daqui.map((j) => j.id),
    ...(r && m.fase === 'resposta' && { revelada: { certa: r.certa, explicacao: r.explicacao, ref: r.ref, respostas: Object.fromEntries(daqui.map((j) => [j.id, j.respostas[m.i][0]])) } }),
    ...(m.fase === 'fim' && { revisao: s.rodadas.map((x) => ({ tipo: x.tipo, pergunta: x.pergunta, resposta: x.alternativas[x.certa], ...(x.texto && { texto: x.texto }), explicacao: x.explicacao, ref: x.ref })) }),
    agora,
  }
}

const letras = new Intl.Segmenter('pt-BR')
/** Tira o que não se vê e o que muda a direção da escrita, e corta sem partir uma letra. O que une uma figurinha fica. */
export function limparNome(x: unknown): string {
  if (typeof x !== 'string') return ''
  const limpo = x.slice(0, 400).normalize('NFC').replace(/(?!\u200d)[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()
  const nome = [...letras.segment(limpo)].slice(0, NOME_MAX).map((l) => l.segment).join('').trim()
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(nome) ? nome : ''
}
/** Aceita o código como a pessoa digita: minúsculas, espaços e traços no meio. */
export function lerCodigoDaSala(x: unknown): string | null {
  const c = typeof x === 'string' ? x.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''
  return c.length === TAMANHO_DO_CODIGO && [...c].every((l) => LETRAS.includes(l)) ? c : null
}

const um = <T>(x: unknown, l: readonly T[]) => (l.includes(x as T) ? (x as T) : undefined)
export function lerConfig(x: unknown): Config {
  const o = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>
  const tipo = um(o.tipo, TIPOS)
  const nivel = um<Nivel>(o.nivel, ['facil', 'medio', 'dificil'])
  return { ...(tipo && { tipo }), ...(nivel && { nivel }), quantas: um(o.quantas, QUANTAS) ?? CONFIG.quantas, segundos: um(o.segundos, SEGUNDOS) ?? CONFIG.segundos }
}

export type Recusa = 'nao-existe' | 'cheia' | 'nao-e-voce' | 'so-quem-criou' | 'faltam-pessoas' | 'fora-da-hora' | 'sem-nome' | 'devagar' | 'pedido-errado' | 'sem-servidor'
