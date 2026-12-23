import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enfileirar } from '@/componentes/progresso/fila'
import { banco } from '@/dados/banco'
import { guardarPartida } from '@/dados/jogo'
import { anunciarNivel, comecarCalado, ganhoDe, lerDosPontos, nivelAnunciado, nivelNovo } from '@/dados/nivel'
import type { Partida } from '@/nucleo/guardados'
import { NIVEIS_COM_NOME, PANOS, subida } from '@/nucleo/niveis'
import { inicioDoNivel } from '@/nucleo/progresso'

const deixar = globalThis.localStorage
beforeEach(async () => {
  const m = new Map<string, string>()
  globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as Storage
  await banco.partidas.clear()
  await banco.leituras.clear()
  return () => void (globalThis.localStorage = deixar)
})

describe('aviso de nível novo', () => {
  it('quem já usava o app começa calado no nível em que está, e o próximo avisa uma vez só', () => {
    expect(nivelNovo(inicioDoNivel(12) + 5)).toBeNull()
    expect(nivelAnunciado()).toBe(12)
    expect(nivelNovo(inicioDoNivel(13) - 1)).toBeNull()
    expect(nivelNovo(inicioDoNivel(13))).toBe(13)
    expect(nivelNovo(inicioDoNivel(13) + 40)).toBeNull()
  })
  it('subir vários de uma vez dá um aviso só, do mais alto', () => {
    comecarCalado(0)
    expect(nivelNovo(inicioDoNivel(6))).toBe(6)
    expect(nivelNovo(inicioDoNivel(6))).toBeNull()
  })
  it('descer e subir de novo não repete', () => {
    comecarCalado(inicioDoNivel(3))
    expect(nivelNovo(0)).toBeNull()
    expect(nivelNovo(inicioDoNivel(3))).toBeNull()
    expect(nivelNovo(inicioDoNivel(4))).toBe(4)
  })
  it('depois de trazer um backup, recomeça calado', () => {
    comecarCalado(0)
    anunciarNivel(null)
    expect(nivelNovo(inicioDoNivel(20))).toBeNull()
    expect(nivelNovo(inicioDoNivel(21))).toBe(21)
  })
  it('sem onde anotar, não avisa', () => {
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('cheio')
      },
      removeItem: () => {},
    } as unknown as Storage
    expect(nivelNovo(inicioDoNivel(5))).toBeNull()
  })
})

describe('fila de avisos', () => {
  const medalhas = (...ids: string[]) => ({ tipo: 'medalhas', ids }) as const
  const nivel = (n: number) => ({ tipo: 'nivel', nivel: n }) as const
  it('o nível vem antes das medalhas', () => expect(enfileirar([], 2, ['a', 'b'])).toEqual([nivel(2), medalhas('a', 'b')]))
  it('o que está na tela não muda, e o que espera se junta', () => {
    expect(enfileirar([nivel(2), medalhas('a')], null, ['b'])).toEqual([nivel(2), medalhas('a', 'b')])
    expect(enfileirar([medalhas('a')], 3, ['b'])).toEqual([medalhas('a'), nivel(3), medalhas('b')])
    expect(enfileirar([medalhas('a'), nivel(3)], 4, [])).toEqual([medalhas('a'), nivel(4)])
  })
  it('sem novidade, fica como estava', () => expect(enfileirar([medalhas('a')], null, [])).toEqual([medalhas('a')]))
})

describe('quanto a partida somou', () => {
  const jogar = async (jogo: Partida['jogo'], pontos: number, quando: Date, modo?: string, comFim = true) => {
    await guardarPartida({ jogo, pontos, certas: 1, total: 1, ...(modo && { modo }) }, quando)
    const [dados, fim] = [await lerDosPontos(), Date.now()]
    // A próxima partida não acaba na mesma hora desta.
    vi.setSystemTime(fim + 60_000)
    return ganhoDe(dados.partidas.filter((p) => p.jogo === jogo).at(-1)!, dados, comFim ? fim : undefined)
  }
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 15) }))
  afterEach(() => void vi.useRealTimers())
  const ha = (minutos: number) => new Date(Date.now() - minutos * 60_000)

  it('conta a missão que ela cumpriu, e só na primeira do dia', async () => {
    expect(await jogar('memoria', 30, ha(9))).toEqual({ partida: 30, missoes: 15, antes: 0, depois: 45 })
    expect(await jogar('caca', 20, ha(5))).toEqual({ partida: 20, missoes: 0, antes: 45, depois: 65 })
  })
  it('conta o prêmio das três quando foi ela que completou o dia', async () => {
    const [agora, dia] = [Date.now(), Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)]
    await banco.partidas.bulkAdd([
      { jogo: 'missao', modo: 'ler', dia, em: agora - 9e5, pontos: 15, certas: 1, total: 1 },
      { jogo: 'missao', modo: 'licao', dia, em: agora - 8e5, pontos: 15, certas: 1, total: 1 },
    ])
    expect(await jogar('memoria', 30, ha(3))).toEqual({ partida: 30, missoes: 45, antes: 30, depois: 105 })
  })
  it('refazer uma lição soma só o que vale refazer', async () => {
    expect((await jogar('licao', 48, ha(9), 'x')).partida).toBe(48)
    expect(await jogar('licao', 48, ha(5), 'x')).toMatchObject({ partida: 10, missoes: 0 })
  })
  it('uma partida guardada antes desta visita acha a missão dela pela hora', async () => {
    expect(await jogar('memoria', 30, ha(9), undefined, false)).toMatchObject({ partida: 30, missoes: 15 })
    expect(await jogar('caca', 20, ha(0), undefined, false)).toMatchObject({ partida: 20, missoes: 0 })
  })
  it('uma partida sem pontos não inventa nenhum', async () => {
    await jogar('memoria', 30, ha(9))
    expect(await jogar('linha', 0, ha(5))).toMatchObject({ partida: 0, missoes: 0 })
  })
})

it('cada nível tem um tecido só dele, e o próximo diz qual vem', () => {
  expect(new Set(PANOS).size).toBe(NIVEIS_COM_NOME.length)
  expect(subida(inicioDoNivel(4)).proximo).toEqual({ nome: 'Flor', pano: 'flor' })
  expect(subida(inicioDoNivel(NIVEIS_COM_NOME.length)).proximo.pano).toBeUndefined()
})
