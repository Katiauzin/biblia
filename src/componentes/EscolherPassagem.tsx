'use client'

export interface Passagem {
  l: string
  c: number
  v?: number
}

/** Livro, capítulo e, se a pessoa quiser, versículo. Usado em /biblia e na folha que abre pelo título da leitura. */
export function EscolherPassagem(props: { inicial?: { l: string; c?: number }; aoEscolher: (p: Passagem) => void }) {
  void props
  return null
}
