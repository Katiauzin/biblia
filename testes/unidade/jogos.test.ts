import { describe, expect, it } from 'vitest'
import { comSemente } from '@/nucleo/acaso'
import { comVao, contar, foraDeOrdem, livrosParaOrdenar, mesa, montarGrade, naGrade, ordemCerta, pedacos, pontosDaLinha, TRECHOS_DE_LIVROS, type Par, type TemaDaGrade } from '@/nucleo/jogos'
import { LIVROS } from '@/nucleo/livros'

const frase = 'E ele disse: “Vinde, vós todos!” E vieram.'

describe('complete o versículo', () => {
  it('tira a palavra e deixa a pontuação', () => {
    expect(comVao(frase, 3)).toEqual({ antes: 'E ele disse: “', palavra: 'Vinde', depois: ', vós todos!” E vieram.' })
    expect(comVao(frase, 0)).toEqual({ antes: '', palavra: 'E', depois: ' ele disse: “Vinde, vós todos!” E vieram.' })
    expect(comVao(frase, 7)).toEqual({ antes: 'E ele disse: “Vinde, vós todos!” E ', palavra: 'vieram', depois: '.' })
  })
  it('junto de novo dá o versículo inteiro, em qualquer posição', () => {
    for (let i = 0; i < 8; i++) {
      const v = comVao(frase, i)
      expect(v.antes + v.palavra + v.depois).toBe(frase)
    }
  })
})

describe('versículo embaralhado', () => {
  const p = pedacos(frase, [3, 6])
  it('corta em pedaços que formam o versículo', () => {
    expect(p).toEqual(['E ele disse:', '“Vinde, vós todos!”', 'E vieram.'])
    expect(p.join(' ')).toBe(frase)
  })
  it('nunca começa na ordem certa', () => {
    for (let s = 0; s < 100; s++) expect(foraDeOrdem(p, comSemente(s))).not.toEqual(p)
    expect(foraDeOrdem(['a', 'a'])).toEqual(['a', 'a'])
  })
  it('pedaços iguais podem trocar de lugar, e outra ordem aceita vale', () => {
    expect(ordemCerta(['e', 'a', 'e', 'b'], ['e', 'a', 'e', 'b'])).toBe(true)
    expect(ordemCerta(['b', 'a'], ['a', 'b'])).toBe(false)
    expect(ordemCerta(['b', 'a'], ['a', 'b'], [[1, 0]])).toBe(true)
    expect(ordemCerta(['a'], ['a', 'b'])).toBe(false)
  })
})

describe('linha do tempo', () => {
  it('10 na ordem certa, 0 ao contrário, parte no meio', () => {
    expect(pontosDaLinha([0, 1, 2, 3, 4])).toBe(10)
    expect(pontosDaLinha([4, 3, 2, 1, 0])).toBe(0)
    expect(pontosDaLinha([1, 0, 2, 3, 4])).toBe(9)
    expect(pontosDaLinha([0])).toBe(0)
  })
})

describe('ordem dos livros', () => {
  it('as partes cobrem os 66 livros, sem buraco', () => {
    expect(TRECHOS_DE_LIVROS.map((t) => [t.de, t.ate]).flat()).toEqual([0, 5, 5, 17, 17, 27, 27, 39, 39, 44, 44, 57, 57, 66])
  })
  it('entrega livros seguidos, dentro da parte', () => {
    for (const parte of TRECHOS_DE_LIVROS)
      for (let s = 0; s < 40; s++) {
        const l = livrosParaOrdenar(parte, 6, comSemente(s))
        const de = LIVROS.indexOf(l[0])
        expect(l).toEqual(LIVROS.slice(de, de + Math.min(6, parte.ate - parte.de)))
        expect(de).toBeGreaterThanOrEqual(parte.de)
        expect(de + l.length).toBeLessThanOrEqual(parte.ate)
      }
  })
})

describe('memória', () => {
  const pares: Par[] = ['Noé', 'Noé', 'Rute', 'Davi', 'Jonas'].map((personagem, i) => ({ id: `p${i}`, personagem, acontecimento: `a${i}`, ref: 'GEN.6.14' }))
  it('cada par tem os dois lados, sem o mesmo personagem duas vezes', () => {
    const m = mesa(pares, 4, comSemente(2))
    expect(m).toHaveLength(8)
    expect(m.filter((c) => c.lado === 'personagem').map((c) => c.texto).sort()).toEqual(['Davi', 'Jonas', 'Noé', 'Rute'])
    for (const c of m) expect(m.filter((x) => x.par === c.par)).toHaveLength(2)
  })
})

describe('caça-palavras', () => {
  const tema: TemaDaGrade = { id: 't', titulo: 'T', palavras: ['Moisés', 'Arão', 'Miriã', 'Faraó', 'Êxodo', 'Maná', 'Sinai', 'Jetro', 'Zípora', 'Josué', 'Calebe', 'Mar Vermelho'].map((texto) => ({ texto, ref: 'EXO.3.1' })) }
  it('na grade não há acento nem espaço', () => expect(naGrade('Mar Vermelho')).toBe('MARVERMELHO'))
  // Com a máquina cheia, 60 grades passam de 5 segundos.
  it('toda palavra está na grade, uma vez só, nas casas indicadas', { timeout: 60_000 }, () => {
    const curtas = { ...tema, palavras: tema.palavras.slice(0, 11) }
    for (let s = 0; s < 60; s++) {
      const g = montarGrade(curtas, 8, s)
      expect(g.letras).toHaveLength(100)
      expect(g.letras.every((l) => /^[A-Z]$/.test(l))).toBe(true)
      expect(g.palavras).toHaveLength(8)
      for (const p of g.palavras) {
        expect(p.casas.map((k) => g.letras[k]).join('')).toBe(naGrade(p.texto))
        expect(contar(g, naGrade(p.texto))).toBe(1)
      }
    }
  })
  it('a mesma semente dá a mesma grade', () => {
    const curtas = { ...tema, palavras: tema.palavras.slice(0, 11) }
    expect(montarGrade(curtas, 8, 5)).toEqual(montarGrade(curtas, 8, 5))
    expect(montarGrade(curtas, 8, 5)).not.toEqual(montarGrade(curtas, 8, 6))
  })
  it('palavra que não cabe avisa em vez de travar', () => expect(() => montarGrade({ ...tema, palavras: tema.palavras.slice(11) }, 1, 1)).toThrow())
})
