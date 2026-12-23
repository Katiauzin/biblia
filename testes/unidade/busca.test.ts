import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TRADUCAO } from '@/dados/biblia'
import { buscar, destacar, filtrarLivros, montarIndice, podeBuscar, termosDe } from '@/nucleo/busca'
import { LIVROS } from '@/nucleo/livros'
import type { Livro } from '@/nucleo/tipos'

const livros = LIVROS.map((l) => JSON.parse(readFileSync(`public/biblia/${TRADUCAO.id}/${TRADUCAO.versao}/${l.id}.json`, 'utf8')) as Livro)
const indice = livros.flatMap(montarIndice)

/** Contagem feita por outro caminho: lê o JSON direto e procura as palavras no texto com acento separado. */
const sozinho = livros.flatMap((livro) =>
  livro.capitulos.flatMap((cap, i) =>
    cap.versos.map((v) => ({
      l: livro.id,
      c: i + 1,
      v: v.v,
      palavras: v.p
        .map((p) => (typeof p === 'string' ? p : 'a' in p ? p.a : ''))
        .join('')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase('pt-BR')
        .split(/[^\p{L}\p{N}]+/u),
    })),
  ),
)
const contar = (inicio: string) => sozinho.filter((x) => x.palavras.some((w) => w.startsWith(inicio))).length

const marcados = (texto: string, busca: string) =>
  destacar(texto, termosDe(busca))
    .filter((p) => p.marca)
    .map((p) => p.t)

describe('buscar na Bíblia inteira', () => {
  it('monta o índice com todos os versículos', () => {
    expect(indice).toHaveLength(TRADUCAO.livros.flatMap((l) => l.versiculos).reduce((a, n) => a + n, 0))
    expect(new Set(indice.map((e) => e.l)).size).toBe(66)
  })

  it.each(['amor', 'coração', 'pão', 'água', 'Jerusalém', 'misericordia'])('"%s" bate com a contagem independente', (palavra) => {
    const inicio = palavra.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    const r = buscar(indice, palavra)
    expect(r.total).toBeGreaterThan(20)
    expect(r.total).toBe(contar(inicio))
    expect(Object.values(r.porLivro).reduce((a, b) => a + b, 0)).toBe(r.total)
  })

  it('acento e maiúscula não mudam o resultado', () => {
    const com = buscar(indice, 'coração')
    for (const t of ['coracao', 'CORAÇÃO', ' Coração! ', 'corac\u0327a\u0303o']) expect(buscar(indice, t)).toEqual(com)
  })

  it('exige todas as palavras, pelo começo e em qualquer ordem', () => {
    const r = buscar(indice, 'fé esperança', '', 9999)
    expect(r.total).toBe(sozinho.filter((x) => x.palavras.some((w) => w.startsWith('fe')) && x.palavras.some((w) => w.startsWith('esperanca'))).length)
    expect(buscar(indice, 'esperança fé', '', 9999)).toEqual(r)
    // no meio da palavra não vale
    expect(buscar(indice, 'oração', '', 9999).itens.some((x) => !/(^|[^a-zà-ú])oraç/i.test(x.texto))).toBe(false)
  })

  it('entre aspas, só a frase exata, mesmo com pontuação no meio', () => {
    const frase = ['reino', 'de', 'deus']
    const espera = sozinho.filter((x) => x.palavras.some((_, i) => frase.every((w, j) => x.palavras[i + j] === w))).length
    expect(espera).toBeGreaterThan(20)
    for (const t of ['"reino de Deus"', '“reino de Deus”', '«Reino, de deus»']) expect(buscar(indice, t).total).toBe(espera)
    expect(buscar(indice, 'reino de Deus').total).toBeGreaterThan(espera)
    // a última palavra da frase é inteira: "reino de deu" não acha nada
    expect(buscar(indice, '"reino de deu"').total).toBe(0)
    expect(buscar(indice, '"reino de deu').total).toBeGreaterThanOrEqual(espera)
  })

  it('não procura nas notas nem no título dos Salmos', () => {
    const { versos, titulo } = livros.find((l) => l.id === 'PSA')!.capitulos[2]
    expect(titulo).toBeDefined()
    const achados = buscar(indice, 'Absalão', 'PSA', 999).itens
    expect(achados.some((x) => x.c === 3)).toBe(false)
    expect(versos.length).toBeGreaterThan(0)
    // "manuscritos" aparece em dezenas de notas e nunca no texto
    const notas = livros.flatMap((l) => l.capitulos.flatMap((c) => c.versos.flatMap((v) => v.p.flatMap((p) => (typeof p === 'object' && 'n' in p ? [p.n] : [])))))
    expect(notas.filter((n) => n.includes('manuscritos')).length).toBeGreaterThan(20)
    expect(buscar(indice, 'manuscritos').total).toBe(0)
  })

  // Nenhuma versão de hoje une versículos, mas outra pode trazer. Texto inventado para o teste.
  it('um bloco unido, como 18-19, aparece uma vez, com os dois números', () => {
    const bloco = montarIndice({ id: 'MRK', capitulos: [{ versos: [{ v: 17, p: ['O barco saiu.'] }, { v: 18, ate: 19, p: ['O barco voltou', { n: 'nota' }, ' cheio.'] }] }] })
    expect(buscar(bloco, 'cheio').itens).toEqual([{ l: 'MRK', c: 1, v: 18, ate: 19, texto: 'O barco voltou cheio.' }])
    expect(buscar(bloco, 'barco').total).toBe(2)
  })

  it('filtra por testamento e por livro, e a contagem por livro não muda', () => {
    const tudo = buscar(indice, 'luz', '', 9999)
    const at = buscar(indice, 'luz', 'AT', 9999)
    const nt = buscar(indice, 'luz', 'NT', 9999)
    const joao = buscar(indice, 'luz', 'JHN', 9999)
    expect(at.total + nt.total).toBe(tudo.total)
    expect(joao.total).toBe(tudo.porLivro.JHN)
    expect(joao.itens.every((x) => x.l === 'JHN')).toBe(true)
    expect(joao.porLivro).toEqual(tudo.porLivro)
  })

  it('entrega aos poucos, na ordem da Bíblia', () => {
    const todos = buscar(indice, 'terra', '', 9999)
    const trinta = buscar(indice, 'terra')
    expect(trinta.itens).toEqual(todos.itens.slice(0, 30))
    expect(trinta.total).toBe(todos.itens.length)
    expect(todos.itens[0]).toMatchObject({ l: 'GEN', c: 1, v: 1 })
  })

  it('põe a palavra exata antes das que só começam igual', () => {
    const exatos = sozinho.filter((x) => x.palavras.includes('amor')).map((x) => `${x.l}.${x.c}.${x.v}`)
    const outros = sozinho.filter((x) => !x.palavras.includes('amor') && x.palavras.some((w) => w.startsWith('amor'))).map((x) => `${x.l}.${x.c}.${x.v}`)
    const r = buscar(indice, 'amor', '', 9999)
    expect(r.exatos).toBe(exatos.length)
    expect(r.itens.map((x) => `${x.l}.${x.c}.${x.v}`)).toEqual([...exatos, ...outros])
    // a virada de um grupo para o outro não perde nem repete ninguém
    for (const ate of [1, exatos.length - 1, exatos.length, exatos.length + 1]) expect(buscar(indice, 'amor', '', ate).itens).toEqual(r.itens.slice(0, ate))
  })

  it('com acento, a palavra exata tem o mesmo acento, e "vê-lo" não é "vê"', () => {
    const palavras = (t: string): string[] => t.toLowerCase().match(/[\p{L}-]+/gu) ?? []
    const com = (w: string) => indice.filter((e) => palavras(e.texto).includes(w)).length
    const fe = buscar(indice, 'fé', '', 9999)
    expect(com('fé')).toBeGreaterThan(200)
    expect(fe.exatos).toBe(com('fé'))
    expect(fe.itens.slice(0, fe.exatos).every((x) => palavras(x.texto).includes('fé'))).toBe(true)
    // sem acento vale qualquer um
    expect(buscar(indice, 'fe', '', 9999)).toEqual(fe)
    const ve = buscar(indice, 'vê', '', 9999)
    const velo = indice.filter((e) => palavras(e.texto).includes('vê-lo') && !palavras(e.texto).includes('vê'))
    expect(velo.length).toBeGreaterThan(5)
    expect(ve.exatos).toBe(com('vê'))
    for (const e of velo) expect(ve.itens.findIndex((x) => x.l === e.l && x.c === e.c && x.v === e.v)).toBeGreaterThanOrEqual(ve.exatos)
    expect(buscar(indice, 'vê-lo').itens[0].texto).toMatch(/vê-lo/i)
    // "é" não é "e"
    expect(buscar(indice, 'Deus é amor').exatos).toBeLessThan(buscar(indice, 'Deus e amor').exatos)
    // acento pela metade ou de antes da reforma não esconde a palavra
    expect(buscar(indice, 'coraçao')).toEqual(buscar(indice, 'coração'))
    expect(buscar(indice, 'assembléia').exatos).toBe(buscar(indice, 'assembleia').exatos)
    expect(buscar(indice, 'assembleia').exatos).toBeGreaterThan(0)
  })

  it('sem resultado, só oferece busca que acha', () => {
    expect(buscar(indice, 'filho pródigo').saidas).toEqual(['filho'])
    expect(buscar(indice, 'amor xilofone paz').saidas).toEqual(['amor', 'paz'])
    expect(buscar(indice, '"deus amor"').saidas).toEqual(['deus amor'])
    expect(buscar(indice, '"amor xilofone"').saidas).toEqual(['amor'])
    expect(buscar(indice, 'xilofone').saidas).toEqual([])
    expect(buscar(indice, 'xilofone prodigo').saidas).toEqual([])
    // quem filtrou por um livro já tem a saída de buscar na Bíblia toda
    expect(buscar(indice, 'jesus', 'GEN')).toMatchObject({ total: 0, porLivro: { MAT: expect.any(Number) } })
    expect(buscar(indice, 'jesus', 'GEN').saidas).toBeUndefined()
  })

  it.each(['', ' ', 'a', '"a"', 'e a', '<', '***', '""', '"', '.', '(', '\\', '😀'])('"%s" não busca nem quebra', (t) => {
    expect(podeBuscar(t)).toBe(false)
    expect(buscar(indice, t)).toEqual({ total: 0, exatos: 0, porLivro: {}, itens: [] })
  })
  it.each(['<b>', 'a de o', '"amor', 'amor"', 'c++ [luz]', '.*', 'de', '__proto__'])('"%s" não quebra', (t) => {
    expect(() => buscar(indice, t).itens.map((x) => destacar(x.texto, termosDe(t)))).not.toThrow()
  })
})

describe('destacar', () => {
  // Frases inventadas para o teste: não são versículos.
  it('marca a palavra certa mesmo com acento antes dela', () => {
    expect(destacar('Às três, João não pôde: coração!', termosDe('coracao'))).toEqual([
      { t: 'Às três, João não pôde: ', marca: false },
      { t: 'coração', marca: true },
      { t: '!', marca: false },
    ])
    expect(marcados('Pão, pães e PÃO', 'pao')).toEqual(['Pão', 'PÃO'])
    expect(marcados('A\u0301gua pura', 'agua')).toEqual(['Água'])
  })
  it('marca a palavra inteira que começa pelo termo, e não o meio dela', () => {
    expect(marcados('amoroso clamor amor', 'amor')).toEqual(['amoroso', 'amor'])
  })
  it('marca a frase inteira, com a pontuação de dentro', () => {
    expect(marcados('O pão, a água; a casa e o pão', '"pão a água"')).toEqual(['pão, a água'])
  })
  it('marca "fê-lo" inteiro, que é uma palavra só', () => {
    expect(marcados('Ele fê-lo com fé', 'fé')).toEqual(['fê-lo', 'fé'])
    expect(marcados('Deu-lhe pão', 'deu')).toEqual(['Deu'])
  })
  it('uma letra solta só marca a palavra igual', () => {
    expect(marcados('A árvore e a casa', 'a casa')).toEqual(['A', 'a', 'casa'])
  })
  it('entre várias palavras, "de" e "em" só marcam a palavra igual', () => {
    expect(marcados('O amor de Deus deu, depois dele, a Davi', 'amor de deus')).toEqual(['amor', 'de', 'Deus'])
    expect(marcados('Em Emaús, a paz', 'paz em')).toEqual(['Em', 'paz'])
    // sozinha, a palavra curta continua valendo pelo começo
    expect(marcados('A fé fez a ferida', 'fé')).toEqual(['fé', 'fez', 'ferida'])
  })
  it('devolve sempre o texto inteiro', () => {
    const termos = termosDe('o "de deus" sen terra')
    for (const e of indice) {
      const p = destacar(e.texto, termos)
      if (p.map((x) => x.t).join('') !== e.texto) throw new Error(`${e.l} ${e.c}:${e.v}`)
    }
  })
})

describe('achar o livro pelo nome', () => {
  const nomes = (t: string) => filtrarLivros(t).map((l) => l.nome)
  it('sem ligar para acento, número ou abreviação', () => {
    expect(nomes('genesis')).toEqual(['Gênesis'])
    expect(nomes('JOÃO')).toEqual(['João', '1 João', '2 João', '3 João'])
    expect(nomes('1 cor')).toEqual(['1 Coríntios'])
    expect(nomes('corintios')).toEqual(['1 Coríntios', '2 Coríntios'])
    expect(nomes('sl')).toEqual(['Salmos'])
    expect(nomes('cantares')).toEqual(['Cântico dos Cânticos'])
    expect(nomes('xyz')).toEqual([])
    expect(nomes('')).toHaveLength(66)
  })
})
