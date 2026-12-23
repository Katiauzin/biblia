/** Referência a um versículo. `l` é o código USFM do livro, como JHN. */
export interface Ref {
  l: string
  c: number
  v: number
}

/**
 * Pedaço de um versículo: texto, palavra acrescentada pelo tradutor, observação, rótulo, nota ou citação de outro trecho.
 * A observação (`o`, como a de um versículo que está só na nota) e o rótulo (`s`, como quem fala em Cântico dos Cânticos) aparecem na leitura, mas não são do versículo:
 * copiar, compartilhar, voz e busca ficam sem eles.
 */
export type Parte = string | { a: string } | { o: string } | { s: string } | { n: string; k?: string } | { r: string }

export interface Versiculo {
  v: number
  /** Último número quando a tradução une versículos, como 18-19. Nenhuma das versões de hoje faz isso. */
  ate?: number
  p: Parte[]
}

export interface Capitulo {
  /** Título original, só nos Salmos. */
  titulo?: Parte[]
  versos: Versiculo[]
}

export interface Livro {
  id: string
  capitulos: Capitulo[]
}

export interface FichaLivro {
  id: string
  /** Último número de versículo de cada capítulo. */
  versiculos: number[]
  /** Letras do livro, para desenhar o tecido na proporção certa. */
  letras: number
  /** Tamanho do arquivo em bytes, para o andamento do download. */
  bytes: number
}

/** A ficha da versão em que o app se apoia. O nome e a licença estão em src/nucleo/versoes.ts e na tela Sobre. */
export interface Traducao {
  id: string
  /** Muda quando qualquer letra do texto muda. Faz parte do endereço dos arquivos. */
  versao: string
  livros: FichaLivro[]
}

/** O que o aparelho precisa saber de uma versão além da principal: o endereço dos arquivos e o tamanho de cada um. */
export interface FichaExtra {
  id: string
  versao: string
  bytes: Record<string, number>
}

/** Um versículo de outra versão que não entrou como está na fonte. */
export interface AjusteDaVersao {
  ref: string
  /**
   * `numero`: foi para a numeração do app, em conteudo/numeracao.json. `troca`: os dois versículos trocaram de lugar, pela mesma razão. `sobra`: havia um sinal que não é texto.
   * `so-na-nota`: a fonte não traz o texto. `nota`: o texto é o mesmo, e a nota explica a diferença de ordem. `digitacao`: um erro claro de digitação, como um hífen que faltava.
   */
  tipo: 'numero' | 'troca' | 'sobra' | 'so-na-nota' | 'nota' | 'digitacao' | 'aspas'
  /** Como estava na fonte e como ficou, no erro de digitação e na aspa virada. */
  de?: string
  por?: string
  /** Para onde foi. */
  para?: string
  /** Entra como nota no lugar novo. */
  nota?: string
  motivo: string
}
