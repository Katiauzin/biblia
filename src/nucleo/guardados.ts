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
}

export const NOTA_MAX = 5000

/** Tudo o que a pessoa guardou, em um retrato só. */
export interface Guardado {
  marcacoes: Marcacao[]
  favoritos: Favorito[]
  notas: Nota[]
  posicoes: Posicao[]
  leituras: Leitura[]
}
