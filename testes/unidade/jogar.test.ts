import { describe, expect, it } from 'vitest'
import { DE_COR, JOGOS, ultimosJogos } from '@/componentes/jogar/lista'
import type { Atividade, Partida } from '@/nucleo/guardados'

const p = (jogo: Atividade, em: number, modo?: string): Partida => ({ jogo, em, dia: 1, modo, pontos: 10, certas: 1, total: 1 })
const ids = (partidas: Partida[]) => ultimosJogos(partidas).map((j) => j.id)

describe('jogar de novo', () => {
  it('os dois últimos jogos diferentes, o mais novo primeiro', () => {
    expect(ids([p('quiz', 1, 'treino'), p('memoria', 5), p('caca', 3), p('memoria', 4)])).toEqual(['memoria', 'caca'])
  })
  it('quem jogou um só vê um só, e quem não jogou não vê nada', () => {
    expect(ids([p('vf', 1), p('vf', 2)])).toEqual(['vf'])
    expect(ids([])).toEqual([])
  })
  it('lição, missão e sala não são jogos para repetir, e o que é só uma vez por dia já tem o cartão dele', () => {
    expect(ids([p('licao', 9, 'comeco-1-luz'), p('missao', 8, 'ler'), p('sala', 7), p('palavra', 6, 'dia'), p('quiz', 5, 'dia'), p('quem', 1)])).toEqual(['quem'])
  })
})

it('Guardar de cor está na tela Jogar, mas não conta como jogo', () => {
  expect(DE_COR.href).toBe('/de-cor')
  expect(JOGOS.map((j) => j.href)).not.toContain(DE_COR.href)
})
