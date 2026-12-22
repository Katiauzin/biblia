import type { Acaso } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import type { Pergunta } from '@/nucleo/perguntas'
import { filtrar, novaRodada, pontosDe, rodadaDoDia, TEMPO, type Filtro, type Modo, type Questao } from '@/nucleo/quiz'
import BANCO from '../../../conteudo/perguntas.json'
import type { Rodada } from './aba'

export const PERGUNTAS = BANCO as Pergunta[]
const POR_ID = new Map(PERGUNTAS.map((p) => [p.id, p]))

export const quantas = (f: Filtro) => filtrar(PERGUNTAS, f).length

export function comecar(modo: Modo, filtro: Filtro, vistas: ReadonlyMap<string, number>, agora: Date, acaso?: Acaso): Rodada {
  const questoes = modo === 'dia' ? rodadaDoDia(PERGUNTAS, diaCorrido(agora)) : novaRodada(PERGUNTAS, modo, filtro, vistas, acaso)
  return {
    modo,
    em: agora.getTime(),
    filtro,
    questoes: questoes.map(({ pergunta, alternativas }) => ({ id: pergunta.id, ordem: alternativas.map((a) => pergunta.alternativas.indexOf(a)) })),
    toques: [],
    aberta: false,
    resta: TEMPO * 1000,
    fim: false,
  }
}

/** As perguntas da partida como aparecem na tela. */
export const montada = (r: Rodada): Questao[] =>
  r.questoes.map(({ id, ordem }) => {
    const pergunta = POR_ID.get(id)!
    const alternativas = ordem.map((i) => pergunta.alternativas[i])
    return { pergunta, alternativas, certa: alternativas.indexOf(pergunta.resposta) }
  })

const respondidas = (r: Rodada) => r.toques.length === r.questoes.length
/** O tempo acabou no meio de uma pergunta. */
export const esgotou = (r: Rodada) => r.modo === 'tempo' && r.resta <= 0 && !r.aberta
/** Não há mais o que responder: é a hora de guardar a partida. */
export const completa = (r: Rodada) => respondidas(r) || esgotou(r)

export const responder = (r: Rodada, lugar: number): Rodada => (r.aberta || r.fim || completa(r) ? r : { ...r, toques: [...r.toques, lugar], tocou: Date.now(), aberta: true })
/** Tira do relógio o tempo que passou. Com a explicação na tela, ele não anda. */
export const passarTempo = (r: Rodada, ms: number): Rodada => (r.modo !== 'tempo' || r.aberta || r.fim || completa(r) ? r : { ...r, resta: Math.max(0, r.resta - ms) })
export const seguir = (r: Rodada): Rodada => (completa(r) ? { ...r, fim: true } : r.aberta ? { ...r, aberta: false } : r)

export function contas(r: Rodada) {
  const respostas = montada(r)
    .slice(0, r.toques.length)
    .map(({ pergunta, certa }, i) => ({ pergunta, nivel: pergunta.nivel, certa: r.toques[i] === certa }))
  return {
    certas: respostas.filter((x) => x.certa).length,
    total: respostas.length,
    pontos: pontosDe(respostas),
    erradas: respostas.filter((x) => !x.certa).map((x) => x.pergunta),
  }
}

/** Recusa o que ficou na aba de uma versão antiga do app. */
export function confere(x: unknown): x is Rodada {
  const r = x as Rodada
  const lugar = (n: unknown) => [0, 1, 2, 3].includes(n as number)
  return (
    typeof x === 'object' &&
    x !== null &&
    ['treino', 'tempo', 'dia'].includes(r.modo) &&
    Number.isFinite(r.em) &&
    Number.isFinite(r.resta) &&
    typeof r.filtro === 'object' &&
    r.filtro !== null &&
    Array.isArray(r.questoes) &&
    r.questoes.length > 0 &&
    r.questoes.every((q) => POR_ID.has(q?.id) && Array.isArray(q.ordem) && q.ordem.length === 4 && q.ordem.every(lugar) && new Set(q.ordem).size === 4) &&
    Array.isArray(r.toques) &&
    r.toques.length <= r.questoes.length &&
    r.toques.every(lugar) &&
    (r.aberta ? r.toques.length > 0 : r.fim || r.toques.length < r.questoes.length)
  )
}
