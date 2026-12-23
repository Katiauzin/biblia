import { describe, expect, it } from 'vitest'
import { TRADUCAO } from '@/dados/biblia'
import { conquistadas, inicioDoNivel, livrosLidos, MEDALHAS, nivelDe, porTema, type Feitos } from '@/nucleo/progresso'

const nada: Feitos = { capitulos: 0, livros: [], dias: 0, maiorSequencia: 0, certas: 0, perguntas: 0, desafios: 0, jogos: 0, comPoucasDicas: 0, planos: 0, anotacoes: 0, licoes: 0, missoes: 0, salas: 0, palavras: 0 }
const totais = new Map(TRADUCAO.livros.map((l) => [l.id, l.versiculos.length]))

describe('níveis', () => {
  it('começam em 1 e cada um pede mais que o anterior', () => {
    expect(nivelDe(0)).toEqual({ nivel: 1, de: 0, ate: 100 })
    expect(nivelDe(99).nivel).toBe(1)
    expect(nivelDe(100)).toEqual({ nivel: 2, de: 100, ate: 300 })
    expect(nivelDe(1240)).toEqual({ nivel: 5, de: 1000, ate: 1500 })
    for (let n = 2; n < 60; n++) expect(inicioDoNivel(n + 1) - inicioDoNivel(n)).toBeGreaterThan(inicioDoNivel(n) - inicioDoNivel(n - 1))
  })
})

describe('estatísticas', () => {
  it('por tema, só os já respondidos', () => {
    expect(porTema([{ tema: 'reis', certa: true }, { tema: 'reis', certa: false }, { tema: 'cartas', certa: false }])).toEqual([
      { tema: 'reis', certas: 1, total: 2 },
      { tema: 'cartas', certas: 0, total: 1 },
    ])
  })
  it('livro lido é livro com todos os capítulos', () => {
    expect(livrosLidos(['RUT.1', 'RUT.2', 'RUT.3', 'JUD.1', 'JUD.1'], totais)).toEqual(['JUD'])
    expect(livrosLidos(['RUT.1', 'RUT.2', 'RUT.3', 'RUT.4'], totais)).toEqual(['RUT'])
    expect(livrosLidos(['XXX.1'], totais)).toEqual([])
  })
})

describe('medalhas', () => {
  it('nenhuma sem fazer nada, todas com tudo feito', () => {
    expect(conquistadas(nada)).toEqual([])
    expect(conquistadas({ capitulos: 1189, livros: TRADUCAO.livros.map((l) => l.id), dias: 400, maiorSequencia: 60, certas: 500, perguntas: 150, desafios: 30, jogos: 13, comPoucasDicas: 9, planos: 1, anotacoes: 12, licoes: 60, missoes: 10, salas: 1, palavras: 10 })).toHaveLength(MEDALHAS.length)
  })
  it('o primeiro capítulo já rende uma', () => expect(conquistadas({ ...nada, capitulos: 1 })).toEqual(['primeiro-fio']))
  it('sete dias no total valem uma, sem sequência, e a da sequência continua sendo outra', () => {
    expect(conquistadas({ ...nada, dias: 6, maiorSequencia: 1 })).toEqual([])
    expect(conquistadas({ ...nada, dias: 7, maiorSequencia: 1 })).toEqual(['aos-poucos'])
    expect(conquistadas({ ...nada, dias: 7, maiorSequencia: 7 })).toEqual(['sete-dias', 'aos-poucos'])
  })
  it('ids e nomes sem repetir', () => {
    expect(new Set(MEDALHAS.map((m) => m.id)).size).toBe(MEDALHAS.length)
    expect(new Set(MEDALHAS.map((m) => m.nome)).size).toBe(MEDALHAS.length)
  })
})
