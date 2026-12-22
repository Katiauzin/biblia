/** Referência a um versículo. `l` é o código USFM do livro, como JHN. */
export interface Ref {
  l: string
  c: number
  v: number
}

/**
 * Pedaço de um versículo: texto, palavra acrescentada pelo tradutor, observação sobre a carta, nota ou citação de outro trecho.
 * A observação (`o`) aparece na leitura, mas não é do versículo: copiar, compartilhar, voz e busca ficam sem ela.
 */
export type Parte = string | { a: string } | { o: string } | { n: string; k?: string } | { r: string }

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
  tipo: 'revisao' | 'cortado' | 'nota' | 'unido'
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
