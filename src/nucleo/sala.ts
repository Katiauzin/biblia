import type { Nivel } from './perguntas'

/**
 * A sala para jogar com amigos, cada um no próprio aparelho. Aqui só há regras: quem guarda é src/servidor/salas.ts.
 * Depois que a partida começa, ninguém manda na vez: a hora do servidor e as respostas dizem em que ponto o jogo está.
 * Este arquivo não importa nada de verdade, só tipos, porque também roda no servidor.
 */

export const TIPOS = ['quiz', 'vf', 'disse', 'quem', 'lacuna'] as const
export type Tipo = (typeof TIPOS)[number]
export const MAX_PESSOAS = 8
/** Quantas pessoas cabem no placar de uma partida, contando quem jogou e saiu. */
export const MAX_NA_PARTIDA = 16
export const QUANTAS = [5, 10, 15] as const
export const SEGUNDOS = [15, 20, 30] as const
export const NOME_MAX = 16
/** Sem letras que se confundem ao ditar, nem vogais, para o código nunca formar palavra. */
export const LETRAS = 'BCDFGHJKLMNPQRSTVWXZ'
export const TAMANHO_DO_CODIGO = 5

export const CONTAGEM = 3500
/** Tempo para ver a resposta e a explicação. Quem criou a sala pode seguir antes. */
export const PAUSA = 9000
/** Uma resposta que saiu a tempo e chegou um pouco depois ainda vale. A certa só aparece quando isso já não pode acontecer. */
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
/** O que todos veem enquanto o tempo corre. O `id` só vem com a resposta: em alguns jogos ele leva a palavra certa escrita. */
export type RodadaNoAr = Omit<Rodada, 'id' | 'certa' | 'explicacao' | 'ref'> & { id?: string }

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
  /** Não respondeu nada na partida anterior. Até responder ou o aparelho dizer que ela voltou, os outros não esperam por ela. */
  longe?: true
}

/** O que as pessoas fizeram em uma partida que já acabou, para o aparelho de quem não viu o fim. */
export interface Resumo {
  partida: number
  /** A mesma hora que a partida teve enquanto corria: é a marca dela no aparelho, e guardar duas vezes não conta duas. */
  comecou: number
  total: number
  /** Só de quem respondeu alguma e não respondeu a nenhuma partida depois desta. */
  certas: Record<string, number>
}

export interface Sala {
  /** Sobe a cada mudança. O aparelho ignora uma resposta mais velha do que a que já mostrou. */
  v: number
  codigo: string
  criada: number
  /** Quem cuida da sala agora. Se sair, passa para outra pessoa. */
  dono: string
  /** Quem fez a sala. */
  criou?: string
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
  /** As partidas que já acabaram. De cada pessoa fica só a última: quem não viu o fim de uma ainda não respondeu a outra. */
  anteriores?: Resumo[]
}

export type Fase = 'espera' | 'contagem' | 'pergunta' | 'resposta' | 'fim'
export interface Momento {
  fase: Fase
  /** A rodada, de 0 em diante. Na contagem, a que vem. */
  i: number
  de: number
  /** Quando esta fase acaba. Na espera e no fim, nada marca a hora. Na pergunta, é o fim do relógio: ela pode fechar antes ou esperar a folga. */
  ate: number
  /** Na resposta: a pergunta fechou com tempo no relógio. */
  cedo?: true
}

export const respondeu = (j: Jogador) => Object.keys(j.respostas).length > 0
/** Respondeu alguma das duas últimas, ou ainda não teve duas chances. */
const atento = (j: Jogador, i: number) => (!j.longe && i - j.desde < 2) || Boolean(j.respostas[i - 1] || j.respostas[i - 2])

/**
 * Quando a rodada fecha: assim que todos respondem ou saem. Quem está respondendo tem o tempo inteiro. Quem deixou passar
 * duas seguidas segura os outros só até a metade, e quem não respondeu nada na partida anterior não segura.
 */
function fecha(s: Sala, i: number, inicio: number): number {
  const tempo = s.config.segundos * 1000
  const gente = s.jogadores.filter((j) => j.desde <= i && (j.saiu === undefined || j.saiu > inicio))
  // Se quem costuma responder foi embora, não há a quem segurar: quem ficou tem o tempo todo.
  const haRitmo = gente.some((j) => atento(j, i) && (j.respostas[i] || j.saiu === undefined))
  const semResposta = (j: Jogador) => {
    if (!haRitmo || atento(j, i)) return tempo + FOLGA
    return j.longe && !Object.keys(j.respostas).some((k) => Number(k) < i) ? 0 : tempo / 2
  }
  return gente.length ? Math.max(...gente.map((j) => j.respostas[i]?.[1] ?? j.saiu ?? inicio + semResposta(j))) : inicio + tempo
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
    const relogio = de + s.config.segundos * 1000
    if (agora < fim) return { fase: 'pergunta', i, de, ate: relogio }
    if (agora < volta) return { fase: 'resposta', i, de: fim, ate: volta, ...(fim < relogio && { cedo: true }) }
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
  criou?: string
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
  /** As partidas antes desta, para quem respondeu e não estava olhando quando acabou. */
  anteriores?: Resumo[]
  /** Por quem os outros não esperam. Se a pessoa está com o app aberto, o aparelho avisa a sala. */
  longe?: string[]
  /** No fim, tudo o que passou, para rever e ler. `responderam` é quem respondeu a tempo, e falta se o servidor ainda é o da versão anterior. */
  revisao?: (Pick<Rodada, 'tipo' | 'pergunta' | 'texto' | 'explicacao' | 'ref'> & { resposta: string; responderam?: string[] })[]
  /** A hora do servidor. O aparelho acerta o relógio por ela. */
  agora: number
}
/** O JSON não tem infinito. */
const finito = (n: number) => (Number.isFinite(n) ? n : 0)

export function ver(s: Sala, agora: number): Visao {
  const m = momento(s, agora)
  const r = m.fase === 'pergunta' || m.fase === 'resposta' ? s.rodadas[m.i] : undefined
  const daqui = r ? s.jogadores.filter((j) => j.respostas[m.i]) : []
  const longe = s.jogadores.filter((j) => j.longe && !respondeu(j)).map((j) => j.id)
  return {
    v: s.v,
    codigo: s.codigo,
    dono: s.dono,
    ...(s.criou && { criou: s.criou }),
    config: s.config,
    partida: s.partida,
    total: s.rodadas.length,
    ...(s.comeca !== undefined && { comecou: s.comeca }),
    ...(s.anteriores && { anteriores: s.anteriores }),
    ...(longe.length && { longe }),
    momento: { ...m, ate: finito(m.ate) },
    placar: m.fase === 'espera' ? s.jogadores.map((j) => ({ id: j.id, nome: j.nome, pano: j.pano, pontos: 0, certas: 0, saiu: j.saiu !== undefined })) : placar(s, m.fase === 'fim' ? s.rodadas.length : m.fase === 'resposta' ? m.i + 1 : m.i),
    ...(r && { rodada: { ...(m.fase === 'resposta' && { id: r.id }), tipo: r.tipo, pergunta: r.pergunta, ...(r.texto && { texto: r.texto }), ...(r.dicas && { dicas: r.dicas }), alternativas: r.alternativas } }),
    // Quem saiu e voltou na última pergunta só jogaria na próxima, mas jogou esta partida.
    jogam: s.jogadores.filter((j) => (m.fase === 'fim' ? j.desde <= m.i || respondeu(j) : j.desde <= m.i && j.saiu === undefined)).map((j) => j.id),
    responderam: daqui.map((j) => j.id),
    ...(r && m.fase === 'resposta' && { revelada: { certa: r.certa, explicacao: r.explicacao, ref: r.ref, respostas: Object.fromEntries(daqui.map((j) => [j.id, j.respostas[m.i][0]])) } }),
    ...(m.fase === 'fim' && { revisao: s.rodadas.map((x, i) => ({ tipo: x.tipo, pergunta: x.pergunta, resposta: x.alternativas[x.certa], ...(x.texto && { texto: x.texto }), explicacao: x.explicacao, ref: x.ref, responderam: s.jogadores.filter((j) => j.respostas[i]).map((j) => j.id) })) }),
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
