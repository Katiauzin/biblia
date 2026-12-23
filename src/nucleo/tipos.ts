/** Referência a um versículo. `l` é o código USFM do livro, como JHN. */
export interface Ref {
  l: string
  c: number
  v: number
}

/**
 * Pedaço de um versículo: texto, palavra acrescentada pelo tradutor, observação sobre a carta, rótulo, nota ou citação de outro trecho.
 * A observação (`o`) e o rótulo (`s`, como quem fala em Cântico dos Cânticos) aparecem na leitura, mas não são do versículo:
 * copiar, compartilhar, voz e busca ficam sem eles.
 */
export type Parte = string | { a: string } | { o: string } | { s: string } | { n: string; k?: string } | { r: string }

export interface Versiculo {
  v: number
  /** Último número quando o original une versículos, como Marcos 5:18-19. */
  ate?: number
  p: Parte[]
  /** `revisao`: texto da revisão anterior. `cortado`: incompleto na fonte. */
  aviso?: 'revisao' | 'cortado'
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

export interface CorrecaoPublicada {
  ref: string
  tipo: 'revisao' | 'cortado' | 'sentido' | 'nota' | 'unido'
  antes: string
  depois: string
  motivo: string
}

export interface Traducao {
  id: string
  sigla: string
  nome: string
  descricao: string
  autores: string
  /** Endereço que os autores pedem para citar junto com os nomes. */
  site: string
  licenca: { nome: string; url: string }
  fonte: { nome: string; url: string; arquivo: string; sha256: string; baixadaEm: string }
  fonteAnterior: { nome: string; url: string; sha256: string }
  /** Muda quando qualquer letra do texto muda. Faz parte do endereço dos arquivos. */
  versao: string
  livros: FichaLivro[]
  correcoes: CorrecaoPublicada[]
}

/** O que o aparelho precisa saber de uma versão além da Bíblia Livre: o endereço dos arquivos e o tamanho de cada um. */
export interface FichaExtra {
  id: string
  versao: string
  bytes: Record<string, number>
}

/** Um versículo de outra versão que não entrou como está na fonte. */
export interface AjusteDaVersao {
  ref: string
  /**
   * `numero`: foi para a numeração da Bíblia Livre. `troca`: os dois versículos trocaram de lugar, pela mesma razão. `sobra`: havia um sinal que não é texto.
   * `so-na-nota`: a fonte não traz o texto. `nota`: o texto é o mesmo, e a nota explica a diferença de ordem.
   */
  tipo: 'numero' | 'troca' | 'sobra' | 'so-na-nota' | 'nota'
  /** Para onde foi. */
  para?: string
  /** Entra como nota no lugar novo. */
  nota?: string
  motivo: string
}
