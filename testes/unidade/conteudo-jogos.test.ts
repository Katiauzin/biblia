import { describe, expect, it } from 'vitest'
import { conferirJogos, lerJogos, type Conteudo } from '../../scripts/conferir-jogos'

const jogos = lerJogos() as Conteudo
const motivos = (c: Partial<Conteudo>) => conferirJogos(c).erros.map((e) => e.motivo).join(' | ')

describe('conteúdo dos minigames', () => {
  // Com a máquina cheia, abrir os 66 livros passa de 5 segundos.
  it('passa em todas as regras, com o texto importado', { timeout: 60_000 }, () => expect(conferirJogos(jogos).erros).toEqual([]))
  it('tem o bastante para não enjoar na primeira semana', () => {
    expect(jogos.personagens.length).toBeGreaterThanOrEqual(30)
    expect(jogos.lacunas.length).toBeGreaterThanOrEqual(60)
    expect(jogos.embaralhados.length).toBeGreaterThanOrEqual(40)
    expect(jogos.linhas.length).toBeGreaterThanOrEqual(10)
    expect(jogos.pares.length).toBeGreaterThanOrEqual(30)
    expect(jogos.temas.length).toBeGreaterThanOrEqual(7)
  })
  it('todo nível tem itens', () => {
    for (const l of [jogos.lacunas, jogos.embaralhados]) for (const n of ['facil', 'medio', 'dificil']) expect(l.filter((x) => x.nivel === n).length).toBeGreaterThanOrEqual(10)
  })
})

// Sem isto, uma regra quebrada deixaria tudo passar.
describe('o conferidor pega', () => {
  const [p] = jogos.personagens
  const [l] = jogos.lacunas
  const [e] = jogos.embaralhados
  const [t] = jogos.linhas
  const [par] = jogos.pares
  const [tema] = jogos.temas
  it.each<[string, Partial<Conteudo>, RegExp]>([
    ['dica que entrega o nome', { personagens: [{ ...p, dicas: [{ ...p.dicas[0], texto: `Eu sou ${p.nome}.` }, ...p.dicas.slice(1)] }] }, /entrega o nome/],
    ['nome repetido nas opções', { personagens: [{ ...p, outros: [p.nome, ...p.outros.slice(1)] }] }, /todos diferentes/],
    ['lacuna na palavra errada', { lacunas: [{ ...l, i: l.i + 1 }] }, /e não/],
    ['opção que já está no versículo', { lacunas: [{ ...l, outras: [l.palavra, l.outras[0], l.outras[1]] }] }, /já está no versículo|diferentes/],
    ['corte fora do versículo', { embaralhados: [{ ...e, cortes: [...e.cortes, 999] }] }, /cortes/],
    ['acontecimentos fora de ordem', { linhas: [{ ...t, eventos: [...t.eventos].reverse() }] }, /não vem depois/],
    ['par com referência inventada', { pares: [{ ...par, ref: 'GEN.99.1' }] }, /não existe/],
    ['palavra que não está na referência', { temas: [{ ...tema, palavras: [{ ...tema.palavras[0], texto: 'Abacaxi' }, ...tema.palavras.slice(1)] }] }, /não aparece/],
    ['id repetido', { pares: [par, { ...par, acontecimento: 'Outra coisa' }] }, /id repetido/],
  ])('%s', (_, c, motivo) => expect(motivos(c)).toMatch(motivo))
})
