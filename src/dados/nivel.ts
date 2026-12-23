import type { Partida } from '@/nucleo/guardados'
import { nivelDe } from '@/nucleo/progresso'
import { banco, insistir } from './banco'
import { pontosDe, type Base } from './progresso'

type DosPontos = Pick<Base, 'leituras' | 'partidas'>

export const lerDosPontos = (): Promise<DosPontos> => insistir(() => Promise.all([banco.leituras.toArray(), banco.partidas.toArray()])).then(([leituras, partidas]) => ({ leituras, partidas }))

/* ---------- o aviso de nível novo, uma vez só ---------- */

const CHAVE = 'graoagrao.nivel'
/** O nível mais alto que a pessoa já sabe que tem. Nulo quando ainda não foi anotado. */
export function nivelAnunciado(): number | null {
  try {
    return Number(localStorage.getItem(CHAVE)) || null
  } catch {
    return null
  }
}
/** Falso quando o aparelho não deixou guardar. Nulo faz a próxima conta começar calada. */
export function anunciarNivel(nivel: number | null): boolean {
  try {
    if (nivel) localStorage.setItem(CHAVE, String(nivel))
    else localStorage.removeItem(CHAVE)
    return true
  } catch {
    return false
  }
}

/** Quem já usava o app, trouxe um backup ou apagou tudo começa no nível em que está, sem aviso dos que passaram. */
export function comecarCalado(pontos: number) {
  if (nivelAnunciado() === null) anunciarNivel(nivelDe(pontos).nivel)
}

/** O nível a que a pessoa acabou de chegar, ou nulo. Já fica anotado: subir vários de uma vez dá um aviso só, e descer e subir de novo não dá nenhum. */
export function nivelNovo(pontos: number): number | null {
  comecarCalado(pontos)
  const antes = nivelAnunciado()
  const { nivel } = nivelDe(pontos)
  // Sem onde anotar, o aviso se repetiria a cada vez que o app abrisse.
  return antes !== null && nivel > antes && anunciarNivel(nivel) ? nivel : null
}

/* ---------- quanto uma partida somou ---------- */

export interface Ganho {
  /** Os pontos da própria partida ou lição. */
  partida: number
  /** Os das missões do dia que ela cumpriu. */
  missoes: number
  /** Os pontos da pessoa sem esta partida, e com ela. */
  antes: number
  depois: number
}

/** Uma missão fica guardada na hora em que a partida acaba, e a partida, na hora em que começou. `fim` é a hora em que esta acabou, quando se sabe. */
export function ganhoDe(p: Partida, { leituras, partidas }: DosPontos, fim?: number): Ganho {
  const missoes = partidas.filter((m) => m.jogo === 'missao')
  // Sem a hora do fim: se outra partida começou depois desta e antes da missão, foi ela que a cumpriu.
  const entre = (m: Partida) => partidas.some((x) => x.jogo !== 'missao' && x !== p && x.em > p.em && x.em <= m.em)
  const dela = missoes.find((m) => m.modo === (p.jogo === 'licao' ? 'licao' : 'jogar') && (fim ? m.em >= fim && m.em - fim < 1000 : m.em >= p.em && !entre(m)))
  // O prêmio das três é guardado logo em seguida à missão que as completou.
  const premio = dela && missoes.find((m) => m.modo === 'todas' && m.dia === dela.dia && m.em > dela.em && m.em - dela.em < 1000)
  const sem = (...fora: (Partida | undefined)[]) => pontosDe({ leituras, partidas: partidas.filter((x) => !fora.includes(x)) })
  const [depois, antes] = [sem(), sem(p, dela, premio)]
  const partida = depois - sem(p)
  return { partida, missoes: depois - antes - partida, antes, depois }
}
