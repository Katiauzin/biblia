import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { citacoesSoltas, COM_CITACOES, conferirCitacoes } from '../../scripts/conferir-citacoes'
import { textoDasPartes } from '@/nucleo/texto'
import { lerLivro, versiculo } from '../tela/texto'

// Tudo o que vai entre aspas aqui sai do próprio arquivo da Bíblia: na troca de versão, o teste continua valendo.
const pedaco = (l: string, c: number, v: number, de: number, ate?: number) =>
  versiculo(l, c, v).split(' ').slice(de, ate).join(' ').replace(/[“”]/g, '')
const CERTA = pedaco('PSA', 23, 1, 0, 6)
const item = (texto: string, ref = 'PSA.23.1') => ({ id: 'x', ref, explicacao: `O salmo diz: “${texto}”.` })

describe('o que o conteúdo põe entre aspas', () => {
  it('copiado do texto, passa: no versículo, em outro do mesmo capítulo e sem ligar para maiúscula e pontuação', () => {
    expect(CERTA.split(' ')).toHaveLength(6)
    expect(citacoesSoltas(item(CERTA))).toEqual([])
    expect(citacoesSoltas(item(pedaco('PSA', 23, 6, 0, 7)))).toEqual([])
    expect(citacoesSoltas(item(CERTA.toUpperCase().replaceAll(' ', ', ')))).toEqual([])
  })
  it('uma palavra trocada, tirada ou a mais, e a máquina pega', () => {
    const p = CERTA.split(' ')
    for (const torta of [p.with(-1, 'capitão'), p.toSpliced(3, 1), p.toSpliced(3, 0, 'grande')]) expect(citacoesSoltas(item(torta.join(' ')))).toEqual([torta.join(' ')])
  })
  it('um pedaço de palavra não vale como palavra', () => {
    const cortada = CERTA.replace(/[^\p{L}]+$/u, '').slice(0, -1)
    expect(citacoesSoltas(item(cortada))).toEqual([cortada])
  })
  it('a frase existe, mas em outro capítulo ou livro: não prova nada', () => {
    expect(citacoesSoltas(item(CERTA, 'PSA.24.1'))).toEqual([CERTA])
    expect(citacoesSoltas(item(CERTA, 'JHN.10.11'))).toEqual([CERTA])
  })
  it('sem referência nenhuma, não há como estar certa', () => expect(citacoesSoltas({ id: 'x', explicacao: `“${CERTA}”` })).toEqual([CERTA]))
  it('vale o capítulo de qualquer referência do item', () => {
    expect(citacoesSoltas({ refs: ['JHN.10.11', 'PSA.23.1'], dicas: [{ texto: `“${CERTA}”` }] })).toEqual([])
    expect(citacoesSoltas({ exercicios: [{ ref: 'JHN.10.11', texto: 'nada' }, { ref: 'PSA.23.1', opcoes: [`“${CERTA}”`] }] })).toEqual([])
  })
  it('com um corte ou uma lacuna, cada lado tem que estar lá', () => {
    const [a, b] = [pedaco('PSA', 23, 1, 0, 4), pedaco('PSA', 23, 6, 0, 4)]
    for (const corte of [' [...] ', '... ', '… ', ' ___ ']) {
      expect(citacoesSoltas(item(`${a}${corte}${b}`)), corte).toEqual([])
      expect(citacoesSoltas(item(`${a}${corte}um capitão a cavalo`)), corte).toHaveLength(1)
    }
  })
  it('o título do salmo também é texto', () => {
    const titulo = textoDasPartes(lerLivro('PSA').capitulos[50].titulo!)
    expect(titulo.split(' ').length).toBeGreaterThanOrEqual(4)
    expect(citacoesSoltas(item(titulo.replace(/[“”]/g, ''), 'PSA.51.10'))).toEqual([])
  })
  it('apelido e palavra em destaque, de até três palavras, não são citação', () => {
    expect(citacoesSoltas(item('o grande capitão'))).toEqual([])
    expect(citacoesSoltas(item('o grande capitão corajoso'))).toEqual(['o grande capitão corajoso'])
  })
  it('a evidência tem conferência própria e fica de fora', () => expect(citacoesSoltas({ referencia: 'PSA.23.1', evidencia: '“não está em lugar nenhum”' })).toEqual([]))
})

describe('os arquivos', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'citacoes-'))
  afterAll(() => rmSync(pasta, { recursive: true }))
  const guardar = (nome: string, itens: object[]) => {
    const arquivo = join(pasta, nome)
    writeFileSync(arquivo, JSON.stringify(itens))
    return arquivo
  }
  it('diz o arquivo, o item e a frase; na Trilha, a lição', () => {
    const certo = { ...item(CERTA), id: 'certo' }
    const torto = { ...item('o grande capitão corajoso'), id: 'torto' }
    const achados = conferirCitacoes([guardar('jogo.json', [certo, torto]), guardar('trilha.json', [{ id: 'parte', licoes: [certo, torto] }])])
    expect(achados).toEqual(['jogo.json torto', 'trilha.json torto'].map((id) => ({ id, motivo: '“o grande capitão corajoso” não está no texto' })))
  })
  // O que falta aqui é conteúdo a corrigir, e a lista diz qual.
  it('no conteúdo do app, toda citação está na Bíblia', () => expect(conferirCitacoes(COM_CITACOES).map((e) => `${e.id}: ${e.motivo}`)).toEqual([]))
})
