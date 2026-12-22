/** A Trilha: partes, lições e exercícios. O texto do versículo vem sempre da Bíblia do app; aqui só há referências. */

export type Passo =
  | { t: 'escolha'; pergunta: string; alternativas: string[]; resposta: string; explicacao: string; ref: string; evidencia: string }
  | { t: 'vf'; texto: string; verdade: boolean; explicacao: string; ref: string; evidencia: string }
  /** A palavra que falta, pela posição entre as palavras do versículo. */
  | { t: 'lacuna'; ref: string; i: number; palavra: string; outras: [string, string, string] }
  /** Os acontecimentos já na ordem certa. */
  | { t: 'ordem'; eventos: { texto: string; ref: string }[] }
  /** A fala vai da palavra `de` até a `ate` do versículo. */
  | { t: 'disse'; ref: string; de: number; ate: number; quem: string; outros: [string, string, string]; contexto: string }
  | { t: 'pares'; pares: { a: string; b: string; ref: string }[] }

export interface Licao {
  /** Nunca muda: o que a pessoa fez fica guardado por ele. */
  id: string
  titulo: string
  /** Uma ou duas frases para situar quem nunca leu. */
  abertura: string
  /** O trecho para ler antes dos exercícios, de um capítulo só. Tudo o que se pergunta está nele. */
  ref: string
  passos: Passo[]
  /** Um versículo do trecho para guardar no fim. */
  levar: string
}

export interface Unidade {
  id: string
  titulo: string
  resumo: string
  licoes: Licao[]
}
