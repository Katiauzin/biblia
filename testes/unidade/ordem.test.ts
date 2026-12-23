import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { comSemente } from '@/nucleo/acaso'
import { ordemCerta, palavrasDe, pedacos, pontosDaLinha, TRECHOS_DE_LIVROS, type Embaralhado } from '@/nucleo/jogos'
import { comecoCerto, ehOrdem, embaralharLinha, embaralharPedacos, escolherEmbaralhados, mover, novoGrupo, pontosDoEmbaralhado, saldoDosLivros, tocarLivro } from '@/nucleo/ordem'
import type { Livro, Traducao } from '@/nucleo/tipos'
import { lerTrecho, textoDoTrecho } from '@/nucleo/trecho'

const { versao } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao
const ITENS = JSON.parse(readFileSync('conteudo/jogos/embaralhados.json', 'utf8')) as Embaralhado[]
const texto = (ref: string) => {
  const t = lerTrecho(ref)!
  const livro = JSON.parse(readFileSync(`public/biblia/blivre/${versao}/${t.l}.json`, 'utf8')) as Livro
  return textoDoTrecho(livro.capitulos[t.c - 1], t)
}

describe('mover na lista', () => {
  const l = ['a', 'b', 'c', 'd']
  it('leva para cima e para baixo, e o resto anda', () => {
    expect(mover(l, 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(mover(l, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(mover(l, 1, 1)).toEqual(l)
    expect(l).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('o que ficou na aba', () => {
  it('só aceita uma ordem inteira, sem repetir', () => {
    expect(ehOrdem([2, 0, 1], 3)).toBe(true)
    for (const x of [[0, 1], [0, 1, 1], [0, 1, 3], [0, 1, '2'], null, 'abc', [0, 1, 2, 3]]) expect(ehOrdem(x, 3)).toBe(false)
  })
})

describe('linha do tempo', () => {
  it('começa bem fora de ordem', () => {
    for (let s = 0; s < 200; s++) {
      const o = embaralharLinha(7, comSemente(s))
      expect(ehOrdem(o, 7)).toBe(true)
      expect(pontosDaLinha(o)).toBeLessThanOrEqual(6)
    }
  })
})

describe('versículo embaralhado', () => {
  it.each(ITENS.map((e) => [e.id, e] as const))('%s: os pedaços recompõem o versículo', (_, e) => {
    const t = texto(e.ref)
    const p = pedacos(t, e.cortes)
    expect(p.join(' ')).toBe(t)
    expect(p).toHaveLength(e.cortes.length + 1)
    expect(p.every(Boolean)).toBe(true)
    expect(p.length).toBeGreaterThanOrEqual(4)
    expect(p.length).toBeLessThanOrEqual(8)
    expect(e.cortes.at(-1)).toBeLessThan(palavrasDe(t).length)
    // Pode haver dois iguais, como “o SENHOR” em Deuteronômio 6:4: o jogo confere pelo texto, e um serve no lugar do outro. Ainda sobram quatro diferentes para pôr em ordem.
    expect(new Set(p).size).toBeGreaterThanOrEqual(4)
    p.forEach((x, i) => expect(ordemCerta(p.with(i, p[p.lastIndexOf(x)]).with(p.lastIndexOf(x), x), p, e.tambem)).toBe(true))
  })
  it('nenhum se repete, e há para mais de uma partida', () => {
    expect(new Set(ITENS.map((e) => e.id)).size).toBe(ITENS.length)
    const vistos = new Map(escolherEmbaralhados(ITENS, new Map(), comSemente(2)).map((e) => [e.id, 5]))
    expect(escolherEmbaralhados(ITENS, vistos, comSemente(3)).some((e) => vistos.has(e.id))).toBe(false)
  })

  it('os pedaços nunca começam em uma ordem que já vale', () => {
    for (const e of ITENS)
      for (let s = 0; s < 40; s++) {
        const o = embaralharPedacos(e, comSemente(s))
        const nomes = o.map(String)
        expect(ordemCerta(nomes, [...nomes].sort(), e.tambem)).toBe(false)
        expect(ehOrdem(o, e.cortes.length + 1)).toBe(true)
      }
  })

  it('a partida tem 5, do fácil ao difícil, e evita os que a pessoa viu', () => {
    const vistos = new Map(ITENS.filter((_, i) => i % 2).map((e) => [e.id, 5]))
    const l = escolherEmbaralhados(ITENS, vistos, comSemente(1))
    expect(l.map((e) => e.nivel)).toEqual(['facil', 'facil', 'medio', 'medio', 'dificil'])
    expect(new Set(l).size).toBe(5)
    expect(l.some((e) => vistos.has(e.id))).toBe(false)
  })
  it('com tudo visto, volta o que foi visto há mais tempo', () => {
    const l = escolherEmbaralhados(ITENS, new Map(ITENS.map((e, i) => [e.id, 100 - i])), comSemente(1))
    expect(l).toHaveLength(5)
    expect(l[4]).toBe(ITENS.filter((e) => e.nivel === 'dificil').at(-1))
  })

  it('diz até onde o começo está certo', () => {
    const c = ['a', 'b', 'c', 'd']
    expect(comecoCerto(['a', 'b', 'd', 'c'], c)).toBe(2)
    expect(comecoCerto(['b', 'a', 'c', 'd'], c)).toBe(0)
    expect(comecoCerto(c, c)).toBe(4)
    expect(comecoCerto(['a', 'c', 'b', 'd'], c, [[0, 2, 1, 3]])).toBe(4)
    expect(comecoCerto(['a', 'c', 'd', 'b'], c, [[0, 2, 1, 3]])).toBe(2)
  })

  it('pontos: inteiros de primeira, metade depois, nada se pediu a resposta', () => {
    expect((['facil', 'medio', 'dificil'] as const).map((n) => [pontosDoEmbaralhado(n, 'primeira'), pontosDoEmbaralhado(n, 'depois'), pontosDoEmbaralhado(n, 'viu')])).toEqual([
      [10, 5, 0],
      [15, 7, 0],
      [20, 10, 0],
    ])
  })
})

describe('ordem dos livros', () => {
  const lei = () => novoGrupo('lei', comSemente(3))
  it('monta um grupo com os mesmos livros, fora de ordem', () => {
    for (const t of TRECHOS_DE_LIVROS) {
      const g = novoGrupo(t.id, comSemente(7))
      expect([...g.opcoes].sort()).toEqual([...g.livros].sort())
      expect(g.opcoes).not.toEqual(g.livros)
      expect(g).toMatchObject({ parte: t.id, postos: 0, engano: false })
    }
  })
  it('o certo entra na estante; o fora de ordem só marca o engano', () => {
    let g = lei()
    g = tocarLivro(g, 'GEN')
    expect(g).toMatchObject({ postos: 1, engano: false })
    g = tocarLivro(g, 'DEU')
    expect(g).toMatchObject({ postos: 1, engano: true })
    // Tocar de novo no que já entrou não é engano.
    expect(tocarLivro(tocarLivro(lei(), 'GEN'), 'GEN')).toMatchObject({ postos: 1, engano: false })
  })
  it('10 por grupo sem engano, 5 com engano; grupo só mostrado não conta como começado', () => {
    const cheio = (engano: boolean) => ({ ...lei(), postos: 5, engano })
    expect(saldoDosLivros([cheio(false), cheio(true), { ...lei(), postos: 2 }])).toEqual({ pontos: 15, certas: 2, total: 3 })
    expect(saldoDosLivros([cheio(false), lei()])).toEqual({ pontos: 10, certas: 1, total: 1 })
    expect(saldoDosLivros([{ ...lei(), engano: true }])).toEqual({ pontos: 0, certas: 0, total: 1 })
    expect(saldoDosLivros([lei()])).toEqual({ pontos: 0, certas: 0, total: 0 })
  })
})
