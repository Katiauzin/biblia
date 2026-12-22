import type { Jogo } from '@/nucleo/guardados'

export type CorDoJogo = 'acafrao' | 'urucum' | 'pau' | 'anil' | 'mate' | 'jenipapo' | 'algodao'

/** Os jogos, na ordem da tela Jogar. A cor é a do campo do jogo. */
export const JOGOS: readonly { id: Jogo; href: string; nome: string; cor: CorDoJogo }[] = [
  { id: 'quiz', href: '/quiz', nome: 'Quiz', cor: 'acafrao' },
  { id: 'quem', href: '/quem-sou-eu', nome: 'Quem sou eu?', cor: 'pau' },
  { id: 'lacuna', href: '/complete', nome: 'Complete o versículo', cor: 'anil' },
  { id: 'linha', href: '/linha-do-tempo', nome: 'Linha do tempo', cor: 'mate' },
  { id: 'embaralhado', href: '/embaralhado', nome: 'Versículo embaralhado', cor: 'urucum' },
  { id: 'livros', href: '/ordem-dos-livros', nome: 'Ordem dos livros', cor: 'algodao' },
  { id: 'memoria', href: '/memoria', nome: 'Memória', cor: 'jenipapo' },
  { id: 'caca', href: '/caca-palavras', nome: 'Caça-palavras', cor: 'acafrao' },
]

/** Telas em que um aviso por cima atrapalharia: os jogos e o modo grupo. */
export const emJogo = (rota: string) => rota === '/grupo' || JOGOS.some((j) => j.href === rota)
