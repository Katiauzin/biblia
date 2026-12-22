import { describe, expect, it } from 'vitest'
import banco from '../../conteudo/perguntas.json'
import reserva from '../../conteudo/perguntas-reserva.json'
import { conferir } from '../../scripts/conferir-perguntas'
import type { Pergunta } from '@/nucleo/perguntas'
import { POR_DIA, rodadaDoDia } from '@/nucleo/quiz'

const perguntas = banco as Pergunta[]
const boa = perguntas.find((p) => p.id === 'milagres-004')!
/** Os motivos que o conferidor dá para uma cópia estragada de uma pergunta boa. */
const estragada = (mudanca: Partial<Pergunta>) => conferir([{ ...boa, ...mudanca }]).erros.map((e) => e.motivo)

describe('as 150 perguntas do quiz', () => {
  it('passam em todas as regras: referência, evidência no texto, uma só certa, sem repetição, tabela e posição', () => {
    expect(perguntas).toHaveLength(150)
    expect(conferir(perguntas, true).erros).toEqual([])
  })
  it('as da reserva também passam, e nenhuma está nas duas listas', () => {
    expect(conferir([...perguntas, ...(reserva as Pergunta[])]).erros).toEqual([])
  })
  it('todo dia o desafio tem perguntas de pelo menos 3 temas', () => {
    for (let d = 0; d < 30; d++) {
      const q = rodadaDoDia(perguntas, d)
      expect(q).toHaveLength(POR_DIA)
      expect(new Set(q.map((x) => x.pergunta.tema)).size, `dia ${d}: ${q.map((x) => x.pergunta.id)}`).toBeGreaterThanOrEqual(3)
    }
  })
})

// Sem isto, uma regra quebrada deixaria tudo passar.
describe('o conferidor pega', () => {
  it('a pergunta boa passa', () => expect(estragada({})).toEqual([]))
  it.each<[string, Partial<Pergunta>, RegExp]>([
    ['referência que não existe', { referencia: 'EXO.3.99' }, /referência não existe/],
    ['trecho bloqueado', { referencia: 'JHN.8.3', evidencia: 'xxxxxxxxxxxxxxx' }, /bloqueado/],
    ['evidência que não está no texto', { evidencia: 'isto não está escrito ali' }, /evidência não está/],
    ['resposta fora das alternativas', { resposta: 'Um cedro' }, /igual a uma/],
    ['alternativas repetidas, mesmo com outro artigo', { alternativas: [boa.resposta, 'Uma figueira', 'A figueira', 'Uma palmeira'] }, /4 alternativas diferentes/],
    ['a mesma pessoa com dois nomes', { alternativas: ['Pedro', 'Cefas', 'João', boa.resposta] }, /mesma pessoa/],
    ['explicação comprida', { explicacao: 'Uma. Duas. Três.' }, /1 ou 2 frases/],
    ['campo vazio', { explicacao: '' }, /campo vazio/],
    ['travessão', { explicacao: 'Moisés viu — e chegou perto.' }, /travessão/],
  ])('%s', (_, mudanca, motivo) => expect(estragada(mudanca).join(' | ')).toMatch(motivo))
  it('pergunta repetida, mesmo sem acento', () => {
    const copia = { ...boa, id: 'milagres-999', fato: 'outro-fato', pergunta: boa.pergunta.normalize('NFD').replace(/\p{M}/gu, '') }
    expect(conferir([boa, copia]).erros.map((e) => e.motivo)).toEqual(['pergunta repetido em milagres-004'])
  })
  it('banco com pergunta a menos', () => expect(conferir(perguntas.slice(1), true).erros.length).toBeGreaterThan(0))
})
