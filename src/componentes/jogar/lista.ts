import type { Jogo, Partida } from '@/nucleo/guardados'

export type CorDoJogo = 'acafrao' | 'urucum' | 'pau' | 'anil' | 'mate' | 'jenipapo' | 'algodao'
export interface ItemDeJogar {
  id: Jogo
  href: string
  nome: string
  /** A cor do campo do jogo. */
  cor: CorDoJogo
  /** Ocupa duas colunas: sempre, ou só na tela larga. O texto do jogo é comprido, e a capa também. */
  largo?: 'sempre' | 'na-tela-larga'
}

/** Os dois jeitos de jogar com outras pessoas. */
export const AMIGOS: readonly (Omit<ItemDeJogar, 'id'> & { id: 'sala' | 'grupo'; como: string })[] = [
  { id: 'sala', href: '/sala', nome: 'Sala pela internet', como: 'Cada um no próprio celular', cor: 'mate', largo: 'na-tela-larga' },
  { id: 'grupo', href: '/grupo', nome: 'Modo grupo', como: 'Em equipes, no mesmo aparelho', cor: 'jenipapo', largo: 'na-tela-larga' },
]

/** Fica na parte Versículos, mas não é jogo: sem pontos, fora das medalhas, da missão e da sala. */
export const DE_COR = { id: 'decor', href: '/de-cor', nome: 'Guardar de cor', como: 'Um versículo, um pouco de cada vez', cor: 'jenipapo', largo: 'sempre' } as const

/**
 * Os jogos, na ordem da tela Jogar. Em duas e em quatro colunas, as fileiras se completam e nenhuma cor encosta em outra
 * igual: quem mudar a ordem roda testes/tela/jogar.spec.ts.
 */
export const PARTES: readonly { titulo: string; jogos: readonly ItemDeJogar[] }[] = [
  {
    titulo: 'Perguntas',
    jogos: [
      { id: 'quem', href: '/quem-sou-eu', nome: 'Quem sou eu?', cor: 'pau' },
      { id: 'disse', href: '/quem-disse', nome: 'Quem disse?', cor: 'anil' },
      { id: 'quiz', href: '/quiz', nome: 'Quiz', cor: 'acafrao' },
      { id: 'vf', href: '/verdadeiro-ou-falso', nome: 'Verdadeiro ou falso', cor: 'pau' },
    ],
  },
  {
    titulo: 'Versículos',
    jogos: [
      { id: 'embaralhado', href: '/embaralhado', nome: 'Versículo embaralhado', cor: 'urucum' },
      { id: 'lacuna', href: '/complete', nome: 'Complete o versículo', cor: 'anil' },
    ],
  },
  {
    titulo: 'Palavras',
    jogos: [
      { id: 'palavra', href: '/palavra-do-dia', nome: 'Palavra do dia', cor: 'mate' },
      { id: 'caca', href: '/caca-palavras', nome: 'Caça-palavras', cor: 'acafrao' },
      { id: 'cruzada', href: '/cruzadinha', nome: 'Cruzadinha', cor: 'jenipapo' },
      { id: 'grupos', href: '/grupos-de-quatro', nome: 'Grupos de quatro', cor: 'algodao' },
    ],
  },
  {
    titulo: 'Memória e ordem',
    jogos: [
      { id: 'livros', href: '/ordem-dos-livros', nome: 'Ordem dos livros', cor: 'algodao' },
      { id: 'memoria', href: '/memoria', nome: 'Memória', cor: 'jenipapo' },
      { id: 'linha', href: '/linha-do-tempo', nome: 'Linha do tempo', cor: 'mate', largo: 'sempre' },
    ],
  },
]
export const JOGOS: readonly ItemDeJogar[] = PARTES.flatMap((p) => p.jogos)

/** Os dois últimos jogos da pessoa, para jogar de novo. O desafio e a palavra de hoje são uma vez por dia e já têm o cartão deles. */
export function ultimosJogos(partidas: readonly Partida[]): ItemDeJogar[] {
  const ids = new Set([...partidas].sort((a, b) => b.em - a.em).flatMap((p) => (p.modo === 'dia' ? [] : [p.jogo])))
  return [...ids].flatMap((id) => JOGOS.find((j) => j.id === id) ?? []).slice(0, 2)
}

/** Telas em que um aviso por cima atrapalharia: os jogos, as lições, o Fio do dia e as partidas com outras pessoas. */
const COMO_JOGO: readonly string[] = ['/grupo', '/sala', '/licao', '/rever', '/fio', '/de-cor']
export const emJogo = (rota: string) => COMO_JOGO.includes(rota) || JOGOS.some((j) => j.href === rota)
