import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco, contarDia, marcarLido } from '@/dados/banco'
import { guardarPartida, guardarResposta, itensVistos, marcarVistos, partidaDoDia, perguntasVistas } from '@/dados/jogo'
import { diaCorrido } from '@/nucleo/calendario'
import type { Pergunta } from '@/nucleo/perguntas'

const p = { id: 'reis-001', tema: 'reis', nivel: 'facil' } as Pergunta
const q = { id: 'reis-002', tema: 'reis', nivel: 'medio' } as Pergunta
const desafio = { jogo: 'quiz', modo: 'dia', pontos: 60, certas: 4, total: 5 } as const

beforeEach(async () => {
  await banco.open()
  await Promise.all(banco.tables.map((t) => t.clear()))
})
afterEach(() => void vi.useRealTimers())

describe('respostas', () => {
  it('guarda todas, mesmo no mesmo instante, e sabe a última vez de cada pergunta', async () => {
    await Promise.all([guardarResposta(p, true), guardarResposta(p, false), guardarResposta(q, true)])
    const l = await banco.respostas.toArray()
    expect(l).toHaveLength(3)
    const vistas = await perguntasVistas()
    expect([...vistas.keys()].sort()).toEqual(['reis-001', 'reis-002'])
    expect(vistas.get('reis-001')).toBe(Math.max(...l.filter((x) => x.id === p.id).map((x) => x.em)))
  })
})

describe('partidas', () => {
  it('o desafio que passa da meia-noite vale para o dia em que começou', async () => {
    const comecou = new Date(2026, 11, 22, 23, 58)
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 0, 3), toFake: ['Date'] })
    await guardarPartida(desafio, comecou)
    expect(await partidaDoDia(diaCorrido(comecou))).toMatchObject({ certas: 4, pontos: 60 })
    expect(await partidaDoDia(diaCorrido(new Date()))).toBeUndefined()
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([diaCorrido(comecou)])
  })
  it('no desafio repetido, vale o primeiro resultado; treino não conta como desafio', async () => {
    const hoje = new Date()
    await guardarPartida({ ...desafio, modo: 'treino', certas: 1 }, hoje)
    await guardarPartida(desafio, hoje)
    await guardarPartida({ ...desafio, certas: 5 }, hoje)
    expect((await partidaDoDia(diaCorrido(hoje)))?.certas).toBe(4)
    expect(await banco.partidas.count()).toBe(3)
  })
  it('se o aparelho não deixa guardar, avisa com false e não quebra', async () => {
    const espia = vi.spyOn(banco.partidas, 'add').mockRejectedValue(new Error('cheio'))
    expect(await guardarPartida(desafio, new Date())).toBe(false)
    espia.mockRestore()
    expect(await banco.dias.count()).toBe(0)
  })
})

describe('itens vistos', () => {
  it('são separados por jogo e guardam a última vez', async () => {
    await marcarVistos('quem', ['davi', 'rute'])
    await marcarVistos('linha', ['jose'])
    expect([...(await itensVistos('quem')).keys()].sort()).toEqual(['davi', 'rute'])
    expect([...(await itensVistos('linha')).keys()]).toEqual(['jose'])
    expect((await itensVistos('memoria')).size).toBe(0)
  })
})

describe('dias', () => {
  it('ler conta o dia uma vez, e reler um capítulo já lido também conta', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] })
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 4)
    vi.setSystemTime(new Date(2026, 11, 24, 9))
    await marcarLido('JHN', 3)
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([diaCorrido(new Date(2026, 11, 22)), diaCorrido(new Date(2026, 11, 24))])
    expect((await banco.leituras.get('JHN.3'))?.em).toBe(new Date(2026, 11, 22, 9).getTime())
  })
  it('desmarcar um capítulo não tira o dia', async () => {
    await contarDia()
    await marcarLido('JHN', 3, false)
    expect(await banco.dias.count()).toBe(1)
  })
})

describe('quem já usava o app', () => {
  it('passa para a versão nova sem perder nada e começa com os dias em que leu', async () => {
    banco.close()
    await Dexie.delete('graoagrao')
    const velho = new Dexie('graoagrao')
    velho.version(1).stores({ marcacoes: 'ref, cor, em', favoritos: 'ref, em', notas: 'ref, em', posicoes: 'livro, em', leituras: 'cap, em' })
    const [a, b] = [new Date(2026, 11, 20, 8), new Date(2026, 11, 21, 22)].map(Number)
    await velho.table('leituras').bulkPut([{ cap: 'JHN.1', em: a }, { cap: 'JHN.2', em: a + 60_000 }, { cap: 'JHN.3', em: b }])
    await velho.table('notas').put({ ref: 'JHN.3', texto: 'minha', em: a })
    await velho.table('marcacoes').put({ ref: 'JHN.3.16', cor: 'verde', em: a })
    velho.close()

    await banco.open()
    expect(banco.verno).toBe(2)
    expect(await banco.notas.toArray()).toEqual([{ ref: 'JHN.3', texto: 'minha', em: a }])
    expect(await banco.marcacoes.count()).toBe(1)
    expect(await banco.leituras.count()).toBe(3)
    expect(await banco.dias.toArray()).toEqual([
      { dia: diaCorrido(new Date(a)), em: a },
      { dia: diaCorrido(new Date(b)), em: b },
    ])
  })
})
