import { FOLGA, lerCodigoDaSala, type Momento, type Visao } from './sala'

/** O lado do aparelho na sala online: a hora, de quanto em quanto tempo perguntar e o que guardar. */

/** `desvio` é quanto a hora do servidor está na frente da do aparelho, e `folga`, quanto essa conta pode errar. */
export interface Relogio {
  desvio: number
  folga: number
}
/** Dois servidores não marcam a mesma hora no mesmo milésimo. */
const MARGEM = 60

/**
 * O servidor leu a hora em algum instante entre o pedido sair e a resposta chegar. Quanto mais rápida a ida e volta,
 * menor o erro: vale a melhor até agora, a não ser que o relógio do aparelho tenha mudado.
 */
export function acertarRelogio(antes: Relogio | null, saiu: number, chegou: number, agora: number): Relogio {
  // O relógio do aparelho voltou no meio do pedido.
  if (chegou < saiu) return antes ?? { desvio: agora - chegou, folga: Infinity }
  const novo = { desvio: agora - (saiu + chegou) / 2, folga: (chegou - saiu) / 2 }
  if (!antes || novo.folga <= antes.folga) return novo
  return Math.abs(novo.desvio - antes.desvio) > novo.folga + antes.folga + MARGEM ? novo : antes
}

const NA_PARTIDA = 1000
const PARADA = 2000
/** De quanto em quanto tempo olha uma tela em que nada muda e ninguém toca há `CANSA`. Depois de `DORME`, só quando a pessoa pedir. */
export const DEVAGAR = 15_000
const CANSA = 5 * 60_000
const DORME = 30 * 60_000
/**
 * Quanto esperar até olhar a sala de novo. Quando a hora da virada já é conhecida, olha logo depois dela.
 * `quieta` é há quanto tempo a sala não muda e a pessoa não toca na tela. Fora da partida, isso faz olhar menos. Infinito é parar.
 */
export function ateOlhar({ fase, ate }: Momento, agora: number, quieta = 0): number {
  if (fase === 'espera' || fase === 'fim') return quieta < CANSA ? PARADA : quieta < DORME ? DEVAGAR : Infinity
  const falta = ate - agora
  if (falta > 0) return Math.min(NA_PARTIDA, falta + 30)
  // O tempo acabou, e o servidor espera a folga de quem respondeu no fim.
  return falta > -FOLGA ? Math.min(500, falta + FOLGA + 30) : 250
}
/** Sem resposta do servidor, espera um pouco mais a cada vez. */
export const ateInsistir = (falhas: number) => Math.min(3000, 600 * falhas)

/** A rede pode entregar fora de ordem: uma resposta mais velha que a da tela não vale. */
export const maisVelha = (nova: Pick<Visao, 'v' | 'agora' | 'codigo'>, atual: Pick<Visao, 'v' | 'agora' | 'codigo'> | null) =>
  atual !== null && nova.codigo === atual.codigo && (nova.v < atual.v || (nova.v === atual.v && nova.agora < atual.agora))

/** O lugar da pessoa em uma sala, guardado no aparelho para ela voltar. */
export interface Lugar {
  codigo: string
  id: string
  chave: string
  nome: string
  /** Quando ela entrou. */
  em: number
  /** Ela tocou em sair. Com o mesmo código, volta para o mesmo lugar e os mesmos pontos. */
  saiu?: true
  partida: number
  /** O que ela respondeu nesta partida: a rodada e o texto da alternativa. */
  respostas: Record<number, string>
  /** O fim desta partida já foi visto e guardado neste aparelho. */
  guardada?: true
}
const UM_DIA = 86_400_000

export function lerLugar(x: unknown, agora: number): Lugar | null {
  const l = x as Lugar | null
  const texto = (s: unknown) => typeof s === 'string' && s !== ''
  if (!l || typeof l !== 'object' || lerCodigoDaSala(l.codigo) !== l.codigo || ![l.id, l.chave, l.nome].every(texto)) return null
  if (!Number.isFinite(l.em) || agora - l.em > UM_DIA || !Number.isInteger(l.partida) || typeof l.respostas !== 'object' || !l.respostas) return null
  return l
}
/** Uma partida nova começa sem respostas. */
export const naPartida = (l: Lugar, partida: number): Lugar => (l.partida === partida ? l : { ...l, partida, respostas: {}, guardada: undefined })

/** O que uma partida na sala vale para o nível da pessoa. */
export const pontosDaSala = (certas: number) => 10 + 3 * certas
