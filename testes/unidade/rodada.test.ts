// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { desafioNaAba, deOutroDia, esquecerTerminada, ficouParaTras, largarDesafio, CHAVE, type Rodada } from '@/componentes/quiz/aba'
import { comecar, confere, contas, esgotou, montada, passarTempo, PERGUNTAS, quantas, responder, seguir } from '@/componentes/quiz/rodada'
import { comSemente } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import { NIVEIS, TEMAS } from '@/nucleo/perguntas'
import { novaRodada, rodadaDoDia } from '@/nucleo/quiz'

const AGORA = new Date(2026, 11, 22, 23, 50)
const nova = (modo: Rodada['modo'], filtro = {}) => comecar(modo, filtro, new Map(), AGORA, comSemente(4))
/** Responde a pergunta da tela, certo ou errado. */
const toque = (r: Rodada, certo: boolean) => {
  const q = montada(r)[r.toques.length]
  return responder(r, certo ? q.certa : (q.certa + 1) % 4)
}

describe('partida do quiz', () => {
  it('o desafio é o do dia em que começou, com a mesma ordem de alternativas para todos', () => {
    const r = nova('dia')
    expect(montada(r)).toEqual(rodadaDoDia(PERGUNTAS, diaCorrido(AGORA)))
    expect(r.toques).toEqual([])
  })

  it('treino tem 10, ou as que houver no recorte', () => {
    expect(nova('treino').questoes).toHaveLength(10)
    for (const tema of TEMAS)
      for (const nivel of NIVEIS) {
        const ha = PERGUNTAS.filter((p) => p.tema === tema && p.nivel === nivel).length
        expect(quantas({ tema, nivel })).toBe(ha)
        expect(nova('treino', { tema, nivel }).questoes, `${tema}, ${nivel}`).toHaveLength(Math.min(10, ha))
      }
    // As que faltam para dez nunca vêm repetidas.
    const poucas = PERGUNTAS.filter((p) => p.tema === 'cartas').slice(0, 7)
    const ids = novaRodada(poucas, 'treino', {}, new Map(), comSemente(4)).map((q) => q.pergunta.id)
    expect(ids.sort()).toEqual(poucas.map((p) => p.id).sort())
  })

  it('guardada e lida de novo, volta na mesma pergunta e na mesma ordem', () => {
    const r = toque(nova('treino'), false)
    const lida: unknown = JSON.parse(JSON.stringify(r))
    expect(confere(lida)).toBe(true)
    expect(montada(lida as Rodada)).toEqual(montada(r))
    expect(contas(lida as Rodada)).toEqual(contas(r))
  })

  it('a segunda resposta na mesma pergunta não conta, e seguir sem responder não anda', () => {
    const r = toque(nova('treino'), true)
    expect(responder(r, 0)).toBe(r)
    expect(r.toques).toHaveLength(1)
    const s = seguir(r)
    expect(s.aberta).toBe(false)
    expect(seguir(s)).toBe(s)
  })

  it('soma pontos por nível e separa o que vale reler', () => {
    let r = nova('dia')
    for (const certo of [true, false, true, false, true]) r = seguir(toque(r, certo))
    expect(r.fim).toBe(true)
    const { certas, total, pontos, erradas } = contas(r)
    const q = montada(r)
    expect([certas, total]).toEqual([3, 5])
    expect(erradas).toEqual([q[1].pergunta, q[3].pergunta])
    expect(pontos).toBe([0, 2, 4].reduce((s, i) => s + { facil: 10, medio: 15, dificil: 20 }[q[i].pergunta.nivel], 0))
  })

  it('no contra o tempo, vai até o relógio zerar, e a pergunta que ficou aberta não conta', () => {
    let r = nova('tempo')
    expect(r.questoes).toHaveLength(PERGUNTAS.length)
    r = seguir(toque(r, true))
    expect(esgotou(r)).toBe(false)
    r = { ...r, resta: 0 }
    expect(esgotou(r)).toBe(true)
    expect(responder(r, 0)).toBe(r)
    expect(contas(r).total).toBe(1)
    expect(seguir(r).fim).toBe(true)
  })

  it('o relógio só anda no contra o tempo, com a pergunta aberta, e nunca passa de zero', () => {
    const r = nova('tempo')
    expect(passarTempo(passarTempo(r, 200), 300).resta).toBe(89_500)
    expect(passarTempo(r, 95_000).resta).toBe(0)
    const lendo = toque(r, true)
    expect(passarTempo(lendo, 200)).toBe(lendo)
    const zerada = { ...r, resta: 0 }
    expect(passarTempo(zerada, 200)).toBe(zerada)
    const treino = nova('treino')
    expect(passarTempo(treino, 200)).toBe(treino)
  })

  it('no contra o tempo, responder o recorte inteiro também termina', () => {
    let r = nova('tempo', { tema: 'cartas', nivel: 'facil' })
    const n = r.questoes.length
    for (let i = 0; i < n; i++) r = seguir(toque(r, true))
    expect(r.fim).toBe(true)
    expect(r.resta).toBeGreaterThan(0)
    expect(contas(r)).toMatchObject({ certas: n, total: n, erradas: [] })
  })

  it.each([
    ['nada', null],
    ['texto', 'oi'],
    ['pergunta que saiu do banco', { ...nova('dia'), questoes: [{ id: 'nao-existe', ordem: [0, 1, 2, 3] }] }],
    ['ordem repetida', { ...nova('dia'), questoes: [{ id: PERGUNTAS[0].id, ordem: [0, 0, 2, 3] }] }],
    ['sem perguntas', { ...nova('dia'), questoes: [] }],
    ['mais respostas que perguntas', { ...nova('dia'), toques: [0, 0, 0, 0, 0, 0] }],
    ['lugar que não existe', { ...nova('dia'), toques: [7] }],
    ['explicação aberta sem resposta', { ...nova('dia'), aberta: true }],
    ['tudo respondido, sem explicação nem resultado', { ...nova('dia'), toques: [0, 0, 0, 0, 0] }],
    ['modo desconhecido', { ...nova('dia'), modo: 'relampago' }],
    ['relógio quebrado', { ...nova('tempo'), resta: null }],
  ])('recusa o que não é uma partida: %s', (_, x) => expect(confere(x)).toBe(false))
})

describe('o que o cartão do desafio lê na aba', () => {
  beforeEach(() => void vi.useFakeTimers({ now: AGORA, toFake: ['Date'] }))
  afterEach(() => {
    sessionStorage.clear()
    vi.useRealTimers()
  })
  const por = (x: unknown) => sessionStorage.setItem(CHAVE, JSON.stringify(x))
  const HOJE = diaCorrido(AGORA)

  it('só o desafio pela metade oferece continuar', () => {
    expect(desafioNaAba(HOJE)).toBe(false)
    por(nova('treino'))
    expect(desafioNaAba(HOJE)).toBe(false)
    por(nova('dia'))
    expect(desafioNaAba(HOJE)).toBe(true)
    por({ ...nova('dia'), fim: true })
    expect(desafioNaAba(HOJE)).toBe(false)
    sessionStorage.setItem(CHAVE, '{estragado')
    expect(desafioNaAba(HOJE)).toBe(false)
  })

  it('com a última respondida, o desafio já foi feito', () => {
    let r = nova('dia')
    for (let i = 0; i < 4; i++) r = seguir(toque(r, true))
    por(r)
    expect(desafioNaAba(HOJE)).toBe(true)
    por(toque(r, true))
    expect(desafioNaAba(HOJE)).toBe(false)
  })

  it('o que a pessoa largou pelo X espera até o fim do dia; o que passou da meia-noite sem sair continua', () => {
    por(toque(nova('dia'), true))
    largarDesafio()
    expect(JSON.parse(sessionStorage.getItem(CHAVE)!)).toMatchObject({ modo: 'dia', largada: true, aberta: true })
    expect(desafioNaAba(HOJE)).toBe(true)
    expect(desafioNaAba(HOJE + 1)).toBe(false)
    por(nova('dia'))
    vi.setSystemTime(new Date(2026, 11, 23, 0, 10))
    expect(desafioNaAba(HOJE + 1)).toBe(true)
  })

  it('o que ficou pela metade em outro dia, sem o X, fica para trás; o resultado e o treino não', () => {
    const [r, treino] = [toque(nova('dia'), true), nova('treino')]
    por(r)
    vi.setSystemTime(new Date(2026, 11, 23, 9))
    expect([r, treino, { ...r, fim: true }].map(ficouParaTras)).toEqual([true, false, false])
    expect(desafioNaAba(HOJE + 1)).toBe(false)
    vi.setSystemTime(new Date(2026, 11, 23, 2, 40))
    expect(ficouParaTras(r)).toBe(false)
    // Com o relógio adiantado no começo e acertado depois, o desafio é de um dia que ainda não chegou.
    vi.setSystemTime(new Date(2026, 10, 1, 9))
    expect(ficouParaTras(r)).toBe(true)
  })

  it('com as 5 respondidas ontem, quem pede o desafio quer o de hoje', () => {
    let r = nova('dia')
    for (let i = 0; i < 4; i++) r = seguir(toque(r, true))
    r = toque(r, true)
    expect([deOutroDia(r, HOJE), deOutroDia(r, HOJE + 1), ficouParaTras(r)]).toEqual([false, true, false])
  })

  it('quem saiu do resultado não o encontra de novo, e a partida pela metade fica', () => {
    por(nova('dia'))
    esquecerTerminada()
    expect(sessionStorage.getItem(CHAVE)).not.toBeNull()
    por({ ...nova('dia'), fim: true })
    esquecerTerminada()
    expect(sessionStorage.getItem(CHAVE)).toBeNull()
  })
})
