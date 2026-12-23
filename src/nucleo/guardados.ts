import type { Fio } from './fio'
import type { Nivel, Tema } from './perguntas'
import type { IdPlano, PlanoAtivo } from './planos'
import type { Revisao } from './rever'

/** O que a pessoa guarda no aparelho. */

export const CORES = ['amarelo', 'laranja', 'rosa', 'azul', 'verde'] as const
export type Cor = (typeof CORES)[number]
export const NOME_COR: Record<Cor, string> = { amarelo: 'Amarelo', laranja: 'Laranja', rosa: 'Rosa', azul: 'Azul', verde: 'Verde' }

/** `ref` é sempre o código do versículo (JHN.3.16), sem tradução: vale para qualquer uma. `em` é a hora, em ms. */
export interface Marcacao {
  ref: string
  cor: Cor
  em: number
}
export interface Favorito {
  ref: string
  em: number
}
/** Aqui `ref` é o código do trecho anotado, de src/nucleo/trecho.ts: JHN.3 (capítulo), JHN.3.16 ou JHN.3.16-18,20. */
export interface Nota {
  ref: string
  texto: string
  em: number
}
/** Onde a pessoa parou em cada livro. */
export interface Posicao {
  livro: string
  c: number
  v: number
  em: number
}
/** Capítulo lido até o fim. `cap` é JHN.3. */
export interface Leitura {
  cap: string
  em: number
  /** Só foi marcado na tela do plano: desmarcar lá também tira daqui. Lido na Bíblia, deixa de ter isto. */
  doPlano?: true
}

/** Os jogos que guardam partida. O modo grupo tem placar próprio e não entra aqui. */
export const JOGOS = ['quiz', 'quem', 'lacuna', 'linha', 'embaralhado', 'livros', 'memoria', 'caca', 'palavra', 'vf', 'disse', 'grupos', 'cruzada'] as const
export type Jogo = (typeof JOGOS)[number]
/** O que soma pontos: os jogos, uma lição da Trilha, uma missão do dia e uma partida com amigos pela internet. */
export const ATIVIDADES = [...JOGOS, 'licao', 'missao', 'sala'] as const
export type Atividade = (typeof ATIVIDADES)[number]

/** Uma resposta no quiz. `id` é o da pergunta. */
export interface Resposta {
  id: string
  em: number
  tema: Tema
  nivel: Nivel
  certa: boolean
}
/** Uma partida, lição ou missão terminada. Na lição, `modo` é o id dela; na missão, qual foi. `dia` é o dia corrido em que ela começou, no calendário da pessoa. */
export interface Partida {
  jogo: Atividade
  em: number
  dia: number
  modo?: string
  pontos: number
  certas: number
  total: number
  /** Só em Quem sou eu?: personagens descobertos com uma ou duas dicas. */
  poucasDicas?: number
}
/** Item de jogo que já apareceu, como quem/davi. Serve para não repetir logo. */
export interface Visto {
  item: string
  em: number
}
/** Dia corrido em que a pessoa leu ou jogou. */
export interface DiaAtivo {
  dia: number
  em: number
  /** Até agora, só capítulos e trechos de plano marcados neste dia o contaram: quem desfaz todos não leu, e o dia sai. Falta quando outra coisa também contou, e em tudo o que foi guardado antes de o app anotar isto. */
  soMarcas?: true
}
/** Trecho lido dentro de um plano. Fica separado da leitura livre: reler no plano também conta. */
export interface LidoNoPlano {
  plano: IdPlano
  t: string
  em: number
}

export const NOTA_MAX = 5000

/**
 * Junta duas anotações do mesmo trecho, a primeira antes. Se uma já contém a outra, fica a maior.
 * Nulo quando não cabem juntas: quem chama decide, porque nada pode ser cortado.
 */
export function juntarTextos(a: string, b: string): string | null {
  if (a.includes(b)) return a
  if (b.includes(a)) return b
  const juntas = `${a}\n\n${b}`
  return juntas.length > NOTA_MAX ? null : juntas
}

/** Tudo o que a pessoa guardou, em um retrato só. */
export interface Guardado {
  marcacoes: Marcacao[]
  favoritos: Favorito[]
  notas: Nota[]
  posicoes: Posicao[]
  leituras: Leitura[]
  respostas: Resposta[]
  partidas: Partida[]
  vistos: Visto[]
  dias: DiaAtivo[]
  planos: PlanoAtivo[]
  lidosNoPlano: LidoNoPlano[]
  fios: Fio[]
  rever: Revisao[]
}
