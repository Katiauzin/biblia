import { describe, expect, it } from 'vitest'
import temas from '../../conteudo/jogos/temas.json'
import { acharPalavra, casasEntre, pontosDaCaca, prender } from '@/nucleo/caca'
import { contar, montarGrade, naGrade, type Grade } from '@/nucleo/jogos'

/** Meio da casa, na medida da grade: a casa 34 fica na linha 3, coluna 4. */
const meio = (k: number): [number, number] => [Math.floor(k / 10) + 0.5, (k % 10) + 0.5]

describe('linha presa às 8 direções', () => {
  it('cada direção termina onde o dedo está', () => {
    for (const ate of [44 + 3, 44 - 3, 44 + 30, 44 - 30, 44 + 33, 44 - 33, 44 + 27, 44 - 27]) expect(prender(10, 44, ...meio(ate))).toBe(ate)
  })
  it('dedo fora da linha vai para a direção mais perto', () => {
    expect(prender(10, 44, 4.9, 8.5)).toBe(48)
    expect(prender(10, 44, 7.2, 7.9)).toBe(77)
    expect(prender(10, 44, 0.6, 4.1)).toBe(4)
  })
  it('não sai da casa de começo com um tremor', () => expect(prender(10, 44, 4.7, 4.2)).toBe(44))
  it('escorregar para fora da grade não tira da linha da borda', () => {
    expect(prender(10, 90, 13, 5.5)).toBe(95)
    expect(prender(10, 9, 6.5, 14)).toBe(69)
  })
  it('para na borda, sem sair da grade', () => {
    expect(prender(10, 44, 4.5, 40)).toBe(49)
    expect(prender(10, 44, -30, -30)).toBe(0)
    expect(prender(10, 40, 9.9, -5)).toBe(90)
  })
})

describe('casas entre duas letras', () => {
  it('em linha, nos dois sentidos', () => {
    expect(casasEntre(10, 12, 15)).toEqual([12, 13, 14, 15])
    expect(casasEntre(10, 15, 12)).toEqual([15, 14, 13, 12])
    expect(casasEntre(10, 3, 30)).toEqual([3, 12, 21, 30])
    expect(casasEntre(10, 7, 7)).toEqual([7])
  })
  it('fora de linha, nada', () => expect(casasEntre(10, 12, 25)).toBeNull())
})

describe('palavra marcada', () => {
  const g: Grade = { lado: 10, letras: [], palavras: [{ texto: 'Noé', ref: 'GEN.6.14', casas: [11, 22, 33] }] }
  it('vale do começo ao fim e do fim ao começo', () => {
    expect(acharPalavra(g, 11, 33)?.texto).toBe('Noé')
    expect(acharPalavra(g, 33, 11)?.texto).toBe('Noé')
  })
  it('pedaço da palavra não vale', () => {
    expect(acharPalavra(g, 11, 22)).toBeUndefined()
    expect(acharPalavra(g, 11, 44)).toBeUndefined()
  })
})

it('3 pontos por palavra, 1 quando usou a dica dela', () => {
  expect(pontosDaCaca(['a', 'b', 'c'], ['b', 'z'])).toBe(7)
  expect(pontosDaCaca([], ['b'])).toBe(0)
})

it('em todos os temas do app, as 8 palavras cabem e cada uma aparece uma vez só', () => {
  for (const t of temas)
    for (let semente = 1; semente <= 10; semente++) {
      const g = montarGrade(t, 8, semente * 7919)
      expect(new Set(g.palavras.map((p) => p.texto)).size).toBe(8)
      for (const p of g.palavras) {
        expect(contar(g, naGrade(p.texto)), `${t.id} ${semente} ${p.texto}`).toBe(1)
        expect(p.casas.map((k) => g.letras[k]).join('')).toBe(naGrade(p.texto))
      }
    }
})
