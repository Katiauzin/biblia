import type { Estado, Falha } from '@/dados/sala'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { lugares, MAX_PESSOAS, TAMANHO_DO_CODIGO, type Config, type Linha, type Tipo } from '@/nucleo/sala'
import { JOGOS, type CorDoJogo } from '../jogar/lista'

const jogo = (t: Tipo) => JOGOS.find((j) => j.id === t)!
export const nomeDoTipo = (t?: Tipo) => (t ? jogo(t).nome : 'Mistura')
/** Cada pergunta vem na cor do jogo dela. */
export const corDoTipo = (t: Tipo): CorDoJogo => jogo(t).cor

export const comoVaiSer = ({ tipo, nivel, quantas, segundos }: Config) =>
  `${quantas} perguntas de ${segundos}\u00a0segundos${tipo === 'quem' || !nivel ? '' : `, nível ${NOME_DO_NIVEL[nivel].toLowerCase()}`}`

export const listar = (nomes: readonly string[]) => new Intl.ListFormat('pt-BR').format(nomes)
export const emPontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`
export const emSegundos = (n: number) => `${n}\u00a0${n === 1 ? 'segundo' : 'segundos'}`

/** O que aconteceu e o que fazer. */
export const POR_QUE: Record<Falha, string> = {
  'nao-existe': `Não achamos esta sala. Confira o código com quem criou: são ${TAMANHO_DO_CODIGO} letras. Uma sala some sozinha em até dois dias.`,
  cheia: `Esta sala está cheia: ela recebe até ${MAX_PESSOAS} pessoas. Peça para alguém criar outra.`,
  'nao-e-voce': 'A sala não reconheceu este aparelho. Entre de novo com o seu nome.',
  'so-quem-criou': 'Só quem criou a sala pode fazer isso.',
  'faltam-pessoas': 'A partida começa com duas pessoas ou mais. Convide alguém.',
  'fora-da-hora': 'Não deu tempo. Tente na próxima.',
  'sem-nome': 'Escreva um nome, para os outros saberem quem é você.',
  devagar: 'Muita gente está jogando agora. Espere um pouco e tente de novo.',
  'pedido-errado': 'Não deu certo. Tente de novo.',
  'sem-servidor': 'Jogar pela internet não está funcionando agora. Tente mais tarde.',
  rede: 'A sala não respondeu. Veja se você está com internet e tente de novo.',
}

/** Para quem respondeu à partida anterior e não estava olhando quando ela acabou. */
export const daPassada = ({ certas, total, guardou }: NonNullable<Estado['passada']>) =>
  `Na partida anterior, você acertou ${certas} de ${total}. ${guardou ? 'Os pontos já entraram no seu nível.' : 'Este aparelho não deixou guardar os pontos.'}`

/** Quem acertou, em uma frase. Com muita gente, o visto ao lado de cada nome já diz quem foi. */
export function quemAcertou(certos: readonly string[], todos: boolean): string {
  if (!certos.length) return 'Ninguém acertou desta vez'
  if (todos && certos.length > 1) return 'Todos acertaram'
  if (certos.length > 2) return `${certos.length} acertaram`
  return `${listar(certos)} ${certos.length === 1 ? 'acertou' : 'acertaram'}`
}

/** O título do fim fala de quem ficou em primeiro, nunca de quem ficou por último. */
export function comoAcabou(l: readonly Linha[], eu: string): string {
  if (!l.length || !l[0].pontos) return 'Fim da partida'
  const l1 = lugares(l)
  const primeiros = l.filter((_, i) => l1[i] === 1)
  if (primeiros.length === 1) return primeiros[0].id === eu ? 'Você ficou em primeiro!' : `${primeiros[0].nome} ficou em primeiro`
  return primeiros.some((x) => x.id === eu) ? 'Você dividiu o primeiro lugar!' : 'Empate em primeiro lugar'
}
